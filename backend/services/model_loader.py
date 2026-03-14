"""
services/model_loader.py
~~~~~~~~~~~~~~~~~~~~~~~~
Loads the GridShift ML model once at application startup using joblib
and exposes it via get_model() so routes never pay the loading cost.
"""

from __future__ import annotations

import logging
import os
from pathlib import Path

import joblib

logger = logging.getLogger(__name__)

# Model path can be configured via env var to avoid hardcoding in code.
# If not set, we use the existing project default location.
_MODEL_PATH_ENV = os.getenv("GRIDSHIFT_MODEL_PATH")
_MODEL_PATH = (
    Path(_MODEL_PATH_ENV)
    if _MODEL_PATH_ENV
    else Path(__file__).resolve().parents[2] / "MachineLearning" / "model" / "gridshift_model.pkl"
)

# Module-level singleton — populated during the FastAPI lifespan startup event.
_model = None


# Loads the model file into memory one time when the app starts.
# Used by backend/main.py in the FastAPI lifespan startup hook.
def load_model() -> None:
    """Load the model from disk into the module-level singleton.

    Call this once inside the FastAPI lifespan startup handler so the model
    is ready before the first request arrives.

    Raises:
        FileNotFoundError: If the .pkl file does not exist at the expected path.
        Exception: Re-raises any joblib deserialization error.
    """
    global _model

    if not _MODEL_PATH.exists():
        raise FileNotFoundError(
            f"Model file not found: {_MODEL_PATH}\n"
            "Make sure gridshift_model.pkl is present in MachineLearning/model/."
        )

    logger.info("Loading model from %s …", _MODEL_PATH)
    _model = joblib.load(_MODEL_PATH)
    logger.info("Model loaded successfully: %s", type(_model).__name__)


# Returns the already-loaded model so prediction code can use it.
# Used by backend/main.py (/health) and services/carbon_service.py (predict).
def get_model():
    """Return the loaded model singleton.

    Returns:
        The deserialized scikit-learn / XGBoost model object.

    Raises:
        RuntimeError: If called before load_model() has been invoked (i.e.
                      before the application has finished starting up).
    """
    if _model is None:
        raise RuntimeError(
            "Model has not been loaded yet. "
            "Ensure load_model() is called during the FastAPI lifespan startup."
        )
    return _model
