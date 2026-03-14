from pydantic import BaseModel, Field


class ForecastPoint(BaseModel):
    timestamp: str = Field(description="Forecast hour timestamp in UTC (ISO-8601).")
    predicted_carbon: float = Field(description="Predicted carbon intensity for this hour (gCO2/kWh).")
    predicted_price_cents_per_kwh: float = Field(description="Estimated commodity price for this hour (cents/kWh).")
    price_period: str = Field(description="Plan period label for this hour (for example OFF-PEAK).")
    temperature: float = Field(description="Forecast ambient temperature for this hour (deg C).")
    wind_speed: float = Field(description="Forecast wind speed for this hour (m/s).")


class Forecast24hResponse(BaseModel):
    generated_at: str = Field(description="UTC timestamp when this forecast series was generated.")
    horizon_hours: int = Field(default=24, description="Number of hourly points returned.")
    unit: str = Field(default="gCO₂/kWh")
    price_plan: str = Field(description="Selected pricing plan used for hourly price estimates.")
    recommendation: str = Field(description="Recommendation derived from the average forecast level.")
    points: list[ForecastPoint]
