"""
services/prediction_service.py
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
Service-layer orchestration for prediction endpoints.
"""

from __future__ import annotations

from datetime import datetime

import httpx

from schemas.prediction import PredictionResponse
from services.carbon_service import predict_carbon
from utils.weather import get_current_weather


# Builds a prediction response from timestamp and optional weather overrides.
# Used by routes/predict.py for both /predict/now and /predict.
async def build_prediction_response(
    timestamp: datetime,
    temperature: float | None,
    wind_speed: float | None,
) -> PredictionResponse:
    if temperature is None or wind_speed is None:
        try:
            weather = await get_current_weather()
        except (httpx.HTTPError, ValueError) as exc:
            raise ValueError(f"Weather provider unavailable: {exc}") from exc

        temperature = temperature if temperature is not None else weather["temperature"]
        wind_speed = wind_speed if wind_speed is not None else weather["wind_speed"]

    result = await predict_carbon(timestamp, temperature, wind_speed)

    return PredictionResponse(
        timestamp=timestamp.strftime("%Y-%m-%dT%H:%M:%SZ"),
        predicted_carbon=result["predicted_carbon"],
        horizon=result["horizon"],
        recommendation=result["recommendation"],
    )
