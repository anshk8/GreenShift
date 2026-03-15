import { useMemo } from "react";

import type { PricePlan } from "@/api/endpoints/price";
import type { ForecastPoint } from "@/api/endpoints/forecast";
import type { GridInsightRequest } from "@/api/endpoints/insight";
import { useGridInsight } from "@/hooks/useGridInsight";
import { Button } from "@/components/ui/button";

interface AIRoastBannerProps {
  selectedPlan: PricePlan;
  forecastPoints: ForecastPoint[];
  currentCarbon: number | null;
  currentPrice: number | null;
  appliances?: string[];
}

export default function AIRoastBanner({
  selectedPlan,
  forecastPoints,
  currentCarbon,
  currentPrice,
  appliances = [],
}: AIRoastBannerProps) {
  const payload = useMemo<GridInsightRequest | null>(() => {
    if (forecastPoints.length === 0) return null;

    return {
      plan: selectedPlan,
      current_carbon_gco2_per_kwh: currentCarbon,
      current_price_cents_per_kwh: currentPrice,
      forecast_points: forecastPoints.slice(0, 24).map((p) => ({
        timestamp: p.timestamp,
        carbon_gco2_per_kwh: p.predicted_carbon,
        price_cents_per_kwh: p.predicted_price_cents_per_kwh,
        price_period: p.price_period,
      })),
      appliances,
    };
  }, [appliances, currentCarbon, currentPrice, forecastPoints, selectedPlan]);

  const { data, loading, error, refresh } = useGridInsight(payload);

  return (
    <div className="bg-card rounded-2xl border-l-4 border-l-clean border border-border p-5 shadow-sm">
      <div className="flex items-start gap-3">
        <span className="text-2xl">🤖</span>
        <div>
          <p className="text-xs font-medium text-muted-foreground mb-1">
            Live Grid Insight
            {loading && data && (
              <span className="ml-2 text-[10px] text-muted-foreground">(Updating…)</span>
            )}
          </p>
          {loading && !data ? (
            <div className="space-y-2">
              <div className="h-4 w-64 bg-muted rounded animate-pulse" />
              <div className="h-4 w-72 bg-muted rounded animate-pulse" />
            </div>
          ) : error && !data ? (
            <div className="space-y-2">
              <p className="text-sm text-destructive">{error}</p>
              <Button variant="greenOutline" size="sm" onClick={refresh}>
                Retry Insight
              </Button>
            </div>
          ) : data ? (
            <div className="space-y-1">
              <p className="text-sm font-semibold text-foreground">{data.headline}</p>
              <p className="text-sm text-foreground/90">{data.grid_explanation}</p>
              <p className="text-sm text-foreground/90">{data.window_insight}</p>
              <p className="text-sm font-medium text-primary">{data.action}</p>
              <p className="text-[11px] text-muted-foreground mt-1">
                Multi-agent by {data.agents.join(" -> ")} ({data.model})
              </p>
            </div>
          ) : (
            <p className="text-sm italic text-foreground/80">No live insight available yet.</p>
          )}
        </div>
      </div>
    </div>
  );
}
