// ─── React Query core — manages all data fetching, caching, and background updates ───
import { QueryClient } from "@tanstack/react-query";

// Wraps your app so cached data survives a full page refresh (persists to localStorage)
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";

// The actual "save to localStorage" driver used by PersistQueryClientProvider
import { createSyncStoragePersister } from "@tanstack/query-sync-storage-persister";

import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner"; // Fancy toast notifications (shadcn/sonner)
import { Toaster } from "@/components/ui/toaster";          // Classic toast notifications (shadcn)
import { TooltipProvider } from "@/components/ui/tooltip";  // Enables tooltips anywhere in the app
import Layout from "./components/Layout";
import Landing from "./pages/Landing";
import Dashboard from "./pages/Dashboard";
import Forecast from "./pages/Forecast";
import Schedule from "./pages/Schedule";
import Impact from "./pages/Impact";
import NotFound from "./pages/NotFound";


//NOTE: Fed this file to AI for comments so we understand the cahcing mechanism

// ─── 1. Create the React Query client (brain of all data fetching) ───────────────────
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30 * 1000,         // Data is "fresh" for 30s — won't refetch during this window
      gcTime: 30 * 60 * 1000,       // Keep unused data in memory for 30min before garbage collecting
      refetchOnWindowFocus: false,  // Don't re-hit your API just because user switches tabs
      refetchOnMount: false,        // Don't refetch if cached data already exists when component mounts
      retry: 1,                     // On failure, retry the request once before showing an error
    },
  },
});


// ─── 2. Safety check — are we in a real browser with localStorage available? ─────────
// This matters because during SSR (server-side rendering) or certain test environments,
// `window` doesn't exist and accessing it would crash the app.
const isBrowser =
  typeof window !== "undefined" && typeof window.localStorage !== "undefined";


// ─── 3. noopPersister — a "do nothing" fallback persister ────────────────────────────
// "noop" = No Operation. All 3 methods are empty async functions.
// This is used when we're NOT in a real browser (e.g. SSR, tests, server build).
// Instead of crashing trying to access localStorage, we just silently do nothing.
const noopPersister = {
  persistClient: async () => {},        // Called to SAVE cache → does nothing
  restoreClient: async () => undefined, // Called to LOAD cache → returns nothing
  removeClient: async () => {},         // Called to DELETE cache → does nothing
};


// ─── 4. queryPersister — picks the real or fake persister depending on environment ───
// If we're in a real browser → use localStorage under the key "greenshift-react-query-cache"
// If we're NOT in a browser   → use noopPersister so nothing breaks
const queryPersister = isBrowser
  ? createSyncStoragePersister({
      storage: window.localStorage,
      key: "greenshift-react-query-cache", // The localStorage key where the whole cache is stored
    })
  : noopPersister;


// ─── 5. App — root component, wraps everything ───────────────────────────────────────
const App = () => (

  // Provides React Query + persistence to the entire app.
  // maxAge: 2hrs means if you refresh the page, cached API data is reused for up to 2 hours
  // before being treated as stale and re-fetched from your backend.
  <PersistQueryClientProvider
    client={queryClient}
    persistOptions={{
      persister: queryPersister,
      maxAge: 2 * 60 * 60 * 1000, // 2 hours in milliseconds
    }}
  >
    <TooltipProvider>  {/* Makes shadcn <Tooltip> components work anywhere below */}
      <Toaster />       {/* Renders toast notification popups (shadcn classic) */}
      <Sonner />        {/* Renders toast notification popups (sonner — nicer style) */}

      <BrowserRouter>   {/* Enables URL-based routing */}
        <Routes>
          <Route path="/"  element={<Landing />} />   {/* Public landing page, no layout chrome */}

          {/* All these routes share the Layout wrapper (navbar, sidebar, etc.) */}
          <Route element={<Layout />}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/forecast"  element={<Forecast />} />
            <Route path="/schedule"  element={<Schedule />} />
            <Route path="/impact"    element={<Impact />} />
          </Route>

          <Route path="*" element={<NotFound />} />  {/* Catch-all 404 page */}
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </PersistQueryClientProvider>
);

export default App;
