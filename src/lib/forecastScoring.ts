import type { ForecastPoint } from "@/api/endpoints/forecast";

// Canonical timezone for all Ontario grid time display
export const TORONTO_TIMEZONE = "America/Toronto";
// 70/30 weighting: carbon impact matters more than price
export const DEFAULT_CARBON_WEIGHT = 0.7;
export const DEFAULT_PRICE_WEIGHT = 0.3;

// Human-readable label shown on the UI (GOOD / MODERATE / BAD)
export type UsageStatus = "GOOD" | "MODERATE" | "BAD";
// CSS variant name used by Badge and chart coloring
export type UsageVariant = "clean" | "moderate" | "dirty";

// A scored time block with its display labels and weighted composite score
export interface ScoredWindow {
  time: string;
  startLabel: string;
  endLabel: string;
  avgCarbon: number;
  avgPrice: number;
  score: number; // lower = greener & cheaper
}

// Config for buildScoredWindows — controls window size, step, and scoring weights
interface ScoreOptions {
  windowHours: number;     // how many hours each window covers
  stepHours?: number;      // how far to advance between windows (1 = sliding, N = non-overlapping)
  carbonWeight?: number;
  priceWeight?: number;
  timeZone?: string;
}

// Maps a value into [0, 1] relative to the observed min/max; returns 0.5 if all values are equal
export const normalize = (value: number, min: number, max: number): number => {
  if (max === min) return 0.5;
  return (value - min) / (max - min);
};

// Converts a UTC ISO timestamp to a human-readable hour string in the given timezone (e.g. "3 PM" or "3:00 PM")
export const formatHourLabel = (
  isoUtc: string,
  timeZone = TORONTO_TIMEZONE,
  includeMinutes = false,
): string => {
  return new Date(isoUtc).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: includeMinutes ? "2-digit" : undefined,
    hour12: true,
    timeZone,
  });
};

// Slides a window of `windowHours` across the forecast, scoring each block by weighted carbon + price
export function buildScoredWindows(
  points: ForecastPoint[],
  {
    windowHours,
    stepHours = 1,
    carbonWeight = DEFAULT_CARBON_WEIGHT,
    priceWeight = DEFAULT_PRICE_WEIGHT,
    timeZone = TORONTO_TIMEZONE,
  }: ScoreOptions,
): ScoredWindow[] {
  if (windowHours <= 0 || stepHours <= 0 || points.length < windowHours) {
    return [];
  }

  const minCarbon = Math.min(...points.map((p) => p.predicted_carbon));
  const maxCarbon = Math.max(...points.map((p) => p.predicted_carbon));
  const minPrice = Math.min(...points.map((p) => p.predicted_price_cents_per_kwh));
  const maxPrice = Math.max(...points.map((p) => p.predicted_price_cents_per_kwh));

  const windows: ScoredWindow[] = [];

  for (let i = 0; i <= points.length - windowHours; i += stepHours) {
    const block = points.slice(i, i + windowHours);

    const avgCarbon = block.reduce((sum, p) => sum + p.predicted_carbon, 0) / block.length;
    const avgPrice = block.reduce((sum, p) => sum + p.predicted_price_cents_per_kwh, 0) / block.length;

    const avgScore = block.reduce((sum, p) => {
      const carbonNorm = normalize(p.predicted_carbon, minCarbon, maxCarbon);
      const priceNorm = normalize(p.predicted_price_cents_per_kwh, minPrice, maxPrice);
      return sum + (carbonWeight * carbonNorm + priceWeight * priceNorm);
    }, 0) / block.length;

    const startLabel = formatHourLabel(block[0].timestamp, timeZone, true);
    // Add one hour to the last slot's start time to get the true end boundary (UTC-safe, no setHours)
    const endMs = new Date(block[block.length - 1].timestamp).getTime() + (60 * 60 * 1000);
    const endLabel = new Date(endMs).toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      timeZone,
    });

    windows.push({
      time: `${startLabel} - ${endLabel}`,
      startLabel,
      endLabel,
      avgCarbon,
      avgPrice,
      score: avgScore,
    });
  }

  return windows;
}

// Returns the single window with the lowest (best) composite score
export function pickBestWindow(windows: ScoredWindow[]): ScoredWindow | null {
  if (!windows.length) return null;
  return windows.reduce((best, current) => (current.score < best.score ? current : best));
}

// Labels each window GOOD / MODERATE / BAD based on its percentile rank within the current set
export function classifyWindowsByScore<T extends ScoredWindow>(
  windows: T[],
): Array<T & { status: UsageStatus; variant: UsageVariant }> {
  if (!windows.length) return [];

  const minScore = Math.min(...windows.map((w) => w.score));
  const maxScore = Math.max(...windows.map((w) => w.score));

  return windows.map((w) => {
    // Normalize score within today's range so thresholds are always relative, not absolute
    const scoreNorm = normalize(w.score, minScore, maxScore);
    if (scoreNorm <= 0.33) {
      return { ...w, status: "GOOD" as const, variant: "clean" as const };
    }
    if (scoreNorm <= 0.66) {
      return { ...w, status: "MODERATE" as const, variant: "moderate" as const };
    }
    return { ...w, status: "BAD" as const, variant: "dirty" as const };
  });
}
