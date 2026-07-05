from __future__ import annotations

from arq.connections import RedisSettings

from app.core.config import settings
from app.workers.ingest_job import ingest_company


class WorkerSettings:
    functions = [ingest_company]
    redis_settings = RedisSettings.from_dsn(settings.REDIS_URL)

    @classmethod
    async def on_startup(cls, ctx):
        pass

    @classmethod
    async def on_shutdown(cls, ctx):
        pass
