import { useMemo } from "react";
import { aiRoasts } from "@/data/mockData";

export default function AIRoastBanner() {
  const roast = useMemo(() => aiRoasts[Math.floor(Math.random() * aiRoasts.length)], []);

  return (
    <div className="bg-card rounded-2xl border-l-4 border-l-clean border border-border p-5 shadow-sm">
      <div className="flex items-start gap-3">
        <span className="text-2xl">🤖</span>
        <div>
          <p className="text-xs font-medium text-muted-foreground mb-1">GreenShift AI says...</p>
          <p className="text-sm italic text-foreground/80">{roast}</p>
        </div>
      </div>
    </div>
  );
}
