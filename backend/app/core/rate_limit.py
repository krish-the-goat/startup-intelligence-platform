from __future__ import annotations

from datetime import UTC, datetime

import redis.asyncio as aioredis


async def check_company_quota(
    redis_conn: aioredis.Redis,
    user_id: str,
    plan: str,
    limit: int,
) -> bool:
    if plan == "pro":
        return True
    count_raw = await redis_conn.get(f"company_count:{user_id}")
    count = int(count_raw) if count_raw else 0
    return count < limit


async def check_query_quota(
    redis_conn: aioredis.Redis,
    user_id: str,
    plan: str,
    limit: int,
) -> bool:
    if plan == "pro":
        return True
    month_key = datetime.now(UTC).strftime("%Y-%m")
    count_raw = await redis_conn.get(f"query_count:{user_id}:{month_key}")
    count = int(count_raw) if count_raw else 0
    return count < limit


async def increment_query_count(redis_conn: aioredis.Redis, user_id: str) -> None:
    month_key = datetime.now(UTC).strftime("%Y-%m")
    key = f"query_count:{user_id}:{month_key}"
    pipe = redis_conn.pipeline()
    pipe.incr(key)
    pipe.expire(key, 60 * 60 * 24 * 31)  # ~31 days TTL
    await pipe.execute()


async def get_user_query_count(redis_conn: aioredis.Redis, user_id: str) -> int:
    month_key = datetime.now(UTC).strftime("%Y-%m")
    count_raw = await redis_conn.get(f"query_count:{user_id}:{month_key}")
    return int(count_raw) if count_raw else 0
