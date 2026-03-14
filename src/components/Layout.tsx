import { Outlet } from "react-router-dom";
import Navbar from "./Navbar";

export default function Layout() {
  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="pt-16 px-4 md:px-8 py-6 max-w-[1400px] mx-auto">
        <Outlet />
      </main>
    </div>
  );
}
