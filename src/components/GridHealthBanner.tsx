type GridStatus = "clean" | "moderate" | "dirty";

const statusConfig: Record<GridStatus, { bg: string; text: string; message: string }> = {
  clean: {
    bg: "bg-clean/10 border-clean/30",
    text: "text-clean",
    message: "🌿 Grid Status: CLEAN — Ontario's grid is running mostly nuclear and hydro. Great time to use power!",
  },
  moderate: {
    bg: "bg-moderate/10 border-moderate/30",
    text: "text-moderate",
    message: "⚡ Grid Status: MODERATE — Gas plants are 14% of Ontario's mix right now. Consider shifting heavy loads to after 10 PM.",
  },
  dirty: {
    bg: "bg-dirty/10 border-dirty/30",
    text: "text-dirty",
    message: "🔴 Grid Status: HIGH DEMAND — Gas peakers are firing. Avoid heavy appliances until after 8 PM.",
  },
};

export default function GridHealthBanner({ status = "moderate" }: { status?: GridStatus }) {
  const config = statusConfig[status];
  return (
    <div className={`w-full rounded-2xl border px-6 py-4 ${config.bg}`}>
      <p className={`text-sm font-medium ${config.text}`}>{config.message}</p>
    </div>
  );
}
