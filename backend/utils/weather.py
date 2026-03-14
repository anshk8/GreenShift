"""
utils/weather.py
~~~~~~~~~~~~~~~~
Async helper to fetch real-time weather data from the Open-Meteo forecast API.
"""

from __future__ import annotations

import asyncio
import logging
from datetime import datetime, timezone
from typing import Any

import httpx

logger = logging.getLogger(__name__)

OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"

# Default coordinates: Toronto, ON
DEFAULT_LAT = 43.6548
DEFAULT_LON = -79.3884


async def get_current_weather(
    lat: float = DEFAULT_LAT,
    lon: float = DEFAULT_LON,
) -> dict[str, float]:
    """Return temperature (°C) and wind speed (m/s) for the current UTC hour.

    Calls the Open-Meteo hourly forecast endpoint and slices out the value
    that corresponds to the current UTC hour.

    Args:
        lat: Latitude of the location. Defaults to Toronto (43.7).
        lon: Longitude of the location. Defaults to Toronto (-79.4).

    Returns:
        A dict with keys ``temperature`` (float, °C) and
        ``wind_speed`` (float, m/s).

    Raises:
        httpx.HTTPStatusError: If the API returns a non-2xx status code.
        ValueError: If the current UTC hour cannot be found in the API response.
    """
    params: dict[str, Any] = {
        "latitude": lat,
        "longitude": lon,
        "hourly": "temperature_2m,wind_speed_10m",
        "timezone": "UTC",
        "forecast_days": 1,
    }

    async with httpx.AsyncClient(timeout=10.0) as client:
        response = await client.get(OPEN_METEO_URL, params=params)
        response.raise_for_status()
        data = response.json()

    hourly = data.get("hourly", {})
    times: list[str] = hourly.get("time", [])
    temperatures: list[float] = hourly.get("temperature_2m", [])
    wind_speeds: list[float] = hourly.get("wind_speed_10m", [])

    # Build the UTC timestamp string that Open-Meteo uses: "YYYY-MM-DDTHH:00"
    now_utc = datetime.now(timezone.utc)
    current_hour_str = now_utc.strftime("%Y-%m-%dT%H:00")

    try:
        idx = times.index(current_hour_str)
    except ValueError:
        raise ValueError(
            f"Current UTC hour '{current_hour_str}' not found in Open-Meteo "
            f"response. Available times: {times[:5]}..."
        )

    temperature = float(temperatures[idx])
    wind_speed = float(wind_speeds[idx])

    logger.debug(
        "Weather for (%.4f, %.4f) at %s → temp=%.1f°C, wind=%.1f m/s",
        lat,
        lon,
        current_hour_str,
        temperature,
        wind_speed,
    )

    return {"temperature": temperature, "wind_speed": wind_speed}

async def main():
    try:
        weather = await get_current_weather()
        print(weather)
    except Exception as e:
        logger.error("Failed to fetch weather data: %s", e)

if __name__ == "__main__":
    asyncio.run(main())