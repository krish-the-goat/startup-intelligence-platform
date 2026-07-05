import datetime

from redis.asyncio import Redis


async def needs_scrape(r: Redis, company_id: str, last_scraped_at: datetime.datetime | None) -> bool:
    if not last_scraped_at:
        return True
    now = datetime.datetime.now(datetime.UTC)
    if last_scraped_at.tzinfo is None:
        last_scraped_at = last_scraped_at.replace(tzinfo=datetime.UTC)
    return (now - last_scraped_at).days >= 7


async def try_acquire_scrape_lock(r: Redis, company_id: str) -> bool:
    lock_key = f"scrape_lock:{company_id}"
    acquired = await r.set(lock_key, "1", nx=True, ex=3600)
    return bool(acquired)


async def release_scrape_lock(r: Redis, company_id: str) -> None:
    lock_key = f"scrape_lock:{company_id}"
    await r.delete(lock_key)
