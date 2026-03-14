import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { appliances } from "@/data/mockData";
import { useForecast24h } from "@/hooks/useForecast24h";
import {
  optimizeScheduleTasks,
  forecastDateRange,
  type OptimizedTaskResult,
  type SchedulableTask,
  type ActiveHoursFilter,
} from "@/lib/scheduleOptimizer";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

// Helper: converts a 24-h integer (0–23) to a readable 12-h label like "8:00 AM"
function hourLabel(h: number): string {
  if (h === 0) return "12:00 AM";
  if (h === 12) return "12:00 PM";
  return h < 12 ? `${h}:00 AM` : `${h - 12}:00 PM`;
}

export default function Schedule() {
  const [selected, setSelected] = useState<SchedulableTask[]>([]);
  const [results, setResults] = useState<OptimizedTaskResult[] | null>(null);

  // Active hours: the user's waking window — defaults to 7 AM–11 PM.
  // The optimizer will only consider forecast slots that start within this range.
  const [activeHours, setActiveHours] = useState<ActiveHoursFilter>({
    startHour: 7,
    endHour: 23,
  });

  const { data: forecastData, loading: forecastLoading, error: forecastError } = useForecast24h("TOU");

  const toggleAppliance = (app: typeof appliances[0]) => {
    if (selected.find((s) => s.name === app.name)) {
      setSelected(selected.filter((s) => s.name !== app.name));
    } else {
      setSelected([...selected, { emoji: app.emoji, name: app.name, duration: app.duration }]);
    }
    setResults(null);
  };

  const updateActiveHours = (patch: Partial<ActiveHoursFilter>) => {
    setActiveHours((prev) => ({ ...prev, ...patch }));
    setResults(null); // clear stale recommendations whenever the window changes
  };

  const optimize = () => {
    const points = forecastData?.points ?? [];
    // Always use the full 24-hour forecast; active hours constrain which slots are valid
    const optimized = optimizeScheduleTasks(points, selected, "24", activeHours);
    setResults(optimized);
  };

  // Build hour options for the dropdowns (0–23)
  const hourOptions = Array.from({ length: 24 }, (_, i) => i);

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

          {/* ── Active hours selector ── */}
          <div className="rounded-xl border border-border bg-muted/30 p-4 space-y-3">
            <div>
              <p className="text-sm font-semibold text-foreground">Available hours</p>
              <p className="text-xs text-muted-foreground">
                Only consider time slots you're awake and able to run appliances.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <span className="text-sm text-muted-foreground">From</span>
                <Select
                  value={String(activeHours.startHour)}
                  onValueChange={(v) => updateActiveHours({ startHour: Number(v) })}
                >
                  <SelectTrigger className="w-[130px] border-border">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {hourOptions
                      .filter((h) => h < activeHours.endHour) // can't start at or after end
                      .map((h) => (
                        <SelectItem key={h} value={String(h)}>
                          {hourLabel(h)}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-sm text-muted-foreground">Until</span>
                <Select
                  value={String(activeHours.endHour)}
                  onValueChange={(v) => updateActiveHours({ endHour: Number(v) })}
                >
                  <SelectTrigger className="w-[130px] border-border">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {hourOptions
                      .filter((h) => h > activeHours.startHour) // can't end at or before start
                      .map((h) => (
                        <SelectItem key={h} value={String(h)}>
                          {hourLabel(h)}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>

              <span className="text-xs text-muted-foreground">
                {activeHours.endHour - activeHours.startHour} hr window
              </span>
            </div>

            {/* Show exactly which calendar slots will be searched */}
            {forecastData && (
              <p className="text-xs text-muted-foreground border-t border-border/50 pt-2">
                🕐 Searching slots:{" "}
                <span className="font-medium text-foreground">
                  {forecastDateRange(forecastData.points, activeHours)}
                </span>
              </p>
            )}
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
