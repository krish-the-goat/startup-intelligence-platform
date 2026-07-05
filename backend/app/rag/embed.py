from __future__ import annotations

import logging
import threading

from sentence_transformers import SentenceTransformer

from app.core.config import settings

logger = logging.getLogger(__name__)


class EmbeddingService:
    """Lazy-loading embedding service using sentence-transformers."""

    def __init__(self, model_name: str = settings.EMBEDDING_MODEL):
        self._model_name = model_name
        self._model: SentenceTransformer | None = None
        self._lock = threading.Lock()

    def _load_model(self) -> SentenceTransformer:
        if self._model is None:
            with self._lock:
                if self._model is None:
                    logger.info("Loading embedding model: %s", self._model_name)
                    self._model = SentenceTransformer(self._model_name)
                    logger.info("Embedding model loaded successfully")
        return self._model

    def embed_texts(self, texts: list[str]) -> list[list[float]]:
        """Embed a batch of texts. Synchronous - call via asyncio.to_thread."""
        model = self._load_model()
        embeddings = model.encode(texts, normalize_embeddings=True, show_progress_bar=False)
        return embeddings.tolist()

    def embed_query(self, query: str) -> list[float]:
        """Embed a single query. Synchronous - call via asyncio.to_thread."""
        model = self._load_model()
        embedding = model.encode(query, normalize_embeddings=True, show_progress_bar=False)
        return embedding.tolist()

    def preload(self) -> None:
        """Pre-load the model (call during startup)."""
        self._load_model()


# Module singleton
embedding_service = EmbeddingService()
