"""
routes/predict.py
~~~~~~~~~~~~~~~~~
FastAPI router exposing two prediction endpoints:

    GET  /predict/now   — live weather + current UTC timestamp → 24h-ahead carbon forecast
  POST /predict       — optional body with timestamp, temperature, wind_speed
"""

from __future__ import annotations

from datetime import datetime, timezone

import httpx
from fastapi import APIRouter, HTTPException

from schemas.prediction import PredictionRequest, PredictionResponse
from services.carbon_service import predict_carbon
from utils.weather import get_current_weather

router = APIRouter(tags=["Predictions"])


async def _run_prediction(
    timestamp: datetime,
    temperature: float | None,
    wind_speed: float | None,
) -> PredictionResponse:
    """Shared helper: fills in missing weather, calls predict_carbon, builds response."""
    if temperature is None or wind_speed is None:
        try:
            weather = await get_current_weather()
        except (httpx.HTTPError, ValueError) as exc:
            raise HTTPException(
                status_code=502,
                detail=f"Weather provider unavailable: {exc}",
            ) from exc

        temperature = temperature if temperature is not None else weather["temperature"]
        wind_speed = wind_speed if wind_speed is not None else weather["wind_speed"]

    try:
        result = await predict_carbon(timestamp, temperature, wind_speed)
    except ValueError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    predicted = result["predicted_carbon"]

    return PredictionResponse(
        timestamp=timestamp.strftime("%Y-%m-%dT%H:%M:%SZ"),
        predicted_carbon=predicted,
        horizon=result["horizon"],
        recommendation=result["recommendation"],
    )


@router.get(
    "/predict/now",
    response_model=PredictionResponse,
    summary="Live carbon intensity prediction",
    description=(
        "Fetches real-time weather from Open-Meteo and the current IESO fuel "
        "mix, then returns a single 24-hour-ahead carbon-intensity forecast "
        "anchored at the current UTC timestamp (see `timestamp` in the response)."
    ),
)
async def predict_now() -> PredictionResponse:
    timestamp = datetime.now(timezone.utc)
    return await _run_prediction(timestamp, None, None)


@router.post(
    "/predict",
    response_model=PredictionResponse,
    summary="Carbon intensity prediction with optional overrides",
    description=(
        "Accepts an optional timestamp, temperature, and wind_speed. "
        "Any omitted fields are filled with live values automatically. The "
        "timestamp (provided or defaulted to current UTC) is the anchor for "
        "one 24-hour-ahead forecast returned as `predicted_carbon`."
    ),
)
async def predict(body: PredictionRequest) -> PredictionResponse:
    timestamp = body.timestamp or datetime.now(timezone.utc)
    return await _run_prediction(timestamp, body.temperature, body.wind_speed)
