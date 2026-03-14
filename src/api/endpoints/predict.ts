/**
 * api/predict.ts
 * Typed wrappers for the /predict endpoints.
 */

import apiRequest from "../client";

// ── Types ────────────────────────────────────────────────────────────────────

export interface PredictionResponse {
  timestamp: string;
  predicted_carbon: number;
  unit: string;
  horizon: string;
  recommendation: string;
}



export interface PredictionRequest {
  timestamp?: string;       // ISO-8601 UTC, optional
  temperature?: number;     // °C, optional — backend fetches live if omitted
  wind_speed?: number;      // m/s, optional — backend fetches live if omitted
}

// ── API calls ────────────────────────────────────────────────────────────────

/** GET /predict/now — fully live: weather + timestamp from the backend. */
export function getLivePrediction(): Promise<PredictionResponse> {
  return apiRequest<PredictionResponse>({
    url: "/predict/now",
    method: "GET",
  });
}

/** POST /predict — optional overrides for timestamp / weather. */
export function predictCarbon(body: PredictionRequest = {}): Promise<PredictionResponse> {
  return apiRequest<PredictionResponse>({
    url: "/predict",
    method: "POST",
    data: body,
  });
}
