import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { appliances } from "@/data/mockData";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface SelectedTask {
  emoji: string;
  name: string;
  duration: number;
}

interface OptimizedResult {
  task: SelectedTask;
  runAt: string;
  carbon: number;
  price: number;
  savings: string;
  co2Savings: string;
  roast: string;
}

const scheduleRoasts = [
  "If you ran this at 6 PM instead, a glacier would shed a single tear.",
  "Running this now saves more carbon than convincing your neighbor to stop idling their truck.",
  "This time slot is greener than a kale smoothie at a yoga retreat.",
  "You just saved the planet. Well, a tiny bit. But still.",
];

export default function Schedule() {
  const [selected, setSelected] = useState<SelectedTask[]>([]);
  const [timeWindow, setTimeWindow] = useState("12");
  const [results, setResults] = useState<OptimizedResult[] | null>(null);

  const toggleAppliance = (app: typeof appliances[0]) => {
    if (selected.find((s) => s.name === app.name)) {
      setSelected(selected.filter((s) => s.name !== app.name));
    } else {
      setSelected([...selected, { emoji: app.emoji, name: app.name, duration: app.duration }]);
    }
    setResults(null);
  };

  const optimize = () => {
    const optimized: OptimizedResult[] = selected.map((task, i) => ({
      task,
      runAt: `${(14 + i * 2) % 24 === 0 ? 12 : (14 + i * 2) % 24 > 12 ? (14 + i * 2) % 24 - 12 : (14 + i * 2) % 24}:00 ${(14 + i * 2) % 24 >= 12 ? "PM" : "AM"}`,
      carbon: 25 + Math.round(Math.random() * 15),
      price: 8 + Math.round(Math.random() * 4 * 10) / 10,
      savings: `$${(0.2 + Math.random() * 0.5).toFixed(2)}`,
      co2Savings: `${(0.3 + Math.random() * 1.5).toFixed(1)} kg`,
      roast: scheduleRoasts[i % scheduleRoasts.length],
    }));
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
            <Select value={timeWindow} onValueChange={setTimeWindow}>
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
            disabled={selected.length === 0}
          >
            ⚡ Find My GreenShift
          </Button>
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
                  Saves {r.savings} and {r.co2Savings} CO₂ vs worst time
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
