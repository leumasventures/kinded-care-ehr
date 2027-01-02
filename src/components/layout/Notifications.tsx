import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { AlertTriangle, Bell } from "lucide-react";
import { api } from "../../services/api";

type Alert = { key: string; text: string; to: string; urgent: boolean };

/** The bell. Reads the alerts on each page change and when opened, never on a timer, so an idle screen stays idle. */
export default function Notifications() {
  const { pathname } = useLocation();
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      setAlerts((await api.get<{ alerts: Alert[] }>("/notifications")).alerts);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    setOpen(false);
    void load();
  }, [pathname, load]);

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("mousedown", away);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("mousedown", away);
      window.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <div ref={box} className="relative">
      <button
        onClick={() => {
          if (!open) void load();
          setOpen(!open);
        }}
        aria-label={alerts.length ? `Notifications: ${alerts.length}` : "Notifications"}
        aria-expanded={open}
        className="relative rounded-full p-2 text-slate-600 hover:bg-slate-100"
      >
        <Bell size={20} />
        {alerts.length > 0 && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-red-500" />}
      </button>
      {open && (
        <div className="absolute right-0 z-30 mt-2 w-72 rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
          {failed && <p role="alert" className="px-4 py-2 text-sm text-rose-700">Couldn't check for alerts.</p>}
          {!failed && !alerts.length && <p className="px-4 py-3 text-sm text-slate-500">Nothing needs your attention.</p>}
          {alerts.map((a) => (
            <Link key={a.key} to={a.to} onClick={() => setOpen(false)} className={`flex items-start gap-2 px-4 py-2.5 text-sm hover:bg-slate-50 ${a.urgent ? "font-medium text-rose-700" : "text-slate-700"}`}>
              {a.urgent && <AlertTriangle size={16} className="mt-0.5 shrink-0" />}
              {a.text}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
