from __future__ import annotations

from fastapi import APIRouter, HTTPException

from schemas.impact import ImpactFactsRequest, ImpactFactsResponse
from services.impact_facts_service import generate_impact_facts

router = APIRouter(tags=["Impact"])


@router.post(
    "/impact/facts",
    response_model=ImpactFactsResponse,
    summary="Generate LLM-based impact facts",
    description="Generates short, grounded impact facts from computed user metrics using Railtracks + OpenAI.",
)
async def impact_facts(payload: ImpactFactsRequest) -> ImpactFactsResponse:
    try:
        return await generate_impact_facts(payload)
    except RuntimeError as exc:
        # Known service/LLM errors are exposed as-is with a 503.
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        # Any other unexpected error from the impact facts service is treated
        # as a transient backend failure, but we return a generic message.
        raise HTTPException(
            status_code=503,
            detail="Impact facts service is temporarily unavailable. Please try again later.",
        ) from exc
