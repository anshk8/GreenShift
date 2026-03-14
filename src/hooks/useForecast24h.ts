import { useQuery } from "@tanstack/react-query";

import { getForecast24h, type Forecast24hResponse, type PricePlan } from "@/api/endpoints/forecast";

const POLL_INTERVAL_MS = 15 * 60 * 1000; // 15 minutes — forecast changes slowly

interface UseForecast24hResult {
  data: Forecast24hResponse | null;
  loading: boolean;
  error: string | null;
  refresh: () => void;
}

export function useForecast24h(
  plan: PricePlan = "TOU",
  tierLevel = 1,
  startLocalDate?: string,
): UseForecast24hResult {
  const query = useQuery<Forecast24hResponse, Error>({
    queryKey: ["forecast-24h", plan, tierLevel, startLocalDate ?? "live"],
    queryFn: () => getForecast24h(plan, tierLevel, startLocalDate),
    staleTime: POLL_INTERVAL_MS,
    gcTime: 2 * 60 * 60 * 1000,
    refetchInterval: POLL_INTERVAL_MS,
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
