"use client";

import { ReactNode, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  /** Stays at the bottom while the content scrolls (e.g. the confirm button). */
  footer?: ReactNode;
  /** Small link on the right of the title, e.g. "Pastro". */
  action?: { label: string; onClick: () => void };
}

/** The phone's bottom sheet: slides up, scrolls inside, closes by dragging the handle down. */
export function Sheet({ open, onClose, title, subtitle, children, footer, action }: SheetProps) {
  const [mounted, setMounted] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; at: number } | null>(null);

  useEffect(() => setMounted(true), []);
  // Close the keyboard of whatever was focused behind the sheet
  useEffect(() => { if (open) (document.activeElement as HTMLElement | null)?.blur(); }, [open]);

  if (!open || !mounted) return null;

  function start(e: React.TouchEvent) {
    drag.current = { y: e.touches[0].clientY, at: Date.now() };
    if (panel.current) { panel.current.style.animation = "none"; panel.current.style.transition = "none"; }
  }
  function move(e: React.TouchEvent) {
    if (!drag.current || !panel.current) return;
    const dy = Math.max(0, e.touches[0].clientY - drag.current.y);
    panel.current.style.transform = `translateY(${dy}px)`;
  }
  function end(e: React.TouchEvent) {
    if (!drag.current || !panel.current) return;
    const dy = e.changedTouches[0].clientY - drag.current.y;
    const fast = dy / Math.max(1, Date.now() - drag.current.at) > 0.5;
    drag.current = null;
    panel.current.style.transition = "transform 0.22s cubic-bezier(0.32,0.72,0,1)";
    if (dy > panel.current.offsetHeight * 0.3 || (fast && dy > 30)) {
      panel.current.style.transform = "translateY(100%)";
      setTimeout(onClose, 200);
    } else {
      panel.current.style.transform = "translateY(0)";
    }
  }

  return createPortal(
    // data-date-picker-panel: a sheet opened from inside another picker must not count as "outside" it
    <div className="m-sheet fixed inset-0 z-[140] flex flex-col justify-end" data-date-picker-panel="true"
      onClick={(e) => e.stopPropagation()} onMouseDown={(e) => e.stopPropagation()}>
      <div className="absolute inset-0 bg-gray-900/40 animate-backdrop-in" onClick={onClose} />
      <div ref={panel} role="dialog" aria-modal="true"
        className="relative flex max-h-[88dvh] w-full flex-col rounded-t-3xl bg-white shadow-2xl"
        style={{ animation: "sheet-in 0.26s cubic-bezier(0.32,0.72,0,1)" }}>
        <div className="shrink-0 touch-none" onTouchStart={start} onTouchMove={move} onTouchEnd={end}>
          <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-gray-300" />
          <div className="flex min-h-[52px] items-center gap-3 px-5">
            <div className="min-w-0 flex-1 py-1.5">
              {title && <h3 className="text-[17px] font-semibold leading-snug text-gray-900">{title}</h3>}
              {subtitle && <p className="text-[13px] leading-snug text-gray-500">{subtitle}</p>}
            </div>
            {action && (
              <button type="button" onClick={action.onClick} className="h-10 px-2 text-[14px] font-semibold text-brand-600">
                {action.label}
              </button>
            )}
            <button type="button" onClick={onClose} aria-label="Mbyll"
              className="-mr-1.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-500">
              <X size={17} />
            </button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain border-t border-gray-100"
          style={footer ? undefined : { paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 12px)" }}>
          {children}
        </div>
        {footer && (
          <div className="shrink-0 border-t border-gray-100 px-4 pt-3"
            style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 12px)" }}>
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
