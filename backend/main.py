from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from routes.impact import router as impact_router
from routes.insight import router as insight_router
from routes.price import router as price_router
from routes.predict import router as predict_router
from services.model_loader import load_model, get_model


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Load ML model once at startup; clean up (if needed) on shutdown."""
    load_model()
    yield
    # Nothing to release for a joblib model, but the hook is here if needed.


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

from routes.carbon import router as carbon_router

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

# uvicorn main:app --reload --port 8000