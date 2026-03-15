from pydantic import BaseModel, Field


class GridInsightPoint(BaseModel):
    timestamp: str
    carbon_gco2_per_kwh: float = Field(ge=0)
    price_cents_per_kwh: float = Field(ge=0)
    price_period: str | None = None


class GridInsightRequest(BaseModel):
    plan: str = Field(default="TOU")
    current_carbon_gco2_per_kwh: float | None = Field(default=None, ge=0)
    current_price_cents_per_kwh: float | None = Field(default=None, ge=0)
    forecast_points: list[GridInsightPoint] = Field(default_factory=list)
    appliances: list[str] = Field(default_factory=list)


class GridInsightResponse(BaseModel):
    headline: str
    grid_explanation: str
    window_insight: str
    action: str
    model: str = Field(default="gpt-4o-mini")
    agents: list[str] = Field(default_factory=list)
