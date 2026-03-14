import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { forecast48h } from "@/data/mockData";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine,
} from "recharts";
import { Link } from "react-router-dom";

const bestWindows = [
  { time: "2:00 AM – 6:00 AM", carbon: 28, price: 9.8, bestFor: "EV Charging, Heavy Laundry" },
  { time: "1:00 PM – 3:00 PM", carbon: 34, price: 10.1, bestFor: "Dishwasher, Pool Pump" },
  { time: "10:00 PM – 12:00 AM", carbon: 31, price: 7.4, bestFor: "Water Heater, PC Workload" },
];

const factors = [
  { emoji: "🌬️", text: "Strong winds forecast (+)", positive: true },
  { emoji: "☀️", text: "Sunny afternoon (+)", positive: true },
  { emoji: "🌡️", text: "Low temperature demand (+)", positive: true },
  { emoji: "📅", text: "Weekend — lower industrial demand (+)", positive: true },
];

const ForecastTooltip = ({ active, payload }: any) => {
  if (!active || !payload?.length) return null;
  const d = payload[0]?.payload;
  const val = d.actual ?? d.predicted;
  const isP = d.predicted !== undefined;
  return (
    <div className="bg-card border border-border rounded-xl p-3 shadow-lg text-sm">
      <p className="font-semibold">{d.label}</p>
      <p>{isP ? "Predicted" : "Actual"}: {val?.toFixed(1)} gCO₂/kWh</p>
      {isP && d.upper && <p>Range: {d.lower?.toFixed(0)}–{d.upper?.toFixed(0)}</p>}
    </div>
  );
};

export default function Forecast() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">48-Hour Carbon Forecast</h1>
        <p className="text-sm text-muted-foreground">Machine learning predictions for Ontario's grid. Plan ahead, use power smarter.</p>
      </div>

      <Card className="rounded-2xl shadow-sm border-border">
        <CardContent className="pt-6">
          <ResponsiveContainer width="100%" height={380}>
            <AreaChart data={forecast48h}>
              <defs>
                <linearGradient id="confBand" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#bbf7d0" stopOpacity={0.5} />
                  <stop offset="95%" stopColor="#bbf7d0" stopOpacity={0.05} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(141,79%,85%)" />
              <XAxis dataKey="label" tick={{ fontSize: 10 }} interval={5} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip content={<ForecastTooltip />} />
              <Area type="monotone" dataKey="upper" stroke="none" fill="url(#confBand)" />
              <Area type="monotone" dataKey="lower" stroke="none" fill="hsl(0,0%,100%)" />
              <Area type="monotone" dataKey="actual" stroke="#16a34a" fill="none" strokeWidth={2} name="Actual" dot={false} />
              <Area type="monotone" dataKey="predicted" stroke="#16a34a" fill="none" strokeWidth={2} strokeDasharray="6 4" name="Predicted" dot={false} />
              <ReferenceLine x={forecast48h[23]?.label} stroke="#666" strokeDasharray="6 4" label={{ value: "NOW", position: "top", fontSize: 11 }} />
            </AreaChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Tomorrow's Best Windows */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {bestWindows.map((w, i) => (
          <Card key={i} className="rounded-2xl shadow-sm border-border">
            <CardContent className="pt-6">
              <p className="text-lg font-bold text-foreground">{w.time}</p>
              <div className="flex gap-2 mt-2">
                <Badge variant="clean">{w.carbon} gCO₂/kWh 🌿</Badge>
                <Badge variant="clean">{w.price}¢/kWh 💰</Badge>
              </div>
              <p className="text-xs text-muted-foreground mt-2">Best for: {w.bestFor}</p>
              <Button variant="greenOutline" size="sm" className="mt-3" asChild>
                <Link to="/schedule">Add to Schedule →</Link>
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Driving Factors */}
      <Card className="rounded-2xl shadow-sm border-border">
        <CardHeader>
          <CardTitle className="text-base font-bold">What's Driving Tomorrow's Forecast</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-3">
            {factors.map((f, i) => (
              <span key={i} className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium ${f.positive ? "bg-clean/10 text-clean" : "bg-dirty/10 text-dirty"}`}>
                {f.emoji} {f.text}
              </span>
            ))}
          </div>
          <p className="text-xs text-muted-foreground mt-4">Powered by XGBoost trained on 8,760 hours of Ontario IESO data + weather forecasts</p>
        </CardContent>
      </Card>

      {/* Model Accuracy */}
      <Card className="rounded-2xl shadow-sm border-border max-w-sm ml-auto">
        <CardContent className="pt-6 space-y-3">
          <p className="text-base font-bold text-foreground">Model Performance</p>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between"><span className="text-muted-foreground">R² Score</span><span className="font-semibold">0.81</span></div>
            <p className="text-xs text-muted-foreground">Explains 81% of grid variation</p>
            <div className="flex justify-between"><span className="text-muted-foreground">MAE</span><span className="font-semibold">14.2 gCO₂/kWh</span></div>
            <p className="text-xs text-muted-foreground">Average prediction error</p>
            <div className="flex justify-between"><span className="text-muted-foreground">Training data</span><span className="font-semibold">8,760 hours · 2024</span></div>
          </div>
          <Badge variant="clean">Production ML Model ✅</Badge>
        </CardContent>
      </Card>
    </div>
  );
}
