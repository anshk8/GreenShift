import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import GridHealthBanner from "@/components/GridHealthBanner";
import AIRoastBanner from "@/components/AIRoastBanner";
import { useLiveCarbon } from "@/hooks/useLiveCarbon";
import { useCurrentPrice } from "@/hooks/useCurrentPrice";
import { useForecast24h } from "@/hooks/useForecast24h";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  Cell,
} from "recharts";
import { Link } from "react-router-dom";

const carbonColor = (val: number) => val < 50 ? "#22c55e" : val < 100 ? "#eab308" : "#ef4444";

const bestWindowStart = 14;
const bestWindowEnd = 16;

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
  const { data: liveData, loading: liveLoading, error: liveError, lastUpdated, refresh } = useLiveCarbon();
  const { data: priceData, loading: priceLoading, error: priceError, refresh: refreshPrice } = useCurrentPrice("TOU");
  const { data: forecastData, loading: forecastLoading, error: forecastError } = useForecast24h("TOU");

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
    label: new Date(p.timestamp).toLocaleTimeString("en-US", { hour: "numeric", hour12: true, timeZone: "America/Toronto" }),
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
            <p className="text-3xl font-bold text-primary">2:00 – 4:00 PM</p>
            <Badge variant="clean" className="mt-2">SAVE UP TO $0.48</Badge>
            <p className="text-xs text-muted-foreground mt-2">Lowest carbon + cost window remaining today</p>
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
