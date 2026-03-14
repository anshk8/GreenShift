import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import GridHealthBanner from "@/components/GridHealthBanner";
import AIRoastBanner from "@/components/AIRoastBanner";
import { useLiveCarbon } from "@/hooks/useLiveCarbon";
import { useCurrentPrice } from "@/hooks/useCurrentPrice";
import { useForecast24h } from "@/hooks/useForecast24h";
import type { PricePlan } from "@/api/endpoints/price";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  Cell,
} from "recharts";
import { Link, useSearchParams } from "react-router-dom";
import { useMemo } from "react";

const carbonColor = (val: number) => val < 50 ? "#22c55e" : val < 100 ? "#eab308" : "#ef4444";

const CARBON_WEIGHT = 0.7;
const PRICE_WEIGHT = 0.3;
const WINDOW_HOURS = 2;
const TORONTO_TIMEZONE = "America/Toronto";

const normalize = (value: number, min: number, max: number): number => {
  if (max === min) return 0.5;
  return (value - min) / (max - min);
};

const toTorontoHour = (isoUtc: string): string => {
  return new Date(isoUtc).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: TORONTO_TIMEZONE,
  });
};

const CustomBarTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload) return null;
  const carbon = payload.find((p: any) => p.dataKey === "carbon")?.value;
  const price = payload.find((p: any) => p.dataKey === "price")?.value;
  const status = carbon < 50 ? "✅ Great time" : carbon < 100 ? "⚠️ Moderate" : "❌ Avoid";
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

  const bestWindow = useMemo(() => {
    const points = forecastData?.points ?? [];
    if (points.length < WINDOW_HOURS) return null;

    const carbonValues = points.map((p) => p.predicted_carbon);
    const priceValues = points.map((p) => p.predicted_price_cents_per_kwh);

    const minCarbon = Math.min(...carbonValues);
    const maxCarbon = Math.max(...carbonValues);
    const minPrice = Math.min(...priceValues);
    const maxPrice = Math.max(...priceValues);

    let best: {
      startLabel: string;
      endLabel: string;
      avgCarbon: number;
      avgPrice: number;
      score: number;
    } | null = null;

    for (let i = 0; i <= points.length - WINDOW_HOURS; i += 1) {
      const block = points.slice(i, i + WINDOW_HOURS);

      const avgCarbon = block.reduce((sum, p) => sum + p.predicted_carbon, 0) / WINDOW_HOURS;
      const avgPrice = block.reduce((sum, p) => sum + p.predicted_price_cents_per_kwh, 0) / WINDOW_HOURS;

      const avgScore = block.reduce((sum, p) => {
        const carbonNorm = normalize(p.predicted_carbon, minCarbon, maxCarbon);
        const priceNorm = normalize(p.predicted_price_cents_per_kwh, minPrice, maxPrice);
        return sum + (CARBON_WEIGHT * carbonNorm + PRICE_WEIGHT * priceNorm);
      }, 0) / WINDOW_HOURS;

      const startUtc = block[0].timestamp;
      const endUtcDate = new Date(block[WINDOW_HOURS - 1].timestamp);
      endUtcDate.setHours(endUtcDate.getHours() + 1);

      const candidate = {
        startLabel: toTorontoHour(startUtc),
        endLabel: endUtcDate.toLocaleTimeString("en-US", {
          hour: "numeric",
          minute: "2-digit",
          hour12: true,
          timeZone: TORONTO_TIMEZONE,
        }),
        avgCarbon,
        avgPrice,
        score: avgScore,
      };

      if (!best || candidate.score < best.score) {
        best = candidate;
      }
    }

    return best;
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
    label: new Date(p.timestamp).toLocaleTimeString("en-US", { hour: "numeric", hour12: true, timeZone: TORONTO_TIMEZONE }),
    carbon: Math.round(p.predicted_carbon),
    price: p.predicted_price_cents_per_kwh,
    price_period: p.price_period,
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
                  {minutesAgo !== null ? `Updated ${minutesAgo}m ago · ` : ""}refreshes every 5 min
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

      <AIRoastBanner />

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
