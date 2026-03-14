from datetime import datetime, timezone
from typing import Optional

from pydantic import BaseModel, Field


class PredictionRequest(BaseModel):
    """Incoming request payload for a carbon intensity prediction."""

    timestamp: Optional[datetime] = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        description="UTC timestamp for the prediction window. Defaults to now.",
    )
    temperature: Optional[float] = Field(
        default=None,
        description="Ambient temperature in °C.",
    )
    wind_speed: Optional[float] = Field(
        default=None,
        description="Wind speed in km/h.",
    )

    model_config = {
        "json_schema_extra": {
            "examples": [
                {
                    "timestamp": "2026-03-14T00:00:00Z",
                    "temperature": 0.6,
                    "wind_speed": 18.6,
                }
            ]
        }
    }


class PredictionResponse(BaseModel):
    """Outgoing response payload containing the carbon intensity forecast."""

    timestamp: str = Field(
        description="ISO-8601 UTC timestamp the prediction was generated for."
    )
    predicted_carbon: float = Field(
        description="Predicted carbon intensity 24 hours ahead (gCO₂/kWh)."
    )
    unit: str = Field(
        default="gCO₂/kWh",
        description="Unit of the carbon intensity value.",
    )
    recommendation: str = Field(
        description="Human-readable recommendation based on the forecast."
    )
    horizon: str = Field(
        default="24h",
        description="Forecast horizon.",
    )

    model_config = {
        "json_schema_extra": {
            "examples": [
                {
                    "timestamp": "2026-03-14T00:00:00Z",
                    "predicted_carbon": 109.6,
                    "unit": "gCO₂/kWh",
                    "recommendation": "🔴 High carbon — delay charging if possible",
                    "horizon": "24h",
                }
            ]
        }
    }
