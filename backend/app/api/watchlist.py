from __future__ import annotations

import uuid
from datetime import datetime

import redis.asyncio as aioredis
from arq import create_pool
from arq.connections import RedisSettings
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.rate_limit import check_company_quota
from app.core.security import get_current_user
from app.db.models import Company, User, WatchlistEntry
from app.db.session import get_db
from app.ingestion.freshness import needs_scrape, try_acquire_scrape_lock

router = APIRouter(prefix="/api/watchlist", tags=["watchlist"])


class AddCompanyRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str
    domain: str | None = None


class WatchlistItemResponse(BaseModel):
    id: uuid.UUID
    company_id: uuid.UUID
    company_name: str
    company_domain: str | None
    status: str
    created_at: datetime

    model_config = {"from_attributes": True}


@router.post("/add", status_code=status.HTTP_201_CREATED)
async def add_company(
    body: AddCompanyRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # Check company quota
    r = aioredis.from_url(settings.REDIS_URL)
    try:
        # Count existing watchlist entries
        count_result = await db.execute(
            select(func.count()).select_from(WatchlistEntry).where(WatchlistEntry.user_id == current_user.id)
        )
        current_count = count_result.scalar() or 0
        await r.set(f"company_count:{current_user.id}", str(current_count))

        allowed = await check_company_quota(
            r, str(current_user.id), current_user.plan, settings.FREE_TIER_COMPANY_LIMIT
        )
        if not allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Company watchlist limit reached. Upgrade to Pro.",
            )
    finally:
        await r.aclose()

    # Find or create company
    company: Company | None = None
    if body.domain:
        result = await db.execute(select(Company).where(Company.domain == body.domain))
        company = result.scalar_one_or_none()
    if not company:
        result = await db.execute(select(Company).where(Company.name == body.name))
        company = result.scalar_one_or_none()
    if not company:
        company = Company(name=body.name, domain=body.domain)
        db.add(company)
        await db.flush()

    # Check if already in watchlist
    existing = await db.execute(
        select(WatchlistEntry).where(
            WatchlistEntry.user_id == current_user.id,
            WatchlistEntry.company_id == company.id,
        )
    )
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=409, detail="Company already in watchlist")

    # Check freshness and enqueue ingestion if needed
    r = aioredis.from_url(settings.REDIS_URL)
    try:
        should_scrape = await needs_scrape(r, str(company.id), company.last_scraped_at)
        if should_scrape:
            locked = await try_acquire_scrape_lock(r, str(company.id))
            if locked:
                pool = await create_pool(RedisSettings.from_dsn(settings.REDIS_URL))
                await pool.enqueue_job("ingest_company", str(company.id), company.name, company.domain)
    finally:
        await r.aclose()

    # Create watchlist entry
    entry = WatchlistEntry(
        user_id=current_user.id,
        company_id=company.id,
        status="pending" if should_scrape else "ready",
    )
    db.add(entry)
    await db.flush()

    # Update company count in Redis
    r = aioredis.from_url(settings.REDIS_URL)
    try:
        await r.incr(f"company_count:{current_user.id}")
    finally:
        await r.aclose()

    return {
        "id": str(entry.id),
        "company_id": str(company.id),
        "company_name": company.name,
        "company_domain": company.domain,
        "status": entry.status,
    }


@router.delete("/{entry_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_from_watchlist(
    entry_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(WatchlistEntry).where(
            WatchlistEntry.id == entry_id,
            WatchlistEntry.user_id == current_user.id,
        )
    )
    entry = result.scalar_one_or_none()
    if not entry:
        raise HTTPException(status_code=404, detail="Watchlist entry not found")
    await db.delete(entry)

    # Decrement company count in Redis
    r = aioredis.from_url(settings.REDIS_URL)
    try:
        await r.decr(f"company_count:{current_user.id}")
    finally:
        await r.aclose()


@router.get("/", response_model=list[WatchlistItemResponse])
async def list_watchlist(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(WatchlistEntry, Company)
        .join(Company, WatchlistEntry.company_id == Company.id)
        .where(WatchlistEntry.user_id == current_user.id)
        .order_by(WatchlistEntry.created_at.desc())
    )
    rows = result.all()
    return [
        WatchlistItemResponse(
            id=entry.id,
            company_id=company.id,
            company_name=company.name,
            company_domain=company.domain,
            status=entry.status,
            created_at=entry.created_at,
        )
        for entry, company in rows
    ]
