"""
services/carbon_service.py
~~~~~~~~~~~~~~~~~~~~~~~~~~
Core prediction logic: fetches live IESO fuel-mix data, computes carbon
intensity for the last 168 hours, builds the feature vector, and runs
the loaded ML model to yield a carbon-intensity prediction + recommendation.
"""

from __future__ import annotations

import asyncio
import logging
import time
from datetime import datetime, timedelta, timezone

import gridstatus
import pandas as pd

from services.model_loader import get_model
from utils.helpers import build_features
from utils.constants import EMISSION_FACTORS

logger = logging.getLogger(__name__)


# Pulls raw fuel mix history from IESO.
# Used only inside this file by predict_carbon() as the first data step.
def _fetch_fuel_mix_sync() -> pd.DataFrame:
    """Fetch the last 9 days of IESO fuel-mix data (blocking).

    We request 9 days (216 h) instead of exactly 7 (168 h) because IESO's API
    often trims a few hours at the window boundaries, which would leave us with
    fewer than the 168 rows required by the lag features.  The extra rows are
    dropped by the [-168:] slice in _compute_carbon_intensity.

    Runs in a thread pool via asyncio.get_event_loop().run_in_executor so it
    doesn't block the uvicorn event loop.
    """
    ieso = gridstatus.IESO()
    start = datetime.now(timezone.utc) - timedelta(days=9)
    end   = datetime.now(timezone.utc)
    return ieso.get_fuel_mix(
        start,
        end=end,
    )



# Converts each fuel-mix row into a carbon intensity number.
# Used by predict_carbon() to build the 168-hour history needed for features.
def _compute_carbon_intensity(df: pd.DataFrame) -> list[float]:
    """Return a list of per-row carbon intensity values (gCO₂/kWh).

    For every row in the fuel-mix DataFrame the intensity is:

        sum(MW_i * factor_i) / total_MW

    Rows are sorted ascending by the ``Interval Start`` column before the
    list is sliced to the last 168 values.

    Args:
        df: Raw fuel-mix DataFrame as returned by ``gridstatus.IESO``.

    Returns:
        The last 168 hourly carbon-intensity floats in chronological order.

    Raises:
        ValueError: If the DataFrame has fewer than 168 rows after sorting.
    """
    # Identify the timestamp column (gridstatus may name it differently)
    ts_col = next(
        (c for c in df.columns if "interval start" in c.lower() or "interval_start" in c.lower()),
        df.columns[0],
    )

    df = df.sort_values(ts_col).reset_index(drop=True)

    intensities: list[float] = []
    for _, row in df.iterrows():
        weighted_sum = 0.0
        total_mw = 0.0
        for col in df.columns:
            stripped = col.strip()
            if stripped in EMISSION_FACTORS:
                mw = float(row[col]) if pd.notna(row[col]) else 0.0
                weighted_sum += mw * EMISSION_FACTORS[stripped]
                total_mw += mw
        intensity = weighted_sum / total_mw if total_mw > 0 else 0.0
        intensities.append(intensity)

    if len(intensities) < 168:
        raise ValueError(
            f"Not enough hourly data to build lag features. "
            f"Need ≥168 rows, got {len(intensities)}."
        )

    return intensities[-168:]


# Turns a numeric carbon value into a user-facing message.
# Used by predict_carbon() before returning API data.
def _get_recommendation(carbon: float) -> str:
    """Map a carbon intensity value to a human-readable recommendation."""
    if carbon < 50:
        return "🟢 Great time to charge — grid is very clean"
    if carbon < 100:
        return "🟡 Moderate carbon — acceptable for non-urgent tasks"
    return "🔴 High carbon — delay charging if possible"


# Public helper for other services that need recommendation text.
def get_carbon_recommendation(carbon: float) -> str:
    return _get_recommendation(carbon)


# ---------- IESO history cache (5-minute TTL) ----------
_carbon_history_cache: list[float] | None = None
_carbon_history_cache_time: float = 0.0
_CARBON_HISTORY_TTL = 5 * 60  # seconds


# Fetches and computes the latest 168-hour carbon history once.
# Used by both single-point prediction and 24h forecast services.
async def get_recent_carbon_history() -> list[float]:
    global _carbon_history_cache, _carbon_history_cache_time

    now = time.monotonic()
    if _carbon_history_cache is not None and (now - _carbon_history_cache_time) < _CARBON_HISTORY_TTL:
        logger.debug("Returning cached IESO carbon history (%.0fs old)", now - _carbon_history_cache_time)
        return _carbon_history_cache

    loop = asyncio.get_running_loop()
    fuel_df = await loop.run_in_executor(None, _fetch_fuel_mix_sync)
    result = _compute_carbon_intensity(fuel_df)
    _carbon_history_cache = result
    _carbon_history_cache_time = now
    return result


# Predicts carbon for a single timestamp using precomputed history.
# Used by forecast service to avoid refetching IESO data 24 times.
def predict_carbon_from_history(
    timestamp: datetime,
    temperature: float,
    wind_speed: float,
    recent_carbon: list[float],
) -> float:
    features_df = build_features(timestamp, temperature, wind_speed, recent_carbon)
    model = get_model()
    return float(model.predict(features_df)[0])


# Main prediction service function.
# Used by backend/routes/predict.py to power GET /predict/now and POST /predict.
async def predict_carbon(
    timestamp: datetime,
    temperature: float,
    wind_speed: float,
) -> dict[str, float | str]:
    """Fetch live grid data and return a carbon-intensity prediction.

    Args:
        timestamp: UTC datetime for which the prediction is made.
        temperature: Ambient temperature in °C.
        wind_speed: Wind speed in m/s.

    Returns:
        A dict with keys ``predicted_carbon`` (float, gCO₂/kWh) and
        ``recommendation`` (str), and ``horizon`` (str).

    Raises:
        ValueError: If the IESO API returns insufficient historical data.
        RuntimeError: If the model has not been loaded yet.
    """
    recent_carbon = await get_recent_carbon_history()
    predicted_carbon = predict_carbon_from_history(
        timestamp=timestamp,
        temperature=temperature,
        wind_speed=wind_speed,
        recent_carbon=recent_carbon,
    )

    recommendation = _get_recommendation(predicted_carbon)

    logger.info(
        "predict_carbon → %.1f gCO₂/kWh | %s", predicted_carbon, recommendation
    )

    return {
        "predicted_carbon": predicted_carbon,
        "recommendation": recommendation,
        "horizon": "24h",
    }
