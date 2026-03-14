"""Backward-compatible import shim.

The real helper now lives in ``utils/helpers.py``.
"""

from utils.helpers import build_features

__all__ = ["build_features"]
