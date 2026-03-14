/**
 * api/predict.ts
 * Typed wrappers for the /predict endpoints.
 */

import apiFetch from "./client";

// ── Types ────────────────────────────────────────────────────────────────────

export interface PredictionResponse {
  timestamp: string;
  carbon_intensity_1h: number;
  carbon_intensity_24h: number;
  unit: string;
  recommendation: string;
}

export interface PredictionRequest {
  timestamp?: string;       // ISO-8601 UTC, optional
  temperature?: number;     // °C, optional — backend fetches live if omitted
  wind_speed?: number;      // m/s, optional — backend fetches live if omitted
}

// ── API calls ────────────────────────────────────────────────────────────────

/** GET /predict/now — fully live: weather + timestamp from the backend. */
export function getLiveCarbon(): Promise<PredictionResponse> {
  return apiFetch<PredictionResponse>("/predict/now");
}

/** POST /predict — optional overrides for timestamp / weather. */
export function predictCarbon(body: PredictionRequest = {}): Promise<PredictionResponse> {
  return apiFetch<PredictionResponse>("/predict", {
    method: "POST",
    body: JSON.stringify(body),
  });
}
