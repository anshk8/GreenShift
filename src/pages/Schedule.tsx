import { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { appliances } from "@/data/mockData";
import { useForecast24h } from "@/hooks/useForecast24h";
import {
  commitTask,
  DEFAULT_TASK_KW,
  optimizeScheduleTasks,
  getScopedForecastPoints,
  nextFullHourBoundaryMs,
  summarizeSlotDateRange,
  type OptimizedTaskResult,
  type SchedulableTask,
} from "@/lib/scheduleOptimizer";
import { TORONTO_TIMEZONE } from "@/lib/forecastScoring";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";

//const DEBUG_SIMULATION_DATE: string | undefined = "2025-04-21";
const DEBUG_SIMULATION_DATE: string | undefined = undefined;

const DEFAULT_TASK_KW_FALLBACK = 0.8;

const getTaskKwhUsed = (task: SchedulableTask): number => {
  if (typeof (task as any).kwhEstimate === "number") {
    return (task as any).kwhEstimate as number;
  }

  const kw = DEFAULT_TASK_KW[task.name];
  const effectiveKw = typeof kw === "number" ? kw : DEFAULT_TASK_KW_FALLBACK;

  return task.duration * effectiveKw;
};

type AvailabilityWindow = {
  minFromMs: number;
  maxUntilMs: number;
  fromMs: number;
  untilMs: number;
};

function formatBoundaryLabel(ms: number): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: TORONTO_TIMEZONE,
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(ms));
}

export default function Schedule() {
  const [selected, setSelected] = useState<SchedulableTask[]>([]);
  const [results, setResults] = useState<OptimizedTaskResult[] | null>(null);

  // Anchor availability to next full hour through +24h (fixed at page load).
  const [availability, setAvailability] = useState<AvailabilityWindow>(() => {
    const minFromMs = nextFullHourBoundaryMs(new Date());
    const maxUntilMs = minFromMs + 24 * 60 * 60 * 1000;
    return {
      minFromMs,
      maxUntilMs,
      fromMs: minFromMs,
      untilMs: maxUntilMs,
    };
  });

  const { toast } = useToast();
  const {
    data: forecastData,
    loading: forecastLoading,
    error: forecastError,
  } = useForecast24h("TOU", 1, DEBUG_SIMULATION_DATE);
  // Build the canonical next-24h candidate points first (future-only), then apply selected date-time window.
  const canonicalNext24 = getScopedForecastPoints(
    forecastData?.points ?? [],
    "24",
  );
  const rangePoints = canonicalNext24.filter((p) => {
    const ts = new Date(p.timestamp).getTime();
    return ts >= availability.fromMs && ts < availability.untilMs;
  });

  const boundaryOptions = useMemo(() => {
    const values: number[] = [];
    for (
      let ms = availability.minFromMs;
      ms <= availability.maxUntilMs;
      ms += 60 * 60 * 1000
    ) {
      values.push(ms);
    }
    return values;
  }, [availability.minFromMs, availability.maxUntilMs]);

  const canScheduleSelection = (tasks: SchedulableTask[]): boolean => {
    if (!tasks.length) return true;
    const simulated = optimizeScheduleTasks(forecastData?.points ?? [], tasks, "24");
    return (
      simulated.length === tasks.length &&
      simulated.every((r) => r.runAt !== "No slot available")
    );
  };

  const toggleAppliance = (task: SchedulableTask) => {
    const alreadySelected = selected.some((s) => s.name === task.name);
    if (alreadySelected) {
      setSelected((prev) => prev.filter((s) => s.name !== task.name));
      setResults(null);
      return;
    }

    const nextSelection = [...selected, task];
    if (!canScheduleSelection(nextSelection)) {
      toast({
        title: "Not enough valid time slots",
        description: `Only ${rangePoints.length} slot${rangePoints.length === 1 ? "" : "s"} fit your selected date-time window. Remove a task or widen the window.`,
      });
      return;
    }

    setSelected(nextSelection);
    setResults(null);
  };

  const updateFrom = (value: string) => {
    const nextFrom = Number(value);
    setAvailability((prev) => {
      const minUntil = nextFrom + 60 * 60 * 1000;
      return {
        ...prev,
        fromMs: nextFrom,
        untilMs: Math.max(prev.untilMs, minUntil),
      };
    });
    setResults(null);
  };

  const updateUntil = (value: string) => {
    const nextUntil = Number(value);
    setAvailability((prev) => ({
      ...prev,
      untilMs: nextUntil,
    }));
    setResults(null);
  };

  const optimize = () => {
    const optimized = optimizeScheduleTasks(forecastData?.points ?? [], selected, "24");
    setResults(optimized);
  };

  const commitScheduledTask = (r: OptimizedTaskResult) => {
    const kwhUsed = getTaskKwhUsed(r.task);
    commitTask({
      id: `${Date.now()}-${r.task.name.replace(/\s+/g, "-").toLowerCase()}`,
      task: r.task.name,
      emoji: r.task.emoji,
      scheduledAt: r.runAt,
      carbonGco2PerKwh: r.carbon,
      pricePerKwh: r.price,
      kwhUsed,
      savingsDollars: r.savingsDollars,
      co2SavingsGrams: r.co2SavingsGrams,
      committedAt: new Date().toISOString(),
    });

    toast({
      title: `${r.task.emoji} ${r.task.name} committed!`,
      description: `Scheduled for ${r.runAt}`,
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">
          Smart Task Scheduler
        </h1>
        <p className="text-sm text-muted-foreground">
          Pick your appliances. We find the greenest, cheapest time to run them.
        </p>
      </div>

      <Card className="rounded-2xl shadow-sm border-border">
        <CardHeader>
          <CardTitle className="text-base font-bold">Your Appliances</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {appliances.map((app) => {
              const task: SchedulableTask = {
                emoji: app.emoji,
                name: app.name,
                duration: app.duration,
              };
              const isSelected = selected.some((s) => s.name === app.name);
              return (
                <button
                  key={app.name}
                  onClick={() => toggleAppliance(task)}
                  className={`flex flex-col items-center gap-1 p-4 rounded-2xl border-2 transition-all text-center ${
                    isSelected
                      ? "border-primary bg-primary/5"
                      : "border-border bg-card hover:border-primary/40"
                  }`}
                >
                  <span className="text-2xl">{app.emoji}</span>
                  <span className="text-sm font-medium text-foreground">
                    {app.name}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {app.duration} hr
                  </span>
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
                  onClick={() => toggleAppliance(s)}
                >
                  {s.emoji} {s.name} {s.duration}hr x
                </span>
              ))}
            </div>
          )}

          <div className="rounded-xl border border-border bg-muted/30 p-4 space-y-3">
            <div>
              <p className="text-sm font-semibold text-foreground">
                Available hours
              </p>
              <p className="text-xs text-muted-foreground">
                Select an explicit date-time window in Toronto time. Minimum
                From is next full hour; maximum Until is 24 hours later.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <span className="text-sm text-muted-foreground">From</span>
                <Select
                  value={String(availability.fromMs)}
                  onValueChange={updateFrom}
                >
                  <SelectTrigger className="w-[210px] border-border">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {boundaryOptions
                      .filter((ms) => ms < availability.untilMs)
                      .map((ms) => (
                        <SelectItem key={ms} value={String(ms)}>
                          {formatBoundaryLabel(ms)}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-sm text-muted-foreground">Until</span>
                <Select
                  value={String(availability.untilMs)}
                  onValueChange={updateUntil}
                >
                  <SelectTrigger className="w-[210px] border-border">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {boundaryOptions
                      .filter((ms) => ms > availability.fromMs)
                      .map((ms) => (
                        <SelectItem key={ms} value={String(ms)}>
                          {formatBoundaryLabel(ms)}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>

              <span className="text-xs text-muted-foreground">
                {Math.max(
                  1,
                  (availability.untilMs - availability.fromMs) /
                    (60 * 60 * 1000),
                )}{" "}
                hr window
              </span>
            </div>

            <p className="text-xs text-muted-foreground border-t border-border/50 pt-2">
              Searching slots:{" "}
              <span className="font-medium text-foreground">
                {summarizeSlotDateRange(rangePoints)}
              </span>
            </p>

            <p className="text-xs text-muted-foreground">
              Scheduler capacity right now: {rangePoints.length} slot
              {rangePoints.length === 1 ? "" : "s"}.
            </p>
          </div>

          <Button
            variant="greenShimmer"
            size="lg"
            className="w-full h-14 rounded-2xl text-lg"
            onClick={optimize}
            disabled={
              selected.length === 0 ||
              !!forecastError ||
              rangePoints.length === 0
            }
          >
            Find My GreenShift
          </Button>

          {forecastLoading && (
            <p className="text-xs text-muted-foreground">
              Loading live forecast data...
            </p>
          )}
          {forecastError && (
            <p className="text-xs text-destructive">{forecastError}</p>
          )}
          {!forecastError && forecastData && (
            <p className="text-xs text-muted-foreground">
              Using live forecast points inside your selected date-time window.
            </p>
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
                      <p className="font-semibold text-foreground">
                        {r.task.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {r.task.duration} hr
                      </p>
                    </div>
                  </div>

                  <div className="flex-1">
                    <p className="text-lg font-bold text-primary">
                      Run at {r.runAt}
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      Average over {r.task.duration}-hour window:{" "}
                      <span className="font-semibold text-foreground">
                        {r.carbon.toFixed(1)} gCO2/kWh (BEST)
                      </span>
                    </p>
                    <div className="w-full h-3 bg-muted rounded-full mt-2 relative overflow-hidden">
                      <div
                        className="absolute h-full bg-primary/30 rounded-full"
                        style={{
                          left: "55%",
                          width: `${r.task.duration * 4}%`,
                        }}
                      />
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <Badge variant="clean">
                      {r.carbon.toFixed(1)} gCO2/kWh
                    </Badge>
                    <Badge variant="clean">{r.price.toFixed(1)}c/kWh</Badge>
                  </div>
                </div>

                <div className="mt-3 space-y-1">
                  {r.hasAlternativeWindow ? (
                    r.savingsDollars > 0.005 || r.co2SavingsGrams > 0.5 ? (
                      <p className="text-sm text-primary font-medium">
                        💰 Saves ${r.savingsDollars.toFixed(2)} and{" "}
                        {r.co2SavingsGrams.toFixed(1)}g CO₂ vs the worst window
                        ({r.baselineRunAt})
                      </p>
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        ✅ All windows in your range are similarly clean — any
                        time works well.
                      </p>
                    )
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      Only one valid {r.task.duration}-hour window fits your
                      selected range.
                    </p>
                  )}
                </div>

                <p className="text-xs italic text-muted-foreground mt-1">
                  {r.roast}
                </p>

                <Button
                  variant="greenOutline"
                  size="sm"
                  className="mt-3"
                  onClick={() => commitScheduledTask(r)}
                >
                  ✅ Add to Calendar
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
