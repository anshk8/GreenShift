from __future__ import annotations

from fastapi import APIRouter, HTTPException

from schemas.insight import GridInsightRequest, GridInsightResponse
from services.grid_insight_service import generate_grid_insight

router = APIRouter(tags=["Insight"])


@router.post(
    "/insight/grid-live",
    response_model=GridInsightResponse,
    summary="Generate live grid insight via multi-agent workflow",
    description="Runs Railtracks multi-agent analysis for dashboard live insights.",
)
async def live_grid_insight(payload: GridInsightRequest) -> GridInsightResponse:
    try:
        return await generate_grid_insight(payload)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail="Grid insight service is temporarily unavailable. Please try again later.",
        ) from exc
