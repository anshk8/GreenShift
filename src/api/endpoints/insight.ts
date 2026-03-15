import apiRequest from "../client";
import type { PricePlan } from "./price";

export interface GridInsightPoint {
  timestamp: string;
  carbon_gco2_per_kwh: number;
  price_cents_per_kwh: number;
  price_period?: string;
}

export interface GridInsightRequest {
  plan: PricePlan;
  current_carbon_gco2_per_kwh: number | null;
  current_price_cents_per_kwh: number | null;
  forecast_points: GridInsightPoint[];
  appliances: string[];
}

export interface GridInsightResponse {
  headline: string;
  grid_explanation: string;
  window_insight: string;
  action: string;
  model: string;
  agents: string[];
}

export function getLiveGridInsight(payload: GridInsightRequest): Promise<GridInsightResponse> {
  return apiRequest<GridInsightResponse>({
    url: "/insight/grid-live",
    method: "POST",
    data: payload,
  });
}
