import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import GridHealthBanner from "@/components/GridHealthBanner";
import AIInsightBanner from "@/components/AIInsightBanner";
import { useLiveCarbon } from "@/hooks/useLiveCarbon";
import { useCurrentPrice } from "@/hooks/useCurrentPrice";
import { useForecast24h } from "@/hooks/useForecast24h";
import { appliances } from "@/data/Data";
import type { PricePlan } from "@/api/endpoints/price";
import {
  buildScoredWindows,
  classifyWindowsByScore,
  DEFAULT_CARBON_WEIGHT,
  DEFAULT_PRICE_WEIGHT,
  formatHourLabel,
  pickBestWindow,
  TORONTO_TIMEZONE,
} from "@/lib/forecastScoring";
import DashboardCarbonPriceChart, {
  type DashboardChartPoint,
} from "@/data_visualization/DashboardCarbonPriceChart";
import { Link, useSearchParams } from "react-router-dom";
import { useMemo } from "react";

const WINDOW_HOURS = 2;
const FORECAST_WINDOW_HOURS = 3;


export default function Dashboard() {
  const [searchParams] = useSearchParams();
  const planFromUrl = (searchParams.get("plan") ?? "TOU").toUpperCase();
  const selectedPlan: PricePlan = planFromUrl === "ULO" || planFromUrl === "TIERED" ? planFromUrl : "TOU";

  const { data: liveData, loading: liveLoading, error: liveError, lastUpdated, refresh } = useLiveCarbon();
  const { data: priceData, loading: priceLoading, error: priceError, refresh: refreshPrice } = useCurrentPrice(selectedPlan);
  const { data: forecastData, loading: forecastLoading, error: forecastError } = useForecast24h(selectedPlan);

  const hourlyStatusByTimestamp = useMemo(() => {
    const points = forecastData?.points ?? [];
    const windows = buildScoredWindows(points, {
      windowHours: FORECAST_WINDOW_HOURS,
      stepHours: FORECAST_WINDOW_HOURS,
      carbonWeight: DEFAULT_CARBON_WEIGHT,
      priceWeight: DEFAULT_PRICE_WEIGHT,
      timeZone: TORONTO_TIMEZONE,
    });
    const classified = classifyWindowsByScore(windows);

    const map: Record<string, "GOOD" | "MODERATE" | "BAD"> = {};
    points.forEach((p, i) => {
      const windowIndex = Math.floor(i / FORECAST_WINDOW_HOURS);
      map[p.timestamp] = classified[windowIndex]?.status ?? "MODERATE";
    });
    return map;
  }, [forecastData]);

  const bestWindow = useMemo(() => {
    const points = forecastData?.points ?? [];
    const windows = buildScoredWindows(points, {
      windowHours: WINDOW_HOURS,
      stepHours: 1,
      carbonWeight: DEFAULT_CARBON_WEIGHT,
      priceWeight: DEFAULT_PRICE_WEIGHT,
      timeZone: TORONTO_TIMEZONE,
    });
    return pickBestWindow(windows);
  }, [forecastData]);

  //For Verifying the data
  // if (forecastData) {
  //   console.log("[GreenShift] 24h Forecast →", forecastData);
  //   console.table(forecastData.points.map(p => ({
  //     hour: p.timestamp,
  //     carbon_gco2: p.predicted_carbon,
  //     price_cents: p.predicted_price_cents_per_kwh,
  //     period: p.price_period,
  //     temp_c: p.temperature,
  //   })));
  // }

  const chartData: DashboardChartPoint[] = (forecastData?.points ?? []).map((p) => ({
    label: formatHourLabel(p.timestamp, TORONTO_TIMEZONE, false),
    carbon: Math.round(p.predicted_carbon),
    price: p.predicted_price_cents_per_kwh,
    price_period: p.price_period,
    usage_status: hourlyStatusByTimestamp[p.timestamp],
  }));

  const carbon = liveData?.carbon_intensity ?? null;
  const badgeVariant = carbon === null ? "moderate" : carbon < 50 ? "clean" : carbon < 100 ? "moderate" : "dirty";
  const badgeLabel = carbon === null ? "—" : carbon < 50 ? "CLEAN" : carbon < 100 ? "MODERATE" : "HIGH";

  const minutesAgo = lastUpdated
    ? Math.round((Date.now() - lastUpdated.getTime()) / 60000)
    : null;

  const priceBadgeVariant = priceData?.current_period.includes("ON")
    ? "dirty"
    : priceData?.current_period.includes("OFF") || priceData?.current_period.includes("ULTRA")
      ? "clean"
      : "moderate";

  return (
    <div className="space-y-6">
      {/* <GridHealthBanner status="moderate" /> */}

      {/* Stat Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-5">
        <Card className="rounded-2xl shadow-sm border-border">
          <CardContent className="pt-6">
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Right Now</span>
              <span className="flex items-center gap-1">
                <span className={`w-2 h-2 rounded-full ${liveLoading ? "bg-muted" : "bg-moderate animate-live-pulse"}`} />
                <span className="text-[10px] font-bold text-moderate">LIVE</span>
              </span>
            </div>

            {liveLoading && !liveData ? (
              <div className="animate-pulse space-y-2 mt-1">
                <div className="h-10 w-28 bg-muted rounded" />
                <div className="h-4 w-20 bg-muted rounded" />
              </div>
            ) : liveError ? (
              <div className="space-y-1 mt-1">
                <p className="text-sm text-destructive">{liveError}</p>
                <button onClick={refresh} className="text-xs text-primary underline">Retry</button>
              </div>
            ) : (
              <>
                <p className="text-4xl font-bold text-foreground">{carbon == null ? "—" : carbon.toFixed(1)}</p>
                <p className="text-sm text-muted-foreground">gCO₂/kWh</p>
                <Badge variant={badgeVariant} className="mt-2">{badgeLabel}</Badge>
                <p className="text-xs text-muted-foreground mt-2">
                  {minutesAgo !== null ? `Fetched ${minutesAgo}m ago · ` : ""}refreshes every 5 min
                </p>
                <p className="text-xs text-muted-foreground">Ontario Grid Carbon Intensity</p>
                {liveData?.recommendation && (
                  <p className="text-xs mt-2 font-medium">{liveData.recommendation}</p>
                )}
              </>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-2xl shadow-sm border-border">
          <CardContent className="pt-6">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1">Estimated Current Price</p>
            {priceLoading && !priceData ? (
              <div className="animate-pulse space-y-2 mt-1">
                <div className="h-10 w-24 bg-muted rounded" />
                <div className="h-4 w-28 bg-muted rounded" />
              </div>
            ) : priceError ? (
              <div className="space-y-1 mt-1">
                <p className="text-sm text-destructive">{priceError}</p>
                <button onClick={refreshPrice} className="text-xs text-primary underline">Retry</button>
              </div>
            ) : (
              <>
                <p className="text-4xl font-bold text-foreground">{priceData?.current_price_cents_per_kwh.toFixed(1)}¢</p>
                <p className="text-sm text-muted-foreground">/kWh</p>
                <Badge variant={priceBadgeVariant as any} className="mt-2">{priceData?.current_period ?? "-"}</Badge>
                <p className="text-xs text-muted-foreground mt-2">Ontario Energy Board · Time-of-Use</p>
              </>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-2xl shadow-sm border-border">
          <CardContent className="pt-6">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1">Best Window Today</p>
            {forecastLoading && !forecastData ? (
              <div className="animate-pulse space-y-2 mt-1">
                <div className="h-10 w-32 bg-muted rounded" />
                <div className="h-4 w-40 bg-muted rounded" />
              </div>
            ) : forecastError ? (
              <p className="text-sm text-destructive">{forecastError}</p>
            ) : !bestWindow ? (
              <p className="text-sm text-muted-foreground">Not enough forecast data yet.</p>
            ) : (
              <>
                <p className="text-3xl font-bold text-primary">{bestWindow.startLabel} - {bestWindow.endLabel}</p>
                <p className="text-xs text-muted-foreground mt-2">
                  Avg carbon {bestWindow.avgCarbon.toFixed(1)} gCO₂/kWh · Avg price {bestWindow.avgPrice.toFixed(1)}¢/kWh
                </p>
                <p className="text-xs text-muted-foreground">Method: 70% carbon + 30% price (normalized, lower score is better)</p>
              </>
            )}
            <Button variant="greenOutline" size="sm" className="mt-3" asChild>
              <Link to="/schedule">Schedule a task →</Link>
            </Button>
          </CardContent>
        </Card>
      </div>

      <AIInsightBanner
        selectedPlan={selectedPlan}
        forecastPoints={forecastData?.points ?? []}
        currentCarbon={carbon}
        currentPrice={priceData?.current_price_cents_per_kwh ?? null}
        appliances={appliances.map((a) => a.name)}
      />

      <DashboardCarbonPriceChart
        loading={forecastLoading}
        error={forecastError}
        data={chartData}
      />

    </div>
  );
}
