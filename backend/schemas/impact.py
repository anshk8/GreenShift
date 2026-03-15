from pydantic import BaseModel, Field


class ImpactFactsRequest(BaseModel):
    total_money_saved: float = Field(ge=0)
    total_co2_saved_kg: float = Field(ge=0)
    tasks_optimized: int = Field(ge=0)


class ImpactFactsResponse(BaseModel):
    facts: list[str] = Field(default_factory=list)
    model: str = Field(default="gpt-4o-mini")
