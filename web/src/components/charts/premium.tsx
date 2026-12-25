"use client";

/**
 * The charts of the Performance and Analytics pages.
 *  - MonthlyBarChart   : 12 months of collections (€) or number of payments
 *  - OfficerBarChart   : one bar per officer (collections / activities), "you" highlighted
 *  - OutcomeDonut      : result of the activities (contacted with promise, refused …)
 *  - OverdueMonitor    : clients whose follow-up / promise / late / failed date has passed
 *  - PaymentHistoryChart : clients grouped by payment history, and who paid this month
 */

import React, { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bar, BarChart, CartesianGrid, Cell, LabelList, Pie, PieChart, ReferenceLine,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { ArrowUpRight, CalendarClock, AlertTriangle, ClockAlert, FileWarning, TrendingDown, TrendingUp } from "lucide-react";
import { useIsMobile } from "@/lib/useIsMobile";
import {
  AnimatedNumber, ChartSkeleton, EmptyChart, TONES, Tone, TooltipShell, fmtEuroCompact, fmtEuroFull, fmtInt,
  fmtPct, shortPersonName, useHoverTip, useMounted, usePrefersReducedMotion,
} from "./kit";

const AXIS_TEXT = "#9ca3af";
/** Hover boxes go above the rest of the card. */
const TIP_LAYER = { zIndex: 30, outline: "none" } as const;
const GRID = "#eef0f4";

/** Width of an element, kept up to date (for hiding crowded labels on small screens). */
function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(800);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

function gradientDefs(id: string, tone: Tone) {
  const t = TONES[tone];
  return (
    <defs>
      <linearGradient id={`${id}-cur`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor={t.mid} />
        <stop offset="100%" stopColor={t.solid} />
      </linearGradient>
      <linearGradient id={`${id}-past`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor={t.light} stopOpacity={0.95} />
        <stop offset="100%" stopColor={t.light} stopOpacity={0.55} />
      </linearGradient>
    </defs>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// 1) 12-month bars
// ════════════════════════════════════════════════════════════════════════════

export type MonthPoint = { key: string; label: string; sub?: string; fullLabel: string; value: number; isCurrent?: boolean };

export function MonthlyBarChart({ data, kind, tone = "emerald", loading, height = 280, valueLabel, unit = "month" }: {
  data: MonthPoint[]; kind: "money" | "count"; tone?: Tone; loading?: boolean; height?: number; valueLabel: string;
  /** what one bar stands for */
  unit?: "month" | "week";
}) {
  const words = unit === "week"
    ? { current: "Java aktuale (në vazhdim)", average: "Mesatarja javore", change: "nga java e kaluar" }
    : { current: "Muaji aktual (në vazhdim)", average: "Mesatarja mujore", change: "nga muaji i kaluar" };
  const id = useId().replace(/:/g, "");
  const reduced = usePrefersReducedMotion();
  const [wrap, width] = useWidth<HTMLDivElement>();
  const isMobile = useIsMobile();
  const fmt = kind === "money" ? fmtEuroCompact : fmtInt;
  const fmtFull = kind === "money" ? fmtEuroFull : (v: number) => `${fmtInt(v)} pagesa`;

  if (loading) return <ChartSkeleton height={height} />;
  if (data.length === 0 || data.every((d) => d.value === 0)) return <EmptyChart height={height} text="Ende nuk ka pagesa të regjistruara në këtë periudhë" />;

  const nonZero = data.filter((d) => d.value > 0);
  const avg = nonZero.length >= 3 ? nonZero.reduce((s, d) => s + d.value, 0) / nonZero.length : null;
  const max = Math.max(...data.map((d) => d.value));
  const crowded = isMobile ? data.length > 7 : width < 560;

  return (
    <div ref={wrap}>
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 22, right: 8, left: 8, bottom: 0 }} barCategoryGap="18%">
          {gradientDefs(id, tone)}
          <CartesianGrid vertical={false} stroke={GRID} strokeDasharray="4 4" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: AXIS_TEXT }} interval={0} dy={6} />
          <YAxis hide domain={[0, max * 1.12]} />
          <Tooltip wrapperStyle={TIP_LAYER} cursor={{ fill: "rgba(124,58,237,0.06)", radius: 8 }} content={(p: any) => {
            if (!p.active || !p.payload?.length) return null;
            const d: MonthPoint = p.payload[0].payload;
            const i = data.findIndex((x) => x.key === d.key);
            const prev = i > 0 ? data[i - 1].value : 0;
            const delta = prev > 0 ? ((d.value - prev) / prev) * 100 : null;
            return (
              <TooltipShell>
                <div className="text-[11px] text-gray-400">{d.fullLabel}</div>
                <div className="text-[16px] font-bold tabular mt-0.5">{fmtFull(d.value)}</div>
                {delta !== null && (
                  <div className={`text-[11px] mt-1 flex items-center gap-1 ${delta >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                    {delta >= 0 ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
                    {delta >= 0 ? "+" : ""}{delta.toFixed(0)}% {words.change}
                  </div>
                )}
                {d.isCurrent && <div className="text-[10.5px] text-gray-400 mt-1">{words.current}</div>}
              </TooltipShell>
            );
          }} />
          {avg !== null && (
            <ReferenceLine y={avg} stroke={TONES[tone].mid} strokeDasharray="5 5" strokeOpacity={0.6} />
          )}
          <Bar dataKey="value" radius={[9, 9, 3, 3]} maxBarSize={42} isAnimationActive={!reduced} animationDuration={1000} animationEasing="ease-out" name={valueLabel}>
            {data.map((d) => <Cell key={d.key} fill={`url(#${id}-${d.isCurrent ? "cur" : "past"})`} />)}
            <LabelList dataKey="value" position="top" fontSize={10.5} fontWeight={600} fill="#6b7280"
              formatter={(v: any) => (v > 0 && (!crowded || v === max) ? fmt(v) : "")} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
    <div className="flex items-center justify-between gap-3 px-3 pt-1 text-[11px] text-gray-400 max-md:flex-wrap max-md:gap-y-1">
      <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: TONES[tone].mid }} />{words.current}</span>
      {avg !== null && <span className="flex items-center gap-1.5"><span className="w-4 border-t-2 border-dashed" style={{ borderColor: TONES[tone].mid }} />{words.average} <b className="text-gray-600">{fmt(avg)}</b></span>}
    </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// 2) One bar per officer
// ════════════════════════════════════════════════════════════════════════════

export type OfficerRow = { id: string; name: string; office?: string | null; value: number; detail?: string };

export function OfficerBarChart({ rows, meId, kind, tone, loading, valueLabel }: {
  rows: OfficerRow[]; meId?: string; kind: "money" | "count"; tone: Tone; loading?: boolean; valueLabel: string;
}) {
  const id = useId().replace(/:/g, "");
  const reduced = usePrefersReducedMotion();
  const [wrap, width] = useWidth<HTMLDivElement>();
  const isMobile = useIsMobile();
  const fmt = kind === "money" ? fmtEuroCompact : fmtInt;
  const sorted = [...rows].sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
  const ROW = 36;
  const height = Math.max(180, sorted.length * ROW + 16);
  const narrow = isMobile || width < 440;

  if (loading) return <ChartSkeleton height={220} bars={8} />;
  if (sorted.length === 0) return <EmptyChart text="Nuk ka oficerë për t'u shfaqur" />;
  const total = sorted.reduce((s, r) => s + r.value, 0);
  const max = Math.max(...sorted.map((r) => r.value), 1);

  const Tick = (p: any) => {
    const row = sorted.find((r) => r.id === p.payload.value);
    if (!row) return null;
    const rank = sorted.findIndex((r) => r.id === row.id) + 1;
    const isMe = row.id === meId;
    const label = narrow ? shortPersonName(row.name) : row.name;
    return (
      <g transform={`translate(${p.x},${p.y})`}>
        <text x={-(narrow ? 112 : 162)} y={4} fontSize={11} fontWeight={700} fill={rank === 1 && row.value > 0 ? TONES[tone].solid : "#cbd5e1"}>{rank}</text>
        <text x={-(narrow ? 98 : 146)} y={4} fontSize={12} fontWeight={isMe ? 700 : 500} fill={isMe ? TONES[tone].solid : "#374151"}>
          {label.length > (narrow ? 13 : 20) ? `${label.slice(0, narrow ? 12 : 19)}…` : label}
        </text>
        {isMe && (
          <g transform="translate(-30,-8)">
            <rect width={24} height={16} rx={8} fill={TONES[tone].soft} />
            <text x={12} y={11.5} textAnchor="middle" fontSize={9.5} fontWeight={700} fill={TONES[tone].solid}>Ju</text>
          </g>
        )}
      </g>
    );
  };

  return (
    <div ref={wrap} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={sorted} layout="vertical" margin={{ top: 4, right: 52, left: narrow ? 118 : 168, bottom: 4 }} barCategoryGap="22%">
          {gradientDefs(id, tone)}
          <CartesianGrid horizontal={false} stroke={GRID} strokeDasharray="4 4" />
          <XAxis type="number" hide domain={[0, max * 1.05]} />
          <YAxis type="category" dataKey="id" tickLine={false} axisLine={false} width={1} tick={Tick as any} interval={0} />
          <Tooltip wrapperStyle={TIP_LAYER} cursor={{ fill: "rgba(124,58,237,0.05)", radius: 8 }} content={(p: any) => {
            if (!p.active || !p.payload?.length) return null;
            const r: OfficerRow = p.payload[0].payload;
            const share = total > 0 ? (r.value / total) * 100 : 0;
            return (
              <TooltipShell>
                <div className="text-[12px] font-semibold">{r.name}{r.id === meId ? " (Ju)" : ""}</div>
                {r.office && <div className="text-[11px] text-gray-400">{r.office}</div>}
                <div className="text-[15px] font-bold tabular mt-1">{kind === "money" ? fmtEuroFull(r.value) : `${fmtInt(r.value)} ${valueLabel}`}</div>
                {r.detail && <div className="text-[11px] text-gray-300 mt-0.5">{r.detail}</div>}
                <div className="text-[10.5px] text-gray-400 mt-1">{fmtPct(share, 0)} e totalit të ekipit</div>
              </TooltipShell>
            );
          }} />
          <Bar dataKey="value" radius={[3, 9, 9, 3]} maxBarSize={18} minPointSize={4} isAnimationActive={!reduced} animationDuration={1000} animationEasing="ease-out" name={valueLabel}>
            {sorted.map((r) => <Cell key={r.id} fill={`url(#${id}-${r.id === meId ? "cur" : "past"})`} />)}
            <LabelList dataKey="value" content={(p: any) => (
              <text x={(p.x ?? 0) + (p.width ?? 0) + 8} y={(p.y ?? 0) + (p.height ?? 0) / 2 + 4} fontSize={11} fontWeight={700}
                fill={p.value > 0 ? "#4b5563" : "#cbd5e1"}>{fmt(p.value ?? 0)}</text>
            )} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// 3) Activity results (donut)
// ════════════════════════════════════════════════════════════════════════════

const OUTCOMES: Record<string, { label: string; color: string; hint: string }> = {
  PROMISE_RECEIVED: { label: "Kontaktuar — me premtim", color: "#7c3aed", hint: "Klienti premtoi pagesë" },
  CONTACTED:        { label: "Kontaktuar — pa premtim", color: "#10b981", hint: "U fol me klientin, pa premtim" },
  NO_ANSWER:        { label: "Nuk është përgjigjur", color: "#f59e0b", hint: "Klienti nuk u gjet / nuk u përgjigj" },
  REFUSED:          { label: "Ka refuzuar", color: "#ef4444", hint: "Klienti refuzoi të paguajë" },
  DISPUTE:          { label: "Ka kundërshtuar borxhin", color: "#f97316", hint: "Klienti e kundërshton borxhin" },
  DECEASED:         { label: "I/E ndjerë", color: "#94a3b8", hint: "Debitori ka ndërruar jetë" },
};

export function OutcomeDonut({ data, loading }: { data: { outcome: string | null; count: number }[]; loading?: boolean }) {
  const reduced = usePrefersReducedMotion();
  const mounted = useMounted();
  const { show, hide, tipNode } = useHoverTip();
  if (loading) return <ChartSkeleton height={240} bars={6} />;
  const rows = data
    .map((d) => ({ key: d.outcome ?? "OTHER", count: d.count, ...(OUTCOMES[d.outcome ?? "OTHER"] ?? { label: "Të tjera", color: "#cbd5e1", hint: "" }) }))
    .sort((a, b) => b.count - a.count);
  const total = rows.reduce((s, r) => s + r.count, 0);
  if (total === 0) return <EmptyChart height={240} text="Nuk ka aktivitete me rezultat në këtë periudhë" />;
  const maxCount = rows[0]?.count ?? 1;

  return (
    <div className="flex flex-col md:flex-row items-center gap-5 px-3">
      {tipNode}
      <div className="relative shrink-0" style={{ width: 210, height: 210 }}
        onMouseLeave={hide}
        onMouseMove={(e) => {
          // the slices are drawn in the same order as the rows that have a count
          const index = [...e.currentTarget.querySelectorAll(".recharts-sector")].indexOf(e.target as Element);
          const r = rows.filter((x) => x.count > 0)[index];
          if (!r) return hide();
          show(e, <>
            <div className="flex items-center gap-1.5 text-[12px] font-semibold"><span className="w-2 h-2 rounded-full" style={{ background: r.color }} />{r.label}</div>
            <div className="text-[15px] font-bold tabular mt-1">{fmtInt(r.count)} aktivitete</div>
            <div className="text-[11px] text-gray-400">{fmtPct((r.count / total) * 100, 1)} e totalit</div>
          </>);
        }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={rows.filter((r) => r.count > 0)} dataKey="count" nameKey="label" innerRadius={66} outerRadius={98}
              paddingAngle={3} cornerRadius={7} startAngle={90} endAngle={-270} stroke="none"
              isAnimationActive={!reduced} animationDuration={1100} animationEasing="ease-out">
              {rows.filter((r) => r.count > 0).map((r) => <Cell key={r.key} fill={r.color} />)}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <div className="text-[26px] font-bold text-gray-900 tabular leading-none"><AnimatedNumber value={total} /></div>
          <div className="text-[11px] text-gray-400 mt-1">aktivitete</div>
        </div>
      </div>

      <ul className="flex-1 w-full space-y-2.5 pr-2">
        {rows.map((r) => (
          <li key={r.key} title={r.hint}>
            <div className="flex items-center justify-between gap-3 text-[12.5px]">
              <span className="flex items-center gap-2 min-w-0 text-gray-700">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: r.color }} />
                <span className="truncate">{r.label}</span>
              </span>
              <span className="tabular shrink-0 font-semibold text-gray-900">
                {fmtInt(r.count)} <span className="text-gray-400 font-normal ml-1">{fmtPct((r.count / total) * 100, 0)}</span>
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-gray-100 mt-1.5 overflow-hidden">
              <div className="h-full rounded-full transition-[width] duration-[1100ms] ease-out"
                style={{ width: mounted ? `${(r.count / maxCount) * 100}%` : "0%", background: r.color, opacity: r.count === 0 ? 0.3 : 1 }} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// 4) Overdue monitor (follow-up / promises / late / failed)
// ════════════════════════════════════════════════════════════════════════════

export type OverdueData = {
  followUp: number; promises: number; late: number; failed: number; today: { followUp: number; promises: number };
  /** the same numbers officer by officer (not sent when one officer is shown) */
  officers?: { id: string | null; name: string; followUp: number; late: number; failed: number }[];
};

const MONITOR_ITEMS: { key: "followUp" | "promises" | "late" | "failed"; label: string; sub: string; tone: Tone; icon: React.ReactNode; href: string }[] = [
  { key: "followUp", label: "Ndjekja e radhës", sub: "data e ndjekjes ka kaluar", tone: "amber",  icon: <CalendarClock size={17} />, href: "/cases?view=ndjekja_radhes&period=passed" },
  { key: "promises", label: "Premtimet",        sub: "data e premtimit ka kaluar", tone: "orange", icon: <ClockAlert size={17} />,   href: "/cases?view=vonesa&period=all" },
  { key: "late",     label: "Vonesat",          sub: "1–30 ditë pas afatit",       tone: "rose",   icon: <AlertTriangle size={17} />, href: "/cases?view=vonesa&period=all" },
  { key: "failed",   label: "Dështimet",        sub: "mbi 30 ditë pas afatit",     tone: "red",    icon: <FileWarning size={17} />,  href: "/cases?view=premtime_thyera&period=all" },
];

export function OverdueMonitor({ data, loading, variant = "cards", filter = "" }: {
  data?: OverdueData; loading?: boolean;
  /** added to the list links, e.g. "&officer=…", so the list shows the same clients as the graph */
  filter?: string;
  /** cards = four big numbers (officers) · chart = one clickable bar chart (managers / admins) */
  variant?: "cards" | "chart";
}) {
  const reduced = usePrefersReducedMotion();
  const mounted = useMounted(120);
  const router = useRouter();
  const isMobile = useIsMobile();
  const values = MONITOR_ITEMS.map((m) => ({ ...m, value: data?.[m.key] ?? 0 }));
  const max = Math.max(...values.map((v) => v.value), 1);

  if (variant === "chart" && !isMobile) {
    if (loading) return <ChartSkeleton height={260} bars={4} />;
    const Tick = (p: any) => {
      const item = values.find((v) => v.label === p.payload.value);
      return (
        <g transform={`translate(${p.x},${p.y})`}>
          <text y={14} textAnchor="middle" fontSize={12} fontWeight={600} fill="#374151">{p.payload.value}</text>
          <text y={30} textAnchor="middle" fontSize={10.5} fill="#9ca3af">{item?.sub}</text>
        </g>
      );
    };
    return (
      <div className="px-2" style={{ height: 280 }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={values} margin={{ top: 24, right: 16, left: 16, bottom: 18 }} barCategoryGap="28%">
            <CartesianGrid vertical={false} stroke={GRID} strokeDasharray="4 4" />
            <XAxis dataKey="label" tickLine={false} axisLine={false} interval={0} tick={Tick as any} height={46} />
            <YAxis hide domain={[0, max * 1.15]} />
            <Tooltip wrapperStyle={TIP_LAYER} cursor={{ fill: "rgba(124,58,237,0.05)", radius: 8 }} content={(p: any) => {
              if (!p.active || !p.payload?.length) return null;
              const r = p.payload[0].payload;
              const todayN = r.key === "followUp" ? data?.today.followUp : r.key === "promises" ? data?.today.promises : undefined;
              return (
                <TooltipShell>
                  <div className="text-[12px] font-semibold">{r.label}</div>
                  <div className="text-[11px] text-gray-400">{r.sub}</div>
                  <div className="text-[16px] font-bold tabular mt-1">{fmtInt(r.value)} raste</div>
                  {todayN !== undefined && <div className="text-[11px] text-gray-300 mt-0.5">{todayN} me afat sot</div>}
                  <div className="text-[10.5px] text-violet-300 mt-1">Klikoni për të hapur listën</div>
                </TooltipShell>
              );
            }} />
            <Bar dataKey="value" radius={[10, 10, 3, 3]} maxBarSize={72} isAnimationActive={!reduced} animationDuration={1000} animationEasing="ease-out"
              style={{ cursor: "pointer" }} onClick={(d: any) => { const it = values.find((v) => v.label === d?.label); if (it) router.push(it.href + filter); }}>
              {values.map((v) => <Cell key={v.key} fill={TONES[v.tone].mid} />)}
              <LabelList dataKey="value" position="top" fontSize={13} fontWeight={700} fill="#374151" formatter={(x: any) => fmtInt(x)} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  }

  return (
    <div className="px-2">
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        {values.map((v, i) => {
          const t = TONES[v.tone];
          const todayN = v.key === "followUp" ? data?.today.followUp : v.key === "promises" ? data?.today.promises : undefined;
          return (
            <Link key={v.key} href={v.href + filter} className="block">
              <div className="group relative h-full rounded-2xl border border-gray-100 p-3.5 transition-shadow duration-200 hover:shadow-md"
                style={{ background: `linear-gradient(160deg, ${t.soft}66 0%, #ffffff 70%)` }}>
                <div className="flex items-center justify-between">
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${t.bg} ${t.text}`}>{v.icon}</div>
                  <ArrowUpRight size={15} className="text-gray-300 group-hover:text-gray-500 transition-colors" />
                </div>
                {loading ? (
                  <div className="h-8 w-14 rounded chart-shimmer mt-3" />
                ) : (
                  <div className="text-[28px] font-bold tabular leading-none mt-3" style={{ color: t.solid }}>
                    <AnimatedNumber value={v.value} />
                  </div>
                )}
                <div className="text-[12.5px] font-semibold text-gray-800 mt-2">{v.label}</div>
                <div className="text-[11px] text-gray-400 leading-snug">{v.sub}</div>
                <div className="h-1.5 rounded-full bg-gray-100 mt-3 overflow-hidden">
                  <div className="h-full rounded-full transition-[width] duration-[1100ms] ease-out"
                    style={{ width: mounted && !loading ? `${Math.max((v.value / max) * 100, v.value > 0 ? 6 : 0)}%` : "0%", background: `linear-gradient(90deg, ${t.light}, ${t.mid})`, transitionDelay: `${i * 90}ms` }} />
                </div>
                {todayN !== undefined && !loading && (
                  <div className="text-[10.5px] text-gray-400 mt-2">{todayN > 0 ? <><b className="text-gray-600">{todayN}</b> me afat sot</> : "asnjë me afat sot"}</div>
                )}
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

/** The passed dates officer by officer: one row per officer, every number opens that officer's list. */
export function OverdueByOfficer({ data, loading, filter = "" }: {
  data?: OverdueData; loading?: boolean;
  /** added to the links of the total row, e.g. "&office=…" */
  filter?: string;
}) {
  if (loading) return <ChartSkeleton height={260} bars={6} />;
  const rows = data?.officers ?? [];
  if (rows.length === 0) return <EmptyChart height={200} text="Nuk ka zyrtarë për t'u shfaqur" />;
  const columns = [
    { key: "followUp", label: "Ndjekja", sub: "data ka kaluar", tone: "amber" as Tone, href: MONITOR_ITEMS[0].href },
    { key: "late",     label: "Vonesat", sub: "1–30 ditë",      tone: "rose" as Tone,  href: MONITOR_ITEMS[2].href },
    { key: "failed",   label: "Dështimet", sub: "mbi 30 ditë",  tone: "red" as Tone,   href: MONITOR_ITEMS[3].href },
  ] as const;
  const max = Object.fromEntries(columns.map((c) => [c.key, Math.max(...rows.map((r) => r[c.key]), 1)]));
  const grid = "grid grid-cols-[minmax(0,1.5fr)_repeat(3,minmax(0,1fr))] gap-3 px-2 max-md:gap-2 max-md:px-0";

  const cell = (value: number, column: (typeof columns)[number], href: string | null, share: number | null) => {
    const t = TONES[column.tone];
    const body = (
      <>
        <span className={`tabular text-[13px] ${value > 0 ? "font-bold" : "font-medium text-gray-300"}`} style={value > 0 ? { color: t.solid } : undefined}>{fmtInt(value)}</span>
        {share !== null && (
          <span className="block h-1.5 mt-1 rounded-full bg-gray-100 overflow-hidden">
            <span className="block h-full rounded-full" style={{ width: `${value > 0 ? Math.max(share * 100, 6) : 0}%`, background: t.mid }} />
          </span>
        )}
      </>
    );
    return href && value > 0
      ? <Link key={column.key} href={href} className="block rounded-md px-1.5 py-1 -mx-1.5 hover:bg-gray-100 transition-colors">{body}</Link>
      : <div key={column.key} className="py-1">{body}</div>;
  };

  return (
    <div className="px-1">
      <div className={`${grid} pb-2 border-b border-gray-100`}>
        <div className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Zyrtari</div>
        {columns.map((c) => (
          <div key={c.key} className="min-w-0">
            <div className="text-[11px] font-semibold md:uppercase md:tracking-wide text-gray-500 truncate">{c.label}</div>
            <div className="text-[10.5px] leading-tight text-gray-400">{c.sub}</div>
          </div>
        ))}
      </div>
      <div className={`${grid} items-center py-1.5 border-b border-gray-100`}>
        <div className="text-[12.5px] font-bold text-gray-900">Gjithsej</div>
        {columns.map((c) => cell(data?.[c.key] ?? 0, c, c.href + filter, null))}
      </div>
      {rows.map((r) => (
        <div key={r.id ?? "none"} className={`${grid} items-center py-1.5 rounded-lg hover:bg-gray-50`}>
          <div className={`text-[12.5px] font-medium truncate ${r.id ? "text-gray-800" : "text-gray-400"}`} title={r.name}>{r.name}</div>
          {columns.map((c) => cell(r[c.key], c, r.id ? `${c.href}&officer=${r.id}` : null, r[c.key] / max[c.key]))}
        </div>
      ))}
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// 5) Payment history groups
// ════════════════════════════════════════════════════════════════════════════

export type HistorySegment = { key: string; label: string; hint: string; total: number; paidThisMonth: number };

export function PaymentHistoryChart({ segments, loading }: { segments: HistorySegment[]; loading?: boolean }) {
  const mounted = useMounted(150);
  if (loading) return <ChartSkeleton height={260} bars={5} />;
  const max = Math.max(...segments.map((s) => s.total), 1);
  if (segments.every((s) => s.total === 0)) return <EmptyChart height={240} text="Nuk ka histori pagesash për t'u shfaqur" />;

  return (
    <div className="px-3 space-y-4">
      {segments.map((s, i) => {
        const pct = s.total > 0 ? (s.paidThisMonth / s.total) * 100 : 0;
        const first = s.key === "first";
        return (
          <div key={s.key} title={s.hint}>
            <div className="flex items-baseline justify-between gap-3 mb-1.5">
              <span className="text-[12.5px] font-medium text-gray-800">{s.label}</span>
              <span className="text-[12.5px] tabular text-gray-500 shrink-0">
                <b className="text-emerald-700 text-[14px]"><AnimatedNumber value={s.paidThisMonth} /></b>
                {!first && <> nga <span className="font-semibold text-gray-700">{fmtInt(s.total)}</span></>}
                {!first && s.total > 0 && <span className="ml-2 text-[11px] font-semibold rounded-full bg-emerald-50 text-emerald-700 px-1.5 py-0.5">{fmtPct(pct, 0)}</span>}
              </span>
            </div>
            <div className="relative h-3.5 rounded-full bg-gray-100 overflow-hidden" style={{ width: "100%" }}>
              {/* all clients of the group */}
              <div className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-[1100ms] ease-out"
                style={{ width: mounted ? `${(s.total / max) * 100}%` : "0%", background: "linear-gradient(90deg,#ddd6fe,#c4b5fd)", transitionDelay: `${i * 90}ms` }} />
              {/* those who paid this month */}
              <div className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-[1100ms] ease-out"
                style={{ width: mounted ? `${(s.paidThisMonth / max) * 100}%` : "0%", background: "linear-gradient(90deg,#34d399,#059669)", transitionDelay: `${i * 90 + 120}ms` }} />
            </div>
          </div>
        );
      })}
      <div className="flex flex-wrap gap-x-5 gap-y-1.5 pt-3 border-t border-gray-100 text-[11px] text-gray-500">
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-gradient-to-r from-emerald-400 to-emerald-600" />Kanë paguar këtë muaj</span>
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-violet-300" />Ende pa paguar këtë muaj</span>
      </div>
    </div>
  );
}
