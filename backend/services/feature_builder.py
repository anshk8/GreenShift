"""
services/feature_builder.py
~~~~~~~~~~~~~~~~~~~~~~~~~~~
Transforms raw inputs into the exact feature vector expected by the GridShift
ML model, preserving the column name and order the model was trained on.

The trained model expects exactly 14 features in exactly the right order.
This module transforms a raw timestamp and weather values into that feature
vector. Without this, you can't feed live data into the model.
"""

from __future__ import annotations

import math
from datetime import datetime

import holidays
import pandas as pd

# Builds the exact one-row feature table the ML model expects.
# Used by services/carbon_service.py inside predict_carbon().
def build_features(
    timestamp: datetime,
    temperature: float,
    wind_speed: float,
    recent_carbon: list[float],
) -> pd.DataFrame:
    """Build a single-row DataFrame of model input features.

    Args:
        timestamp:
            The datetime for which the prediction is being made.
            Must be timezone-aware or naive UTC — only ``.hour``, ``.month``,
            and ``.weekday()`` are used so tzinfo does not affect the result.
        temperature:
            Current temperature in °C.
        wind_speed:
            Current wind speed in m/s.
        recent_carbon:
            The last **168** hourly carbon-intensity values in chronological
            order (index 0 = oldest, index -1 = most recent).  At minimum
            168 values must be supplied so that all lag/rolling features can
            be computed.

    Returns:
        A single-row :class:`pandas.DataFrame` with the following columns in
        exactly this order:

        ``hour_sin``, ``hour_cos``, ``month_sin``, ``month_cos``,
        ``day_of_week``, ``is_weekend``, ``is_holiday``,
        ``temperature``, ``wind_speed``,
        ``carbon_lag_24h``, ``carbon_lag_48h``, ``carbon_lag_168h``,
        ``carbon_rolling_24h_mean``, ``carbon_rolling_7d_mean``

    Raises:
        ValueError: If ``recent_carbon`` has fewer than 168 elements.
    """
    if len(recent_carbon) < 168:
        raise ValueError(
            f"recent_carbon must contain at least 168 values; "
            f"got {len(recent_carbon)}."
        )

    hour = timestamp.hour
    month = timestamp.month
    day_of_week = timestamp.weekday()  # 0=Monday … 6=Sunday

    # --- Cyclic time encodings ---
    hour_sin = math.sin(2 * math.pi * hour / 24)
    hour_cos = math.cos(2 * math.pi * hour / 24)
    month_sin = math.sin(2 * math.pi * month / 12)
    month_cos = math.cos(2 * math.pi * month / 12)

    # --- Calendar flags ---
    is_weekend = int(day_of_week >= 5)

    on_holidays = holidays.Canada(prov="ON")
    is_holiday = int(timestamp.date() in on_holidays)

    # --- Carbon lag features ---
    carbon_lag_24h = recent_carbon[-24]
    carbon_lag_48h = recent_carbon[-48]
    carbon_lag_168h = recent_carbon[-168]

    # --- Rolling mean features ---
    carbon_rolling_24h_mean = sum(recent_carbon[-24:]) / 24
    carbon_rolling_7d_mean = sum(recent_carbon[-168:]) / 168

    return pd.DataFrame(
        [
            {
                "hour_sin": hour_sin,
                "hour_cos": hour_cos,
                "month_sin": month_sin,
                "month_cos": month_cos,
                "day_of_week": day_of_week,
                "is_weekend": is_weekend,
                "is_holiday": is_holiday,
                "temperature": temperature,
                "wind_speed": wind_speed,
                "carbon_lag_24h": carbon_lag_24h,
                "carbon_lag_48h": carbon_lag_48h,
                "carbon_lag_168h": carbon_lag_168h,
                "carbon_rolling_24h_mean": carbon_rolling_24h_mean,
                "carbon_rolling_7d_mean": carbon_rolling_7d_mean,
            }
        ]
    )
