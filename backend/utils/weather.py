"""
utils/weather.py
~~~~~~~~~~~~~~~~
Async helper to fetch real-time weather data from the Open-Meteo forecast API.
"""

from __future__ import annotations

import asyncio
import logging
import math
import time
from datetime import datetime, timedelta, timezone
from typing import Any

import httpx

logger = logging.getLogger(__name__)

OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"
OPEN_METEO_ARCHIVE_URL = "https://archive-api.open-meteo.com/v1/archive"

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


# ---------- weather forecast cache (15-minute TTL) ----------
_weather_forecast_cache: dict[str, Any] | None = None
_weather_forecast_cache_time: float = 0.0
_WEATHER_FORECAST_TTL = 15 * 60  # seconds


async def get_hourly_weather_forecast(
    hours: int = 24,
    start_utc: datetime | None = None,
    lat: float = DEFAULT_LAT,
    lon: float = DEFAULT_LON,
) -> list[dict[str, float | datetime]]:
    """Return hourly weather values for the next N UTC hours.

    Args:
        hours: Number of hourly points to return.
        start_utc: First hour to return. Defaults to next whole UTC hour.
        lat: Latitude. Defaults to Toronto.
        lon: Longitude. Defaults to Toronto.
    """
    global _weather_forecast_cache, _weather_forecast_cache_time

    if hours <= 0:
        raise ValueError("hours must be > 0")

    if start_utc is None:
        now = datetime.now(timezone.utc)
        start_utc = now.replace(minute=0, second=0, microsecond=0) + timedelta(hours=1)

    now_utc = datetime.now(timezone.utc)
    end_utc = start_utc + timedelta(hours=hours)
    horizon_days = max(1, math.ceil((end_utc - now_utc).total_seconds() / 86400))
    # Add one extra day of padding because providers may clip boundary hours.
    forecast_days = max(2, horizon_days + 1)

    if forecast_days > 16:
        raise ValueError(
            "Requested date is outside Open-Meteo's 16-day forecast window. "
            "Choose a closer date."
        )

    cache_age = time.monotonic() - _weather_forecast_cache_time
    if _weather_forecast_cache is not None and cache_age < _WEATHER_FORECAST_TTL:
        cached = _weather_forecast_cache
        try:
            cached_lat = cached["lat"]
            cached_lon = cached["lon"]
            cached_start = cached["start_utc"]
            cached_hours = cached["hours"]
            cached_data = cached["data"]
        except (TypeError, KeyError):
            cached_data = None
        else:
            if (
                cached_data is not None
                and cached_lat == lat
                and cached_lon == lon
                and cached_start == start_utc
                and cached_hours >= hours
            ):
                logger.debug("Returning cached weather forecast (%.0fs old)", cache_age)
                return cached_data[:hours]

    use_archive = end_utc <= now_utc

    if use_archive:
        # For historical simulation windows, pull observed weather from archive API.
        archive_start = start_utc.date().isoformat()
        archive_end = (end_utc - timedelta(hours=1)).date().isoformat()
        params: dict[str, Any] = {
            "latitude": lat,
            "longitude": lon,
            "hourly": "temperature_2m,wind_speed_10m",
            "timezone": "UTC",
            "start_date": archive_start,
            "end_date": archive_end,
            "wind_speed_unit": "ms",
        }
        url = OPEN_METEO_ARCHIVE_URL
    else:
        params = {
            "latitude": lat,
            "longitude": lon,
            "hourly": "temperature_2m,wind_speed_10m",
            "timezone": "UTC",
            "forecast_days": forecast_days,
            "wind_speed_unit": "ms",
        }
        url = OPEN_METEO_URL

    async with httpx.AsyncClient(timeout=10.0) as client:
        response = await client.get(url, params=params)
        response.raise_for_status()
        data = response.json()

    hourly = data.get("hourly", {})
    times: list[str] = hourly.get("time", [])
    temperatures: list[float] = hourly.get("temperature_2m", [])
    wind_speeds: list[float] = hourly.get("wind_speed_10m", [])

    time_to_idx = {t: i for i, t in enumerate(times)}
    result: list[dict[str, float | datetime]] = []

    for offset in range(hours):
        ts = start_utc + timedelta(hours=offset)
        key = ts.strftime("%Y-%m-%dT%H:00")
        if key not in time_to_idx:
            raise ValueError(f"Missing weather forecast for UTC hour {key}")
        idx = time_to_idx[key]
        result.append(
            {
                "timestamp": ts,
                "temperature": float(temperatures[idx]),
                "wind_speed": float(wind_speeds[idx]),
            }
        )

    _weather_forecast_cache = {
        "lat": lat,
        "lon": lon,
        "start_utc": start_utc,
        "hours": len(result),
        "data": result,
    }
    _weather_forecast_cache_time = time.monotonic()
    return result

async def main():
    try:
        weather = await get_current_weather()
        print(weather)
    except Exception as e:
        logger.error("Failed to fetch weather data: %s", e)

if __name__ == "__main__":
    asyncio.run(main())