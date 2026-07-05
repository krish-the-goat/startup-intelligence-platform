from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager

import structlog
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import ORJSONResponse

from app.api import auth, billing, company, query, watchlist
from app.core.config import settings
from app.rag.embed import embedding_service
from app.rag.rerank import reranker_service

structlog.configure(
    processors=[
        structlog.processors.TimeStamper(fmt="iso"),
        structlog.stdlib.add_log_level,
        structlog.processors.JSONRenderer(),
    ]
)
logger = structlog.get_logger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Starting up Startup Research Intelligence Tool API")
    
    def preload_models():
        logger.info("Preloading AI models...")
        embedding_service.preload()
        reranker_service.preload()
        logger.info("AI models preloaded successfully")
        
    asyncio.create_task(asyncio.to_thread(preload_models))
    yield
    logger.info("Shutting down API")


app = FastAPI(
    title="Startup Research Intelligence Tool",
    description="API for the multi-tenant SaaS Research Platform",
    version="0.1.0",
    lifespan=lifespan,
    default_response_class=ORJSONResponse,
    openapi_url=None if settings.ENVIRONMENT == "production" else "/openapi.json",
    docs_url=None if settings.ENVIRONMENT == "production" else "/docs",
    redoc_url=None if settings.ENVIRONMENT == "production" else "/redoc",
)


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.error("Unhandled exception", exc_info=exc, url=str(request.url))
    return ORJSONResponse(status_code=500, content={"detail": "Internal server error"})


app.add_middleware(GZipMiddleware, minimum_size=1000)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, proxy-revalidate"
    return response

app.include_router(auth.router)
app.include_router(watchlist.router)
app.include_router(query.router)
app.include_router(company.router)
app.include_router(billing.router)


@app.get("/api/health", tags=["health"])
async def health_check():
    return {"status": "healthy", "version": "0.1.0"}
