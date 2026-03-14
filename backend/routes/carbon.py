"""
routes/carbon.py
~~~~~~~~~~~~~~~~
Fast, model-free endpoint that returns the actual current carbon intensity
by reading the latest IESO fuel-mix row directly — no ML, no lag features.

Use this for real-time display ("Right Now"). Use /predict/now for forecasting.
"""

from __future__ import annotations

import asyncio
import logging
from datetime import datetime, timedelta, timezone

import gridstatus
import pandas as pd
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

logger = logging.getLogger(__name__)

router = APIRouter(tags=["Carbon"])

EMISSION_FACTORS: dict[str, float] = {
    "Nuclear": 12,
    "Gas": 490,
    "Hydro": 24,
    "Wind": 11,
    "Solar": 48,
    "Biofuel": 230,
    "Other": 200,
}


class LiveCarbonResponse(BaseModel):
    timestamp: str
    carbon_intensity: float
    unit: str = "gCO₂/kWh"
    recommendation: str

def _fetch_latest_sync() -> float:
    ieso = gridstatus.IESO()

    end   = datetime.now(timezone.utc) - timedelta(hours=2)  # stay in the past
    start = end - timedelta(hours=3)

    # Pass datetime objects directly — avoids strftime stripping the time
    df = ieso.get_fuel_mix(start, end=end)

    if df.empty:
        raise ValueError("IESO returned no data for the past 3 hours.")

    ts_col = next(
        (c for c in df.columns if "interval start" in c.lower() or "interval_start" in c.lower()),
        df.columns[0],
    )
    df = df.sort_values(ts_col).reset_index(drop=True)
    row = df.iloc[-1]

    weighted_sum = 0.0
    total_mw    = 0.0
    for col in df.columns:
        key = col.strip()
        if key in EMISSION_FACTORS:
            mw = float(row[col]) if pd.notna(row[col]) else 0.0
            weighted_sum += mw * EMISSION_FACTORS[key]
            total_mw     += mw

    return weighted_sum / total_mw if total_mw > 0 else 0.0

def _get_recommendation(carbon: float) -> str:
    if carbon < 50:
        return "🟢 Great time to charge — grid is very clean"
    if carbon < 100:
        return "🟡 Moderate carbon — acceptable for non-urgent tasks"
    return "🔴 High carbon — delay charging if possible"


@router.get(
    "/carbon/now",
    response_model=LiveCarbonResponse,
    summary="Live carbon intensity (actual, model-free)",
    description=(
        "Returns the actual current carbon intensity of the Ontario grid by "
        "reading the latest IESO fuel-mix row and applying emission factors. "
        "No ML model is involved — this is the real measured value."
    ),
)
async def carbon_now() -> LiveCarbonResponse:
    try:
        loop = asyncio.get_event_loop()
        intensity = await loop.run_in_executor(None, _fetch_latest_sync)
    except ValueError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    return LiveCarbonResponse(
        timestamp=datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        carbon_intensity=round(intensity, 2),
        recommendation=_get_recommendation(intensity),
    )
