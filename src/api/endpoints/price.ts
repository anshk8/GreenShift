/**
 * api/price.ts
 * Typed wrappers for plan-based electricity pricing endpoints.
 */

import apiRequest from "../client";

/**
 * PricePlan represents Ontario billing plans selected by the user/household.
 * This is NOT ML-predicted: it is a tariff choice that determines which
 * official OEB schedule is applied to each hour.
 */


// TOU — Time-of-Use
// ULO — Ultra-Low Overnight
// TIERED — Flat-Rate with Monthly Threshold

export type PricePlan = "TOU" | "ULO" | "TIERED";

export interface CurrentPriceResponse {
  timestamp_utc: string;
  timezone: string;
  plan: PricePlan;
  current_period: string;
  current_price_cents_per_kwh: number;
  source: string;
}

export function getCurrentPrice(plan: PricePlan, tierLevel = 1): Promise<CurrentPriceResponse> {
  return apiRequest<CurrentPriceResponse>({
    url: "/price/current",
    method: "GET",
    params: {
      plan,
      tier_level: tierLevel,
    },
  });
}
