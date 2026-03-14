"""
services/forecast_service.py
~~~~~~~~~~~~~~~~~~~~~~~~~~~~
Service-layer logic for generating a 24-hour ML carbon forecast series.
"""

from __future__ import annotations

from datetime import datetime, timezone

import httpx

from schemas.forecast import Forecast24hResponse, ForecastPoint
from services.carbon_service import (
    get_carbon_recommendation,
    get_recent_carbon_history,
    predict_carbon_from_history,
)
from services.price_service import get_current_price_snapshot
from utils.weather import get_hourly_weather_forecast


# Builds a 24-point hourly carbon forecast using weather forecast + ML model.
# Used by routes/predict.py endpoint: GET /predict/next-24h.
async def build_next_24h_forecast(plan: str = "TOU", tier_level: int = 1) -> Forecast24hResponse:
    try:
        weather_points = await get_hourly_weather_forecast(hours=24)
    except (httpx.HTTPError, ValueError) as exc:
        raise ValueError(f"Weather provider unavailable: {exc}") from exc

    recent_carbon = await get_recent_carbon_history()

    points: list[ForecastPoint] = []
    values: list[float] = []

    for entry in weather_points:
        ts = entry["timestamp"]
        temp = float(entry["temperature"])
        wind = float(entry["wind_speed"])

        predicted = predict_carbon_from_history(
            timestamp=ts,
            temperature=temp,
            wind_speed=wind,
            recent_carbon=recent_carbon,
        )

        price_snapshot = get_current_price_snapshot(
            plan=plan,
            tier_level=tier_level,
            now_utc=ts,
        )

        values.append(predicted)
        points.append(
            ForecastPoint(
                timestamp=ts.strftime("%Y-%m-%dT%H:%M:%SZ"),
                predicted_carbon=round(predicted, 2),
                predicted_price_cents_per_kwh=round(price_snapshot.current_price_cents_per_kwh, 2),
                price_period=price_snapshot.current_period,
                temperature=round(temp, 2),
                wind_speed=round(wind, 2),
            )
        )

    avg_prediction = sum(values) / len(values)

    return Forecast24hResponse(
        generated_at=datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        price_plan=plan.upper(),
        recommendation=get_carbon_recommendation(avg_prediction),
        points=points,
    )
