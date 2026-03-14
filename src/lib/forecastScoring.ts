import type { ForecastPoint } from "@/api/endpoints/forecast";

export const TORONTO_TIMEZONE = "America/Toronto";
export const DEFAULT_CARBON_WEIGHT = 0.7;
export const DEFAULT_PRICE_WEIGHT = 0.3;

export type UsageStatus = "GOOD" | "MODERATE" | "BAD";
export type UsageVariant = "clean" | "moderate" | "dirty";

export interface ScoredWindow {
  time: string;
  startLabel: string;
  endLabel: string;
  avgCarbon: number;
  avgPrice: number;
  score: number;
}

interface ScoreOptions {
  windowHours: number;
  stepHours?: number;
  carbonWeight?: number;
  priceWeight?: number;
  timeZone?: string;
}

export const normalize = (value: number, min: number, max: number): number => {
  if (max === min) return 0.5;
  return (value - min) / (max - min);
};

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
    const endDate = new Date(block[block.length - 1].timestamp);
    endDate.setHours(endDate.getHours() + 1);
    const endLabel = endDate.toLocaleTimeString("en-US", {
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

export function pickBestWindow(windows: ScoredWindow[]): ScoredWindow | null {
  if (!windows.length) return null;
  return windows.reduce((best, current) => (current.score < best.score ? current : best));
}

export function classifyWindowsByScore<T extends ScoredWindow>(
  windows: T[],
): Array<T & { status: UsageStatus; variant: UsageVariant }> {
  if (!windows.length) return [];

  const minScore = Math.min(...windows.map((w) => w.score));
  const maxScore = Math.max(...windows.map((w) => w.score));

  return windows.map((w) => {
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
