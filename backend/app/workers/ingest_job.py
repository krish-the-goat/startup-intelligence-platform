from __future__ import annotations

import asyncio
import logging
import uuid
from datetime import UTC, datetime

import redis.asyncio as aioredis
from sqlalchemy import delete, update
from sqlalchemy import text as sa_text

from app.core.config import settings
from app.db.models import Company, DocChunk, WatchlistEntry
from app.db.session import async_session
from app.ingestion.clean import chunk_and_clean
from app.ingestion.freshness import release_scrape_lock
from app.ingestion.sources import site_scraper, tavily_client
from app.rag.embed import embedding_service

logger = logging.getLogger(__name__)


async def ingest_company(ctx: dict, company_id: str, company_name: str, domain: str | None) -> str:
    """ARQ job: fan out data sources, chunk, embed, and store."""
    logger.info("Starting ingestion for company %s (%s)", company_name, company_id)

    try:
        # Update company status to 'ingesting'
        async with async_session() as db:
            await db.execute(update(Company).where(Company.id == uuid.UUID(company_id)).values(status="ingesting"))
            await db.commit()

        # Fan out data sources concurrently
        from typing import Any

        results: tuple[Any, ...] = await asyncio.gather(
            tavily_client.fetch(company_name, domain),
            site_scraper.fetch(company_name, domain),
            return_exceptions=True,
        )
        tavily_res = results[0]
        scraper_res = results[1]

        tavily_results: list[dict[str, Any]] = []
        if isinstance(tavily_res, BaseException):
            logger.error("Tavily fetch failed: %s", tavily_res)
        elif isinstance(tavily_res, list):
            tavily_results = tavily_res

        scraper_results: list[dict[str, Any]] = []
        if isinstance(scraper_res, BaseException):
            logger.error("Scraper fetch failed: %s", scraper_res)
        elif isinstance(scraper_res, list):
            scraper_results = scraper_res

        # Chunk and clean
        tavily_chunks = chunk_and_clean(tavily_results, source="tavily")
        scraper_chunks = chunk_and_clean(scraper_results, source="website")
        all_chunks = tavily_chunks + scraper_chunks

        if not all_chunks:
            logger.warning("No chunks produced for company %s", company_name)
            async with async_session() as db:
                await db.execute(update(Company).where(Company.id == uuid.UUID(company_id)).values(status="no_data"))
                await db.execute(
                    update(WatchlistEntry)
                    .where(WatchlistEntry.company_id == uuid.UUID(company_id))
                    .where(WatchlistEntry.status == "pending")
                    .values(status="no_data")
                )
                await db.commit()
            return "no_data"

        # Embed all chunks (CPU-bound, run in thread)
        texts = [c["content"] for c in all_chunks]
        embeddings = await asyncio.to_thread(embedding_service.embed_texts, texts)

        # Delete old chunks, insert new ones
        async with async_session() as db:
            await db.execute(delete(DocChunk).where(DocChunk.company_id == uuid.UUID(company_id)))

            for chunk_data, emb in zip(all_chunks, embeddings, strict=False):
                doc_chunk = DocChunk(
                    company_id=uuid.UUID(company_id),
                    source=chunk_data["source"],
                    title=chunk_data.get("title", ""),
                    url=chunk_data.get("url"),
                    content=chunk_data["content"],
                    embedding=emb,
                    chunk_index=chunk_data.get("chunk_index", 0),
                )
                db.add(doc_chunk)

            await db.commit()

        # Generate tsvector via raw SQL
        async with async_session() as db:
            await db.execute(
                sa_text(
                    "UPDATE doc_chunks SET tsv = to_tsvector('english', content) "
                    "WHERE company_id = :cid AND tsv IS NULL"
                ),
                {"cid": company_id},
            )
            await db.commit()

        # Update company status and watchlist entries
        async with async_session() as db:
            await db.execute(
                update(Company)
                .where(Company.id == uuid.UUID(company_id))
                .values(status="ready", last_scraped_at=datetime.now(UTC))
            )
            await db.execute(
                update(WatchlistEntry)
                .where(WatchlistEntry.company_id == uuid.UUID(company_id))
                .where(WatchlistEntry.status == "pending")
                .values(status="ready")
            )
            await db.commit()

        logger.info("Ingestion complete for %s: %d chunks stored", company_name, len(all_chunks))
        return f"ok:{len(all_chunks)}"

    except Exception as exc:
        logger.exception("Ingestion failed for company %s: %s", company_name, exc)
        async with async_session() as db:
            await db.execute(update(Company).where(Company.id == uuid.UUID(company_id)).values(status="error"))
            await db.execute(
                update(WatchlistEntry)
                .where(WatchlistEntry.company_id == uuid.UUID(company_id))
                .where(WatchlistEntry.status == "pending")
                .values(status="error")
            )
            await db.commit()
        return f"error:{exc}"

    finally:
        # Always release scrape lock
        try:
            r = aioredis.from_url(settings.REDIS_URL)
            await release_scrape_lock(r, company_id)
            await r.aclose()
        except Exception as lock_exc:
            logger.error("Failed to release scrape lock: %s", lock_exc)
