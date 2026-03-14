/**
 * api/carbon.ts
 * API wrapper for the fast, model-free live carbon intensity endpoint.
 */

import apiRequest from "../client";

export interface LiveCarbonResponse {
  timestamp: string;
  carbon_intensity: number;
  unit: string;
  recommendation: string;
}

/** GET /carbon/now — actual current carbon intensity, no ML, ~2s response */
export function getLivePredictionNow(): Promise<LiveCarbonResponse> {
  return apiRequest<LiveCarbonResponse>({
    url: "/carbon/now",
    method: "GET",
  });
}
