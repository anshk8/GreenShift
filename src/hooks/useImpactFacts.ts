import { useQuery } from "@tanstack/react-query";

import {
  getImpactFacts,
  type ImpactFactsRequest,
  type ImpactFactsResponse,
} from "@/api/endpoints/impact";

interface UseImpactFactsResult {
  data: ImpactFactsResponse | null;
  loading: boolean;
  error: string | null;
  refresh: () => void;
}

export function useImpactFacts(payload: ImpactFactsRequest | null): UseImpactFactsResult {
  const query = useQuery<ImpactFactsResponse, Error>({
    queryKey: [
      "impact-facts",
      payload?.total_money_saved ?? 0,
      payload?.total_co2_saved_kg ?? 0,
      payload?.tasks_optimized ?? 0,
    ],
    queryFn: () => {
      if (!payload) throw new Error("Impact payload is missing");
      return getImpactFacts(payload);
    },
    enabled: Boolean(payload),
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
  });

  return {
    data: query.data ?? null,
    loading: query.isLoading || query.isFetching,
    error: query.error?.message ?? null,
    refresh: () => {
      void query.refetch();
    },
  };
}
