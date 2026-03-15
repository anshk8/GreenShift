import { useQuery } from "@tanstack/react-query";

import {
  getLiveGridInsight,
  type GridInsightRequest,
  type GridInsightResponse,
} from "@/api/endpoints/insight";

interface UseGridInsightResult {
  data: GridInsightResponse | null;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  refresh: () => void;
}

export function useGridInsight(payload: GridInsightRequest | null): UseGridInsightResult {
  const query = useQuery<GridInsightResponse, Error>({
    queryKey: [
      "grid-insight",
      payload?.plan ?? "TOU",
      payload?.current_carbon_gco2_per_kwh ?? -1,
      payload?.current_price_cents_per_kwh ?? -1,
      payload?.forecast_points?.[0]?.timestamp ?? "none",
      payload?.forecast_points?.length ?? 0,
      ...(payload?.appliances ?? []),
    ],
    queryFn: () => {
      if (!payload) throw new Error("Grid insight payload is missing");
      return getLiveGridInsight(payload);
    },
    enabled: Boolean(payload),
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    refetchInterval: 5 * 60 * 1000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
  });

  return {
    data: query.data ?? null,
    loading: query.isLoading,
    refreshing: query.isFetching,
    error: query.error?.message ?? null,
    refresh: () => {
      void query.refetch();
    },
  };
}
