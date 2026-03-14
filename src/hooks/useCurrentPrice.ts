import { useQuery } from "@tanstack/react-query";

import { getCurrentPrice, type CurrentPriceResponse, type PricePlan } from "@/api/endpoints/price";

const POLL_INTERVAL_MS = 60 * 1000; // 1 minute

interface UseCurrentPriceResult {
  data: CurrentPriceResponse | null;
  loading: boolean;
  error: string | null;
  refresh: () => void;
}

export function useCurrentPrice(plan: PricePlan = "TOU", tierLevel = 1): UseCurrentPriceResult {
  const query = useQuery<CurrentPriceResponse, Error>({
    queryKey: ["current-price", plan, tierLevel],
    queryFn: () => getCurrentPrice(plan, tierLevel),
    staleTime: 30 * 1000,
    gcTime: 15 * 60 * 1000,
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
