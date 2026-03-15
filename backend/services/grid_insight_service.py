from __future__ import annotations

import json
from pydantic import BaseModel, Field

from schemas.insight import GridInsightRequest, GridInsightResponse
from utils.railtracks_client import railtracks_client


class _CarbonInsightOutput(BaseModel):
    why_now: str = Field(description="Why Ontario grid carbon is currently high/low")
    next_window: str = Field(description="How clean/dirty the next few hours look")


class _SavingsCoachOutput(BaseModel):
    action: str = Field(description="One specific action user should take in next 2 hours")


class _DashboardInsightOutput(BaseModel):
    headline: str = Field(description="Short dashboard headline")
    grid_explanation: str = Field(description="Plain-English explanation of current grid state")
    window_insight: str = Field(description="One sentence about best/dirtiest upcoming window")
    action: str = Field(description="One concrete next step for the user")


def _forecast_summary_lines(payload: GridInsightRequest) -> str:
    points = payload.forecast_points[:24]
    if not points:
        return "No forecast points provided."

    return "\n".join(
        [
            f"{p.timestamp}: carbon={p.carbon_gco2_per_kwh:.1f} gCO2/kWh, price={p.price_cents_per_kwh:.2f} c/kWh, period={p.price_period or 'unknown'}"
            for p in points
        ]
    )


def _appliance_list(payload: GridInsightRequest) -> str:
    if not payload.appliances:
        return "Laundry, Dishwasher, EV Charging"
    return ", ".join(payload.appliances[:8])


async def generate_grid_insight(payload: GridInsightRequest) -> GridInsightResponse:
    rt = railtracks_client.get_runtime()

    @rt.function_node
    def fetch_forecast_summary(points_json: str) -> str:
        """Return a compact forecast summary string for specialist agents."""
        try:
            data = json.loads(points_json)
            if not isinstance(data, list):
                return points_json
            return "\n".join(data)
        except Exception:
            return points_json

    carbon_agent = rt.agent_node(
        name="OntarioGridAnalyst",
        llm=rt.llm.OpenAILLM(railtracks_client.config.model),
        system_message=(
            "You are an Ontario electricity grid expert. "
            "Explain WHY carbon is high/low right now and how the next windows look. "
            "Be accurate, concise, and reference the provided forecast summary."
        ),
        tool_nodes=[fetch_forecast_summary],
        output_schema=_CarbonInsightOutput,
    )

    savings_agent = rt.agent_node(
        name="GreenShiftCoach",
        llm=rt.llm.OpenAILLM(railtracks_client.config.model),
        system_message=(
            "You are a GreenShift savings coach. "
            "Given grid analysis and household appliances, provide one encouraging, specific action "
            "for the next 2 hours. Keep it practical."
        ),
        output_schema=_SavingsCoachOutput,
    )

    orchestrator_agent = rt.agent_node(
        name="GridInsightOrchestrator",
        llm=rt.llm.OpenAILLM(railtracks_client.config.model),
        system_message=(
            "You are the dashboard orchestrator for GreenShift. "
            "You receive specialist outputs and produce final dashboard copy with clear user value."
        ),
        output_schema=_DashboardInsightOutput,
    )

    summary_lines = _forecast_summary_lines(payload)
    compact_json = json.dumps(summary_lines.split("\n"))

    carbon_result = await rt.call(
        carbon_agent,
        (
            "Analyze this Ontario forecast summary. Call the tool to read data if needed:\n"
            f"{compact_json}\n"
            f"Current carbon: {payload.current_carbon_gco2_per_kwh if payload.current_carbon_gco2_per_kwh is not None else 'unknown'} gCO2/kWh\n"
            f"Current price: {payload.current_price_cents_per_kwh if payload.current_price_cents_per_kwh is not None else 'unknown'} c/kWh\n"
            f"Plan: {payload.plan}"
        ),
    )
    carbon_structured = carbon_result.structured

    coach_result = await rt.call(
        savings_agent,
        (
            "Grid specialist output:\n"
            f"why_now: {carbon_structured.why_now}\n"
            f"next_window: {carbon_structured.next_window}\n"
            f"Available appliances: {_appliance_list(payload)}"
        ),
    )
    coach_structured = coach_result.structured

    orchestrated = await rt.call(
        orchestrator_agent,
        (
            "Compose final dashboard insight fields from this pipeline output:\n"
            f"plan: {payload.plan}\n"
            f"why_now: {carbon_structured.why_now}\n"
            f"next_window: {carbon_structured.next_window}\n"
            f"action: {coach_structured.action}\n"
            "Constraints:\n"
            "- headline: 6-12 words\n"
            "- grid_explanation: max 28 words\n"
            "- window_insight: max 24 words\n"
            "- action: max 22 words"
        ),
    )

    out = orchestrated.structured
    return GridInsightResponse(
        headline=out.headline,
        grid_explanation=out.grid_explanation,
        window_insight=out.window_insight,
        action=out.action,
        model=railtracks_client.config.model,
        agents=["OntarioGridAnalyst", "GreenShiftCoach", "GridInsightOrchestrator"],
    )
