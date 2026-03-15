import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  Cell,
} from "recharts";

export type DashboardUsageStatus = "GOOD" | "MODERATE" | "BAD";

export interface DashboardChartPoint {
  label: string;
  carbon: number;
  price: number;
  price_period?: string;
  usage_status?: DashboardUsageStatus;
}

interface DashboardCarbonPriceChartProps {
  loading: boolean;
  error: string | null;
  data: DashboardChartPoint[];
}

const carbonColor = (val: number) => (val < 50 ? "#22c55e" : val < 100 ? "#eab308" : "#ef4444");

const DashboardBarTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload) return null;
  const point = payload[0]?.payload as DashboardChartPoint | undefined;
  const carbon = payload.find((p: any) => p.dataKey === "carbon")?.value;
  const price = payload.find((p: any) => p.dataKey === "price")?.value;
  const usageStatus = point?.usage_status;
  const status =
    usageStatus === "GOOD"
      ? "✅ Good time"
      : usageStatus === "BAD"
        ? "❌ Bad time"
        : "⚠️ Moderate time";

  return (
    <div className="bg-card border border-border rounded-xl p-3 shadow-lg text-sm">
      <p className="font-semibold">{label}</p>
      <p>Carbon: {carbon} gCO₂/kWh</p>
      <p>
        Price: {price}¢/kWh
        {point?.price_period ? ` · ${point.price_period}` : ""}
      </p>
      <p className="mt-1 font-medium">{status}</p>
    </div>
  );
};

export default function DashboardCarbonPriceChart({
  loading,
  error,
  data,
}: DashboardCarbonPriceChartProps) {
  return (
    <Card className="rounded-2xl shadow-sm border-border">
      <CardHeader>
        <CardTitle className="text-lg font-bold">Next 24 Hours - Carbon & Price Forecast</CardTitle>
        <p className="text-sm text-muted-foreground">
          ML-predicted carbon intensity and estimated price · Hover any hour for details
        </p>
      </CardHeader>
      <CardContent>
        {loading && data.length === 0 ? (
          <div className="animate-pulse h-[350px] bg-muted rounded-xl" />
        ) : error ? (
          <div className="text-sm text-destructive py-4">{error}</div>
        ) : (
          <ResponsiveContainer width="100%" height={350}>
            <BarChart data={data} barGap={2}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(141,79%,85%)" />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} />
              <YAxis yAxisId="carbon" tick={{ fontSize: 11 }} />
              <YAxis yAxisId="price" orientation="right" tick={{ fontSize: 11 }} />
              <Tooltip content={<DashboardBarTooltip />} />
              <Legend />
              <Bar
                yAxisId="carbon"
                dataKey="carbon"
                name="Carbon Intensity (gCO₂/kWh)"
                radius={[4, 4, 0, 0]}
              >
                {data.map((entry, i) => (
                  <Cell key={i} fill={carbonColor(entry.carbon)} />
                ))}
              </Bar>
              <Bar
                yAxisId="price"
                dataKey="price"
                name="Electricity Price (¢/kWh)"
                fill="#93c5fd"
                radius={[4, 4, 0, 0]}
                barSize={8}
              />
            </BarChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  );
}
