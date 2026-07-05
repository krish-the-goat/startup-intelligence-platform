from __future__ import annotations

import re
from typing import Any


def clean_text(text: str) -> str:
    """Basic text cleaning."""
    text = re.sub(r'\s+', ' ', text)
    return text.strip()

def chunk_and_clean(results: list[dict[str, Any]], source: str, chunk_size: int = 1500, overlap: int = 200) -> list[dict[str, Any]]:
    """Clean the scraped content and chunk it into smaller segments."""
    chunks = []
    for res in results:
        content = res.get("content", "")
        if not content:
            continue

        cleaned_content = clean_text(content)
        if not cleaned_content:
            continue

        # Basic chunking by character length with overlap
        start = 0
        chunk_idx = 0
        while start < len(cleaned_content):
            end = start + chunk_size
            chunk_text = cleaned_content[start:end]

            chunks.append({
                "source": source,
                "title": res.get("title", ""),
                "url": res.get("url", ""),
                "content": chunk_text,
                "chunk_index": chunk_idx
            })

            start += (chunk_size - overlap)
            chunk_idx += 1

    return chunks
