"use client";
import { useCallback, useSyncExternalStore } from "react";

/**
 * True on phones (below Tailwind's `md`, 768px).
 * The phone screens are separate from the desktop ones: everything that depends on this
 * is off on a desktop window, so the desktop layout is not affected.
 * The answer is already right on the first render in the browser (no desktop flash).
 */
export function useIsMobile(breakpoint = 768) {
  const query = `(max-width: ${breakpoint - 1}px)`;
  const subscribe = useCallback((onChange: () => void) => {
    const list = window.matchMedia(query);
    list.addEventListener("change", onChange);
    return () => list.removeEventListener("change", onChange);
  }, [query]);
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);
}
