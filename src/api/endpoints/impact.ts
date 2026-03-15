import apiRequest from "../client";

export interface ImpactFactsRequest {
  total_money_saved: number;
  total_co2_saved_kg: number;
  tasks_optimized: number;
}

export interface ImpactFactsResponse {
  facts: string[];
  model: string;
}

export function getImpactFacts(payload: ImpactFactsRequest): Promise<ImpactFactsResponse> {
  return apiRequest<ImpactFactsResponse>({
    url: "/impact/facts",
    method: "POST",
    data: payload,
  });
}
