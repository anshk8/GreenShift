import { Button } from "@/components/ui/button";
import { useNavigate } from "react-router-dom";

export default function Landing() {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-card flex items-center justify-center relative overflow-hidden">
      {/* Blurred background preview */}
      <div className="absolute inset-0 opacity-40 blur-sm pointer-events-none">
        <div className="w-full h-full bg-gradient-to-br from-background via-card to-secondary" />
        <div className="absolute top-20 left-10 right-10 grid grid-cols-3 gap-4 opacity-60">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-32 rounded-2xl bg-background border border-border" />
          ))}
          <div className="col-span-3 h-48 rounded-2xl bg-background border border-border" />
        </div>
      </div>

      <div className="relative z-10 text-center px-6 max-w-lg">
        <span className="text-6xl mb-6 block">🌿</span>
        <h1 className="text-4xl md:text-5xl font-extrabold text-foreground mb-3">GreenShift</h1>
        <p className="text-lg text-muted-foreground mb-8">
          Shift when you use power. Save money. Save the planet.
        </p>

        <Button
          variant="greenOutline"
          size="lg"
          className="h-14 px-8 rounded-2xl text-base gap-3"
          onClick={() => navigate("/dashboard")}
        >
          Get Started
        </Button>

       
      </div>
    </div>
  );
}
