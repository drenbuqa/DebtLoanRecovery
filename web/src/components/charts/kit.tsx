"use client";

/**
 * Shared design kit for the Performance and Analytics charts:
 * cards, animated numbers, toggles, tooltips, loading and empty states.
 * One look everywhere: soft white cards, violet brand accent, smooth entrance animations.
 */

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Info } from "lucide-react";

// ── Formatting ──────────────────────────────────────────────────────────────

export function fmtEuroCompact(v: number): string {
  const n = Math.abs(v);
  const sign = v < 0 ? "-" : "";
  if (n >= 1_000_000) return `${sign}€${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 10_000) return `${sign}€${Math.round(n / 1_000)}k`;
  if (n >= 1_000) return `${sign}€${(n / 1_000).toFixed(1)}k`;
  return `${sign}€${Math.round(n)}`;
}
export const fmtEuroFull = (v: number) =>
  new Intl.NumberFormat("sq-AL", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(v);
export const fmtInt = (v: number) => Math.round(v).toLocaleString();
export const fmtPct = (v: number, digits = 0) => `${v.toFixed(digits)}%`;

export function shortPersonName(full: string): string {
  const parts = full.trim().split(/\s+/);
  return parts.length > 1 ? `${parts[0]} ${parts[1][0]}.` : parts[0];
}

// ── Motion ──────────────────────────────────────────────────────────────────

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const on = () => setReduced(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduced;
}

/** Counts up smoothly to `value` whenever it changes. */
export function AnimatedNumber({ value, format = fmtInt, duration = 900 }: {
  value: number; format?: (v: number) => string; duration?: number;
}) {
  const reduced = usePrefersReducedMotion();
  const [shown, setShown] = useState(reduced ? value : 0);
  const from = useRef(0);
  useEffect(() => {
    if (reduced) { setShown(value); return; }
    const start = performance.now();
    const origin = from.current;
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      const current = origin + (value - origin) * eased;
      setShown(current);
      from.current = current;
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration, reduced]);
  return <>{format(shown)}</>;
}

/** True one frame after mount — lets CSS widths animate from 0. */
export function useMounted(delay = 60): boolean {
  const [m, setM] = useState(false);
  useEffect(() => { const t = setTimeout(() => setM(true), delay); return () => clearTimeout(t); }, [delay]);
  return m;
}

// ── Palette ─────────────────────────────────────────────────────────────────

export const TONES = {
  emerald: { solid: "#059669", mid: "#10b981", light: "#6ee7b7", soft: "#d1fae5", text: "text-emerald-700", bg: "bg-emerald-50" },
  violet:  { solid: "#6d28d9", mid: "#8b5cf6", light: "#c4b5fd", soft: "#ede9fe", text: "text-violet-700",  bg: "bg-violet-50" },
  amber:   { solid: "#d97706", mid: "#f59e0b", light: "#fcd34d", soft: "#fef3c7", text: "text-amber-700",   bg: "bg-amber-50" },
  orange:  { solid: "#ea580c", mid: "#f97316", light: "#fdba74", soft: "#ffedd5", text: "text-orange-700",  bg: "bg-orange-50" },
  rose:    { solid: "#e11d48", mid: "#f43f5e", light: "#fda4af", soft: "#ffe4e6", text: "text-rose-700",    bg: "bg-rose-50" },
  red:     { solid: "#b91c1c", mid: "#dc2626", light: "#fca5a5", soft: "#fee2e2", text: "text-red-700",     bg: "bg-red-50" },
  slate:   { solid: "#475569", mid: "#64748b", light: "#cbd5e1", soft: "#f1f5f9", text: "text-slate-700",   bg: "bg-slate-50" },
} as const;
export type Tone = keyof typeof TONES;

// ── Card ────────────────────────────────────────────────────────────────────

export function InfoHint({ text }: { text: string }) {
  return (
    <span className="relative group inline-flex">
      <button type="button" aria-label="Si ta lexoj këtë grafik"
        className="p-1 max-md:p-2 max-md:-m-1 rounded-full text-gray-300 hover:text-brand-600 hover:bg-brand-50 focus:text-brand-600 focus:outline-none transition-colors">
        <Info size={13} />
      </button>
      <span role="tooltip"
        className="pointer-events-none absolute right-0 top-full mt-1.5 z-30 w-64 rounded-xl bg-gray-900 px-3 py-2.5 text-[11.5px] leading-relaxed text-gray-100 opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 group-focus-within:opacity-100 group-focus-within:translate-y-0 transition-all duration-200 shadow-xl">
        {text}
      </span>
    </span>
  );
}

export function ChartCard({
  title, subtitle, icon, info, right, actions, children, delay = 0, className = "", bodyClassName = "",
}: {
  title: string; subtitle?: string; icon?: React.ReactNode; info?: string;
  right?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode;
  delay?: number; className?: string; bodyClassName?: string;
}) {
  return (
    <section
      className={`chart-rise bg-white rounded-2xl border border-gray-200/80 flex flex-col ${className}`}
      style={{ animationDelay: `${delay}ms`, boxShadow: "0 1px 2px rgba(16,24,40,0.04), 0 10px 28px -14px rgba(16,24,40,0.10)" }}>
      <header className="px-5 pt-4 pb-3 flex items-start justify-between gap-3 max-md:flex-wrap max-md:px-4">
        <div className="flex items-start gap-3 min-w-0 max-md:flex-1">
          {icon && <div className="w-9 h-9 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center shrink-0">{icon}</div>}
          <div className="min-w-0">
            <h3 className="text-[14px] font-semibold text-gray-900 leading-tight">{title}</h3>
            {subtitle && <p className="text-[12px] text-gray-400 mt-0.5 leading-snug">{subtitle}</p>}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0 max-md:contents">
          {actions && <div className="contents max-md:order-last max-md:block max-md:w-full">{actions}</div>}
          {right && <div className="text-right">{right}</div>}
          {info && <InfoHint text={info} />}
        </div>
      </header>
      <div className={`flex-1 min-h-0 px-3 pb-4 ${bodyClassName}`}>{children}</div>
    </section>
  );
}

/** Big number shown at the right of a card header. */
export function HeaderStat({ value, label, tone = "violet" }: { value: React.ReactNode; label: string; tone?: Tone }) {
  return (
    <div>
      <div className="text-[19px] font-bold leading-tight tabular" style={{ color: TONES[tone].solid }}>{value}</div>
      <div className="text-[11px] text-gray-400 mt-0.5">{label}</div>
    </div>
  );
}

// ── Toggle (sliding pill) ───────────────────────────────────────────────────

export function SegmentToggle<T extends string>({ value, options, onChange }: {
  value: T; options: { value: T; label: string }[]; onChange: (v: T) => void;
}) {
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <div className="relative grid bg-gray-100 rounded-lg p-0.5" style={{ gridTemplateColumns: `repeat(${options.length}, 1fr)` }}>
      <span aria-hidden className="absolute top-0.5 bottom-0.5 rounded-md bg-white shadow-sm transition-transform duration-300 ease-out"
        style={{ width: `calc((100% - 4px) / ${options.length})`, left: 2, transform: `translateX(${index * 100}%)` }} />
      {options.map((o) => (
        <button key={o.value} type="button" onClick={() => onChange(o.value)}
          className={`relative z-10 px-3 py-1 max-md:py-2 max-md:text-[13px] text-[11.5px] font-medium whitespace-nowrap transition-colors ${o.value === value ? "text-gray-900" : "text-gray-500 hover:text-gray-700"}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

// ── Tooltip shell ───────────────────────────────────────────────────────────

export function TooltipShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-gray-900/95 backdrop-blur px-3 py-2 text-white shadow-2xl border border-white/10 min-w-[120px]">
      {children}
    </div>
  );
}

type Tip = { x: number; y: number; body: React.ReactNode };

/** Next to the mouse, flipped when it would leave the screen. Drawn on the page itself,
    so no card can move it, clip it or cover it. */
function FloatingTip({ x, y, body }: Tip) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    const left = x + 14 + width > window.innerWidth - 8 ? x - 14 - width : x + 14;
    const top = y + 14 + height > window.innerHeight - 8 ? y - 14 - height : y + 14;
    el.style.left = `${Math.max(8, left)}px`;
    el.style.top = `${Math.max(8, top)}px`;
    el.style.visibility = "visible";
  });
  return createPortal(
    <div ref={ref} data-tip className="fixed z-[200] pointer-events-none whitespace-nowrap" style={{ left: 0, top: 0, visibility: "hidden" }}>
      <TooltipShell>{body}</TooltipShell>
    </div>,
    document.body,
  );
}

/** The hover box of the charts that are not drawn by recharts: put `tipProps(…)` on a row and `tipNode` anywhere. */
export function useHoverTip() {
  const [tip, setTip] = useState<Tip | null>(null);
  const open = tip !== null;
  useEffect(() => {
    if (!open) return;
    const hide = () => setTip(null); // on phones there is no "mouse left", so scrolling closes it
    window.addEventListener("scroll", hide, true);
    window.addEventListener("touchstart", hide, true); // a tap elsewhere closes it too
    return () => {
      window.removeEventListener("scroll", hide, true);
      window.removeEventListener("touchstart", hide, true);
    };
  }, [open]);
  const show = (e: React.MouseEvent, body: React.ReactNode) => setTip({ x: e.clientX, y: e.clientY, body });
  const hide = () => setTip(null);
  const tipProps = (body: React.ReactNode) => ({ onMouseMove: (e: React.MouseEvent) => show(e, body), onMouseLeave: hide });
  return { tipProps, show, hide, tipNode: tip && <FloatingTip {...tip} /> };
}

// ── States ──────────────────────────────────────────────────────────────────

export function ChartSkeleton({ height = 260, bars = 12 }: { height?: number; bars?: number }) {
  return (
    <div className="px-3 flex items-end gap-2" style={{ height }} aria-busy="true">
      {Array.from({ length: bars }).map((_, i) => (
        <div key={i} className="flex-1 rounded-t-lg chart-shimmer" style={{ height: `${30 + ((i * 37) % 55)}%` }} />
      ))}
    </div>
  );
}

export function EmptyChart({ text = "Nuk ka të dhëna për këtë periudhë", height = 220 }: { text?: string; height?: number }) {
  return (
    <div className="flex flex-col items-center justify-center text-center gap-2" style={{ height }}>
      <div className="w-10 h-10 rounded-2xl bg-gray-100 flex items-center justify-center text-gray-300">
        <Info size={18} />
      </div>
      <p className="text-[12.5px] text-gray-400 max-w-[240px]">{text}</p>
    </div>
  );
}

// ── KPI tile ────────────────────────────────────────────────────────────────

export function KpiTile({ label, value, format, sub, icon, tone = "violet", loading, delay = 0, href, onClick, delta }: {
  label: string; value: number | string; format?: (v: number) => string; sub?: string;
  icon?: React.ReactNode; tone?: Tone; loading?: boolean; delay?: number; href?: string; onClick?: () => void;
  /** change against the previous period; `unit` "%" for amounts, "pikë" for percentages */
  delta?: { value: number | null; unit?: "%" | "pikë" };
}) {
  const t = TONES[tone];
  const body = (
    <div className="chart-rise bg-white rounded-2xl border border-gray-200/80 px-4 py-3.5 h-full"
      style={{ animationDelay: `${delay}ms`, boxShadow: "0 1px 2px rgba(16,24,40,0.04), 0 8px 22px -14px rgba(16,24,40,0.10)" }}>
      {loading ? (
        <>
          <div className="h-2.5 w-24 rounded chart-shimmer mb-3" />
          <div className="h-7 w-20 rounded chart-shimmer mb-2" />
          <div className="h-2 w-28 rounded chart-shimmer" />
        </>
      ) : (
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[10.5px] font-semibold text-gray-400 uppercase tracking-wide">{label}</div>
            <div className="text-[24px] font-bold text-gray-900 tabular leading-none mt-2">
              {typeof value === "number" ? <AnimatedNumber value={value} format={format} /> : value}
            </div>
            {sub && <div className="text-[11.5px] text-gray-400 mt-2 leading-snug">{sub}</div>}
            {delta && delta.value !== null && (
              <div className="text-[11px] mt-1 leading-snug" title="Krahasuar me periudhën paraprake">
                <span className={`font-semibold ${delta.value > 0 ? "text-emerald-600" : delta.value < 0 ? "text-rose-600" : "text-gray-400"}`}>
                  {delta.value > 0 ? "▲" : delta.value < 0 ? "▼" : "="} {Math.abs(delta.value)}{delta.unit === "pikë" ? " pikë" : "%"}
                </span>
                <span className="text-gray-400"> ndaj periudhës paraprake</span>
              </div>
            )}
          </div>
          {icon && <div className={`w-9 h-9 rounded-xl ${t.bg} ${t.text} flex items-center justify-center shrink-0`}>{icon}</div>}
        </div>
      )}
    </div>
  );
  if (href) return <a href={href} className="block">{body}</a>;
  if (onClick) return <button type="button" onClick={onClick} className="block w-full text-left">{body}</button>;
  return body;
}
