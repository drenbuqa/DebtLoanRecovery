"use client";

import React, { useState, useRef, useEffect, useMemo } from "react";
import useSWR from "swr";
import Topbar from "@/components/layout/Topbar";
import { cases as casesApi, offices as officesApi } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { AccessGuard } from "@/components/AccessGuard";
import { Select } from "@/components/ui/Select";

const MONTHS = ["Janar","Shkurt","Mars","Prill","Maj","Qershor","Korrik","Gusht","Shtator","Tetor","Nëntor","Dhjetor"];
const MONTHS_SHORT = ["Jan","Shk","Mar","Pri","Maj","Qer","Kor","Gus","Sht","Tet","Nën","Dhj"];

function fmtShort(v: number) {
  if (v >= 1_000_000) return `€${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 10_000)    return `€${(v / 1_000).toFixed(0)}k`;
  if (v >= 1_000)     return `€${(v / 1_000).toFixed(1)}k`;
  return `€${v.toLocaleString()}`;
}

function fmtFull(v: number) {
  return `€${v.toLocaleString("sq-AL", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}

function computeNiceAxis(maxRaw: number): { max: number; ticks: number[] } {
  if (maxRaw <= 0) return { max: 1000, ticks: [250, 500, 750, 1000] };
  const roughStep = maxRaw / 4;
  const mag = Math.pow(10, Math.floor(Math.log10(roughStep)));
  const norm = roughStep / mag;
  const niceMult = norm <= 1 ? 1 : norm <= 1.5 ? 1.5 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10;
  const step = niceMult * mag;
  const nTicks = Math.ceil((maxRaw * 1.1) / step);
  const max = nTicks * step;
  return { max, ticks: Array.from({ length: nTicks }, (_, i) => step * (i + 1)) };
}

const PHASE_COLORS: Record<string, string> = {
  KLIENT_I_RI: "#6366f1", PAKONTAKTUAR: "#f59e0b", ZOTIM_PAGESE: "#10b981",
  ME_MARREVESHJE: "#3b82f6", KONTESTIM_BORGJI: "#ef4444",
  NUK_PRANON_MARREVESHJE: "#f97316", JURIDIKE: "#7c3aed", TJERA: "#9ca3af",
};
const PHASE_LABEL: Record<string, string> = {
  KLIENT_I_RI: "Klienti i Ri", PAKONTAKTUAR: "I Pakontaktuar",
  ZOTIM_PAGESE: "Zotim Pagese", ME_MARREVESHJE: "Me Marrëveshje",
  KONTESTIM_BORGJI: "Kontestim Borgji", NUK_PRANON_MARREVESHJE: "Nuk Pranon",
  JURIDIKE: "Juridike", TJERA: "Të Tjera",
};

// ── Dual chart: bars (collections) + line (rate) ──────────────────────────────

function DualChart({ data }: { data: { label: string; total: number; rate: number; isCurrent?: boolean }[] }) {
  const [hovered, setHovered] = useState<number | null>(null);
  const n = data.length;
  if (n === 0) return null;

  const W = 640; const H = 280;
  const PL = 52; const PR = 52; const PT = 16; const PB = 32;
  const chartW = W - PL - PR; const chartH = H - PT - PB;
  const colW = chartW / n;
  const barW = Math.max(Math.floor(colW * 0.48), 6);

  const maxBar = Math.max(...data.map((d) => d.total), 1);
  const { max: barMax, ticks: barTicks } = computeNiceAxis(maxBar);

  // Exclude current (incomplete) month from rate scale so axis isn't skewed
  const completedRates = data.filter((d) => !d.isCurrent).map((d) => d.rate);
  const maxRate = Math.max(...completedRates, 0.01);
  const rateMax = Math.max(Math.ceil(maxRate * 1.4 * 10) / 10, 0.1);
  const rateTicks = Array.from({ length: 4 }, (_, i) => parseFloat(((i + 1) * rateMax / 4).toFixed(2)));

  const lineY = (r: number) => PT + chartH - (r / rateMax) * chartH;
  const lineX = (i: number) => PL + colW * i + colW / 2;

  // Build line path: skip current month and 0-rate points, break path across gaps
  const lineSegments: string[] = [];
  let seg: string[] = [];
  data.forEach((d, i) => {
    if (d.rate > 0 && !d.isCurrent) {
      seg.push(`${seg.length === 0 ? "M" : "L"}${lineX(i).toFixed(1)},${lineY(d.rate).toFixed(1)}`);
    } else {
      if (seg.length > 0) { lineSegments.push(seg.join(" ")); seg = []; }
    }
  });
  if (seg.length > 0) lineSegments.push(seg.join(" "));
  const linePath = lineSegments.join(" ");

  return (
    <div className="relative w-full select-none" style={{ userSelect: "none" }}>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ display: "block", overflow: "visible" }}>
        <defs>
          <linearGradient id="adGradCur" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4f46e5" /><stop offset="100%" stopColor="#6366f1" />
          </linearGradient>
          <linearGradient id="adGradPast" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#c7d2fe" /><stop offset="100%" stopColor="#e0e7ff" />
          </linearGradient>
          <linearGradient id="adGradHov" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4338ca" /><stop offset="100%" stopColor="#4f46e5" />
          </linearGradient>
        </defs>

        {/* Left Y-axis ticks (collections) */}
        {barTicks.map((t) => {
          const y = PT + chartH * (1 - t / barMax);
          return (
            <g key={t}>
              <line x1={PL} y1={y} x2={W - PR} y2={y} stroke="#f3f4f6" strokeWidth={1} />
              <text x={PL - 6} y={y + 3.5} textAnchor="end" fontSize={9} fill="#d1d5db" fontFamily="system-ui">{fmtShort(t)}</text>
            </g>
          );
        })}

        {/* Right Y-axis ticks (rate %) */}
        {rateTicks.map((t) => {
          const y = lineY(t);
          return (
            <text key={t} x={W - PR + 6} y={y + 3.5} textAnchor="start" fontSize={9} fill="#a5b4fc" fontFamily="system-ui">{t.toFixed(2)}%</text>
          );
        })}

        {/* Baseline */}
        <line x1={PL} y1={PT + chartH} x2={W - PR} y2={PT + chartH} stroke="#e5e7eb" strokeWidth={1} />

        {/* Bars */}
        {data.map((d, i) => {
          const isNow = !!d.isCurrent;
          const hasData = d.total > 0;
          const isHov = hovered === i;
          const cx = lineX(i);
          const bx = cx - barW / 2;
          const bh = hasData ? Math.max((d.total / barMax) * chartH, 3) : 0;
          const by = PT + chartH - bh;
          let fill = hasData ? "url(#adGradPast)" : "#f3f4f6";
          if (isNow) fill = "url(#adGradCur)";
          if (isHov && !isNow) fill = "#a5b4fc";
          if (isHov && isNow) fill = "url(#adGradHov)";

          return (
            <g key={i}
              onMouseEnter={() => setHovered(i)}
              onMouseLeave={() => setHovered(null)}
              style={{ cursor: "pointer" }}>
              <rect x={PL + colW * i} y={PT} width={colW} height={chartH + PB} fill="transparent" />
              {hasData && (
                <rect x={bx} y={by} width={barW} height={bh} rx={3} fill={fill} style={{ transition: "fill 0.12s" }} />
              )}
              <text x={cx} y={PT + chartH + 18} textAnchor="middle" fontSize={9.5}
                fontWeight={isNow ? "600" : "400"} fill={isNow ? "#4f46e5" : isHov ? "#4b5563" : "#9ca3af"}
                fontFamily="system-ui" style={{ transition: "fill 0.1s" }}>
                {d.label}
              </text>
            </g>
          );
        })}

        {/* Rate line */}
        {linePath && (
          <>
            <path d={linePath} fill="none" stroke="#818cf8" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            {data.map((d, i) => d.rate > 0 && !d.isCurrent ? (
              <circle key={i} cx={lineX(i)} cy={lineY(d.rate)} r={hovered === i ? 4 : 2.5}
                fill={hovered === i ? "#4f46e5" : "#818cf8"} stroke="white" strokeWidth={1.5}
                style={{ transition: "r 0.1s" }} />
            ) : null)}
          </>
        )}
      </svg>

      {/* Tooltip */}
      {hovered !== null && data[hovered] && (() => {
        const d = data[hovered];
        const cx = lineX(hovered);
        const leftPct = (cx / W) * 100;
        const topPct  = (PT / H) * 100;
        return (
          <div style={{ position: "absolute", top: `${topPct}%`, left: `${leftPct}%`, transform: "translate(-50%, -100%) translateY(-8px)", pointerEvents: "none", zIndex: 10 }}>
            <div className="bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-white text-center whitespace-nowrap"
              style={{ boxShadow: "0 4px 16px rgba(0,0,0,0.25)" }}>
              <div className="text-[11px] font-semibold mb-1 text-gray-300">{d.label}</div>
              <div className="text-[13px] font-bold">{fmtFull(d.total)}</div>
              {d.rate > 0 && <div className="text-[11px] text-indigo-300 mt-0.5">{d.rate.toFixed(3)}% shkalla</div>}
            </div>
          </div>
        );
      })()}
    </div>
  );
}

// ── Cases by phase ────────────────────────────────────────────────────────────

function PhaseTable({ data, total }: { data: { status: string; count: number }[]; total: number }) {
  const sorted = [...data].sort((a, b) => b.count - a.count);
  const maxCount = sorted[0]?.count ?? 1;

  return (
    <div className="space-y-0">
      <div className="grid grid-cols-[1fr_auto_auto] gap-x-4 px-5 pb-2 border-b border-gray-100">
        <span className="text-[10.5px] font-semibold text-gray-400 uppercase tracking-wide">Faza</span>
        <span className="text-[10.5px] font-semibold text-gray-400 uppercase tracking-wide text-right">Klientë</span>
        <span className="text-[10.5px] font-semibold text-gray-400 uppercase tracking-wide text-right w-10">Pjesa</span>
      </div>
      {sorted.map((r) => {
        const pct = total > 0 ? (r.count / total) * 100 : 0;
        const barPct = maxCount > 0 ? (r.count / maxCount) * 100 : 0;
        const color = PHASE_COLORS[r.status] ?? "#9ca3af";
        return (
          <div key={r.status} className="grid grid-cols-[1fr_auto_auto] gap-x-4 items-center px-5 py-2.5 hover:bg-gray-50 transition-colors">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-2 h-2 rounded-sm shrink-0" style={{ backgroundColor: color }} />
              <div className="min-w-0">
                <div className="text-[12.5px] font-medium text-gray-800 truncate">{PHASE_LABEL[r.status] ?? r.status}</div>
                <div className="mt-1 h-1 bg-gray-100 rounded-full overflow-hidden" style={{ width: 80 }}>
                  <div className="h-full rounded-full transition-all duration-700" style={{ width: `${barPct}%`, backgroundColor: color, opacity: 0.7 }} />
                </div>
              </div>
            </div>
            <span className="text-[13px] font-semibold text-gray-900 tabular">{r.count.toLocaleString()}</span>
            <span className="text-[12px] text-gray-400 tabular text-right w-10">{pct.toFixed(1)}%</span>
          </div>
        );
      })}
    </div>
  );
}

// ── KPI card ──────────────────────────────────────────────────────────────────

function KpiCard({ label, value, sub, loading }: { label: string; value: string; sub?: string; loading?: boolean }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 px-5 py-4" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
      {loading ? (
        <>
          <div className="h-2.5 w-28 bg-gray-100 animate-pulse rounded mb-2" />
          <div className="h-7 w-24 bg-gray-100 animate-pulse rounded mb-1.5" />
          <div className="h-2 w-20 bg-gray-100 animate-pulse rounded" />
        </>
      ) : (
        <>
          <div className="text-[10.5px] font-semibold text-gray-400 uppercase tracking-wide mb-1.5">{label}</div>
          <div className="text-[22px] font-bold text-gray-900 tabular leading-none">{value}</div>
          {sub && <div className="text-[11px] text-gray-400 mt-1.5">{sub}</div>}
        </>
      )}
    </div>
  );
}

// ── Time range selector ───────────────────────────────────────────────────────

type TimeRange = "6mo" | "12mo" | "24mo" | "ytd";

const TIME_RANGES: { key: TimeRange; label: string }[] = [
  { key: "6mo",  label: "6 Muaj" },
  { key: "12mo", label: "12 Muaj" },
  { key: "24mo", label: "24 Muaj" },
  { key: "ytd",  label: "Sivjet" },
];

function timeRangeMonths(range: TimeRange): number {
  const now = new Date();
  if (range === "6mo")  return 6;
  if (range === "12mo") return 12;
  if (range === "24mo") return 24;
  // ytd: months from Jan 1 to now (inclusive)
  return now.getMonth() + 1;
}

// ── Main page ─────────────────────────────────────────────────────────────────

function AnalyticsPageInner() {
  const { user } = useAuth();
  const isAdmin   = user?.role === "ADMIN";
  const isManager = user?.role === "MANAGER";

  const now = new Date();
  const yr  = now.getFullYear();
  const mo  = now.getMonth();

  const [timeRange, setTimeRange] = useState<TimeRange>("12mo");
  const [officeFilter, setOfficeFilter] = useState("");

  const officeId = isAdmin ? (officeFilter || undefined) : user?.officeId ?? undefined;

  const { data: stats, isLoading: loading } = useSWR(
    ["analytics-stats", officeId],
    () => casesApi.dashboardStats(officeId),
    { revalidateOnFocus: false },
  );

  const { data: offices } = useSWR(
    isAdmin ? "offices-list" : null,
    () => officesApi.list(),
    { revalidateOnFocus: false },
  );

  // Build chart data for the selected time range
  const chartData = useMemo(() => {
    const monthly: { month: string; total: number; rate: number }[] = stats?.monthlyCollections ?? [];
    const map: Record<string, { total: number; rate: number }> = {};
    for (const m of monthly as { month: string; total: number; rate?: number }[]) map[m.month] = { total: m.total, rate: m.rate ?? 0 };

    const nMonths = timeRangeMonths(timeRange);
    const result = [];
    for (let i = nMonths - 1; i >= 0; i--) {
      const d = new Date(yr, mo - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const isCurrent = key === `${yr}-${String(mo + 1).padStart(2, "0")}`;
      result.push({
        label: MONTHS_SHORT[d.getMonth()] + (d.getFullYear() !== yr ? ` '${String(d.getFullYear()).slice(2)}` : ""),
        total: map[key]?.total ?? 0,
        rate:  map[key]?.rate  ?? 0,
        isCurrent,
      });
    }
    return result;
  }, [stats?.monthlyCollections, timeRange, yr, mo]);

  const phaseData: { status: string; count: number }[] = stats?.casesByStatus ?? [];
  const totalPhase = phaseData.reduce((s, r) => s + r.count, 0);

  const prevMonthKey  = `${yr}-${String(mo).padStart(2, "0")}`;
  const prevMonthData = (stats?.monthlyCollections ?? [] as { month: string; total: number; rate?: number }[]).find((m: { month: string; total: number; rate?: number }) => m.month === prevMonthKey);
  const prevMonthTotal = prevMonthData?.total ?? 0;

  const currentRate = stats?.totalOutstanding
    ? ((stats.collectionsThisMonth ?? 0) / stats.totalOutstanding) * 100
    : 0;

  return (
    <div className="flex flex-col">
      <Topbar
        title="Analitikë"
        subtitle="Arkëtimet, shkalla e rikuperimit dhe shpërndarje e portofolit"
        help={[
          { title: "Çfarë tregon kjo faqe?", body: "Pasqyrë e shëndetit të portofolit — trendet e arkëtimeve mujore, shkalla e rikuperimit dhe shpërndarjen e klientëve sipas fazave." },
          { title: "Shkalla e arkëtimit", body: "Llogaritet si shuma e arkëtuar këtë muaj pjesëtuar me borxhin total aktual. Tregon sa shpejt po rikuperohet portofoli." },
          { title: "Grafikët", body: "Shtylla tregon shumën e arkëtuar (boshti i majtë). Vija tregon shkallën e rikuperimit (boshti i djathtë)." },
        ]}
      />

      <div className="p-4 md:p-6 space-y-5">

        {/* Filters */}
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center bg-gray-100 rounded-lg p-1 gap-0.5">
            {TIME_RANGES.map((r) => (
              <button key={r.key} onClick={() => setTimeRange(r.key)}
                className={`px-3 py-1.5 rounded-md text-[12px] font-medium transition-all ${
                  timeRange === r.key ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-700"
                }`}>
                {r.label}
              </button>
            ))}
          </div>
          {isAdmin && (
            <div className="w-44">
              <Select
                label="Zyra"
                value={officeFilter}
                onChange={setOfficeFilter}
                placeholder="Të gjitha zyrat"
                clearable
                options={(offices ?? []).map((o: any) => ({ value: o.id, label: o.name }))}
              />
            </div>
          )}
        </div>

        {/* KPI cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <KpiCard
            label="Arkëtuar Muajin e Kaluar"
            value={loading ? "—" : fmtShort(prevMonthTotal)}
            sub={MONTHS[mo === 0 ? 11 : mo - 1] + " " + (mo === 0 ? yr - 1 : yr)}
            loading={loading}
          />
          <KpiCard
            label="Shkalla e Arkëtimit"
            value={loading ? "—" : `${currentRate.toFixed(3)}%`}
            sub={`Këtë muaj · ${MONTHS[mo]} ${yr}`}
            loading={loading}
          />
          <KpiCard
            label="Borxhi Aktual"
            value={loading ? "—" : fmtShort(stats?.totalOutstanding ?? 0)}
            sub={`Deri më ${new Date().toLocaleDateString("sq-AL", { day: "2-digit", month: "short", year: "numeric" })}`}
            loading={loading}
          />
          <KpiCard
            label="Klientë Aktive"
            value={loading ? "—" : (stats?.activeCases ?? 0).toLocaleString()}
            sub={`Deri më ${new Date().toLocaleDateString("sq-AL", { day: "2-digit", month: "short", year: "numeric" })}`}
            loading={loading}
          />
        </div>

        {/* Outstanding by institution + office comparison */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

          {/* Outstanding by institution */}
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
            <div className="px-5 pt-4 pb-3 border-b border-gray-100">
              <h3 className="text-[13px] font-semibold text-gray-900">Borxhi sipas Institucionit</h3>
              <p className="text-[11.5px] text-gray-400 mt-0.5">
                {loading ? "—" : `${fmtShort(stats?.totalOutstanding ?? 0)} total · ${new Date().toLocaleDateString("sq-AL", { day: "2-digit", month: "short", year: "numeric" })}`}
              </p>
            </div>
            <div className="py-2">
              {loading ? (
                <div className="p-5 space-y-3">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <div key={i} className="flex items-center gap-3">
                      <div className="h-2.5 w-24 bg-gray-100 animate-pulse rounded" />
                      <div className="flex-1 h-2 bg-gray-100 animate-pulse rounded-full" />
                      <div className="h-2.5 w-16 bg-gray-100 animate-pulse rounded" />
                    </div>
                  ))}
                </div>
              ) : !stats?.outstandingByInstitution?.length ? (
                <div className="py-8 text-center text-[12.5px] text-gray-400">Nuk ka të dhëna</div>
              ) : (() => {
                const rows: { institutionId: string; name: string; shortName: string; outstanding: number }[] = stats.outstandingByInstitution;
                const maxVal = rows[0]?.outstanding ?? 1;
                return (
                  <div className="space-y-0">
                    {rows.map((r) => {
                      const pct = maxVal > 0 ? (r.outstanding / maxVal) * 100 : 0;
                      const share = (stats.totalOutstanding ?? 0) > 0 ? (r.outstanding / (stats.totalOutstanding ?? 1)) * 100 : 0;
                      return (
                        <div key={r.institutionId} className="grid items-center px-5 py-2.5 hover:bg-gray-50 transition-colors gap-x-3"
                          style={{ gridTemplateColumns: "7rem 1fr auto auto" }}>
                          <span className="text-[12px] font-medium text-gray-700 truncate">{r.shortName || r.name}</span>
                          <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                            <div className="h-full bg-indigo-400 rounded-full transition-all duration-700" style={{ width: `${pct}%` }} />
                          </div>
                          <span className="text-[12.5px] font-semibold text-gray-900 tabular text-right">{fmtShort(r.outstanding)}</span>
                          <span className="text-[11px] text-gray-400 tabular text-right w-10">{share.toFixed(1)}%</span>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          </div>

          {/* Office comparison */}
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
            <div className="px-5 pt-4 pb-3 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h3 className="text-[13px] font-semibold text-gray-900">Krahasimi i Zyrave</h3>
                <p className="text-[11.5px] text-gray-400 mt-0.5">Klientë aktive dhe arkëtime {MONTHS[mo]} {yr}</p>
              </div>
              {!isAdmin && <span className="text-[10px] font-medium text-indigo-500 bg-indigo-50 px-2 py-0.5 rounded-full">Vetëm Admin</span>}
            </div>
            <div className="py-2">
              {loading ? (
                <div className="p-5 space-y-3">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <div key={i} className="flex items-center gap-3">
                      <div className="h-2.5 w-20 bg-gray-100 animate-pulse rounded" />
                      <div className="flex-1 h-2 bg-gray-100 animate-pulse rounded-full" />
                      <div className="h-2.5 w-14 bg-gray-100 animate-pulse rounded" />
                    </div>
                  ))}
                </div>
              ) : !stats?.officeComparison?.length ? (
                <div className="py-8 text-center text-[12.5px] text-gray-400">Nuk ka të dhëna</div>
              ) : (() => {
                const rows: { id: string; name: string; activeCases: number; collectionsThisMonth: number }[] = stats.officeComparison;
                const maxCases = Math.max(...rows.map(r => r.activeCases), 1);
                const maxColl = Math.max(...rows.map(r => r.collectionsThisMonth), 1);
                return (
                  <div>
                    <div className="grid px-5 pb-2 border-b border-gray-100 gap-x-3 text-[10.5px] font-semibold text-gray-400 uppercase tracking-wide"
                      style={{ gridTemplateColumns: "6rem 1fr auto 1fr auto" }}>
                      <span>Zyra</span>
                      <span>Klientë</span><span className="text-right">Nr</span>
                      <span>Arkëtime</span><span className="text-right">Shuma</span>
                    </div>
                    {rows.map((r) => (
                      <div key={r.id} className="grid items-center px-5 py-2.5 hover:bg-gray-50 transition-colors gap-x-3"
                        style={{ gridTemplateColumns: "6rem 1fr auto 1fr auto" }}>
                        <span className="text-[12px] font-medium text-gray-700 truncate">{r.name}</span>
                        <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                          <div className="h-full bg-indigo-300 rounded-full transition-all duration-700" style={{ width: `${(r.activeCases / maxCases) * 100}%` }} />
                        </div>
                        <span className="text-[12px] font-semibold text-gray-800 tabular text-right">{r.activeCases.toLocaleString()}</span>
                        <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                          <div className="h-full bg-emerald-400 rounded-full transition-all duration-700" style={{ width: `${maxColl > 0 ? (r.collectionsThisMonth / maxColl) * 100 : 0}%` }} />
                        </div>
                        <span className="text-[12px] font-semibold text-emerald-700 tabular text-right">{fmtShort(r.collectionsThisMonth)}</span>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
          </div>
        </div>

        {/* Main chart + phase distribution */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">

          {/* Dual chart */}
          <div className="lg:col-span-2 bg-white rounded-xl border border-gray-200 overflow-hidden" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
            <div className="px-5 pt-4 pb-3 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h3 className="text-[13px] font-semibold text-gray-900">Arkëtimet dhe Shkalla e Rikuperimit</h3>
                <p className="text-[11.5px] text-gray-400 mt-0.5">Rezultate mujore deri në {MONTHS[mo]} {yr}</p>
              </div>
              <div className="flex items-center gap-4 text-[11px] text-gray-500">
                <div className="flex items-center gap-1.5">
                  <div className="w-2.5 h-2.5 rounded bg-indigo-200" />
                  <span>Arkëtuar (€)</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="w-6 h-0.5 bg-indigo-400 rounded" />
                  <span>Shkalla (%)</span>
                </div>
              </div>
            </div>
            <div className="px-4 pb-4 pt-2">
              {loading ? (
                <div className="h-64 bg-gray-50 animate-pulse rounded-lg" />
              ) : (
                <DualChart data={chartData} />
              )}
            </div>
          </div>

          {/* Cases by phase */}
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
            <div className="px-5 pt-4 pb-3 border-b border-gray-100">
              <h3 className="text-[13px] font-semibold text-gray-900">Sipas Fazës</h3>
              <p className="text-[11.5px] text-gray-400 mt-0.5">
                {loading ? "—" : totalPhase.toLocaleString()} klientë aktiv · {new Date().toLocaleDateString("sq-AL", { day: "2-digit", month: "short", year: "numeric" })}
              </p>
            </div>
            {loading ? (
              <div className="p-5 space-y-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="flex items-center gap-3">
                    <div className="h-3 bg-gray-100 animate-pulse rounded flex-1" style={{ width: `${50 + i * 7}%` }} />
                    <div className="h-3 w-10 bg-gray-100 animate-pulse rounded" />
                    <div className="h-3 w-10 bg-gray-100 animate-pulse rounded" />
                  </div>
                ))}
              </div>
            ) : phaseData.length === 0 ? (
              <div className="py-8 text-center text-[12.5px] text-gray-400">Nuk ka të dhëna</div>
            ) : (
              <div className="py-2">
                <PhaseTable data={phaseData} total={totalPhase} />
              </div>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}

export default function AnalyticsPage() {
  return (
    <AccessGuard permission="page:analytics">
      <AnalyticsPageInner />
    </AccessGuard>
  );
}
