/**
 * hooks/useLiveCarbon.ts
 * Polls GET /carbon/now every 5 minutes and exposes loading / error state.
 */

import { useQuery } from "@tanstack/react-query";
import { getLivePredictionNow, type LiveCarbonResponse } from "../api/endpoints/carbon";

const POLL_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes

interface UseLiveCarbonResult {
  data: LiveCarbonResponse | null;
  loading: boolean;
  error: string | null;
  lastUpdated: Date | null;
  refresh: () => void;
}

export function useLiveCarbon(): UseLiveCarbonResult {
  const query = useQuery<LiveCarbonResponse, Error>({
    queryKey: ["live-carbon-now"],
    queryFn: getLivePredictionNow,
    staleTime: POLL_INTERVAL_MS,
    gcTime: 30 * 60 * 1000,
    refetchInterval: POLL_INTERVAL_MS,
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: true,
    refetchOnMount: false,
  });

  return {
    data: query.data ?? null,
    loading: query.isLoading || query.isFetching,
    error: query.error?.message ?? null,
    lastUpdated: query.dataUpdatedAt ? new Date(query.dataUpdatedAt) : null,
    refresh: () => {
      void query.refetch();
    },
  };
}
