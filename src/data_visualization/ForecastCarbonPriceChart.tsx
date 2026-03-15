import { Card, CardContent } from "@/components/ui/card";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";

export interface ForecastChartPoint {
  label: string;
  carbon: number;
  price: number;
  price_period: string;
  timestamp: string;
}

interface ForecastCarbonPriceChartProps {
  loading: boolean;
  error: string | null;
  data: ForecastChartPoint[];
}

const ForecastTooltip = ({ active, payload }: any) => {
  if (!active || !payload?.length) return null;
  const d = payload[0]?.payload as ForecastChartPoint;
  return (
    <div className="bg-card border border-border rounded-xl p-3 shadow-lg text-sm">
      <p className="font-semibold">{d.label}</p>
      <p>Predicted carbon: {d.carbon?.toFixed(1)} gCO₂/kWh</p>
      <p>Estimated price: {d.price?.toFixed(1)} ¢/kWh</p>
      <p>{d.price_period}</p>
    </div>
  );
};

export default function ForecastCarbonPriceChart({
  loading,
  error,
  data,
}: ForecastCarbonPriceChartProps) {
  return (
    <Card className="rounded-2xl shadow-sm border-border">
      <CardContent className="pt-6">
        {loading && data.length === 0 ? (
          <div className="animate-pulse h-[380px] bg-muted rounded-xl" />
        ) : error ? (
          <p className="text-sm text-destructive py-4">{error}</p>
        ) : (
          <ResponsiveContainer width="100%" height={380}>
            <LineChart data={data}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(141,79%,85%)" />
              <XAxis dataKey="label" tick={{ fontSize: 10 }} interval={2} />
              <YAxis yAxisId="carbon" tick={{ fontSize: 11 }} />
              <YAxis yAxisId="price" orientation="right" tick={{ fontSize: 11 }} />
              <Tooltip content={<ForecastTooltip />} />
              <Legend />
              <Line
                yAxisId="carbon"
                type="monotone"
                dataKey="carbon"
                stroke="#16a34a"
                strokeWidth={2}
                name="Carbon (gCO₂/kWh)"
                dot={false}
              />
              <Line
                yAxisId="price"
                type="monotone"
                dataKey="price"
                stroke="#3b82f6"
                strokeWidth={2}
                name="Price (¢/kWh)"
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  );
}
