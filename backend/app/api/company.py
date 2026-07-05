from __future__ import annotations

import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_current_user
from app.db.models import Company, DocChunk, User, WatchlistEntry
from app.db.session import get_db

router = APIRouter(prefix="/api/company", tags=["company"])


class CompanyStatusResponse(BaseModel):
    id: uuid.UUID
    name: str
    domain: str | None
    status: str
    last_scraped_at: datetime | None
    chunk_count: int

    model_config = {"from_attributes": True}


@router.get("/{company_id}/status", response_model=CompanyStatusResponse)
async def get_company_status(
    company_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # IDOR Check: Ensure user has this company in their watchlist
    watchlist_check = await db.execute(
        select(WatchlistEntry).where(
            WatchlistEntry.user_id == current_user.id,
            WatchlistEntry.company_id == company_id,
        )
    )
    if not watchlist_check.scalar_one_or_none():
        raise HTTPException(status_code=403, detail="Company not in your watchlist")

    result = await db.execute(select(Company).where(Company.id == company_id))
    company = result.scalar_one_or_none()
    if not company:
        raise HTTPException(status_code=404, detail="Company not found")

    count_result = await db.execute(select(func.count()).select_from(DocChunk).where(DocChunk.company_id == company_id))
    chunk_count = count_result.scalar() or 0

    return CompanyStatusResponse(
        id=company.id,
        name=company.name,
        domain=company.domain,
        status=company.status,
        last_scraped_at=company.last_scraped_at,
        chunk_count=chunk_count,
    )
