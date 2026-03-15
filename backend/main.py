from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from routes.carbon_prediction_route import router as predict_router
from routes.current_carbon_intensity_route import router as carbon_router
from routes.grid_insight_route import router as insight_router
from routes.impact_facts_route import router as impact_router
from routes.price_route import router as price_router
from utils.model_loader import get_model, load_model


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Load ML model once at startup; clean up (if needed) on shutdown."""
    load_model()
    yield


app = FastAPI(
    title="GridShift API",
    description="Carbon intensity forecasting for Ontario grid (IESO)",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://localhost:3000",
        "http://localhost:8080",
        "http://localhost:8081",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(predict_router, prefix="/api")
app.include_router(carbon_router, prefix="/api")
app.include_router(price_router, prefix="/api")
app.include_router(impact_router, prefix="/api")
app.include_router(insight_router, prefix="/api")


@app.get("/health")
def health_check():
    try:
        get_model()
        loaded = True
    except RuntimeError:
        loaded = False
    return {"status": "ok", "models_loaded": loaded}
