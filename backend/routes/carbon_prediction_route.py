"""
routes/predict.py
~~~~~~~~~~~~~~~~~
FastAPI router exposing two prediction endpoints:

    GET  /predict/now       — live weather + current UTC timestamp → single 24h-ahead forecast
    GET  /predict/next-24h  — hourly forecast series for next 24 hours
    POST /predict           — optional body with timestamp, temperature, wind_speed
"""

from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException, Query

from schemas.forecast import Forecast24hResponse
from schemas.prediction import PredictionRequest, PredictionResponse
from services.forecast_service import build_next_24h_forecast
from services.prediction_service import build_prediction_response

router = APIRouter(tags=["Predictions"])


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
    try:
        return await build_prediction_response(timestamp, None, None)
    except ValueError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@router.get(
    "/predict/next-24h",
    response_model=Forecast24hResponse,
    summary="24-hour carbon + price forecast series",
    description=(
        "Returns 24 hourly ML forecast points for Ontario grid carbon intensity, "
        "plus estimated OEB plan-based price for each hour."
    ),
)
async def predict_next_24h(
    plan: str = Query(default="TOU", description="One of: TOU, ULO, TIERED"),
    tier_level: int = Query(default=1, description="Used only for TIERED plan (1 or 2)."),
    start_local_date: str | None = Query(
        default=None,
        description="Optional Toronto local date anchor in YYYY-MM-DD for simulation (e.g., 2026-03-16).",
    ),
) -> Forecast24hResponse:
    # Validate client inputs at the route layer so that invalid plan/tier_level
    # are treated as client errors (4xx) rather than mapped to 5xx.
    allowed_plans = {"TOU", "ULO", "TIERED"}
    if plan not in allowed_plans:
        raise HTTPException(
            status_code=400,
            detail="Invalid plan. Must be one of: TOU, ULO, TIERED.",
        )

    if tier_level not in (1, 2):
        raise HTTPException(
            status_code=400,
            detail="Invalid tier_level. Must be 1 or 2.",
        )

    # Validate optional start_local_date format at the route layer so that
    # bad client input is surfaced as a 4xx instead of being mapped to 5xx.
    if start_local_date is not None:
        try:
            datetime.strptime(start_local_date, "%Y-%m-%d")
        except ValueError as exc:
            raise HTTPException(
                status_code=422,
                detail="Invalid start_local_date. Expected format YYYY-MM-DD.",
            ) from exc

    try:
        return await build_next_24h_forecast(
            plan=plan,
            tier_level=tier_level,
            start_local_date=start_local_date,
        )
    except ValueError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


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
    try:
        return await build_prediction_response(timestamp, body.temperature, body.wind_speed)
    except ValueError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
