"""
routes/price.py
~~~~~~~~~~~~~~~
Thin route layer for Ontario plan-based electricity pricing.
"""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, Query

from schemas.price import CurrentPriceResponse
from services.price_service import get_current_price_snapshot

router = APIRouter(tags=["Price"])


@router.get(
    "/price/current",
    response_model=CurrentPriceResponse,
    summary="Current electricity commodity price",
    description=(
        "Returns the current Ontario residential electricity commodity price "
        "for the selected plan (TOU, ULO, or TIERED)."
    ),
)
async def current_price(
    plan: str = Query(default="TOU", description="One of: TOU, ULO, TIERED"),
    tier_level: int = Query(default=1, description="Used only for TIERED plan (1 or 2)."),
) -> CurrentPriceResponse:
    try:
        return get_current_price_snapshot(plan=plan, tier_level=tier_level)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
