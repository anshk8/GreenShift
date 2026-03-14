import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useForecast24h } from "@/hooks/useForecast24h";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from "recharts";
import { useMemo } from "react";

const CARBON_WEIGHT = 0.7;
const PRICE_WEIGHT = 0.3;
const WINDOW_HOURS = 3;
const TORONTO_TZ = "America/Toronto";


// Temporary simulation switch:
// - keep as `undefined` for normal live "next 24h" behavior
// - set to "YYYY-MM-DD" (Toronto local date) to simulate that day
//const DEBUG_SIMULATION_DATE: string | undefined = "2025-04-21";
const DEBUG_SIMULATION_DATE: string | undefined = undefined;

type UsageStatus = "GOOD" | "MODERATE" | "BAD";

type WindowSummary = {
  time: string;
  carbon: number;
  price: number;
  score: number;
  status: UsageStatus;
  variant: "clean" | "moderate" | "dirty";
};

const normalize = (value: number, min: number, max: number): number => {
  if (max === min) return 0.5;
  return (value - min) / (max - min);
};

const toTorontoHour = (isoUtc: string): string => new Date(isoUtc).toLocaleTimeString("en-US", {
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
  timeZone: TORONTO_TZ,
});

const ForecastTooltip = ({ active, payload }: any) => {
  if (!active || !payload?.length) return null;
  const d = payload[0]?.payload;
  return (
    <div className="bg-card border border-border rounded-xl p-3 shadow-lg text-sm">
      <p className="font-semibold">{d.label}</p>
      <p>Predicted carbon: {d.carbon?.toFixed(1)} gCO₂/kWh</p>
      <p>Estimated price: {d.price?.toFixed(1)}¢/kWh</p>
      <p>{d.price_period}</p>
    </div>
  );
};

export default function Forecast() {
  const { data: forecastData, loading: forecastLoading, error: forecastError } = useForecast24h(
    "TOU",
    1,
    DEBUG_SIMULATION_DATE,
  );

   //For Verifying the data
  if (forecastData) {
    console.log("[GreenShift] 24h Forecast →", forecastData);
    console.table(forecastData.points.map(p => ({
      hour: p.timestamp,
      carbon_gco2: p.predicted_carbon,
      price_cents: p.predicted_price_cents_per_kwh,
      period: p.price_period,
      temp_c: p.temperature,
    })));
  }

  const drivingFactors = useMemo(() => {
    const points = forecastData?.points ?? [];
    if (!points.length) return [];

    const avgWind = points.reduce((sum, p) => sum + p.wind_speed, 0) / points.length;
    const avgTemp = points.reduce((sum, p) => sum + p.temperature, 0) / points.length;
    const firstHalfAvgCarbon = points.slice(0, 12).reduce((sum, p) => sum + p.predicted_carbon, 0) / 12;
    const secondHalfAvgCarbon = points.slice(12, 24).reduce((sum, p) => sum + p.predicted_carbon, 0) / 12;

    const pricePeriods = points.map((p) => p.price_period);
    const offPeakHours = pricePeriods.filter((p) => p.includes("OFF") || p.includes("ULTRA")).length;

    return [
      {
        emoji: avgWind >= 20 ? "🌬️" : "💨",
        text: avgWind >= 20 ? "Higher wind speeds support cleaner generation" : "Lighter winds may reduce clean generation support",
        positive: avgWind >= 20,
      },
      {
        emoji: secondHalfAvgCarbon <= firstHalfAvgCarbon ? "📉" : "📈",
        text: secondHalfAvgCarbon <= firstHalfAvgCarbon
          ? "Carbon intensity is forecast to improve later today"
          : "Carbon intensity is forecast to rise later today",
        positive: secondHalfAvgCarbon <= firstHalfAvgCarbon,
      },
      {
        emoji: offPeakHours >= 12 ? "💸" : "💡",
        text: `${offPeakHours} of 24 hours are in lower-cost periods (OFF/ULTRA)` ,
        positive: offPeakHours >= 12,
      },
      {
        emoji: "🌡️",
        text: `Average temperature outlook: ${avgTemp.toFixed(1)}°C`,
        positive: true,
      },
    ];
  }, [forecastData]);

  const chartData = useMemo(() => {
    return (forecastData?.points ?? []).map((p) => ({
      label: new Date(p.timestamp).toLocaleTimeString("en-US", {
        hour: "numeric",
        hour12: true,
        timeZone: TORONTO_TZ,
      }),
      carbon: p.predicted_carbon,
      price: p.predicted_price_cents_per_kwh,
      price_period: p.price_period,
      timestamp: p.timestamp,
    }));
  }, [forecastData]);

  const usageWindows = useMemo<WindowSummary[]>(() => {
    const points = forecastData?.points ?? [];
    if (points.length < WINDOW_HOURS) return [];

    const minCarbon = Math.min(...points.map((p) => p.predicted_carbon));
    const maxCarbon = Math.max(...points.map((p) => p.predicted_carbon));
    const minPrice = Math.min(...points.map((p) => p.predicted_price_cents_per_kwh));
    const maxPrice = Math.max(...points.map((p) => p.predicted_price_cents_per_kwh));

    const windowsRaw: Array<{ time: string; carbon: number; price: number; score: number }> = [];

    // Non-overlapping 3-hour windows across the 24-hour forecast.
    for (let i = 0; i <= points.length - WINDOW_HOURS; i += WINDOW_HOURS) {
      const block = points.slice(i, i + WINDOW_HOURS);
      const avgCarbon = block.reduce((sum, p) => sum + p.predicted_carbon, 0) / block.length;
      const avgPrice = block.reduce((sum, p) => sum + p.predicted_price_cents_per_kwh, 0) / block.length;

      const avgScore = block.reduce((sum, p) => {
        const carbonNorm = normalize(p.predicted_carbon, minCarbon, maxCarbon);
        const priceNorm = normalize(p.predicted_price_cents_per_kwh, minPrice, maxPrice);
        return sum + (CARBON_WEIGHT * carbonNorm + PRICE_WEIGHT * priceNorm);
      }, 0) / block.length;

      const startLabel = toTorontoHour(block[0].timestamp);
      const endDate = new Date(block[block.length - 1].timestamp);
      const endMs = endDate.getTime() + 60 * 60 * 1000;
      const endLabel = new Date(endMs).toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
        timeZone: TORONTO_TZ,
      });

      windowsRaw.push({
        time: `${startLabel} - ${endLabel}`,
        carbon: avgCarbon,
        price: avgPrice,
        score: avgScore,
      });
    }

    const minScore = Math.min(...windowsRaw.map((w) => w.score));
    const maxScore = Math.max(...windowsRaw.map((w) => w.score));

    return windowsRaw.map((w) => {
      const scoreNorm = normalize(w.score, minScore, maxScore);
      if (scoreNorm <= 0.33) {
        return { ...w, status: "GOOD", variant: "clean" };
      }
      if (scoreNorm <= 0.66) {
        return { ...w, status: "MODERATE", variant: "moderate" };
      }
      return { ...w, status: "BAD", variant: "dirty" };
    });
  }, [forecastData]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">24-Hour Forecast</h1>
        <p className="text-sm text-muted-foreground">Machine learning predictions for Ontario's grid with estimated electricity prices.</p>
        {DEBUG_SIMULATION_DATE ? (
          <p className="text-xs text-primary mt-1">Simulation mode: showing TOU forecast for {DEBUG_SIMULATION_DATE} (Toronto local date).</p>
        ) : (
          <p className="text-xs text-muted-foreground mt-1">Live mode: showing next 24 hours from current time.</p>
        )}
      </div>

      <Card className="rounded-2xl shadow-sm border-border">
        <CardContent className="pt-6">
          {forecastLoading && !forecastData ? (
            <div className="animate-pulse h-[380px] bg-muted rounded-xl" />
          ) : forecastError ? (
            <p className="text-sm text-destructive py-4">{forecastError}</p>
          ) : (
            <ResponsiveContainer width="100%" height={380}>
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(141,79%,85%)" />
                <XAxis dataKey="label" tick={{ fontSize: 10 }} interval={2} />
                <YAxis yAxisId="carbon" tick={{ fontSize: 11 }} />
                <YAxis yAxisId="price" orientation="right" tick={{ fontSize: 11 }} />
                <Tooltip content={<ForecastTooltip />} />
                <Legend />
                <Line yAxisId="carbon" type="monotone" dataKey="carbon" stroke="#16a34a" strokeWidth={2} name="Carbon (gCO₂/kWh)" dot={false} />
                <Line yAxisId="price" type="monotone" dataKey="price" stroke="#3b82f6" strokeWidth={2} name="Price (¢/kWh)" dot={false} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {/* 3-Hour Usage Windows */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {usageWindows.map((w, i) => (
          <Card key={i} className="rounded-2xl shadow-sm border-border">
            <CardContent className="pt-6">
              <p className="text-lg font-bold text-foreground">{w.time}</p>
              <div className="flex gap-2 mt-2">
                <Badge variant={w.variant}>{w.carbon.toFixed(1)} gCO₂/kWh</Badge>
                <Badge variant={w.variant}>{w.price.toFixed(1)}¢/kWh</Badge>
              </div>
              <p className="text-xs text-muted-foreground mt-2">{w.status} time for use</p>
              <p className="text-xs text-muted-foreground">Weighted score: {(w.score * 100).toFixed(1)} / 100</p>
            </CardContent>
          </Card>
        ))}
        {!forecastLoading && !forecastError && usageWindows.length === 0 && (
          <Card className="rounded-2xl shadow-sm border-border md:col-span-2 lg:col-span-4">
            <CardContent className="pt-6">
              <p className="text-sm text-muted-foreground">No 3-hour windows available yet.</p>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Driving Factors */}
      <Card className="rounded-2xl shadow-sm border-border">
        <CardHeader>
          <CardTitle className="text-base font-bold">What's Driving the Next 24-Hour Forecast</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-3">
            {drivingFactors.map((f, i) => (
              <span key={i} className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium ${f.positive ? "bg-clean/10 text-clean" : "bg-dirty/10 text-dirty"}`}>
                {f.emoji} {f.text}
              </span>
            ))}
          </div>
          <p className="text-xs text-muted-foreground mt-4">Signals are generated from the current 24-hour ML forecast and OEB plan periods.</p>
        </CardContent>
      </Card>

    
    </div>
  );
}
