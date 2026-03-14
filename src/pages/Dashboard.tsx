import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import GridHealthBanner from "@/components/GridHealthBanner";
import AIRoastBanner from "@/components/AIRoastBanner";
import { hourlyData, fuelMix, weeklyCarbon } from "@/data/mockData";
import { useLiveCarbon } from "@/hooks/useLiveCarbon";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  PieChart, Pie, Cell, AreaChart, Area, ReferenceLine,
} from "recharts";
import { Link } from "react-router-dom";

const carbonColor = (val: number) => val < 50 ? "#22c55e" : val < 100 ? "#eab308" : "#ef4444";

const currentHour = new Date().getHours();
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
      <p>Price: {price}¢/kWh</p>
      <p className="mt-1 font-medium">{status}</p>
    </div>
  );
};

const weekAvg = Math.round(weeklyCarbon.reduce((s, d) => s + d.carbon, 0) / weeklyCarbon.length);

export default function Dashboard() {
  const { data: liveData, loading: liveLoading, error: liveError, lastUpdated, refresh } = useLiveCarbon();

  const carbon = liveData?.carbon_intensity ?? null;
  const badgeVariant = carbon === null ? "moderate" : carbon < 50 ? "clean" : carbon < 100 ? "moderate" : "dirty";
  const badgeLabel = carbon === null ? "—" : carbon < 50 ? "CLEAN" : carbon < 100 ? "MODERATE" : "HIGH";

  const minutesAgo = lastUpdated
    ? Math.round((Date.now() - lastUpdated.getTime()) / 60000)
    : null;

  return (
    <div className="space-y-6">
      <GridHealthBanner status="moderate" />

      {/* Stat Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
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
                <Badge variant={badgeVariant as any} className="mt-2">{badgeLabel}</Badge>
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
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1">Current Price</p>
            <p className="text-4xl font-bold text-foreground">15.7¢</p>
            <p className="text-sm text-muted-foreground">/kWh</p>
            <Badge variant="moderate" className="mt-2">MID-PEAK</Badge>
            <p className="text-xs text-muted-foreground mt-2">Toronto Hydro · Time-of-Use</p>
            <p className="text-xs text-primary mt-1">→ Off-Peak in 2 hrs 14 min</p>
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

      {/* Fuel Mix — moved up */}
      <Card className="rounded-2xl shadow-sm border-border">
        <CardHeader>
          <CardTitle className="text-base font-bold">What's Powering Ontario Right Now</CardTitle>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={260}>
            <PieChart>
              <Pie
                data={fuelMix}
                cx="50%"
                cy="50%"
                innerRadius={60}
                outerRadius={100}
                dataKey="value"
                paddingAngle={2}
              >
                {fuelMix.map((entry, i) => (
                  <Cell key={i} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip formatter={(value: number) => `${value}%`} />
            </PieChart>
          </ResponsiveContainer>
          <div className="text-center -mt-4 mb-3">
            <p className="text-2xl font-bold text-foreground">16,982 MW</p>
            <p className="text-xs text-muted-foreground">Total Output</p>
          </div>
          <div className="flex flex-wrap gap-3 justify-center">
            {fuelMix.map((f) => (
              <div key={f.name} className="flex items-center gap-1.5 text-xs">
                <span className="w-3 h-3 rounded-sm" style={{ backgroundColor: f.color }} />
                <span>{f.name} {f.value}%</span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* 24-Hour Timeline */}
      <Card className="rounded-2xl shadow-sm border-border">
        <CardHeader>
          <CardTitle className="text-lg font-bold">Today's Grid — Carbon & Price by Hour</CardTitle>
          <p className="text-sm text-muted-foreground">Hover any hour for details</p>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={350}>
            <BarChart data={hourlyData} barGap={2}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(141,79%,85%)" />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} />
              <YAxis yAxisId="carbon" tick={{ fontSize: 11 }} />
              <YAxis yAxisId="price" orientation="right" tick={{ fontSize: 11 }} />
              <Tooltip content={<CustomBarTooltip />} />
              <Legend />
              <Bar yAxisId="carbon" dataKey="carbon" name="Carbon Intensity (gCO₂/kWh)" radius={[4, 4, 0, 0]}>
                {hourlyData.map((entry, i) => (
                  <Cell key={i} fill={carbonColor(entry.carbon)} />
                ))}
              </Bar>
              <Bar yAxisId="price" dataKey="price" name="Electricity Price (¢/kWh)" fill="#93c5fd" radius={[4, 4, 0, 0]} barSize={8} />
              <ReferenceLine yAxisId="carbon" x={hourlyData[currentHour]?.label} stroke="#666" strokeDasharray="6 4" label={{ value: "NOW ↓", position: "top", fontSize: 11 }} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Weekly Carbon */}
      <Card className="rounded-2xl shadow-sm border-border">
        <CardHeader>
          <CardTitle className="text-base font-bold">This Week's Grid Carbon</CardTitle>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={280}>
            <AreaChart data={weeklyCarbon}>
              <defs>
                <linearGradient id="carbonGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#bbf7d0" stopOpacity={0.8} />
                  <stop offset="95%" stopColor="#dcfce7" stopOpacity={0.2} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(141,79%,85%)" />
              <XAxis dataKey="day" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} />
              <Tooltip />
              <ReferenceLine y={weekAvg} label={{ value: `Week Avg: ${weekAvg}`, position: "right", fontSize: 11 }} stroke="#16a34a" strokeDasharray="4 4" />
              <Area type="monotone" dataKey="carbon" stroke="#16a34a" fill="url(#carbonGrad)" strokeWidth={2} name="gCO₂/kWh" />
            </AreaChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
    </div>
  );
}
