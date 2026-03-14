"""
services/forecast_service.py
~~~~~~~~~~~~~~~~~~~~~~~~~~~~
Service-layer logic for generating a 24-hour ML carbon forecast series.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import httpx

from schemas.forecast import Forecast24hResponse, ForecastPoint
from services.carbon_service import (
    get_carbon_recommendation,
    get_recent_carbon_history,
    predict_carbon_from_history,
)
from services.price_service import get_current_price_snapshot
from utils.weather import get_hourly_weather_forecast

TORONTO_TZ = ZoneInfo("America/Toronto")


# Builds a 24-point hourly carbon forecast using weather forecast + ML model.
# Used by routes/predict.py endpoint: GET /predict/next-24h.
async def build_next_24h_forecast(
    plan: str = "TOU",
    tier_level: int = 1,
    start_local_date: str | None = None,
) -> Forecast24hResponse:
    start_utc: datetime | None = None
    if start_local_date:
        try:
            local_date = datetime.strptime(start_local_date, "%Y-%m-%d").date()
        except ValueError as exc:
            raise ValueError("start_local_date must be in YYYY-MM-DD format") from exc

        now_local = datetime.now(TORONTO_TZ)
        if local_date == now_local.date():
            start_local = now_local.replace(minute=0, second=0, microsecond=0)
            if start_local <= now_local:
                start_local += timedelta(hours=1)
        else:
            start_local = datetime.combine(local_date, datetime.min.time(), tzinfo=TORONTO_TZ)

        start_utc = start_local.astimezone(timezone.utc)

    try:
        weather_points = await get_hourly_weather_forecast(hours=24, start_utc=start_utc)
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
