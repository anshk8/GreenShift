import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { getActivity, type CommittedTask } from "@/lib/scheduleOptimizer";
import { useImpactFacts } from "@/hooks/useImpactFacts";
import type { ImpactFactsRequest } from "@/api/endpoints/impact";

type SavingsPoint = {
  day: string;
  moneySaved: number;
  co2Avoided: number;
};

function formatMoney(value: number): string {
  return `$${value.toFixed(2)}`;
}

function parseFact(fact: string): { emoji: string; text: string } {
  const trimmed = fact.trim();
  const parts = trimmed.split("=");
  if (parts.length >= 2) {
    const left = parts[0].trim();
    const right = parts.slice(1).join("=").trim();
    return { emoji: left || "🌿", text: right || trimmed };
  }
  return { emoji: "🌿", text: trimmed };
}

export default function Impact() {
  const [activity, setActivity] = useState<CommittedTask[]>([]);

  useEffect(() => {
    const refresh = () => setActivity(getActivity());
    refresh();
    window.addEventListener("storage", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  const derived = useMemo(() => {
    const totalMoneySaved = activity.reduce((sum, a) => sum + a.savingsDollars, 0);
    const totalCo2SavedKg = activity.reduce((sum, a) => sum + a.co2SavingsGrams, 0) / 1000;
    const tasksOptimized = activity.length;

    const byDay = new Map<string, { money: number; co2Kg: number }>();
    const sortedAsc = [...activity].sort(
      (a, b) => new Date(a.committedAt).getTime() - new Date(b.committedAt).getTime(),
    );

    for (const item of sortedAsc) {
      const d = new Date(item.committedAt);
      const key = new Intl.DateTimeFormat("en-CA", {
        year: "numeric", month: "2-digit", day: "2-digit",
      }).format(d);
      const existing = byDay.get(key);
      if (existing) {
        existing.money += item.savingsDollars;
        existing.co2Kg += item.co2SavingsGrams / 1000;
      } else {
        byDay.set(key, { money: item.savingsDollars, co2Kg: item.co2SavingsGrams / 1000 });
      }
    }

    const dayKeys = Array.from(byDay.keys()).sort();
    let runningMoney = 0;
    let runningCo2 = 0;
    const savingsOverTimeCumulative: SavingsPoint[] = dayKeys.map((key) => {
      const bucket = byDay.get(key);
      const [yearStr, monthStr, dayStr] = key.split("-");
      const dayDate = new Date(Number(yearStr), Number(monthStr) - 1, Number(dayStr));
      const day = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(dayDate);
      const dailyMoney = bucket?.money ?? 0;
      const dailyCo2 = bucket?.co2Kg ?? 0;
      runningMoney += dailyMoney;
      runningCo2 += dailyCo2;
      return {
        day,
        moneySaved: Number(runningMoney.toFixed(2)),
        co2Avoided: Number(runningCo2.toFixed(3)),
      };
    });

    const recent = [...activity].sort(
      (a, b) => new Date(b.committedAt).getTime() - new Date(a.committedAt).getTime(),
    );

    const nowYear = new Date().getFullYear();
    const annualRate = 0.10;
    const monthlyRate = annualRate / 12;
    const investmentData = [1, 3, 5].map((years) => {
      const n = years * 12;
      const amount = totalMoneySaved * Math.pow(1 + monthlyRate, n);
      return { year: String(nowYear + years), amount };
    });

    return {
      totalMoneySaved, totalCo2SavedKg, tasksOptimized,
      savingsOverTimeCumulative, recent, investmentData,
    };
  }, [activity]);

  const impactFactsPayload = useMemo<ImpactFactsRequest | null>(() => {
    if (activity.length === 0) return null;
    return {
      total_money_saved: Number(derived.totalMoneySaved.toFixed(2)),
      total_co2_saved_kg: Number(derived.totalCo2SavedKg.toFixed(3)),
      tasks_optimized: derived.tasksOptimized,
    };
  }, [activity.length, derived.totalMoneySaved, derived.totalCo2SavedKg, derived.tasksOptimized]);

  const {
    data: impactFacts,
    loading: factsLoading,
    error: factsError,
    refresh: refreshFacts,
  } = useImpactFacts(impactFactsPayload);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Your GreenShift Impact</h1>
        <p className="text-sm text-muted-foreground">
          Every optimized load is a small win for your wallet and the planet.
        </p>
      </div>

      {activity.length === 0 ? (
        <Card className="rounded-2xl shadow-sm border-border">
          <CardContent className="pt-10 pb-10 text-center">
            <div className="text-5xl">🌱</div>
            <p className="text-xl font-bold text-foreground mt-4">No committed tasks yet</p>
            <p className="text-sm text-muted-foreground mt-2">
              Go to the Scheduler, pick an appliance, and click Add to Calendar to start tracking your impact.
            </p>
            <Button asChild variant="greenShimmer" size="lg" className="mt-6 rounded-2xl">
              <Link to="/schedule">Go To Scheduler</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* ── Row 1: Hero stat cards ── */}
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            <Card className="rounded-2xl shadow-sm border-border">
              <CardContent className="pt-6 text-center">
                <span className="text-3xl">💰</span>
                <p className="text-3xl font-bold mt-2 text-primary">{formatMoney(derived.totalMoneySaved)}</p>
                <p className="text-xs text-muted-foreground mt-1">Money Saved</p>
              </CardContent>
            </Card>

            <Card className="rounded-2xl shadow-sm border-border">
              <CardContent className="pt-6 text-center">
                <span className="text-3xl">🌿</span>
                <p className="text-3xl font-bold mt-2 text-primary">{derived.totalCo2SavedKg.toFixed(2)} kg</p>
                <p className="text-xs text-muted-foreground mt-1">CO₂ Avoided</p>
              </CardContent>
            </Card>

            <Card className="rounded-2xl shadow-sm border-border col-span-2 md:col-span-1">
              <CardContent className="pt-6 text-center">
                <span className="text-3xl">⚡</span>
                <p className="text-3xl font-bold mt-2 text-foreground">{derived.tasksOptimized}</p>
                <p className="text-xs text-muted-foreground mt-1">Tasks Optimized</p>
              </CardContent>
            </Card>
          </div>

          {/* ── Row 2: AI equivalencies (full width) ── */}
          <Card className="rounded-2xl shadow-sm border-border bg-background">
            <CardContent className="pt-6">
              <p className="text-base font-bold text-foreground mb-4">
                What Does {derived.totalCo2SavedKg.toFixed(2)} kg CO₂ Actually Mean?
              </p>
              {factsLoading ? (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {[...Array(4)].map((_, i) => (
                    <div key={i} className="animate-pulse h-16 bg-muted rounded-2xl" />
                  ))}
                </div>
              ) : factsError ? (
                <div className="flex items-center gap-4">
                  <p className="text-sm text-muted-foreground">Could not load AI equivalents: {factsError}</p>
                  <Button variant="greenOutline" size="sm" onClick={refreshFacts}>Retry</Button>
                </div>
              ) : impactFacts?.facts?.length ? (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {impactFacts.facts.map((fact, idx) => {
                    const parsed = parseFact(fact);
                    return (
                      <div
                        key={`${idx}-${fact}`}
                        className="flex items-start gap-2 bg-card rounded-2xl p-3 border border-border"
                      >
                        <span className="text-xl shrink-0">{parsed.emoji}</span>
                        <span className="text-sm text-foreground leading-snug">= {parsed.text}</span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No AI equivalents available yet.</p>
              )}
            </CardContent>
          </Card>

          {/* ── Row 3: Investment card (full width) ── */}
          <Card className="rounded-2xl shadow-sm border-border">
            <CardContent className="pt-6">
              <div className="flex flex-col md:flex-row md:items-start md:gap-10">
                {/* Left: heading + description */}
                <div className="md:w-1/3 mb-4 md:mb-0">
                  <p className="text-base font-bold text-foreground">💸 What If You Invested Your Savings?</p>
                  <p className="text-xs text-muted-foreground mt-2">
                    Your {formatMoney(derived.totalMoneySaved)} saved so far, invested at 10% annual
                    return with monthly compounding:
                  </p>
                  <p className="text-xs italic text-muted-foreground mt-3">
                    Based on 10% average annual S&P 500 return, monthly compounding.
                  </p>
                  <p className="text-sm font-medium text-primary mt-2">
                    Keep going — your momentum compounds over time.
                  </p>
                </div>

                {/* Right: projection rows */}
                <div className="md:w-2/3 grid grid-cols-3 gap-3">
                  {derived.investmentData.map((d) => (
                    <div
                      key={d.year}
                      className="flex flex-col items-center justify-center rounded-2xl border border-border bg-background py-4 px-3 text-center"
                    >
                      <p className="text-xs text-muted-foreground mb-1">By {d.year}</p>
                      <p className="text-2xl font-bold text-primary">{formatMoney(d.amount)}</p>
                    </div>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* ── Row 4: Recent activity table (full width) ── */}
          <Card className="rounded-2xl shadow-sm border-border">
            <CardHeader>
              <CardTitle className="text-base font-bold">Recent Activity</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left">
                      <th className="pb-3 font-medium text-muted-foreground">Task</th>
                      <th className="pb-3 font-medium text-muted-foreground">Scheduled Time</th>
                      <th className="pb-3 font-medium text-muted-foreground">Carbon</th>
                      <th className="pb-3 font-medium text-muted-foreground">Price</th>
                      <th className="pb-3 font-medium text-muted-foreground">$ Saved</th>
                      <th className="pb-3 font-medium text-muted-foreground">CO₂ Saved</th>
                    </tr>
                  </thead>
                  <tbody>
                    {derived.recent.map((row, i) => (
                      <tr
                        key={row.id}
                        className={`border-b border-border ${i % 2 === 1 ? "bg-background" : "bg-card"}`}
                      >
                        <td className="py-3 flex items-center gap-2">
                          <span className="text-primary">✅</span>
                          {row.emoji} {row.task}
                        </td>
                        <td className="py-3">{row.scheduledAt}</td>
                        <td className="py-3">{row.carbonGco2PerKwh.toFixed(1)} gCO₂/kWh</td>
                        <td className="py-3">{row.pricePerKwh.toFixed(1)}¢/kWh</td>
                        <td className="py-3 text-primary font-medium">{formatMoney(row.savingsDollars)}</td>
                        <td className="py-3 text-primary font-medium">{row.co2SavingsGrams.toFixed(1)} g</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
