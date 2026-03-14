/**
 * hooks/useLiveCarbon.ts
 * Polls GET /predict/now every 5 minutes and exposes loading / error state.
 */

import { useState, useEffect, useCallback } from "react";
import { getLiveCarbonNow, type LiveCarbonResponse } from "../api/endpoints/carbon";

const POLL_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes

interface UseLiveCarbonResult {
  data: LiveCarbonResponse | null;
  loading: boolean;
  error: string | null;
  lastUpdated: Date | null;
  refresh: () => void;
}

export function useLiveCarbon(): UseLiveCarbonResult {
  const [data, setData] = useState<LiveCarbonResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const fetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await getLiveCarbonNow();
      setData(result);
      setLastUpdated(new Date());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch carbon data");
    } finally {
      setLoading(false);
    }
  }, []);

  // Initial fetch + polling
  useEffect(() => {
    fetch();
    const interval = setInterval(fetch, POLL_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [fetch]);

  return { data, loading, error, lastUpdated, refresh: fetch };
}
