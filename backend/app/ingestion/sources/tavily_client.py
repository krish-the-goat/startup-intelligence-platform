from __future__ import annotations

import logging

from tavily import AsyncTavilyClient

from app.core.config import settings

logger = logging.getLogger(__name__)


async def fetch(company_name: str, domain: str | None) -> list[dict]:
    """Search Tavily for company intelligence across multiple categories."""
    client = AsyncTavilyClient(api_key=settings.TAVILY_API_KEY)
    queries = [
        f"{company_name} latest news funding",
        f"{company_name} competitors market analysis",
        f"{company_name} products services overview",
        f"{company_name} revenue growth financials",
    ]
    if domain:
        queries.append(f"site:{domain} about team leadership")

    results: list[dict] = []
    for query in queries:
        try:
            response = await client.search(
                query=query,
                search_depth="advanced",
                max_results=5,
                include_raw_content=True,
            )
            for item in response.get("results", []):
                results.append(
                    {
                        "title": item.get("title", ""),
                        "url": item.get("url", ""),
                        "content": item.get("raw_content") or item.get("content", ""),
                        "source": "tavily",
                    }
                )
        except Exception as exc:
            logger.warning("Tavily search failed for query '%s': %s", query, exc)

    return results
