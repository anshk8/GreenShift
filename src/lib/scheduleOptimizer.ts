import type { ForecastPoint } from "@/api/endpoints/forecast";
// Reuse shared scoring weights and timezone constant — single source of truth
import {
  DEFAULT_CARBON_WEIGHT,
  DEFAULT_PRICE_WEIGHT,
  TORONTO_TIMEZONE,
} from "@/lib/forecastScoring";

// ─────────────────────────────────────────────────────────────────────────────
// HOW THE OPTIMIZER WORKS — plain-English overview
// ─────────────────────────────────────────────────────────────────────────────
// 1. SCOPE THE FORECAST
//    We start with ~24 hours of hourly forecast points from the backend.
//    First we chop that list down to the time window the user chose
//    (e.g. "next 12 hours", "next 24 hours", or "tomorrow").
//    Then we further filter to only the hours of the day the user is
//    willing to consider (their "active hours" — e.g. 7 AM to 11 PM),
//    so we never suggest running laundry at 3 AM.
//
// 2. FIND CANDIDATE WINDOWS FOR EACH TASK
//    Each task has a duration (e.g. 2 hours for a wash cycle).
//    We slide a window of that many *contiguous* hours across the
//    remaining forecast points and score each possible start time.
//    Windows that would overlap a task already scheduled are skipped.
//
// 3. SCORE EACH WINDOW
//    Two metrics matter: carbon intensity (gCO₂/kWh) and price (¢/kWh).
//    The problem: these two numbers live on very different scales.
//    Carbon can be 50–300 gCO₂; price might be 8–20 ¢.
//    If we added them raw, the higher-magnitude number would dominate.
//
//    Solution — NORMALIZE: map each value to [0, 1] within the min/max
//    observed across all candidate hours.
//      normCarbon = (carbon - min) / (max - min)
//      normPrice  = (price  - min) / (max - min)
//    Now both axes are comparable.
//
//    WEIGHTED SCORE = 0.7 × normCarbon + 0.3 × normPrice
//    We weight carbon more heavily because GreenShift prioritizes
//    environmental impact. The weights come from DEFAULT_CARBON_WEIGHT
//    and DEFAULT_PRICE_WEIGHT so they stay consistent across the app.
//    Lower score = greener and cheaper. We pick the minimum.
//
// 4. RESERVE THE CHOSEN HOURS
//    Once we assign a task to a window, those hour indexes are marked
//    "reserved". Later tasks cannot start in those hours, preventing
//    two tasks from being scheduled at the same time.
//
// 5. COMPUTE SAVINGS
//    We compare against a practical baseline: the worst feasible window
//    in the user's selected window.
//    savings = cost(worst) − cost(best)  and  co2(worst) − co2(best)
//    This avoids misleading "0 savings" cases for long tasks where the
//    best window still overlaps a dirty hour, and highlights how bad the
//    worst option would have been.
// ─────────────────────────────────────────────────────────────────────────────

// An appliance task the user has selected to schedule
export interface SchedulableTask {
  emoji: string;
  name: string;
  duration: number; // hours the appliance needs to run
  kwhEstimate?: number; // optional manual override for energy used
}

// The optimizer's recommendation for a single task, including savings vs the worst available slot
export interface OptimizedTaskResult {
  task: SchedulableTask;
  runAt: string; // Toronto-local time label, e.g. "3:00 PM"
  carbon: number; // avg gCO₂/kWh for the chosen window
  price: number; // avg ¢/kWh for the chosen window
  savingsDollars: number; // cost saved vs worst feasible slot within the user's window
  co2SavingsGrams: number; // carbon saved vs worst feasible slot within the user's window (g CO₂)
  baselineRunAt: string; // worst feasible slot used as comparison baseline
  hasAlternativeWindow: boolean; // false when only one feasible window exists
  roast: string;
}

// The user's allowed scheduling window within a day (24-hour integers).
// E.g. { startHour: 8, endHour: 22 } means 8:00 AM up to (not including) 10:00 PM.
export interface ActiveHoursFilter {
  startHour: number; // inclusive, 0–23
  endHour: number; // exclusive, 1–24 (endHour > startHour)
}

// Typical energy consumption per appliance cycle — used when no kwhEstimate override is provided
const DEFAULT_TASK_KW: Record<string, number> = {
  "Laundry": 0.5, // 0.5 kW avg draw → 0.5 kWh/hr
  "Dishwasher": 1.2, // 1.2 kW → 1.2 kWh/hr
  "EV Charging": 7.2, // Level 2 charger → 7.2 kWh/hr
  "Thermostat Boost": 1.5, // HVAC boost → 1.5 kWh/hr
  "PC Workload": 1.0, // 1 kW draw → 1.0 kWh/hr ✅ 3hr = 3.0 kWh
  "Water Heater": 3.5, // 3.5 kW element → 3.5 kWh/hr
  "Pool Pump": 1.1, // 1.1 kW pump → 1.1 kWh/hr
  "Custom Task": 0.8, // generic estimate
};

const SCHEDULE_ROASTS = [
  "If you ran this at peak time instead, your carbon score would cry.",
  "This slot is cleaner than pretending you'll actually fold laundry today.",
  "Your timing just dodged one of the dirtiest windows on the board.",
  "Grid-friendly and wallet-friendly. Rare combo, good choice.",
];

// The user-selected horizon for the optimizer — next 12 h, next 24 h, or all of tomorrow
export type TimeWindowOption = "12" | "24" | "tomorrow";

// Returns the first schedulable slot boundary in local runtime time.
// If it's 4:16 PM, cutoff becomes 5:00 PM so we never schedule in a partially elapsed hour.
function nextFullHourBoundary(nowIso: string): number {
  const now = new Date(nowIso);
  const boundary = new Date(now);

  if (
    now.getMinutes() > 0 ||
    now.getSeconds() > 0 ||
    now.getMilliseconds() > 0
  ) {
    boundary.setHours(boundary.getHours() + 1, 0, 0, 0);
  } else {
    boundary.setMinutes(0, 0, 0);
  }

  return boundary.getTime();
}

// Step 0: Remove any forecast point whose slot has already started.
function filterFuturePoints(
  points: ForecastPoint[],
  nowIso: string,
): ForecastPoint[] {
  const cutoff = nextFullHourBoundary(nowIso);
  return points.filter((p) => new Date(p.timestamp).getTime() >= cutoff);
}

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

// Extracts the local hour (0–23) for a UTC timestamp in Toronto time.
// Uses explicit hourCycle:"h23" and en-US locale for consistent cross-browser behaviour.
// (en-CA + hour12:false can return 12-hour clock values in Safari/Firefox)
const toTorontoHour = (isoUtc: string): number => {
  const formatted = new Intl.DateTimeFormat("en-US", {
    timeZone: TORONTO_TIMEZONE,
    hour: "2-digit",
    hourCycle: "h23",
  }).format(new Date(isoUtc));
  // Returns "00"–"23"; % 24 handles any edge-case "24" from some runtimes
  return parseInt(formatted, 10) % 24;
};

// Formats a UTC ISO timestamp as a date-qualified Toronto local time label.
// Returns "Today at 3:00 PM", "Tomorrow at 9:00 AM", or "Mon, Mar 16 at 9:00 AM"
// so the user always knows which calendar day a recommendation refers to.
const toTorontoLabel = (isoUtc: string, nowIso: string): string => {
  const slotDate = toTorontoDate(isoUtc);
  const todayDate = toTorontoDate(nowIso);

  const tomorrow = new Date(todayDate);
  tomorrow.setDate(todayDate.getDate() + 1);

  const timeStr = new Date(isoUtc).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: TORONTO_TIMEZONE,
  });

  if (slotDate.getTime() === todayDate.getTime()) return `Today at ${timeStr}`;
  if (slotDate.getTime() === tomorrow.getTime())
    return `Tomorrow at ${timeStr}`;

  // Further out: show abbreviated weekday + date
  const dateStr = new Date(isoUtc).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: TORONTO_TIMEZONE,
  });
  return `${dateStr} at ${timeStr}`;
};

// Returns a human-readable summary of which calendar days and how many slots
// will be searched given the current active-hours filter.
// Example: "16 slots on Fri, Mar 14 & Sat, Mar 15"
export const forecastDateRange = (
  points: ForecastPoint[],
  activeHours?: ActiveHoursFilter,
  window: TimeWindowOption = "24",
): string => {
  const visible = getScopedForecastPoints(points, window, activeHours);
  if (!visible.length)
    return "No forecast slots match your availability window";

  // Collect unique calendar-day labels (e.g. "Fri, Mar 14") preserving order
  const seen = new Set<string>();
  const dayLabels: string[] = [];
  for (const p of visible) {
    const label = new Date(p.timestamp).toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      timeZone: TORONTO_TIMEZONE,
    });
    if (!seen.has(label)) {
      seen.add(label);
      dayLabels.push(label);
    }
  }

  const n = visible.length;
  return `${n} slot${n !== 1 ? "s" : ""} on ${dayLabels.join(" & ")}`;
};

// Resolves kWh for a task: manual override → known-appliance table → duration-based estimate
function resolveKwhEstimate(task: SchedulableTask): number {
  if (typeof task.kwhEstimate === "number" && task.kwhEstimate > 0) {
    return task.kwhEstimate;
  }
  const kw = DEFAULT_TASK_KW[task.name];
  if (typeof kw === "number") {
    return kw * task.duration;
  }
  return Math.max(0.6, task.duration * 0.8);
}

// Local copy of normalize (avoids circular dep) — maps value to [0,1] within observed range.
// If all values are equal (flat forecast), return 0.5 so scoring stays neutral.
function normalize(value: number, min: number, max: number): number {
  if (max === min) return 0.5;
  return (value - min) / (max - min);
}

// ─── Step 1a: Time-window filter ─────────────────────────────────────────────
// Slices the forecast array to only the hours relevant to the chosen time window.
// "12" / "24" just take the first N elements; "tomorrow" filters by calendar date.
function filterPointsByWindow(
  points: ForecastPoint[],
  window: TimeWindowOption,
  nowIso: string,
): ForecastPoint[] {
  if (window === "12") return points.slice(0, 12);
  if (window === "24") return points.slice(0, 24);

  // "tomorrow": filter to points whose Toronto calendar date equals today + 1
  const nowToronto = toTorontoDate(nowIso);
  const tomorrowToronto = new Date(nowToronto);
  tomorrowToronto.setDate(nowToronto.getDate() + 1);

  return points.filter((p) => {
    const d = toTorontoDate(p.timestamp);
    return (
      d.getFullYear() === tomorrowToronto.getFullYear() &&
      d.getMonth() === tomorrowToronto.getMonth() &&
      d.getDate() === tomorrowToronto.getDate()
    );
  });
}

// ─── Step 1b: Active-hours filter ────────────────────────────────────────────
// After scoping to the time window, this further removes any forecast point
// that falls outside the user's allowed hours of the day.
// E.g. with { startHour: 8, endHour: 22 }, a point timestamped at 3 AM is dropped.
// This ensures the optimizer NEVER recommends a slot while the user is asleep.
function filterPointsByActiveHours(
  points: ForecastPoint[],
  activeHours: ActiveHoursFilter,
): ForecastPoint[] {
  return points.filter((p) => {
    const hour = toTorontoHour(p.timestamp);
    // endHour is exclusive:
    // { startHour: 7, endHour: 23 } → allows slots starting at 7:00 AM through 10:00 PM
    return hour >= activeHours.startHour && hour < activeHours.endHour;
  });
}

// Applies the same slot scoping used by the optimizer so UI messaging and
// optimization results stay perfectly in sync.
export function getScopedForecastPoints(
  points: ForecastPoint[],
  window: TimeWindowOption = "24",
  activeHours?: ActiveHoursFilter,
  nowIso: string = new Date().toISOString(),
): ForecastPoint[] {
  let scoped = filterFuturePoints(points, nowIso);
  scoped = filterPointsByWindow(scoped, window, nowIso);

  if (activeHours) {
    scoped = filterPointsByActiveHours(scoped, activeHours);
  }

  return scoped;
}

// ─── Main optimizer ───────────────────────────────────────────────────────────
// For each task, finds the lowest-score contiguous window within the scoped forecast.
// Tasks are processed in order; reserved hours are not reused to avoid overlap.
// window defaults to "24" (all available forecast points).
// activeHours is optional — if omitted, all hours of the day are eligible.
export function optimizeScheduleTasks(
  points: ForecastPoint[],
  tasks: SchedulableTask[],
  window: TimeWindowOption = "24",
  activeHours?: ActiveHoursFilter,
): OptimizedTaskResult[] {
  // Step 0-1b: drop started slots, apply time window, then active-hours filter.
  const scopedPoints = getScopedForecastPoints(points, window, activeHours);

  if (!scopedPoints.length || !tasks.length) return [];

  // Pre-compute the global min/max for normalization.
  // Using the full scoped range means every task is scored on the same scale,
  // so savings comparisons are meaningful and consistent across tasks.
  const minCarbon = Math.min(...scopedPoints.map((p) => p.predicted_carbon));
  const maxCarbon = Math.max(...scopedPoints.map((p) => p.predicted_carbon));
  const minPrice = Math.min(
    ...scopedPoints.map((p) => p.predicted_price_cents_per_kwh),
  );
  const maxPrice = Math.max(
    ...scopedPoints.map((p) => p.predicted_price_cents_per_kwh),
  );

  // Tracks which hour indexes are already claimed by a previously scheduled task.
  // We use indexes into scopedPoints (not clock hours) so the logic works
  // regardless of which hours survived the window/active-hours filtering.
  const reservedHourIndexes = new Set<number>();

  return tasks.map((task, i) => {
    // Round up to the nearest whole hour — a 1.5-hour task blocks two forecast slots
    const taskHours = Math.max(1, Math.ceil(task.duration));
    const kwh = resolveKwhEstimate(task);

    type Candidate = {
      startIdx: number;
      avgCarbon: number;
      avgPrice: number;
      score: number; // lower = better (greener + cheaper)
      costDollars: number;
      co2Grams: number;
    };

    // ── Step 2: build feasible candidate windows ─────────────────────────
    // Windows overlapping already-reserved task hours are skipped.
    // Savings are compared against the earliest feasible candidate.
    const candidates: Candidate[] = [];

    for (let start = 0; start <= scopedPoints.length - taskHours; start += 1) {
      const block = scopedPoints.slice(start, start + taskHours);

      // Average carbon and price across all hours in this window
      const avgCarbon =
        block.reduce((s, p) => s + p.predicted_carbon, 0) / block.length;
      const avgPrice =
        block.reduce((s, p) => s + p.predicted_price_cents_per_kwh, 0) /
        block.length;

      // ── Step 3: compute the weighted score ──────────────────────────────
      // Each hour in the block gets a score; we average them.
      // normCarbon and normPrice put both axes on [0,1] so the 0.7/0.3
      // weights actually reflect intent, not just unit magnitude.
      const avgScore =
        block.reduce((sum, p) => {
          const carbonNorm = normalize(
            p.predicted_carbon,
            minCarbon,
            maxCarbon,
          );
          const priceNorm = normalize(
            p.predicted_price_cents_per_kwh,
            minPrice,
            maxPrice,
          );
          return (
            sum +
            (DEFAULT_CARBON_WEIGHT * carbonNorm +
              DEFAULT_PRICE_WEIGHT * priceNorm)
          );
        }, 0) / block.length;

      // Dollar cost and CO₂ mass for this window — used for the savings display
      const costDollars = (avgPrice * kwh) / 100; // ¢/kWh × kWh ÷ 100 = $
      const co2Grams = avgCarbon * kwh; // gCO₂/kWh × kWh = g

      const entry: Candidate = {
        startIdx: start,
        avgCarbon,
        avgPrice,
        score: avgScore,
        costDollars,
        co2Grams,
      };

      // Only non-reserved windows are valid placement candidates
      const blockIndexes = Array.from(
        { length: taskHours },
        (_, j) => start + j,
      );
      if (!blockIndexes.some((idx) => reservedHourIndexes.has(idx))) {
        candidates.push(entry);
      }
    }

    // No valid non-overlapping window found for this task
    if (!candidates.length) {
      return {
        task,
        runAt: "No slot available",
        carbon: 0,
        price: 0,
        savingsDollars: 0,
        co2SavingsGrams: 0,
        baselineRunAt: "",
        hasAlternativeWindow: false,
        roast: "No valid window found with current constraints.",
      };
    }

    // // ── Step 4: pick best and baseline ───────────────────────────────────
    // // Best  = lowest score from non-reserved candidates → where we actually place the task
    // // Baseline = earliest feasible start among candidates
    // const best = candidates.reduce((a, b) => (b.score < a.score ? b : a));
    // const baseline = candidates.reduce((a, b) => (b.startIdx < a.startIdx ? b : a));

    // // ── Step 4 continued: reserve the chosen hours ────────────────────────
    // // Mark all indexes occupied by the best window so subsequent tasks
    // // cannot be placed in overlapping slots.
    // for (let j = 0; j < taskHours; j += 1) {
    //   reservedHourIndexes.add(best.startIdx + j);
    // }

    // const nowIso = new Date().toISOString();
    // const runAt = toTorontoLabel(scopedPoints[best.startIdx].timestamp, nowIso);
    // const baselineRunAt = toTorontoLabel(scopedPoints[baseline.startIdx].timestamp, nowIso);

    // // ── Step 5: compute savings vs earliest feasible start ─────────────────
    // // Math.max(0, ...) guards against floating-point rounding making savings negative
    // return {
    //   task,
    //   runAt,
    //   carbon: best.avgCarbon,
    //   price: best.avgPrice,
    //   savingsDollars: Math.max(0, baseline.costDollars - best.costDollars),
    //   co2SavingsGrams: Math.max(0, baseline.co2Grams - best.co2Grams),
    //   baselineRunAt,
    //   hasAlternativeWindow: candidates.length > 1,
    //   roast: SCHEDULE_ROASTS[i % SCHEDULE_ROASTS.length],
    // };

    // ── Step 4: pick best and worst ───────────────────────────────────────────
    // Best  = lowest score → where we actually schedule the task
    // Worst = highest score → dirtiest + priciest window → used as savings baseline
    const best = candidates.reduce((a, b) => (b.score < a.score ? b : a));
    const worst = candidates.reduce((a, b) => (b.score > a.score ? b : a));

    // ── Step 4 continued: reserve the chosen hours ────────────────────────────
    for (let j = 0; j < taskHours; j += 1) {
      reservedHourIndexes.add(best.startIdx + j);
    }

    const nowIso = new Date().toISOString();
    const runAt = toTorontoLabel(scopedPoints[best.startIdx].timestamp, nowIso);
    const baselineRunAt = toTorontoLabel(
      scopedPoints[worst.startIdx].timestamp,
      nowIso,
    );

    // ── Step 5: compute savings vs worst feasible window ──────────────────────
    return {
      task,
      runAt,
      carbon: best.avgCarbon,
      price: best.avgPrice,
      savingsDollars: Math.max(0, worst.costDollars - best.costDollars),
      co2SavingsGrams: Math.max(0, worst.co2Grams - best.co2Grams),
      baselineRunAt,
      hasAlternativeWindow: candidates.length > 1,
      roast: SCHEDULE_ROASTS[i % SCHEDULE_ROASTS.length],
    };
  });
}
