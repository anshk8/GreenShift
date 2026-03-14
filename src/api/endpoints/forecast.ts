/**
 * api/endpoints/forecast.ts
 * Typed wrappers for the 24-hour ML carbon + price forecast endpoint.
 */

import apiRequest from "../client";
import type { PricePlan } from "./price";

export type { PricePlan };

export interface ForecastPoint {
  timestamp: string;
  predicted_carbon: number;
  predicted_price_cents_per_kwh: number;
  price_period: string;
  temperature: number;
  wind_speed: number;
}

export interface Forecast24hResponse {
  generated_at: string;
  horizon_hours: number;
  unit: string;
  price_plan: string;
  recommendation: string;
  points: ForecastPoint[];
}

export function getForecast24h(
  plan: PricePlan = "TOU",
  tierLevel = 1,
  startLocalDate?: string,
): Promise<Forecast24hResponse> {
  return apiRequest<Forecast24hResponse>({
    url: "/predict/next-24h",
    method: "GET",
    params: {
      plan,
      tier_level: tierLevel,
      start_local_date: startLocalDate,
    },
  });
}
