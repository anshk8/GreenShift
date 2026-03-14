"""
services/live_carbon_service.py
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
Service-layer logic for the real-time (model-free) carbon endpoint.
"""

from __future__ import annotations

import asyncio
from datetime import datetime, timedelta, timezone
from utils.constants import EMISSION_FACTORS
import gridstatus
import pandas as pd



# Pulls the latest available IESO fuel-mix row and converts it to carbon intensity.
# Used by get_live_carbon_now().
def _fetch_latest_sync() -> float:
    ieso = gridstatus.IESO()

    end = datetime.now(timezone.utc) - timedelta(hours=2)  # stay in the past
    start = end - timedelta(hours=3)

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
    total_mw = 0.0
    for col in df.columns:
        key = col.strip()
        if key in EMISSION_FACTORS:
            mw = float(row[col]) if pd.notna(row[col]) else 0.0
            weighted_sum += mw * EMISSION_FACTORS[key]
            total_mw += mw

    return weighted_sum / total_mw if total_mw > 0 else 0.0


# Turns carbon intensity into a user-facing recommendation string.
# Used by get_live_carbon_now().
def _get_recommendation(carbon: float) -> str:
    if carbon < 50:
        return "🟢 Great time to charge - grid is very clean"
    if carbon < 100:
        return "🟡 Moderate carbon - acceptable for non-urgent tasks"
    return "🔴 High carbon - delay charging if possible"


# Main live-carbon service function used by routes/carbon.py.
async def get_live_carbon_now() -> dict[str, float | str]:
    loop = asyncio.get_running_loop()
    intensity = await loop.run_in_executor(None, _fetch_latest_sync)

    return {
        "timestamp": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "carbon_intensity": round(intensity, 2),
        "recommendation": _get_recommendation(intensity),
    }
