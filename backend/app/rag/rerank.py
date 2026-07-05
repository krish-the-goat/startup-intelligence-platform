from __future__ import annotations

import logging
import threading

from sentence_transformers import CrossEncoder

from app.core.config import settings

logger = logging.getLogger(__name__)


class RerankerService:
    """Lazy-loading cross-encoder reranker."""

    def __init__(self, model_name: str = settings.RERANKER_MODEL):
        self._model_name = model_name
        self._model: CrossEncoder | None = None
        self._lock = threading.Lock()

    def _load_model(self) -> CrossEncoder:
        if self._model is None:
            with self._lock:
                if self._model is None:
                    logger.info("Loading reranker model: %s", self._model_name)
                    self._model = CrossEncoder(self._model_name)
                    logger.info("Reranker model loaded successfully")
        return self._model

    def rerank(self, query: str, chunks: list[dict], top_k: int = 8) -> list[dict]:
        """Rerank chunks by relevance to query. Synchronous."""
        if not chunks:
            return []

        model = self._load_model()
        pairs = [(query, chunk["content"]) for chunk in chunks]
        scores = model.predict(pairs)  # type: ignore

        scored_chunks: list[dict] = []
        for chunk, score in zip(chunks, scores, strict=False):
            chunk_copy = dict(chunk)
            chunk_copy["rerank_score"] = float(score)
            scored_chunks.append(chunk_copy)

        scored_chunks.sort(key=lambda x: x["rerank_score"], reverse=True)
        return scored_chunks[:top_k]

    def preload(self) -> None:
        """Pre-load the model (call during startup)."""
        self._load_model()


# Module singleton
reranker_service = RerankerService()
