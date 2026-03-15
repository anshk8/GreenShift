import { Link, useLocation } from "react-router-dom";
const navLinks = [
  { to: "/dashboard", label: "Dashboard" },
  { to: "/forecast", label: "Forecast" },
  { to: "/schedule", label: "Schedule" },
  { to: "/impact", label: "My Impact" },
];

export default function Navbar() {
  const location = useLocation();

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 bg-card border-b border-border h-16 flex items-center px-8">
      <Link to="/dashboard" className="flex items-center gap-2 mr-8">
        <span className="text-2xl">🌿</span>
        <span className="text-xl font-bold text-primary">GreenShift</span>
      </Link>

      <div className="hidden md:flex items-center gap-1 flex-1 justify-center">
        {navLinks.map((link) => (
          <Link
            key={link.to}
            to={link.to}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              location.pathname === link.to
                ? "bg-primary/10 text-primary"
                : "text-muted-foreground hover:text-foreground hover:bg-muted"
            }`}
          >
            {link.label}
          </Link>
        ))}
      </div>

      <div className="flex items-center gap-2 ml-auto">
        <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center text-sm font-semibold text-primary">
          A
        </div>
        <span className="text-sm font-medium hidden lg:block">Ansh Kakkar</span>
      </div>
    </nav>
  );
}
