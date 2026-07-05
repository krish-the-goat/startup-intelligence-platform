from __future__ import annotations

import asyncio
import json
import time
import uuid

import redis.asyncio as aioredis
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sse_starlette.sse import EventSourceResponse

from app.core.config import settings
from app.core.rate_limit import check_query_quota, increment_query_count
from app.core.security import get_current_user
from app.db.models import Company, QueryLog, User, WatchlistEntry
from app.db.session import async_session, get_db
from app.rag.answer import agentic_answer_stream
from app.rag.embed import embedding_service
from app.rag.rerank import reranker_service
from app.rag.retrieve import hybrid_search

router = APIRouter(prefix="/api/query", tags=["query"])


class AskRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    company_id: uuid.UUID
    question: str = Field(..., max_length=2000)


@router.post("/ask")
async def ask(
    body: AskRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # Verify user owns a watchlist entry for this company
    result = await db.execute(
        select(WatchlistEntry).where(
            WatchlistEntry.user_id == current_user.id,
            WatchlistEntry.company_id == body.company_id,
        )
    )
    if not result.scalar_one_or_none():
        raise HTTPException(status_code=403, detail="Company not in your watchlist")

    # Check query quota
    r = aioredis.from_url(settings.REDIS_URL)
    try:
        allowed = await check_query_quota(r, str(current_user.id), current_user.plan, settings.FREE_TIER_QUERY_LIMIT)
        if not allowed:
            raise HTTPException(status_code=429, detail="Monthly query limit reached. Upgrade to Pro.")
        await increment_query_count(r, str(current_user.id))
    finally:
        await r.aclose()

    # Get company name for contextual fallback queries
    company_result = await db.execute(select(Company.name).where(Company.id == body.company_id))
    company_name = company_result.scalar_one()

    # Embed query
    query_vector = await asyncio.to_thread(embedding_service.embed_query, body.question)

    # Hybrid search
    chunks = await hybrid_search(db, body.company_id, query_vector, body.question, top_k=20)

    # Rerank
    reranked = await asyncio.to_thread(reranker_service.rerank, body.question, chunks, top_k=8)

    # Build prompt (handled internally by agentic_answer_stream)

    # Log query
    log = QueryLog(
        user_id=current_user.id,
        company_id=body.company_id,
        question=body.question,
    )
    db.add(log)
    await db.flush()
    log_id = log.id

    start = time.perf_counter()

    async def event_generator():
        # Emit sources first
        sources_data = [{"title": c.get("title", "Unknown"), "url": c.get("url", ""), "snippet": str(c.get("content", ""))[:200]} for c in reranked]
        yield json.dumps({"type": "sources", "sources": sources_data})

        full_answer: list[str] = []
        async for event in agentic_answer_stream(body.question, company_name, reranked):
            if event["event"] == "token":
                full_answer.append(event["data"])
            yield json.dumps(event)

        elapsed_ms = int((time.perf_counter() - start) * 1000)
        yield json.dumps({"event": "done", "data": f'{{"latency_ms": {elapsed_ms}}}'})
        # Persist answer in a fresh session
        async with async_session() as session:
            await session.execute(
                update(QueryLog).where(QueryLog.id == log_id).values(answer="".join(full_answer), latency_ms=elapsed_ms)
            )
            await session.commit()

    return EventSourceResponse(event_generator())
