from __future__ import annotations

from pydantic import BaseModel, Field

from schemas.impact import ImpactFactsRequest, ImpactFactsResponse
from utils.railtracks_client import railtracks_client


class _ImpactFactsLLMOutput(BaseModel):
    facts: list[str] = Field(
        default_factory=list,
        description="Exactly 4 concise, equivalence-style impact facts grounded in the provided metrics",
    )


SYSTEM_MESSAGE = (
    "You are an energy-impact analyst for GreenShift. "
    "Return short, numerically grounded equivalence facts only, using the provided metrics. "
    "Do not repeat raw totals as a standalone fact. "
    "Convert CO2 savings into relatable equivalents using the provided reference factors. "
    "Use conservative assumptions and include 'approx' when converting units. "
    "Each fact must be one line in this exact format: '<emoji> = <fact>'."
)


async def generate_impact_facts(payload: ImpactFactsRequest) -> ImpactFactsResponse:
    prompt = (
        "Generate exactly 4 impact equivalence facts from these metrics:\n"
        f"- total_money_saved: ${payload.total_money_saved:.2f}\n"
        f"- total_co2_saved_kg: {payload.total_co2_saved_kg:.3f} kg\n"
        f"- tasks_optimized: {payload.tasks_optimized}\n"
        "Reference factors for conversions:\n"
        "- 1 tree-year absorbs approx 21 kg CO2\n"
        "- 1 km driven emits approx 0.247 kg CO2\n"
        "- 1 phone charge emits approx 0.007 kg CO2\n"
        "- 1 passenger flight minute emits approx 0.255 kg CO2\n"
        "Requirements:\n"
        "- Fact 1 must compare CO2 savings to tree-years.\n"
        "- Fact 2 must compare CO2 savings to car km not driven.\n"
        "- Fact 3 must compare CO2 savings to phone charges or flight minutes.\n"
        "- Fact 4 must connect money savings to a practical household quantity.\n"
        "- Keep each fact under 16 words.\n"
        "- Do not mention green score.\n"
        "- Do not output a plain restatement like '$X saved' or 'Y kg CO2 saved'.\n"
        "- Output only the 4 fact lines."
    )

    structured = await railtracks_client.call_structured(
        system_message=SYSTEM_MESSAGE,
        user_message=prompt,
        output_schema=_ImpactFactsLLMOutput,
    )

    facts = [f.strip() for f in structured.facts if f and f.strip()]
    if not facts:
        facts = [
            "🌳 = Approx 0.00 tree-years of CO2 absorption.",
            "🚗 = Approx 0.0 km of driving emissions avoided.",
            "📱 = Approx 0 phone charges worth of emissions avoided.",
            "💰 = Savings grow as you commit more optimized tasks.",
        ]

    return ImpactFactsResponse(facts=facts[:4], model="gpt-4o-mini")
