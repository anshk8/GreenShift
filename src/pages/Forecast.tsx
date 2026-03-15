import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useForecast24h } from "@/hooks/useForecast24h";
import {
  buildScoredWindows,
  classifyWindowsByScore,
  DEFAULT_CARBON_WEIGHT,
  DEFAULT_PRICE_WEIGHT,
  formatHourLabel,
  TORONTO_TIMEZONE,
} from "@/lib/forecastScoring";
import ForecastCarbonPriceChart, {
  type ForecastChartPoint,
} from "@/data_visualization/ForecastCarbonPriceChart";
import { useMemo } from "react";

const WINDOW_HOURS = 3;
const WIND_SPEED_UNIT = "km/h";
const HIGH_WIND_THRESHOLD_KMH = 20;
// Temporary simulation switch:
// - keep as `undefined` for normal live "next 24h" behavior
// - set to "YYYY-MM-DD" (Toronto local date) to simulate that day
//const DEBUG_SIMULATION_DATE: string | undefined = "2025-04-21";
const DEBUG_SIMULATION_DATE: string | undefined = undefined;

export default function Forecast() {
  const { data: forecastData, loading: forecastLoading, error: forecastError } = useForecast24h(
    "TOU",
    1,
    DEBUG_SIMULATION_DATE,
  );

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

  const drivingFactors = useMemo(() => {
    const points = forecastData?.points ?? [];
    if (!points.length) return [];

    const avgWind = points.reduce((sum, p) => sum + p.wind_speed, 0) / points.length;
    const avgTemp = points.reduce((sum, p) => sum + p.temperature, 0) / points.length;
    const firstHalfAvgCarbon = points.slice(0, 12).reduce((sum, p) => sum + p.predicted_carbon, 0) / 12;
    const secondHalfAvgCarbon = points.slice(12, 24).reduce((sum, p) => sum + p.predicted_carbon, 0) / 12;

    const pricePeriods = points.map((p) => p.price_period);
    const offPeakHours = pricePeriods.filter((p) => p.includes("OFF") || p.includes("ULTRA")).length;

    const isHighWind = avgWind >= HIGH_WIND_THRESHOLD_KMH;

    return [
      {
        emoji: isHighWind ? "🌬️" : "💨",
        text: isHighWind
          ? `Average wind speed is ${avgWind.toFixed(1)} ${WIND_SPEED_UNIT} (≥ ${HIGH_WIND_THRESHOLD_KMH} ${WIND_SPEED_UNIT}), which often supports cleaner generation.`
          : `Average wind speed is ${avgWind.toFixed(1)} ${WIND_SPEED_UNIT} (< ${HIGH_WIND_THRESHOLD_KMH} ${WIND_SPEED_UNIT}), which may reduce support for clean generation.`,
        positive: isHighWind,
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
        text: `${offPeakHours} of 24 hours are in lower-cost periods (OFF/ULTRA)`,
        positive: offPeakHours >= 12,
      },
      {
        emoji: "🌡️",
        text: `Average temperature outlook: ${avgTemp.toFixed(1)}°C`,
        positive: true,
      },
    ];
  }, [forecastData]);

  const chartData = useMemo<ForecastChartPoint[]>(() => {
    return (forecastData?.points ?? []).map((p) => ({
      label: formatHourLabel(p.timestamp, TORONTO_TIMEZONE, false),
      carbon: p.predicted_carbon,
      price: p.predicted_price_cents_per_kwh,
      price_period: p.price_period,
      timestamp: p.timestamp,
    }));
  }, [forecastData]);

  const usageWindows = useMemo(() => {
    const points = forecastData?.points ?? [];
    const windows = buildScoredWindows(points, {
      windowHours: WINDOW_HOURS,
      stepHours: WINDOW_HOURS,
      carbonWeight: DEFAULT_CARBON_WEIGHT,
      priceWeight: DEFAULT_PRICE_WEIGHT,
      timeZone: TORONTO_TIMEZONE,
    }).map((w) => ({
      ...w,
      carbon: w.avgCarbon,
      price: w.avgPrice,
    }));

    return classifyWindowsByScore(windows);
  }, [forecastData]);

  return (
    <div className="space-y-6">
      <div className="pt-5">
        <h1 className="text-2xl font-bold text-foreground">24-Hour Forecast</h1>
        {DEBUG_SIMULATION_DATE ? (
          <p className="text-xs text-primary mt-1">Simulation mode: showing TOU forecast for {DEBUG_SIMULATION_DATE} (Toronto local date).</p>
        ) : (
          <p className="text-xs text-muted-foreground mt-1">Live mode: showing next 24 hours from current time.</p>
        )}
      </div>

      <ForecastCarbonPriceChart
        loading={forecastLoading}
        error={forecastError}
        data={chartData}
      />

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
