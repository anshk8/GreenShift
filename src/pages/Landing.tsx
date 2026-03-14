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
          <svg className="w-5 h-5" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
            <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/>
            <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
            <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
            <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
          </svg>
          Sign in with Google
        </Button>

        <p className="text-xs text-muted-foreground mt-4">🔒 Secure · No credit card · Free forever</p>
      </div>
    </div>
  );
}
