"""
routes/carbon.py
~~~~~~~~~~~~~~~~
Fast, model-free endpoint that returns the latest reported carbon intensity
by reading the latest IESO fuel-mix row directly — no ML, no lag features.

Use this for near-real-time display of the most recent measured interval
(typically delayed by up to ~2 hours). Use /predict/now for forecasting.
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

def _fetch_latest_sync() -> tuple[float, datetime]:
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

    # Extract the timestamp of the interval used for this measurement.
    interval_ts = row[ts_col]
    if isinstance(interval_ts, pd.Timestamp):
        interval_ts = interval_ts.to_pydatetime()
    if not isinstance(interval_ts, datetime):
        interval_ts = pd.to_datetime(interval_ts, utc=True).to_pydatetime()
    if interval_ts.tzinfo is None:
        interval_ts = interval_ts.replace(tzinfo=timezone.utc)

    weighted_sum = 0.0
    total_mw    = 0.0
    for col in df.columns:
        key = col.strip()
        if key in EMISSION_FACTORS:
            mw = float(row[col]) if pd.notna(row[col]) else 0.0
            weighted_sum += mw * EMISSION_FACTORS[key]
            total_mw     += mw

    intensity = weighted_sum / total_mw if total_mw > 0 else 0.0
    return intensity, interval_ts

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
        "Returns the latest reported carbon intensity of the Ontario grid by "
        "reading the latest available IESO fuel-mix row and applying emission "
        "factors. No ML model is involved — this is the real measured value, "
        "typically delayed by up to ~2 hours relative to wall-clock time."
    ),
)
async def carbon_now() -> LiveCarbonResponse:
    try:
        loop = asyncio.get_running_loop()
        intensity, interval_ts = await loop.run_in_executor(None, _fetch_latest_sync)
    except ValueError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    return LiveCarbonResponse(
        timestamp=interval_ts.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        carbon_intensity=round(intensity, 2),
        recommendation=_get_recommendation(intensity),
    )
