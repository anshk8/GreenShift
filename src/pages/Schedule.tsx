import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { appliances } from "@/data/mockData";
import { useForecast24h } from "@/hooks/useForecast24h";
import {
  optimizeScheduleTasks,
  type OptimizedTaskResult,
  type SchedulableTask,
  type TimeWindowOption,
} from "@/lib/scheduleOptimizer";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export default function Schedule() {
  const [selected, setSelected] = useState<SchedulableTask[]>([]);
  const [timeWindow, setTimeWindow] = useState<TimeWindowOption>("12");
  const [results, setResults] = useState<OptimizedTaskResult[] | null>(null);

  const { data: forecastData, loading: forecastLoading, error: forecastError } = useForecast24h("TOU");

  const toggleAppliance = (app: typeof appliances[0]) => {
    if (selected.find((s) => s.name === app.name)) {
      setSelected(selected.filter((s) => s.name !== app.name));
    } else {
      setSelected([...selected, { emoji: app.emoji, name: app.name, duration: app.duration }]);
    }
    setResults(null);
  };

  const optimize = () => {
    const points = forecastData?.points ?? [];
    const optimized = optimizeScheduleTasks(points, selected, timeWindow);
    setResults(optimized);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Smart Task Scheduler</h1>
        <p className="text-sm text-muted-foreground">Pick your appliances. We find the greenest, cheapest time to run them.</p>
      </div>

      <Card className="rounded-2xl shadow-sm border-border">
        <CardHeader>
          <CardTitle className="text-base font-bold">Your Appliances</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {appliances.map((app) => {
              const isSelected = selected.find((s) => s.name === app.name);
              return (
                <button
                  key={app.name}
                  onClick={() => toggleAppliance(app)}
                  className={`flex flex-col items-center gap-1 p-4 rounded-2xl border-2 transition-all text-center ${
                    isSelected
                      ? "border-primary bg-primary/5"
                      : "border-border bg-card hover:border-primary/40"
                  }`}
                >
                  <span className="text-2xl">{app.emoji}</span>
                  <span className="text-sm font-medium text-foreground">{app.name}</span>
                  <span className="text-xs text-muted-foreground">{app.duration} hr</span>
                </button>
              );
            })}
          </div>

          {selected.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {selected.map((s) => (
                <span
                  key={s.name}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-primary/10 text-primary text-sm font-medium cursor-pointer"
                  onClick={() => toggleAppliance(s as any)}
                >
                  {s.emoji} {s.name} {s.duration}hr ✕
                </span>
              ))}
            </div>
          )}

          <div className="flex items-center gap-4">
            <span className="text-sm text-muted-foreground">Optimize within:</span>
            <Select value={timeWindow} onValueChange={(value) => setTimeWindow(value as TimeWindowOption)}>
              <SelectTrigger className="w-[180px] border-border">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="12">Next 12 hours</SelectItem>
                <SelectItem value="24">Next 24 hours</SelectItem>
                <SelectItem value="tomorrow">Tomorrow</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <Button
            variant="greenShimmer"
            size="lg"
            className="w-full h-14 rounded-2xl text-lg"
            onClick={optimize}
            disabled={selected.length === 0 || !forecastData || !!forecastError}
          >
            ⚡ Find My GreenShift
          </Button>

          {forecastLoading && <p className="text-xs text-muted-foreground">Loading live forecast data...</p>}
          {forecastError && <p className="text-xs text-destructive">{forecastError}</p>}
          {!forecastError && forecastData && (
            <p className="text-xs text-muted-foreground">Using live 24-hour forecast (TOU plan) for optimization.</p>
          )}
        </CardContent>
      </Card>

      {results && (
        <div className="space-y-4">
          {results.map((r, i) => (
            <Card key={i} className="rounded-2xl shadow-sm border-border">
              <CardContent className="pt-6">
                <div className="flex flex-col md:flex-row md:items-center gap-4">
                  <div className="flex items-center gap-3 min-w-[160px]">
                    <span className="text-3xl">{r.task.emoji}</span>
                    <div>
                      <p className="font-semibold text-foreground">{r.task.name}</p>
                      <p className="text-xs text-muted-foreground">{r.task.duration} hr</p>
                    </div>
                  </div>

                  <div className="flex-1">
                    <p className="text-lg font-bold text-primary">Run at {r.runAt}</p>
                    {/* Mini bar */}
                    <div className="w-full h-3 bg-muted rounded-full mt-2 relative overflow-hidden">
                      <div className="absolute h-full bg-primary/30 rounded-full" style={{ left: "55%", width: `${r.task.duration * 4}%` }} />
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <Badge variant="clean">{r.carbon} gCO₂/kWh</Badge>
                    <Badge variant="clean">{r.price}¢/kWh</Badge>
                  </div>
                </div>

                <p className="text-sm text-primary mt-3">
                  Saves ${r.savingsDollars.toFixed(2)} and {r.co2SavingsKg.toFixed(2)} kg CO₂ vs worst available slot
                </p>
                <p className="text-xs italic text-muted-foreground mt-1">{r.roast}</p>

                <Button variant="greenOutline" size="sm" className="mt-3">
                  Add to Calendar
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
