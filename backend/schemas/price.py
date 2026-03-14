from pydantic import BaseModel, Field


class CurrentPriceResponse(BaseModel):
    """Current electricity price snapshot for a selected Ontario plan."""

    timestamp_utc: str = Field(description="ISO-8601 UTC timestamp used for the calculation.")
    timezone: str = Field(default="America/Toronto", description="Local timezone used for plan windows.")
    plan: str = Field(description="Selected plan: TOU, ULO, or TIERED.")
    current_period: str = Field(description="Current pricing period label.")
    current_price_cents_per_kwh: float = Field(description="Current commodity price in cents per kWh.")
    source: str = Field(default="Ontario Energy Board (regulated plan rates)")
