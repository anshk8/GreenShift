import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import GridHealthBanner from "@/components/GridHealthBanner";
import AIRoastBanner from "@/components/AIRoastBanner";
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
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  Cell,
} from "recharts";
import { Link, useSearchParams } from "react-router-dom";
import { useMemo } from "react";

const carbonColor = (val: number) => val < 50 ? "#22c55e" : val < 100 ? "#eab308" : "#ef4444";

const WINDOW_HOURS = 2;
const FORECAST_WINDOW_HOURS = 3;

const CustomBarTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload) return null;
  const point = payload[0]?.payload;
  const carbon = payload.find((p: any) => p.dataKey === "carbon")?.value;
  const price = payload.find((p: any) => p.dataKey === "price")?.value;
  const usageStatus = point?.usage_status as "GOOD" | "MODERATE" | "BAD" | undefined;
  const status = usageStatus === "GOOD"
    ? "✅ Good time"
    : usageStatus === "BAD"
      ? "❌ Bad time"
      : "⚠️ Moderate time";
  return (
    <div className="bg-card border border-border rounded-xl p-3 shadow-lg text-sm">
      <p className="font-semibold">{label}</p>
      <p>Carbon: {carbon} gCO₂/kWh</p>
      <p>Price: {price}¢/kWh{payload[0]?.payload?.price_period ? ` · ${payload[0].payload.price_period}` : ""}</p>
      <p className="mt-1 font-medium">{status}</p>
    </div>
  );
};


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

  const chartData = (forecastData?.points ?? []).map(p => ({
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

      <AIRoastBanner
        selectedPlan={selectedPlan}
        forecastPoints={forecastData?.points ?? []}
        currentCarbon={carbon}
        currentPrice={priceData?.current_price_cents_per_kwh ?? null}
        appliances={appliances.map((a) => a.name)}
      />

      {/* 24-Hour Timeline */}
      <Card className="rounded-2xl shadow-sm border-border">
        <CardHeader>
          <CardTitle className="text-lg font-bold">Next 24 Hours — Carbon & Price Forecast</CardTitle>
          <p className="text-sm text-muted-foreground">ML-predicted carbon intensity and estimated price · Hover any hour for details</p>
        </CardHeader>
        <CardContent>
          {forecastLoading && !forecastData ? (
            <div className="animate-pulse h-[350px] bg-muted rounded-xl" />
          ) : forecastError ? (
            <div className="text-sm text-destructive py-4">{forecastError}</div>
          ) : (
            <ResponsiveContainer width="100%" height={350}>
              <BarChart data={chartData} barGap={2}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(141,79%,85%)" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis yAxisId="carbon" tick={{ fontSize: 11 }} />
                <YAxis yAxisId="price" orientation="right" tick={{ fontSize: 11 }} />
                <Tooltip content={<CustomBarTooltip />} />
                <Legend />
                <Bar yAxisId="carbon" dataKey="carbon" name="Carbon Intensity (gCO₂/kWh)" radius={[4, 4, 0, 0]}>
                  {chartData.map((entry, i) => (
                    <Cell key={i} fill={carbonColor(entry.carbon)} />
                  ))}
                </Bar>
                <Bar yAxisId="price" dataKey="price" name="Electricity Price (¢/kWh)" fill="#93c5fd" radius={[4, 4, 0, 0]} barSize={8} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

    </div>
  );
}
