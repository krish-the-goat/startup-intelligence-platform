from __future__ import annotations

import uuid

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession


async def hybrid_search(
    db: AsyncSession,
    company_id: uuid.UUID,
    query_vector: list[float],
    query_text: str,
    top_k: int = 20,
) -> list[dict]:
    """Hybrid search combining vector similarity and BM25 with RRF fusion.

    Uses a CTE-based approach:
    1. Vector search CTE: cosine similarity ranking
    2. BM25 search CTE: full-text search with ts_rank ranking
    3. RRF fusion: Reciprocal Rank Fusion with k=60
    """
    vector_str = "[" + ",".join(str(v) for v in query_vector) + "]"

    sql = text("""
    WITH vector_search AS (
        SELECT
            id,
            content,
            title,
            url,
            source,
            chunk_index,
            1 - (embedding <=> CAST(:vector AS vector)) AS vector_score,
            ROW_NUMBER() OVER (ORDER BY embedding <=> CAST(:vector AS vector)) AS vector_rank
        FROM doc_chunks
        WHERE company_id = :company_id
          AND embedding IS NOT NULL
        ORDER BY embedding <=> CAST(:vector AS vector)
        LIMIT :search_limit
    ),
    bm25_search AS (
        SELECT
            id,
            content,
            title,
            url,
            source,
            chunk_index,
            ts_rank_cd(tsv, websearch_to_tsquery('english', :query)) AS bm25_score,
            ROW_NUMBER() OVER (
                ORDER BY ts_rank_cd(tsv, websearch_to_tsquery('english', :query)) DESC
            ) AS bm25_rank
        FROM doc_chunks
        WHERE company_id = :company_id
          AND tsv @@ websearch_to_tsquery('english', :query)
        ORDER BY bm25_score DESC
        LIMIT :search_limit
    ),
    fused AS (
        SELECT
            COALESCE(v.id, b.id) AS id,
            COALESCE(v.content, b.content) AS content,
            COALESCE(v.title, b.title) AS title,
            COALESCE(v.url, b.url) AS url,
            COALESCE(v.source, b.source) AS source,
            COALESCE(v.chunk_index, b.chunk_index) AS chunk_index,
            COALESCE(1.0 / (60 + v.vector_rank), 0)
                + COALESCE(1.0 / (60 + b.bm25_rank), 0) AS rrf_score
        FROM vector_search v
        FULL OUTER JOIN bm25_search b ON v.id = b.id
    )
    SELECT id, content, title, url, source, chunk_index, rrf_score
    FROM fused
    ORDER BY rrf_score DESC
    LIMIT :top_k
    """)

    result = await db.execute(
        sql,
        {
            "vector": vector_str,
            "company_id": str(company_id),
            "query": query_text,
            "search_limit": top_k * 2,
            "top_k": top_k,
        },
    )

    rows = result.fetchall()
    return [
        {
            "id": str(row.id),
            "content": row.content,
            "title": row.title,
            "url": row.url,
            "source": row.source,
            "chunk_index": row.chunk_index,
            "rrf_score": float(row.rrf_score),
        }
        for row in rows
    ]
