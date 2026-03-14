import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { recentActivity, savingsOverTimeCumulative } from "@/data/mockData";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from "recharts";

const heroStats = [
  { emoji: "💰", label: "Money Saved", value: "$12.40", color: "text-primary" },
  { emoji: "🌿", label: "CO₂ Avoided", value: "8.4 kg", color: "text-primary" },
  { emoji: "⚡", label: "Tasks Optimized", value: "23", color: "text-foreground" },
  { emoji: "🏆", label: "Green Score", value: "84/100", color: "text-moderate", hasRing: true },
];

const equivalents = [
  { emoji: "🌳", text: "= 0.4 trees planted for a year" },
  { emoji: "🚗", text: "= 34 km not driven" },
  { emoji: "📱", text: "= 1,200 phone charges" },
  { emoji: "✈️", text: "= 8 min less flight time" },
];

const investmentData = [
  { year: "2027", amount: "$152" },
  { year: "2028", amount: "$318" },
  { year: "2030", amount: "$694" },
];

export default function Impact() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Your GreenShift Impact</h1>
        <p className="text-sm text-muted-foreground">Every optimized load is a small win for your wallet and the planet.</p>
      </div>

      {/* Hero Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {heroStats.map((s) => (
          <Card key={s.label} className="rounded-2xl shadow-sm border-border">
            <CardContent className="pt-6 text-center">
              <span className="text-3xl">{s.emoji}</span>
              <p className={`text-3xl font-bold mt-2 ${s.color}`}>{s.value}</p>
              <p className="text-xs text-muted-foreground mt-1">{s.label}</p>
              {s.hasRing && (
                <div className="w-16 h-16 mx-auto mt-2 relative">
                  <svg viewBox="0 0 36 36" className="w-full h-full">
                    <path d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="hsl(var(--border))" strokeWidth="3" />
                    <path d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="hsl(var(--moderate))" strokeWidth="3" strokeDasharray="84, 100" strokeLinecap="round" />
                  </svg>
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Carbon Equivalents */}
      <Card className="rounded-2xl shadow-sm border-border bg-background">
        <CardContent className="pt-6">
          <p className="text-base font-bold text-foreground mb-4">What Does 8.4 kg CO₂ Actually Mean?</p>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {equivalents.map((e, i) => (
              <div key={i} className="flex items-center gap-2 bg-card rounded-2xl p-3 border border-border">
                <span className="text-xl">{e.emoji}</span>
                <span className="text-sm text-foreground">{e.text}</span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Bottom row */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Investment Projection */}
        <Card className="rounded-2xl shadow-sm border-border">
          <CardContent className="pt-6">
            <p className="text-base font-bold text-foreground">💸 What If You Invested Your Savings?</p>
            <p className="text-xs text-muted-foreground mt-1">Your $12.40 saved this month, invested in an S&P 500 index fund at 10% annual return:</p>
            <div className="mt-4 space-y-2">
              {investmentData.map((d) => (
                <div key={d.year} className="flex justify-between items-center px-4 py-2 rounded-xl bg-background">
                  <span className="text-sm font-medium text-foreground">By {d.year}</span>
                  <span className="text-sm font-bold text-primary">{d.amount}</span>
                </div>
              ))}
            </div>
            <p className="text-xs italic text-muted-foreground mt-3">Based on 10% average annual S&P 500 return, monthly compounding</p>
            <p className="text-sm font-medium text-primary mt-2">Keep going — you're on track to save $148/year 🎯</p>
          </CardContent>
        </Card>

        {/* Savings Over Time */}
        <Card className="rounded-2xl shadow-sm border-border">
          <CardHeader>
            <CardTitle className="text-base font-bold">Savings Over Time</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={250}>
              <LineChart data={savingsOverTimeCumulative}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(141,79%,85%)" />
                <XAxis dataKey="day" tick={{ fontSize: 10 }} />
                <YAxis yAxisId="money" tick={{ fontSize: 10 }} />
                <YAxis yAxisId="co2" orientation="right" tick={{ fontSize: 10 }} />
                <Tooltip />
                <Legend />
                <Line yAxisId="money" type="monotone" dataKey="moneySaved" stroke="#16a34a" strokeWidth={2} name="💰 Money Saved ($)" dot={false} />
                <Line yAxisId="co2" type="monotone" dataKey="co2Avoided" stroke="#0d9488" strokeWidth={2} name="🌿 CO₂ Avoided (kg)" dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Recent Activity Table */}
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
                {recentActivity.map((row, i) => (
                  <tr key={i} className={`border-b border-border ${i % 2 === 1 ? "bg-background" : "bg-card"}`}>
                    <td className="py-3 flex items-center gap-2"><span className="text-primary">✅</span>{row.task}</td>
                    <td className="py-3">{row.time}</td>
                    <td className="py-3">{row.carbon} gCO₂/kWh</td>
                    <td className="py-3">{row.price}</td>
                    <td className="py-3 text-primary font-medium">{row.saved}</td>
                    <td className="py-3 text-primary font-medium">{row.co2Saved}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
