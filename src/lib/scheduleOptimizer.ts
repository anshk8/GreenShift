import type { ForecastPoint } from "@/api/endpoints/forecast";
// Reuse shared scoring weights and timezone constant — single source of truth
import { DEFAULT_CARBON_WEIGHT, DEFAULT_PRICE_WEIGHT, TORONTO_TIMEZONE } from "@/lib/forecastScoring";

// An appliance task the user has selected to schedule
export interface SchedulableTask {
  emoji: string;
  name: string;
  duration: number;       // hours the appliance needs to run
  kwhEstimate?: number;   // optional manual override for energy used
}

// The optimizer's recommendation for a single task, including savings vs the worst available slot
export interface OptimizedTaskResult {
  task: SchedulableTask;
  runAt: string;          // Toronto-local time label, e.g. "3:00 PM"
  carbon: number;         // avg gCO₂/kWh for the chosen window
  price: number;          // avg ¢/kWh for the chosen window
  savingsDollars: number; // cost saved vs running at the worst slot
  co2SavingsKg: number;   // carbon saved vs running at the worst slot
  roast: string;
}

// Typical energy consumption per appliance cycle — used when no kwhEstimate override is provided
const DEFAULT_TASK_KWH: Record<string, number> = {
  "Laundry": 1.1,        // standard wash + spin cycle
  "Dishwasher": 1.2,     // full wash cycle with heated dry
  "EV Charging": 28.0,   // ~100 km range at ~280 Wh/km
  "Thermostat Boost": 3.0,
  "PC Workload": 2.0,    // heavy compute job over the scheduled duration
  "Water Heater": 3.5,
  "Pool Pump": 2.5,
  "Custom Task": 1.0,
};

const SCHEDULE_ROASTS = [
  "If you ran this at peak time instead, your carbon score would cry.",
  "This slot is cleaner than pretending you'll actually fold laundry today.",
  "Your timing just dodged one of the dirtiest windows on the board.",
  "Grid-friendly and wallet-friendly. Rare combo, good choice.",
];

// The user-selected horizon for the optimizer — next 12 h, next 24 h, or all of tomorrow
export type TimeWindowOption = "12" | "24" | "tomorrow";

// Returns a plain local Date (year/month/day only) in Toronto time — used to compare calendar days
const toTorontoDate = (isoUtc: string): Date => {
  const date = new Date(isoUtc);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TORONTO_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = Number(parts.find((p) => p.type === "year")?.value);
  const month = Number(parts.find((p) => p.type === "month")?.value);
  const day = Number(parts.find((p) => p.type === "day")?.value);

  return new Date(year, month - 1, day);
};

// Formats a UTC ISO timestamp as a readable Toronto local time string (e.g. "3:00 PM")
const toTorontoLabel = (isoUtc: string): string => {
  return new Date(isoUtc).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: TORONTO_TIMEZONE,
  });
};

// Resolves kWh for a task: manual override → known-appliance table → duration-based estimate
function resolveKwhEstimate(task: SchedulableTask): number {
  if (typeof task.kwhEstimate === "number" && task.kwhEstimate > 0) {
    return task.kwhEstimate;
  }

  const fallback = DEFAULT_TASK_KWH[task.name];
  if (typeof fallback === "number") {
    return fallback;
  }

  // Generic fallback: assume ~0.8 kW average draw, minimum 0.6 kWh
  return Math.max(0.6, task.duration * 0.8);
}

// Local copy of normalize (avoids circular dep) — maps value to [0,1] within observed range
function normalize(value: number, min: number, max: number): number {
  if (max === min) return 0.5;
  return (value - min) / (max - min);
}

// Slices the forecast array to only the hours relevant to the chosen time window
function filterPointsByWindow(points: ForecastPoint[], window: TimeWindowOption): ForecastPoint[] {
  if (window === "12") return points.slice(0, 12);
  if (window === "24") return points.slice(0, 24);

  // "tomorrow": filter to points whose Toronto calendar date equals today + 1
  const nowToronto = toTorontoDate(new Date().toISOString());
  const tomorrowToronto = new Date(nowToronto);
  tomorrowToronto.setDate(nowToronto.getDate() + 1);

  return points.filter((p) => {
    const d = toTorontoDate(p.timestamp);
    return d.getFullYear() === tomorrowToronto.getFullYear()
      && d.getMonth() === tomorrowToronto.getMonth()
      && d.getDate() === tomorrowToronto.getDate();
  });
}

// Main optimizer: for each task, finds the lowest-score contiguous window within the scoped forecast
// Tasks are processed in order; reserved hours are not reused to avoid overlap
export function optimizeScheduleTasks(
  points: ForecastPoint[],
  tasks: SchedulableTask[],
  window: TimeWindowOption,
): OptimizedTaskResult[] {
  const scopedPoints = filterPointsByWindow(points, window);
  if (!scopedPoints.length || !tasks.length) return [];

  const minCarbon = Math.min(...scopedPoints.map((p) => p.predicted_carbon));
  const maxCarbon = Math.max(...scopedPoints.map((p) => p.predicted_carbon));
  const minPrice = Math.min(...scopedPoints.map((p) => p.predicted_price_cents_per_kwh));
  const maxPrice = Math.max(...scopedPoints.map((p) => p.predicted_price_cents_per_kwh));

  // Tracks which hour indexes are already claimed by a previously scheduled task
  const reservedHourIndexes = new Set<number>();

  return tasks.map((task, i) => {
    const taskHours = Math.max(1, Math.ceil(task.duration));
    const kwh = resolveKwhEstimate(task);

    type Candidate = {
      startIdx: number;
      avgCarbon: number;
      avgPrice: number;
      score: number;
      costDollars: number;
      co2Kg: number;
    };

    const candidates: Candidate[] = [];

    for (let start = 0; start <= scopedPoints.length - taskHours; start += 1) {
      const blockIndexes = Array.from({ length: taskHours }, (_, j) => start + j);
      if (blockIndexes.some((idx) => reservedHourIndexes.has(idx))) {
        continue;
      }

      const block = scopedPoints.slice(start, start + taskHours);
      const avgCarbon = block.reduce((s, p) => s + p.predicted_carbon, 0) / block.length;
      const avgPrice = block.reduce((s, p) => s + p.predicted_price_cents_per_kwh, 0) / block.length;

      const avgScore = block.reduce((sum, p) => {
        const carbonNorm = normalize(p.predicted_carbon, minCarbon, maxCarbon);
        const priceNorm = normalize(p.predicted_price_cents_per_kwh, minPrice, maxPrice);
        return sum + (DEFAULT_CARBON_WEIGHT * carbonNorm + DEFAULT_PRICE_WEIGHT * priceNorm);
      }, 0) / block.length;

      const costDollars = (avgPrice * kwh) / 100;
      const co2Kg = (avgCarbon * kwh) / 1000;

      candidates.push({
        startIdx: start,
        avgCarbon,
        avgPrice,
        score: avgScore,
        costDollars,
        co2Kg,
      });
    }

    if (!candidates.length) {
      return {
        task,
        runAt: "No slot available",
        carbon: 0,
        price: 0,
        savingsDollars: 0,
        co2SavingsKg: 0,
        roast: "No valid window found with current constraints.",
      };
    }

    const best = candidates.reduce((a, b) => (b.score < a.score ? b : a));
    // Worst slot is used to compute savings — how bad it would be if run at the wrong time
    const worst = candidates.reduce((a, b) => (b.score > a.score ? b : a));

    // Reserve the chosen hours so subsequent tasks don't overlap this window
    for (let j = 0; j < taskHours; j += 1) {
      reservedHourIndexes.add(best.startIdx + j);
    }

    const runAt = toTorontoLabel(scopedPoints[best.startIdx].timestamp);

    return {
      task,
      runAt,
      carbon: best.avgCarbon,
      price: best.avgPrice,
      savingsDollars: Math.max(0, worst.costDollars - best.costDollars),
      co2SavingsKg: Math.max(0, worst.co2Kg - best.co2Kg),
      roast: SCHEDULE_ROASTS[i % SCHEDULE_ROASTS.length],
    };
  });
}
