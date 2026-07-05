from __future__ import annotations

from arq.connections import RedisSettings

from app.core.config import settings
from app.workers.ingest_job import ingest_company


async def startup(ctx):
    pass

async def shutdown(ctx):
    pass

class WorkerSettings:
    functions = [ingest_company]
    redis_settings = RedisSettings.from_dsn(settings.REDIS_URL)
    on_startup = startup
    on_shutdown = shutdown
    job_timeout = 1800  # 30 minutes to allow for large model downloads
