"""
services/price_service.py
~~~~~~~~~~~~~~~~~~~~~~~~~
Service-layer logic for Ontario residential electricity plan pricing.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import holidays

from schemas.price import CurrentPriceResponse

TORONTO_TZ = ZoneInfo("America/Toronto")
ON_HOLIDAYS = holidays.Canada(prov="ON")

# OEB (Ontario Energy Board) commodity rates in cents/kWh (as configured for this app).
# Time-of-Use (TOU) and Ultra-Low Overnight (ULO) are electricity pricing plans in Ontario.
# TOU charges different rates based on peak demand times (on-peak, mid-peak, off-peak),
# while ULO provides a very low rate between 11 p.m. and 7 a.m., ideal for overnight
# EV charging, at the cost of higher rates during late afternoon peak hours.
TOU_RATES = {
    "off_peak": 9.8,
    "mid_peak": 15.7,
    "on_peak": 20.3,
}

ULO_RATES = {
    "ultra_low_overnight": 3.9,
    "off_peak": 9.8,
    "mid_peak": 15.7,
    "on_peak": 39.1,
}

TIERED_RATES = {
    "tier_1": 12.0,
    "tier_2": 14.2,
}

PERIOD_LABELS = {
    "off_peak": "OFF-PEAK",
    "mid_peak": "MID-PEAK",
    "on_peak": "ON-PEAK",
    "ultra_low_overnight": "ULTRA-LOW OVERNIGHT",
    "tier_1": "TIER 1",
    "tier_2": "TIER 2",
}


@dataclass(frozen=True)
class _PeriodResult:
    key: str
    next_change_local: datetime


def _is_holiday_or_weekend(ts_local: datetime) -> bool:
    return ts_local.weekday() >= 5 or ts_local.date() in ON_HOLIDAYS


def _tou_period(ts_local: datetime) -> _PeriodResult:
    hour = ts_local.hour
    # OEB TOU season windows:
    # - Winter (Nov-Apr): Mid 7-11, On 11-17, Mid 17-19
    # - Summer (May-Oct): On 7-11, Mid 11-17, On 17-19
    is_summer = 5 <= ts_local.month <= 10

    if _is_holiday_or_weekend(ts_local):
        next_midnight = (ts_local + timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)
        return _PeriodResult("off_peak", next_midnight)

    if hour >= 19 or hour < 7:
        next_change = ts_local.replace(hour=7, minute=0, second=0, microsecond=0)
        if hour >= 19:
            next_change += timedelta(days=1)
        return _PeriodResult("off_peak", next_change)

    if is_summer:
        if 7 <= hour < 11:
            return _PeriodResult("on_peak", ts_local.replace(hour=11, minute=0, second=0, microsecond=0))
        if 11 <= hour < 17:
            return _PeriodResult("mid_peak", ts_local.replace(hour=17, minute=0, second=0, microsecond=0))
        return _PeriodResult("on_peak", ts_local.replace(hour=19, minute=0, second=0, microsecond=0))

    # Winter
    if 7 <= hour < 11:
        return _PeriodResult("mid_peak", ts_local.replace(hour=11, minute=0, second=0, microsecond=0))
    if 11 <= hour < 17:
        return _PeriodResult("on_peak", ts_local.replace(hour=17, minute=0, second=0, microsecond=0))
    return _PeriodResult("mid_peak", ts_local.replace(hour=19, minute=0, second=0, microsecond=0))


def _ulo_period(ts_local: datetime) -> _PeriodResult:
    hour = ts_local.hour

    if hour >= 23 or hour < 7:
        next_change = ts_local.replace(hour=7, minute=0, second=0, microsecond=0)
        if hour >= 23:
            next_change += timedelta(days=1)
        return _PeriodResult("ultra_low_overnight", next_change)

    if _is_holiday_or_weekend(ts_local):
        return _PeriodResult("off_peak", ts_local.replace(hour=23, minute=0, second=0, microsecond=0))

    if 7 <= hour < 16:
        return _PeriodResult("off_peak", ts_local.replace(hour=16, minute=0, second=0, microsecond=0))
    if 16 <= hour < 21:
        return _PeriodResult("mid_peak", ts_local.replace(hour=21, minute=0, second=0, microsecond=0))
    return _PeriodResult("off_peak", ts_local.replace(hour=23, minute=0, second=0, microsecond=0))


def _tiered_period(ts_local: datetime, tier_level: int) -> _PeriodResult:
    key = "tier_2" if tier_level == 2 else "tier_1"
    next_midnight = (ts_local + timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)
    return _PeriodResult(key, next_midnight)


def _resolve_period(plan_upper: str, ts_local: datetime, tier_level: int) -> _PeriodResult:
    if plan_upper == "TOU":
        return _tou_period(ts_local)
    if plan_upper == "ULO":
        return _ulo_period(ts_local)
    return _tiered_period(ts_local, tier_level)


# Returns current pricing information for the selected OEB plan.
# Used by routes/price.py for the Dashboard price card.
def get_current_price_snapshot(
    plan: str = "TOU",
    tier_level: int = 1,
    now_utc: datetime | None = None,
) -> CurrentPriceResponse:
    if now_utc is None:
        now_utc = datetime.now(timezone.utc)

    plan_upper = plan.upper()
    now_local = now_utc.astimezone(TORONTO_TZ)

    if plan_upper == "TIERED":
        if tier_level not in (1, 2):
            raise ValueError("tier_level must be 1 or 2 for TIERED plan")
    elif plan_upper not in ("TOU", "ULO"):
        raise ValueError("plan must be one of: TOU, ULO, TIERED")

    period = _resolve_period(plan_upper, now_local, tier_level)
    if plan_upper == "TOU":
        rate = TOU_RATES[period.key]
    elif plan_upper == "ULO":
        rate = ULO_RATES[period.key]
    else:
        rate = TIERED_RATES[period.key]

    return CurrentPriceResponse(
        timestamp_utc=now_utc.strftime("%Y-%m-%dT%H:%M:%SZ"),
        plan=plan_upper,
        current_period=PERIOD_LABELS[period.key],
        current_price_cents_per_kwh=rate,
    )
