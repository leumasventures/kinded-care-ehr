import { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Sidebar, { navItems } from "./Sidebar";
import { logAudit } from "../../services/audit";
import { refreshSettings } from "../../services/hospital";
import { priceListApi } from "../../services/priceList";
import Header from "./Header";
import IdleSignOut from "./IdleSignOut";
import { EmergencyBanner } from "./EmergencyAccess";

export default function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const { pathname } = useLocation();

  // Some forms read the price list and billing defaults at once, so both are loaded before any page is shown.
  // If the server can't be reached the pages open anyway, with whatever list this tab already had.
  useEffect(() => {
    let alive = true;
    Promise.all([priceListApi.list().catch(() => undefined), refreshSettings(true)])
      .finally(() => alive && setReady(true));
    return () => {
      alive = false;
    };
  }, []);

  // Record which areas of the system people open.
  useEffect(() => {
    const match = navItems
      .filter((i) => (i.path === "/" ? pathname === "/" : pathname.startsWith(i.path)))
      .sort((a, b) => b.path.length - a.path.length)[0];
    logAudit({ action: "View", module: match?.label ?? "App", summary: `Opened ${match?.label ?? pathname}` });
  }, [pathname]);

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex min-w-0 flex-1 flex-col">
        <EmergencyBanner />
        <Header onMenuClick={() => setSidebarOpen(true)} />
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          {ready && <IdleSignOut />}
          {ready ? <Outlet /> : <p className="text-sm text-slate-500">Loading…</p>}
        </main>
      </div>
    </div>
  );
}