import { useEffect, useRef, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { hasStoredSession, refreshSession } from "../../services/api";
import { IDLE_NOTICE_KEY, sessionTimeoutMins } from "../../services/hospital";

const ACTIVITY_KEY = "hms_active_at";
const KEEP_ALIVE_MS = 5 * 60_000;
const WARN_MS = 60_000;

const read = () => {
  try {
    return Number(sessionStorage.getItem(ACTIVITY_KEY)) || 0;
  } catch {
    return 0;
  }
};
const write = (at: number) => {
  try {
    sessionStorage.setItem(ACTIVITY_KEY, String(at));
  } catch {
    /* storage blocked: the time is still kept in memory */
  }
};

/** Signs out someone who has not touched the keyboard, mouse or screen for the time set in Settings. */
export default function IdleSignOut() {
  const { logout } = useAuth();
  const [warning, setWarning] = useState(false);
  const last = useRef(read() || Date.now());
  const keptAt = useRef(Date.now());
  const leaving = useRef(false);
  const touch = useRef(() => {});

  useEffect(() => {
    const limit = () => sessionTimeoutMins() * 60_000;

    const leave = () => {
      if (leaving.current) return;
      leaving.current = true;
      try {
        sessionStorage.removeItem(ACTIVITY_KEY);
        sessionStorage.setItem(IDLE_NOTICE_KEY, String(sessionTimeoutMins()));
      } catch {
        /* the sign-in screen just won't say why */
      }
      void logout();
    };

    // Checked before counting the new activity: the first mouse move after a computer sleeps must not revive the session.
    const active = () => {
      const now = Date.now();
      if (now - last.current >= limit()) return leave();
      if (now - last.current > 1000) {
        last.current = now;
        write(now);
      }
      setWarning(false);
    };
    touch.current = active;

    const check = () => {
      const now = Date.now();
      const idle = now - last.current;
      if (idle >= limit()) return leave();
      setWarning(idle >= limit() - WARN_MS);
      // Someone can type for a long time without saving anything. Tell the server they are still here.
      if (now - keptAt.current >= KEEP_ALIVE_MS && last.current > keptAt.current) {
        keptAt.current = now;
        void refreshSession().then((user) => {
          if (!user && !hasStoredSession()) void logout();
        });
      }
    };

    const events = ["mousedown", "mousemove", "keydown", "touchstart", "wheel"] as const;
    events.forEach((e) => window.addEventListener(e, active, { passive: true }));
    check();
    const timer = window.setInterval(check, 5000);
    return () => {
      events.forEach((e) => window.removeEventListener(e, active));
      window.clearInterval(timer);
    };
  }, [logout]);

  if (!warning) return null;
  return (
    <div role="alertdialog" aria-label="You are about to be signed out" className="fixed inset-x-4 bottom-4 z-50 mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-slate-800 shadow-lg">
      <span>You will be signed out in under a minute. Unsaved work will be lost.</span>
      <button onClick={() => touch.current()} className="shrink-0 rounded-lg bg-blue-600 px-3 py-1.5 font-medium text-white hover:bg-blue-700">Stay signed in</button>
    </div>
  );
}
