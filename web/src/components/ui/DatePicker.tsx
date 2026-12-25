"use client";

import { MONTHS_FULL, MONTHS_SHORT, fmtDate } from "@/lib/date";
import { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, CalendarDays, X } from "lucide-react";
import { useIsMobile } from "@/lib/useIsMobile";
import { Sheet } from "@/components/mobile/Sheet";

interface DatePickerProps {
  value: string; // "YYYY-MM-DD"
  onChange: (val: string) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  minDate?: string; // "YYYY-MM-DD" — dates before this are disabled
}

const DAYS = ["Hë","Ma","Më","En","Pr","Sh","Di"];

type View = "day" | "month" | "year";

function parseDate(val: string): Date | null {
  if (!val) return null;
  const [y, m, d] = val.slice(0, 10).split("-").map(Number); // also accepts "2026-12-25T00:00:00Z"
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

function formatDisplay(val: string): string {
  const d = parseDate(val);
  if (!d) return "";
  return fmtDate(d, "short");
}

function toValue(y: number, m: number, d: number): string {
  return `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

// Build a decade block starting from a rounded base
function decadeStart(year: number) { return Math.floor(year / 10) * 10; }

/** Height of the desktop panel; the calendar is always this tall, so the arrows never move while you click them. */
const PANEL_HEIGHT = 336;
const PANEL_WIDTH = 272;

/** An arrow in the calendar header. Single arrows move one month, double arrows one year (or ten). */
function Arrow({ icon: Icon, label, onClick, disabled }: {
  icon: typeof ChevronLeft; label: string; onClick: () => void; disabled?: boolean;
}) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} title={label}
      className="max-md:w-11 max-md:h-11 w-7 h-7 shrink-0 rounded-lg flex items-center justify-center text-gray-500 hover:bg-gray-100 hover:text-gray-800 transition-colors disabled:opacity-25 disabled:pointer-events-none">
      <Icon size={15} />
    </button>
  );
}

const titleButton = "max-md:h-11 max-md:text-[16px] px-1.5 py-1 rounded-md text-[13px] font-semibold text-gray-800 hover:bg-brand-50 hover:text-brand-700 transition-colors";

export function DatePicker({ value, onChange, placeholder = "Zgjidhni datën", className = "", disabled = false, minDate }: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>("day");
  const [panelStyle, setPanelStyle] = useState<React.CSSProperties>({});
  const ref = useRef<HTMLDivElement>(null);      // trigger wrapper
  const panelRef = useRef<HTMLDivElement>(null); // portal panel
  const today = new Date();
  const isMobile = useIsMobile();
  const selected = parseDate(value);

  const [viewYear, setViewYear] = useState(selected?.getFullYear() ?? today.getFullYear());
  const [viewMonth, setViewMonth] = useState(selected?.getMonth() ?? today.getMonth());

  useEffect(() => {
    if (!open) return;
    // Escape goes back one step (years → days), then closes — without also closing a window behind
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      if (view === "day") setOpen(false); else setView("day");
    }
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [open, view]);

  useEffect(() => {
    function handler(e: MouseEvent) {
      const target = e.target as Node;
      // Close only if the click is outside BOTH the trigger and the portal panel
      if (
        ref.current && !ref.current.contains(target) &&
        panelRef.current && !panelRef.current.contains(target)
      ) {
        setOpen(false);
        setView("day");
      }
    }
    if (open && !isMobile) {
      document.addEventListener("mousedown", handler);
      function reposition() {
        if (ref.current) updatePanelStyle(ref.current.getBoundingClientRect());
      }
      window.addEventListener("scroll", reposition, true);
      window.addEventListener("resize", reposition);
      return () => {
        document.removeEventListener("mousedown", handler);
        window.removeEventListener("scroll", reposition, true);
        window.removeEventListener("resize", reposition);
      };
    }
    return () => document.removeEventListener("mousedown", handler);
  }, [open, isMobile]);

  // under the field, above it when there is no room, and never outside the window
  function updatePanelStyle(rect: DOMRect) {
    const below = rect.bottom + 4;
    const above = rect.top - 4 - PANEL_HEIGHT;
    const top = below + PANEL_HEIGHT <= window.innerHeight - 8 ? below
      : above >= 8 ? above
      : Math.max(8, window.innerHeight - PANEL_HEIGHT - 8);
    setPanelStyle({
      position: "fixed",
      zIndex: 9999,
      width: PANEL_WIDTH,
      left: Math.max(8, Math.min(rect.left, window.innerWidth - PANEL_WIDTH - 8)),
      top,
    });
  }

  function openCalendar() {
    if (disabled) return;
    if (open) { close(); return; }
    const s = parseDate(value);
    setViewYear(s?.getFullYear() ?? today.getFullYear());
    setViewMonth(s?.getMonth() ?? today.getMonth());
    setView("day");
    if (ref.current) updatePanelStyle(ref.current.getBoundingClientRect());
    setOpen(true);
  }

  function close() { setOpen(false); setView("day"); }

  // ── Moving around ───────────────────────────────────────────
  function shift(months: number) {
    const d = new Date(viewYear, viewMonth + months, 1);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
  }

  function pickDay(day: number) {
    if (isBeforeMin(day)) return;
    onChange(toValue(viewYear, viewMonth, day));
    close();
  }

  const firstDay = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const offset = (firstDay + 6) % 7;
  const dayCells: (number | null)[] = [
    ...Array(offset).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  while (dayCells.length < 42) dayCells.push(null); // always six weeks: the same height every month

  const isToday = (d: number) =>
    d === today.getDate() && viewMonth === today.getMonth() && viewYear === today.getFullYear();
  const isSelected = (d: number) =>
    !!selected && d === selected.getDate() && viewMonth === selected.getMonth() && viewYear === selected.getFullYear();
  const minParsed = parseDate(minDate ?? "");
  const isBeforeMin = (d: number) => !!minParsed && new Date(viewYear, viewMonth, d) < minParsed;
  // a whole month / year that lies before the earliest allowed date
  const monthTooEarly = (y: number, m: number) => !!minParsed && new Date(y, m + 1, 0) < minParsed;
  const yearTooEarly = (y: number) => !!minParsed && y < minParsed.getFullYear();
  const todayTooEarly = !!minParsed && new Date(today.getFullYear(), today.getMonth(), today.getDate()) < minParsed;

  // ── Year view ──────────────────────────────────────────────
  const ds = decadeStart(viewYear);
  // Show 12 years: ds-1 … ds+10 (one before and one after the decade for context)
  const yearRange = Array.from({ length: 12 }, (_, i) => ds - 1 + i);

  function pickYear(y: number) {
    setViewYear(y);
    setView("month");
  }

  return (
    <div ref={ref} className={`relative ${className}`}>
      {/* Trigger */}
      <button
        type="button"
        disabled={disabled}
        onClick={openCalendar}
        className={`max-md:h-11 max-md:rounded-xl max-md:text-[15px] w-full h-[34px] flex items-center justify-between gap-2 px-3 text-[13px] rounded-lg border transition-all text-left
          ${open
            ? "border-brand-400 shadow-[0_0_0_3px_rgba(167,139,250,0.15)] bg-white"
            : "border-gray-200 bg-white hover:border-gray-300"
          }
          ${disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}
      >
        <span className={`truncate flex-1 text-left ${value ? "text-gray-900" : "text-gray-400"}`}>
          {value ? formatDisplay(value) : placeholder}
        </span>
        <span className="flex items-center gap-0.5 shrink-0">
          {value && !disabled && (
            <span
              role="button"
              tabIndex={-1}
              onMouseDown={(e) => { e.stopPropagation(); e.preventDefault(); onChange(""); }}
              className="max-md:hidden w-4 h-4 flex items-center justify-center rounded text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
            >
              <X size={11} />
            </span>
          )}
          <CalendarDays size={13} className="text-gray-400" />
        </span>
      </button>

      {/* Dropdown — rendered in a portal so it escapes modal overflow clipping.
          On phones the same calendar opens in a bottom sheet. */}
      {(() => {
        if (!open || typeof document === "undefined") return null;
        const calendar = (<>
          {/* Header: « year   ‹ month   Month Year   month ›   year » */}
          <div className="flex items-center mb-3">
            {view === "year"
              ? <Arrow icon={ChevronsLeft} label="10 vite më parë" onClick={() => shift(-120)} disabled={yearTooEarly(ds - 1)} />
              : <Arrow icon={ChevronsLeft} label="Viti i kaluar" onClick={() => shift(-12)} disabled={yearTooEarly(viewYear - 1)} />}
            {view === "day"
              ? <Arrow icon={ChevronLeft} label="Muaji i kaluar" onClick={() => shift(-1)} disabled={monthTooEarly(viewYear, viewMonth - 1)} />
              : <span className="max-md:w-11 w-7 shrink-0" />}
            <div className="flex-1 min-w-0 flex items-center justify-center whitespace-nowrap">
              {view === "day" && (
                <>
                  <button type="button" onClick={() => setView("month")} aria-label="Zgjidhni muajin" className={titleButton}>{MONTHS_FULL[viewMonth]}</button>
                  <button type="button" onClick={() => setView("year")} aria-label="Zgjidhni vitin" className={titleButton}>{viewYear}</button>
                </>
              )}
              {view === "month" && <button type="button" onClick={() => setView("year")} aria-label="Zgjidhni vitin" className={titleButton}>{viewYear}</button>}
              {view === "year" && <span className="max-md:text-[16px] text-[13px] font-semibold text-gray-800">{ds} – {ds + 9}</span>}
            </div>
            {view === "day"
              ? <Arrow icon={ChevronRight} label="Muaji tjetër" onClick={() => shift(1)} />
              : <span className="max-md:w-11 w-7 shrink-0" />}
            {view === "year"
              ? <Arrow icon={ChevronsRight} label="10 vite më pas" onClick={() => shift(120)} />
              : <Arrow icon={ChevronsRight} label="Viti tjetër" onClick={() => shift(12)} />}
          </div>

          <div className="h-[272px] max-md:h-[364px] flex flex-col">
            {/* ── DAY VIEW ── */}
            {view === "day" && (
              <>
                <div className="grid grid-cols-7 mb-1">
                  {DAYS.map(d => (
                    <div key={d} className="max-md:text-[12px] text-center text-[10px] font-semibold text-gray-400 py-0.5">{d}</div>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-y-0.5">
                  {dayCells.map((day, i) => {
                    if (!day) return <div key={i} className="max-md:h-11 h-8" />;
                    const sel = isSelected(day);
                    const tod = isToday(day);
                    const dis = isBeforeMin(day);
                    return (
                      <button key={i} type="button" onClick={() => pickDay(day)} disabled={dis}
                        className={`max-md:h-11 max-md:text-[15px] h-8 w-full flex items-center justify-center text-[12px] tabular-nums rounded-lg transition-colors
                          ${dis
                            ? "text-gray-300 cursor-not-allowed"
                            : sel
                            ? "bg-brand-600 text-white font-semibold"
                            : tod
                            ? "text-brand-700 font-semibold bg-brand-50 hover:bg-brand-100"
                            : "text-gray-700 hover:bg-gray-100"
                          }`}>
                        {day}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-auto pt-2 border-t border-gray-100 flex justify-between items-center">
                  <button type="button" disabled={todayTooEarly} onClick={() => {
                    onChange(toValue(today.getFullYear(), today.getMonth(), today.getDate()));
                    close();
                  }} className="max-md:h-11 max-md:px-3 max-md:text-[15px] px-2 py-1 rounded-md text-[12px] text-brand-600 hover:bg-brand-50 font-medium transition-colors disabled:opacity-30 disabled:pointer-events-none">
                    Sot
                  </button>
                  {value && (
                    <button type="button" onClick={() => { onChange(""); close(); }}
                      className="max-md:h-11 max-md:px-3 max-md:text-[15px] px-2 py-1 rounded-md text-[12px] text-gray-400 hover:bg-gray-100 hover:text-gray-600 transition-colors">
                      Pastro
                    </button>
                  )}
                </div>
              </>
            )}

            {/* ── MONTH VIEW ── */}
            {view === "month" && (
              <div className="grid flex-1 grid-cols-3 grid-rows-4 gap-1.5">
                {MONTHS_SHORT.map((m, i) => {
                  const isChosen = selected && i === selected.getMonth() && viewYear === selected.getFullYear();
                  const isThisMonth = i === today.getMonth() && viewYear === today.getFullYear();
                  return (
                    <button key={m} type="button" onClick={() => { setViewMonth(i); setView("day"); }} disabled={monthTooEarly(viewYear, i)}
                      className={`max-md:text-[15px] rounded-lg text-[12.5px] font-medium transition-colors disabled:opacity-30 disabled:pointer-events-none
                        ${isChosen
                          ? "bg-brand-600 text-white"
                          : isThisMonth
                          ? "bg-brand-50 text-brand-700 font-semibold"
                          : "text-gray-700 hover:bg-gray-100"
                        }`}>
                      {m}
                    </button>
                  );
                })}
              </div>
            )}

            {/* ── YEAR VIEW ── */}
            {view === "year" && (
              <div className="grid flex-1 grid-cols-3 grid-rows-4 gap-1.5">
                {yearRange.map(y => {
                  const isSelectedYear = selected && y === selected.getFullYear();
                  const isThisYear = y === today.getFullYear();
                  const outOfDecade = y < ds || y > ds + 9;
                  return (
                    <button key={y} type="button" onClick={() => pickYear(y)} disabled={yearTooEarly(y)}
                      className={`max-md:text-[15px] rounded-lg text-[12.5px] font-medium tabular-nums transition-colors disabled:opacity-30 disabled:pointer-events-none
                        ${isSelectedYear
                          ? "bg-brand-600 text-white"
                          : isThisYear
                          ? "bg-brand-50 text-brand-700 font-semibold"
                          : outOfDecade
                          ? "text-gray-300 hover:bg-gray-50"
                          : "text-gray-700 hover:bg-gray-100"
                        }`}>
                      {y}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </>);
        if (isMobile) return (
          <Sheet open onClose={close} title="Zgjidhni datën">
            <div ref={panelRef} className="px-4 py-3">{calendar}</div>
          </Sheet>
        );
        return createPortal(
          <div ref={panelRef} style={panelStyle} data-date-picker-panel="true" className="bg-white border border-gray-200 rounded-xl shadow-2xl p-3">
            {calendar}
          </div>,
          document.body
        );
      })()}
    </div>
  );
}
