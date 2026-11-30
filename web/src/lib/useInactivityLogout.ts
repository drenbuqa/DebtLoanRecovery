"use client";

import { useEffect, useRef, useCallback } from "react";
import { auth as authApi } from "@/lib/api";

const TIMEOUT_MS = 30 * 60 * 1000;    // 30 minutes inactive → logout
const WARNING_MS = 25 * 60 * 1000;    // show warning at 25 minutes
const CHECK_INTERVAL_MS = 30 * 1000;  // check every 30 seconds

type Options = {
  onWarning: () => void;   // called at 25 min mark
  onLogout: () => void;    // called just before redirect
  cancelWarning: () => void;
};

export function useInactivityLogout({ onWarning, onLogout, cancelWarning }: Options) {
  const lastActivityRef = useRef(Date.now());
  const warningShownRef = useRef(false);

  const resetTimer = useCallback(() => {
    lastActivityRef.current = Date.now();
    if (warningShownRef.current) {
      warningShownRef.current = false;
      cancelWarning();
    }
  }, [cancelWarning]);

  useEffect(() => {
    const events = ["mousemove", "keydown", "click", "touchstart", "scroll"];
    events.forEach(e => window.addEventListener(e, resetTimer, { passive: true }));

    const interval = setInterval(async () => {
      const idle = Date.now() - lastActivityRef.current;

      if (idle >= TIMEOUT_MS) {
        clearInterval(interval);
        events.forEach(e => window.removeEventListener(e, resetTimer));
        onLogout();
        await authApi.logout().catch(() => {});
        window.location.href = "/login?reason=timeout";
        return;
      }

      if (idle >= WARNING_MS && !warningShownRef.current) {
        warningShownRef.current = true;
        onWarning();
      }
    }, CHECK_INTERVAL_MS);

    return () => {
      clearInterval(interval);
      events.forEach(e => window.removeEventListener(e, resetTimer));
    };
  }, [resetTimer, onWarning, onLogout]);
}
