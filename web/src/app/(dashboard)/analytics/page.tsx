"use client";

import React, { useState, useMemo } from "react";
import useSWR from "swr";
import Topbar from "@/components/layout/Topbar";
import { cases as casesApi, offices as officesApi } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { AccessGuard } from "@/components/AccessGuard";
import { Select } from "@/components/ui/Select";
import { DatePresetPicker, DatePreset, ANALYTICS_PRESETS, presetToRange } from "@/components/ui/DatePresetPicker";
import AgingChart from "@/components/charts/AgingChart";

type CustomRange = { from: string; to: string };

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

const OUTCOME_COLORS: Record<string, string> = {
  CONTACTED:        "#10b981",
  NO_ANSWER:        "#f59e0b",
  PROMISE_RECEIVED: "#6366f1",
  REFUSED:          "#ef4444",
  PARTIAL_PAYMENT:  "#3b82f6",
  FULL_PAYMENT:     "#059669",
  DISPUTE:          "#f97316",
  DECEASED:         "#9ca3af",
  OTHER:            "#a78bfa",
};
const OUTCOME_LABEL: Record<string, string> = {
  CONTACTED:        "Kontaktuar",
  NO_ANSWER:        "Nuk Është Përgjigjur",
  PROMISE_RECEIVED: "Me Premtim",
  REFUSED:          "Ka Refuzuar",
  PARTIAL_PAYMENT:  "Pagesë Parciale",
  FULL_PAYMENT:     "Pagesë e Plotë",
  DISPUTE:          "Ka Kundërshtuar",
  DECEASED:         "I/E Ndjerë",
  OTHER:            "Të Tjera",
};

function presetToNMonths(preset: DatePreset): number {
  if (preset === "last_month") return 1;
  if (preset === "3months")    return 3;
  if (preset === "6months")    return 6;
  if (preset === "12months")   return 12;
  if (preset === "24months")   return 24;
  if (preset === "year")       return new Date().getMonth() + 1;
  return 6;
}

function getMondayOfWeek(d: Date): Date {
  const result = new Date(d);
  result.setHours(0, 0, 0, 0);
  const day = result.getDay();
  result.setDate(result.getDate() + (day === 0 ? -6 : 1 - day));
  return result;
}

function fmtWeekLabel(monday: Date, currentYear: number): string {
  const suffix = monday.getFullYear() !== currentYear ? ` '${String(monday.getFullYear()).slice(2)}` : "";
  return `${monday.getDate()} ${MONTHS_SHORT[monday.getMonth()]}${suffix}`;
}

function useWeeklyGranularity(preset: DatePreset, customRange?: { from: string; to: string }): boolean {
  if (preset === "last_month" || preset === "3months") return true;
  if (preset === "custom" && customRange?.from && customRange?.to) {
    const days = Math.ceil((new Date(customRange.to).getTime() - new Date(customRange.from).getTime()) / 86400000);
    return days <= 90;
  }
  return false;
}

// ── Shared chart card wrapper ─────────────────────────────────────────────────

function ChartCard({
  title, subtitle, kpiValue, kpiLabel, children, badge, className = "",
}: {
  title: string; subtitle?: string; kpiValue?: string; kpiLabel?: string;
  children: React.ReactNode; badge?: React.ReactNode; className?: string;
}) {
  return (
    <div className={`bg-white rounded-xl border border-gray-200 overflow-hidden flex flex-col ${className}`}
      style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
      <div className="px-5 pt-4 pb-3 border-b border-gray-100 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-[13px] font-semibold text-gray-900">{title}</h3>
            {badge}
          </div>
          {subtitle && <p className="text-[11.5px] text-gray-400 mt-0.5">{subtitle}</p>}
        </div>
        {kpiValue && (
          <div className="text-right shrink-0">
            <div className="text-[17px] font-bold text-gray-900 leading-tight">{kpiValue}</div>
            {kpiLabel && <div className="text-[11px] text-gray-400 mt-0.5">{kpiLabel}</div>}
          </div>
        )}
      </div>
      <div className="flex flex-col flex-1">{children}</div>
    </div>
  );
}

// ── KPI tile ─────────────────────────────────────────────────────────────────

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

// ── Monthly collections bar chart ─────────────────────────────────────────────

function MonthlyCollectionsChart({
  data, loading, kpiValue, kpiLabel, rangeLabel,
}: {
  data: { label: string; total: number; isCurrent?: boolean }[];
  loading: boolean; kpiValue: string; kpiLabel: string; rangeLabel: string;
}) {
  const [hovered, setHovered] = useState<number | null>(null);
  const W = 600; const H = 240; const PL = 50; const PR = 12; const PT = 12; const PB = 30;
  const chartW = W - PL - PR; const chartH = H - PT - PB;
  const n = data.length;
  const colW = n > 0 ? chartW / n : chartW;
  const barW = Math.max(Math.floor(colW * 0.52), 6);

  const maxBar = Math.max(...data.map((d) => d.total), 1);
  const { max: barMax, ticks: barTicks } = computeNiceAxis(maxBar);
  // Show at most ~8 labels; always show current month
  const labelEvery = n <= 12 ? 1 : Math.ceil(n / 8);

  return (
    <ChartCard title="Arkëtimet Mujore" subtitle={rangeLabel} kpiValue={kpiValue} kpiLabel={kpiLabel}>
      {loading ? (
        <div className="px-4 pb-4 pt-2">
          <svg viewBox="0 0 600 240" className="w-full" style={{ display: "block" }}>
            {/* Y-axis ticks */}
            {[0.2, 0.45, 0.7, 0.9].map((t, i) => (
              <rect key={i} x={0} y={12 + (1 - t) * 198} width={38} height={8} rx={4} fill="#f3f4f6" />
            ))}
            {/* Bars */}
            {[55,70,45,85,60,90,40,75,50,65,80,35].map((h, i) => {
              const colW = 550 / 12;
              const barW = colW * 0.52;
              const bh = (h / 100) * 198;
              return <rect key={i} x={50 + colW * i + (colW - barW) / 2} y={12 + 198 - bh} width={barW} rx={3} height={bh} fill="#f3f4f6" />;
            })}
            {/* X-axis labels */}
            {[0,2,4,6,8,10].map((i) => (
              <rect key={i} x={50 + (550/12)*i + 2} y={224} width={28} height={8} rx={4} fill="#f3f4f6" />
            ))}
          </svg>
        </div>
      ) : (
        <div className="px-4 pb-4 pt-2 select-none" style={{ userSelect: "none" }}>
          <div style={{ position: "relative" }}>
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ display: "block", overflow: "visible" }}>
              {barTicks.map((t) => {
                const y = PT + chartH * (1 - t / barMax);
                return (
                  <g key={t}>
                    <line x1={PL} y1={y} x2={W - PR} y2={y} stroke="#f3f4f6" strokeWidth={1} />
                    <text x={PL - 7} y={y + 3.5} textAnchor="end" fontSize={9} fill="#d1d5db" fontFamily="system-ui">{fmtShort(t)}</text>
                  </g>
                );
              })}
              <line x1={PL} y1={PT + chartH} x2={W - PR} y2={PT + chartH} stroke="#e5e7eb" strokeWidth={1} />

              {data.map((d, i) => {
                const cx = PL + colW * i + colW / 2;
                const bx = cx - barW / 2;
                const bh = d.total > 0 ? Math.max((d.total / barMax) * chartH, 3) : 0;
                const by = PT + chartH - bh;
                const isHov = hovered === i;
                const isCur = !!d.isCurrent;
                let fill = d.total > 0 ? (isCur ? "#1a6b48" : "#7ec9a4") : "none";
                if (isHov && !isCur && d.total > 0) fill = "#5aad88";
                if (isHov && isCur) fill = "#0f5234";
                const showLabel = i % labelEvery === 0 || isCur || i === n - 1;
                return (
                  <g key={i} onMouseEnter={() => setHovered(i)} onMouseLeave={() => setHovered(null)} style={{ cursor: "default" }}>
                    <rect x={PL + colW * i} y={PT} width={colW} height={chartH + PB} fill="transparent" />
                    {d.total > 0 && (
                      <rect x={bx} y={by} width={barW} height={bh} rx={3} fill={fill} style={{ transition: "fill 0.12s" }} />
                    )}
                    {showLabel && (
                      <text x={cx} y={PT + chartH + 20} textAnchor="middle" fontSize={9.5}
                        fontWeight={isCur ? "600" : "400"} fill={isCur ? "#1a6b48" : isHov ? "#4b5563" : "#9ca3af"}
                        fontFamily="system-ui" style={{ transition: "fill 0.1s" }}>
                        {d.label}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>

            {hovered !== null && data[hovered] && data[hovered].total > 0 && (() => {
              const d = data[hovered];
              const bh = Math.max((d.total / barMax) * chartH, 3);
              const by = PT + chartH - bh;
              const leftPct = ((PL + hovered * colW + colW / 2) / W) * 100;
              const topPct  = (by / H) * 100;
              return (
                <div style={{ position: "absolute", top: `${topPct}%`, left: `${leftPct}%`, transform: "translateX(-50%) translateY(-100%) translateY(-8px)", pointerEvents: "none", zIndex: 10 }}>
                  <div className="bg-gray-900 border border-gray-700 rounded-xl px-3 py-2 text-white text-center whitespace-nowrap"
                    style={{ boxShadow: "0 4px 16px rgba(0,0,0,0.25)" }}>
                    <div className="text-[11px] text-gray-400 mb-0.5">{d.label}</div>
                    <div className="text-[14px] font-bold">{fmtFull(d.total)}</div>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}
    </ChartCard>
  );
}

// ── Collection rate line chart ────────────────────────────────────────────────

function CollectionRateChart({
  data, loading, kpiValue, kpiLabel, rangeLabel,
}: {
  data: { label: string; rate: number; isCurrent?: boolean }[];
  loading: boolean; kpiValue: string; kpiLabel: string; rangeLabel: string;
}) {
  const [hovered, setHovered] = useState<number | null>(null);
  const W = 600; const H = 240; const PL = 46; const PR = 12; const PT = 12; const PB = 30;
  const chartW = W - PL - PR; const chartH = H - PT - PB;
  const n = data.length;
  const colW = n > 0 ? chartW / n : chartW;

  const completedRates = data.filter((d) => !d.isCurrent && d.rate > 0).map((d) => d.rate);
  const minRate = completedRates.length > 0 ? Math.min(...completedRates) : 0;
  const maxRate = completedRates.length > 0 ? Math.max(...completedRates) : 2;
  const rateRange = Math.max(maxRate - minRate, 0.1);
  const ratePad = rateRange * 0.35;
  const rateMin = Math.max(0, minRate - ratePad);
  const rateMax = maxRate + ratePad;
  const rateStep = (rateMax - rateMin) / 4;
  const rateTicks = Array.from({ length: 4 }, (_, i) => rateMin + rateStep * (i + 1));

  const lineX = (i: number) => PL + colW * i + colW / 2;
  const lineY = (r: number) => PT + chartH - ((r - rateMin) / (rateMax - rateMin)) * chartH;

  const validPoints = data
    .map((d, i) => ({ x: lineX(i), y: lineY(d.rate), rate: d.rate, label: d.label, isCur: d.isCurrent }))
    .filter((p) => p.rate > 0 && !p.isCur);

  let linePath = "";
  let areaPath = "";
  if (validPoints.length > 0) {
    linePath = validPoints.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
    const bottom = PT + chartH;
    areaPath = `${linePath} L${validPoints[validPoints.length - 1].x.toFixed(1)},${bottom} L${validPoints[0].x.toFixed(1)},${bottom} Z`;
  }

  const labelEveryRate = n <= 12 ? 1 : Math.ceil(n / 8);

  return (
    <ChartCard title="Shkalla e Arkëtimit" subtitle={rangeLabel} kpiValue={kpiValue} kpiLabel={kpiLabel}>
      {loading ? (
        <div className="px-4 pb-4 pt-2">
          <svg viewBox="0 0 600 240" className="w-full" style={{ display: "block" }}>
            {/* Y-axis ticks */}
            {[0.2, 0.45, 0.7, 0.9].map((t, i) => (
              <rect key={i} x={0} y={12 + (1 - t) * 198} width={38} height={8} rx={4} fill="#f3f4f6" />
            ))}
            {/* Area */}
            <path d="M50,190 C110,175 160,150 220,120 C280,90 330,100 390,80 C440,65 500,55 588,42 L588,210 L50,210 Z" fill="#f9fafb" />
            {/* Line */}
            <path d="M50,190 C110,175 160,150 220,120 C280,90 330,100 390,80 C440,65 500,55 588,42" fill="none" stroke="#e5e7eb" strokeWidth="2.5" strokeLinecap="round" />
            {/* X-axis labels */}
            {[0,2,4,6,8,10].map((i) => (
              <rect key={i} x={50 + (538/12)*i + 2} y={224} width={28} height={8} rx={4} fill="#f3f4f6" />
            ))}
          </svg>
        </div>
      ) : (
        <div className="px-4 pb-4 pt-2 select-none" style={{ userSelect: "none" }}>
          <div style={{ position: "relative" }}>
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ display: "block", overflow: "visible" }}>
              <defs>
                <linearGradient id="rateAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#4f46e5" stopOpacity="0.14" />
                  <stop offset="100%" stopColor="#4f46e5" stopOpacity="0" />
                </linearGradient>
              </defs>

              {rateTicks.map((t) => {
                const y = lineY(t);
                return (
                  <g key={t}>
                    <line x1={PL} y1={y} x2={W - PR} y2={y} stroke="#f3f4f6" strokeWidth={1} />
                    <text x={PL - 7} y={y + 3.5} textAnchor="end" fontSize={9} fill="#d1d5db" fontFamily="system-ui">{t.toFixed(2)}%</text>
                  </g>
                );
              })}
              <line x1={PL} y1={PT + chartH} x2={W - PR} y2={PT + chartH} stroke="#e5e7eb" strokeWidth={1} />

              {areaPath && <path d={areaPath} fill="url(#rateAreaGrad)" />}
              {linePath && <path d={linePath} fill="none" stroke="#4f46e5" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />}

              {data.map((d, i) => {
                const x = lineX(i);
                const hasData = d.rate > 0 && !d.isCurrent;
                const isHov = hovered === i;
                const showLabel = i % labelEveryRate === 0 || !!d.isCurrent || i === n - 1;
                return (
                  <g key={i} onMouseEnter={() => setHovered(i)} onMouseLeave={() => setHovered(null)} style={{ cursor: "default" }}>
                    <rect x={PL + colW * i} y={PT} width={colW} height={chartH + PB} fill="transparent" />
                    {hasData && (
                      <circle cx={x} cy={lineY(d.rate)} r={isHov ? 5 : 3}
                        fill={isHov ? "#4f46e5" : "white"} stroke="#4f46e5" strokeWidth={2}
                        style={{ transition: "r 0.1s" }} />
                    )}
                    {showLabel && (
                      <text x={x} y={PT + chartH + 20} textAnchor="middle" fontSize={9.5}
                        fill={isHov ? "#4b5563" : "#9ca3af"} fontFamily="system-ui" style={{ transition: "fill 0.1s" }}>
                        {d.label}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>

            {hovered !== null && data[hovered]?.rate > 0 && !data[hovered]?.isCurrent && (() => {
              const d = data[hovered];
              const cx = lineX(hovered);
              const cy = lineY(d.rate);
              const leftPct = (cx / W) * 100;
              const topPct  = (cy / H) * 100;
              return (
                <div style={{ position: "absolute", top: `${topPct}%`, left: `${leftPct}%`, transform: "translate(-50%, -100%) translateY(-10px)", pointerEvents: "none", zIndex: 10 }}>
                <div className="bg-gray-900 border border-gray-700 rounded-xl px-3 py-2 text-white text-center whitespace-nowrap"
                  style={{ boxShadow: "0 4px 16px rgba(0,0,0,0.25)" }}>
                  <div className="text-[11px] text-gray-400 mb-0.5">{d.label}</div>
                  <div className="text-[14px] font-bold text-indigo-300">{d.rate.toFixed(2)}%</div>
                </div>
              </div>
            );
          })()}
          </div>
        </div>
      )}
    </ChartCard>
  );
}

// ── Activities by outcome (horizontal bars) ───────────────────────────────────

function OutcomeChart({ data, loading, dateLabel }: { data: { outcome: string | null; count: number }[]; loading: boolean; dateLabel: string }) {
  const [hovered, setHovered] = useState<string | null>(null);
  const [tooltip, setTooltip] = useState<{ x: number; y: number; label: string; count: number; pct: number } | null>(null);
  const sorted = [...data].sort((a, b) => b.count - a.count);
  const total = sorted.reduce((s, r) => s + r.count, 0);
  const maxCount = sorted[0]?.count ?? 1;

  return (
    <ChartCard
      title="Rezultatet e Aktiviteteve"
      subtitle={dateLabel}
      kpiValue={loading ? "—" : total.toLocaleString()}
      kpiLabel="aktivitete"
    >
      {loading ? (
        <div className="p-5 space-y-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3">
              <div className="h-3 bg-gray-100 animate-pulse rounded shrink-0" style={{ width: 110 }} />
              <div className="flex-1 h-5 bg-gray-100 animate-pulse rounded" />
              <div className="h-3 w-20 bg-gray-100 animate-pulse rounded shrink-0" />
            </div>
          ))}
        </div>
      ) : sorted.length === 0 ? (
        <div className="py-10 text-center text-[12.5px] text-gray-400">Nuk ka aktivitete për periudhën e zgjedhur</div>
      ) : (
        <div className="px-5 py-4 flex flex-col flex-1 justify-around">
          {sorted.map((r) => {
            const pct = total > 0 ? (r.count / total) * 100 : 0;
            const barPct = maxCount > 0 ? (r.count / maxCount) * 100 : 0;
            const key = r.outcome ?? "OTHER";
            const color = OUTCOME_COLORS[key] ?? "#9ca3af";
            const label = OUTCOME_LABEL[key] ?? key;
            const isHov = hovered === key;

            return (
              <div key={key} className="flex items-center gap-3 rounded-lg transition-colors"
                onMouseEnter={(e) => { setHovered(key); const rect = e.currentTarget.getBoundingClientRect(); setTooltip({ x: rect.left + rect.width / 2, y: rect.top, label, count: r.count, pct }); }}
                onMouseLeave={() => { setHovered(null); setTooltip(null); }}
                style={{ cursor: "default" }}>
                <div className="text-[11.5px] text-gray-600 shrink-0 truncate text-right"
                  style={{ width: 110, fontWeight: isHov ? 500 : 400, color: isHov ? "#374151" : "#6b7280", transition: "color 0.1s" }}>
                  {label}
                </div>
                <div className="flex-1 relative h-5 overflow-hidden rounded-sm bg-gray-100">
                  <div className="h-full rounded-sm transition-all duration-500"
                    style={{ width: `${barPct}%`, backgroundColor: color, opacity: isHov ? 1 : 0.8 }} />
                </div>
                <div className="shrink-0 flex items-center gap-2 tabular">
                  <span className="text-[12.5px] font-semibold text-gray-900" style={{ minWidth: 44, textAlign: "right" }}>{r.count.toLocaleString()}</span>
                  <span className="text-[11px] text-gray-400" style={{ minWidth: 36, textAlign: "right" }}>{pct.toFixed(1)}%</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
      {tooltip && (
        <div className="fixed z-[9999] pointer-events-none" style={{ left: tooltip.x, top: tooltip.y - 8, transform: "translate(-50%, -100%)" }}>
          <div className="bg-gray-900 text-white rounded-lg px-2.5 py-1.5 shadow-xl text-[11px] whitespace-nowrap space-y-0.5">
            <div className="font-semibold text-[11.5px]">{tooltip.label}</div>
            <div className="text-gray-300">{tooltip.count.toLocaleString()} aktivitete</div>
            <div className="text-gray-400">{tooltip.pct.toFixed(1)}% e totalit</div>
          </div>
        </div>
      )}
    </ChartCard>
  );
}

// ── Outstanding by institution (horizontal bars) ──────────────────────────────

function InstitutionChart({ data, totalOutstanding, loading }: {
  data: { institutionId: string; name: string; shortName: string; outstanding: number }[];
  totalOutstanding: number; loading: boolean;
}) {
  const [hovered, setHovered] = useState<string | null>(null);
  const [tooltip, setTooltip] = useState<{ x: number; y: number; name: string; outstanding: number; pct: number } | null>(null);
  const maxVal = data[0]?.outstanding ?? 1;

  return (
    <ChartCard
      title="Borxhi sipas Institucionit"
      subtitle={`Ekspozimi i portofolit · ${new Date().toLocaleDateString("sq-AL", { day: "2-digit", month: "short", year: "numeric" })}`}
      kpiValue={loading ? "—" : fmtShort(totalOutstanding)}
      kpiLabel="total"
    >
      {loading ? (
        <div className="p-5 space-y-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3">
              <div className="h-3 bg-gray-100 animate-pulse rounded shrink-0" style={{ width: 100 }} />
              <div className="flex-1 h-5 bg-gray-100 animate-pulse rounded" />
              <div className="h-3 w-16 bg-gray-100 animate-pulse rounded shrink-0" />
            </div>
          ))}
        </div>
      ) : data.length === 0 ? (
        <div className="py-10 text-center text-[12.5px] text-gray-400">Nuk ka të dhëna</div>
      ) : (() => {
        const TOP_N = 8;
        const visible = data.slice(0, TOP_N);
        const rest = data.length - TOP_N;
        return (
          <div className="px-5 py-4 space-y-2.5">
            {visible.map((r) => {
              const pct = totalOutstanding > 0 ? (r.outstanding / totalOutstanding) * 100 : 0;
              const barPct = maxVal > 0 ? (r.outstanding / maxVal) * 100 : 0;
              const isHov = hovered === r.institutionId;
              return (
                <div key={r.institutionId} className="flex items-center gap-3 rounded-lg transition-colors"
                  onMouseEnter={(e) => { setHovered(r.institutionId); const rect = e.currentTarget.getBoundingClientRect(); setTooltip({ x: rect.left + rect.width / 2, y: rect.top, name: r.name, outstanding: r.outstanding, pct }); }}
                  onMouseLeave={() => { setHovered(null); setTooltip(null); }}
                  style={{ cursor: "default" }}>
                  <div className="text-[11.5px] shrink-0 truncate text-right"
                    style={{ width: 62, fontWeight: isHov ? 600 : 500, color: isHov ? "#374151" : "#6b7280", transition: "color 0.1s" }}>
                    {r.shortName || r.name}
                  </div>
                  <div className="flex-1 relative h-5 overflow-hidden rounded-sm bg-gray-100">
                    <div className="h-full rounded-sm transition-all duration-500"
                      style={{ width: `${barPct}%`, backgroundColor: isHov ? "#4f46e5" : "#6366f1" }} />
                  </div>
                  <div className="shrink-0 flex items-center gap-2 tabular">
                    <span className="text-[12.5px] font-semibold text-gray-900" style={{ minWidth: 52, textAlign: "right" }}>{fmtShort(r.outstanding)}</span>
                    <span className="text-[11px] text-gray-400" style={{ minWidth: 32, textAlign: "right" }}>{pct.toFixed(1)}%</span>
                  </div>
                </div>
              );
            })}
            {rest > 0 && (
              <div className="text-[11px] text-gray-400 text-right pt-1">
                dhe {rest} institucione të tjera
              </div>
            )}
          </div>
        );
      })()}
      {tooltip && (
        <div className="fixed z-[9999] pointer-events-none" style={{ left: tooltip.x, top: tooltip.y - 8, transform: "translate(-50%, -100%)" }}>
          <div className="bg-gray-900 text-white rounded-lg px-2.5 py-1.5 shadow-xl text-[11px] whitespace-nowrap space-y-0.5">
            <div className="font-semibold text-[11.5px]">{tooltip.name}</div>
            <div className="text-indigo-400 font-semibold">{tooltip.outstanding.toLocaleString("sq-AL", { style: "currency", currency: "EUR", maximumFractionDigits: 0 })}</div>
            <div className="text-gray-400">{tooltip.pct.toFixed(1)}% e totalit</div>
          </div>
        </div>
      )}
    </ChartCard>
  );
}

// ── Branch comparison (dual horizontal bars) ──────────────────────────────────

function BranchComparisonChart({ data, rangeLabel, loading, isAdmin }: {
  data: { id: string; name: string; activeCases: number; collectionsThisMonth: number }[];
  rangeLabel: string; loading: boolean; isAdmin: boolean;
}) {
  const [hovered, setHovered] = useState<string | null>(null);
  const [tooltip, setTooltip] = useState<{ x: number; y: number; name: string; activeCases: number; collected: number } | null>(null);
  const rows = [...data].sort((a, b) => b.activeCases - a.activeCases);
  const maxCases = Math.max(...rows.map((r) => r.activeCases), 1);
  const maxCollections = Math.max(...rows.map((r) => r.collectionsThisMonth), 1);

  const badge = !isAdmin ? (
    <span className="text-[10px] font-medium text-indigo-500 bg-indigo-50 px-2 py-0.5 rounded-full">Vetëm Admin</span>
  ) : undefined;

  return (
    <ChartCard
      title="Krahasimi i Degëve"
      subtitle={`Pasqyrë e administratorit · ${rangeLabel}`}
      kpiValue={loading ? "—" : `${rows.length}`}
      kpiLabel="degë"
      badge={badge}
    >
      {loading ? (
        <div className="p-5">
          {/* Column headers */}
          <div className="grid gap-6 mb-4" style={{ gridTemplateColumns: "120px 1fr 1fr" }}>
            <div />
            <div className="h-2 bg-gray-100 animate-pulse rounded mx-auto w-20" />
            <div className="h-2 bg-gray-100 animate-pulse rounded mx-auto w-20" />
          </div>
          <div className="space-y-3">
            {Array.from({ length: 7 }).map((_, i) => (
              <div key={i} className="grid gap-6 items-center" style={{ gridTemplateColumns: "120px 1fr 1fr" }}>
                <div className="h-3 bg-gray-100 animate-pulse rounded" style={{ width: `${60 + (i % 3) * 15}%` }} />
                <div className="flex items-center gap-2">
                  <div className="flex-1 h-5 bg-gray-100 animate-pulse rounded" style={{ width: `${90 - i * 8}%` }} />
                  <div className="h-3 bg-gray-100 animate-pulse rounded shrink-0 w-10" />
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex-1 h-5 bg-gray-100 animate-pulse rounded" style={{ width: `${80 - i * 6}%` }} />
                  <div className="h-3 bg-gray-100 animate-pulse rounded shrink-0 w-10" />
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : rows.length === 0 ? (
        <div className="py-10 text-center text-[12.5px] text-gray-400">Nuk ka të dhëna</div>
      ) : (
        <div className="p-5">
          {/* Column headers */}
          <div className="grid gap-6 mb-4" style={{ gridTemplateColumns: "120px 1fr 1fr" }}>
            <div />
            <div className="text-[11px] font-semibold text-gray-500 uppercase tracking-wide text-center">Klientë Aktive</div>
            <div className="text-[11px] font-semibold text-gray-500 uppercase tracking-wide text-center">Arkëtime</div>
          </div>
          <div className="space-y-3">
            {rows.map((r) => {
              const casesPct = maxCases > 0 ? (r.activeCases / maxCases) * 100 : 0;
              const collPct  = maxCollections > 0 ? (r.collectionsThisMonth / maxCollections) * 100 : 0;
              const isHov = hovered === r.id;
              return (
                <div key={r.id} className="grid gap-6 items-center transition-colors"
                  style={{ gridTemplateColumns: "120px 1fr 1fr" }}
                  onMouseEnter={(e) => { setHovered(r.id); const rect = e.currentTarget.getBoundingClientRect(); setTooltip({ x: rect.left + rect.width / 2, y: rect.top, name: r.name, activeCases: r.activeCases, collected: r.collectionsThisMonth }); }}
                  onMouseLeave={() => { setHovered(null); setTooltip(null); }}>
                  <div className="text-[12.5px] font-medium truncate"
                    style={{ color: isHov ? "#111827" : "#374151", transition: "color 0.1s" }}>
                    {r.name}
                  </div>
                  {/* Cases bar */}
                  <div className="flex items-center gap-2">
                    <div className="flex-1 relative h-5 overflow-hidden rounded-sm bg-gray-100">
                      <div className="h-full rounded-sm transition-all duration-500"
                        style={{ width: `${casesPct}%`, backgroundColor: isHov ? "#4f46e5" : "#6366f1" }} />
                    </div>
                    <span className="text-[12px] font-semibold text-gray-800 tabular shrink-0" style={{ minWidth: 44, textAlign: "right" }}>
                      {r.activeCases.toLocaleString()}
                    </span>
                  </div>
                  {/* Collections bar */}
                  <div className="flex items-center gap-2">
                    <div className="flex-1 relative h-5 overflow-hidden rounded-sm bg-gray-100">
                      <div className="h-full rounded-sm transition-all duration-500"
                        style={{ width: `${collPct}%`, backgroundColor: isHov ? "#059669" : "#10b981" }} />
                    </div>
                    <span className={`text-[12px] font-semibold tabular shrink-0 ${r.collectionsThisMonth > 0 ? "text-emerald-700" : "text-gray-300"}`}
                      style={{ minWidth: 52, textAlign: "right" }}>
                      {r.collectionsThisMonth > 0 ? fmtShort(r.collectionsThisMonth) : "—"}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
      {tooltip && (
        <div className="fixed z-[9999] pointer-events-none" style={{ left: tooltip.x, top: tooltip.y - 8, transform: "translate(-50%, -100%)" }}>
          <div className="bg-gray-900 text-white rounded-lg px-2.5 py-1.5 shadow-xl text-[11px] whitespace-nowrap space-y-0.5">
            <div className="font-semibold text-[11.5px]">{tooltip.name}</div>
            <div className="text-indigo-400">{tooltip.activeCases.toLocaleString()} klientë aktiv</div>
            {tooltip.collected > 0 && <div className="text-emerald-400 font-semibold">{tooltip.collected.toLocaleString("sq-AL", { style: "currency", currency: "EUR", maximumFractionDigits: 0 })} muajin</div>}
          </div>
        </div>
      )}
    </ChartCard>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

function AnalyticsPageInner() {
  const { user } = useAuth();
  const isAdmin   = user?.role === "ADMIN";

  const now = new Date();
  const yr  = now.getFullYear();
  const mo  = now.getMonth();

  const [datePreset, setDatePreset] = useState<DatePreset>("6months");
  const [customRange, setCustomRange] = useState<CustomRange | undefined>();
  const [dateFrom, setDateFrom] = useState(() => presetToRange("6months").from);
  const [dateTo,   setDateTo]   = useState(() => presetToRange("6months").to);
  const [officeFilter, setOfficeFilter] = useState("");

  const officeId = isAdmin ? (officeFilter || undefined) : user?.officeId ?? undefined;

  const { data: stats, isLoading: loading } = useSWR(
    ["analytics-stats", officeId, dateFrom, dateTo],
    () => casesApi.dashboardStats(officeId, undefined, dateFrom, dateTo),
    { revalidateOnFocus: false },
  );

  const { data: offices } = useSWR(
    isAdmin ? "offices-list" : null,
    () => officesApi.list(),
    { revalidateOnFocus: false },
  );

  const isWeekly = useWeeklyGranularity(datePreset, customRange);

  // Build month buckets (for 6m+ periods)
  const chartMonths = useMemo(() => {
    const months: Date[] = [];
    if (datePreset === "custom" && customRange?.from && customRange?.to) {
      const start = new Date(customRange.from);
      const end = new Date(customRange.to);
      const d = new Date(start.getFullYear(), start.getMonth(), 1);
      while (d.getFullYear() < end.getFullYear() || (d.getFullYear() === end.getFullYear() && d.getMonth() <= end.getMonth())) {
        months.push(new Date(d));
        d.setMonth(d.getMonth() + 1);
      }
    } else {
      const n = presetToNMonths(datePreset);
      for (let i = n - 1; i >= 0; i--) months.push(new Date(yr, mo - i, 1));
    }
    return months;
  }, [datePreset, customRange, yr, mo]);

  // Build week buckets (for last_month / 3months / short custom ranges)
  const chartWeeks = useMemo(() => {
    const weeks: Date[] = [];
    const currentMonday = getMondayOfWeek(now);
    if (datePreset === "custom" && customRange?.from && customRange?.to) {
      const d = getMondayOfWeek(new Date(customRange.from));
      const end = new Date(customRange.to);
      while (d <= end) { weeks.push(new Date(d)); d.setDate(d.getDate() + 7); }
    } else {
      const nWeeks = datePreset === "last_month" ? 5 : 13;
      for (let i = nWeeks - 1; i >= 0; i--) {
        const d = new Date(currentMonday);
        d.setDate(d.getDate() - i * 7);
        weeks.push(d);
      }
    }
    return weeks;
  }, [datePreset, customRange, now]);

  const rangeStart = isWeekly ? (chartWeeks[0] ?? now) : (chartMonths[0] ?? new Date(yr, mo, 1));
  const rangeEnd   = isWeekly ? (chartWeeks[chartWeeks.length - 1] ?? now) : (chartMonths[chartMonths.length - 1] ?? new Date(yr, mo, 1));
  const rangeLabel = isWeekly
    ? `${fmtWeekLabel(rangeStart, yr)} – ${fmtWeekLabel(rangeEnd, yr)} (javore)`
    : `${MONTHS[rangeStart.getMonth()]} ${rangeStart.getFullYear()} – ${MONTHS[rangeEnd.getMonth()]} ${rangeEnd.getFullYear()}`;

  const chartData = useMemo(() => {
    if (isWeekly) {
      const weekMap = new Map(
        ((stats as any)?.weeklyCollections ?? [] as { week: string; total: number; rate: number }[])
          .map((w: { week: string; total: number; rate: number }) => [w.week, w])
      );
      const currentMonday = getMondayOfWeek(now);
      const currentKey = `${currentMonday.getFullYear()}-${String(currentMonday.getMonth()+1).padStart(2,"0")}-${String(currentMonday.getDate()).padStart(2,"0")}`;
      return chartWeeks.map((monday) => {
        const key = `${monday.getFullYear()}-${String(monday.getMonth()+1).padStart(2,"0")}-${String(monday.getDate()).padStart(2,"0")}`;
        const d = weekMap.get(key) as { total: number; rate: number } | undefined;
        return { label: fmtWeekLabel(monday, yr), total: d?.total ?? 0, rate: d?.rate ?? 0, isCurrent: key === currentKey };
      });
    }
    const map: Record<string, { total: number; rate: number }> = {};
    for (const m of ((stats?.monthlyCollections ?? []) as { month: string; total: number; rate: number }[])) map[m.month] = m;
    return chartMonths.map((d) => {
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      return {
        label: MONTHS_SHORT[d.getMonth()] + (d.getFullYear() !== yr ? ` '${String(d.getFullYear()).slice(2)}` : ""),
        total: map[key]?.total ?? 0,
        rate:  map[key]?.rate  ?? 0,
        isCurrent: key === `${yr}-${String(mo + 1).padStart(2, "0")}`,
      };
    });
  }, [isWeekly, stats, chartWeeks, chartMonths, yr, mo, now]);

  // Last completed month stats (for KPI headers)
  const prevMonthKey = `${yr}-${String(mo).padStart(2, "0")}`;
  const prevMonthData = (stats?.monthlyCollections ?? [] as { month: string; total: number; rate?: number }[])
    .find((m: { month: string; total: number; rate?: number }) => m.month === prevMonthKey);
  const prevMonthTotal = prevMonthData?.total ?? 0;
  const prevMonthRate  = prevMonthData?.rate  ?? 0;
  const prevMonthLabel = `${MONTHS[mo === 0 ? 11 : mo - 1]} ${mo === 0 ? yr - 1 : yr}`;

  const outcomeData: { outcome: string | null; count: number }[] = stats?.activitiesByOutcome ?? [];

  const institutionData: { institutionId: string; name: string; shortName: string; outstanding: number }[] =
    stats?.outstandingByInstitution ?? [];

  const officeData: { id: string; name: string; activeCases: number; collectionsThisMonth: number }[] =
    stats?.officeComparison ?? [];

  const agingData: { bucket: string; count: number; outstanding: number }[] =
    stats?.agingAnalysis ?? [];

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
          { title: "Grafikët", body: "Shtyllat jeshile tregojnë shumën e arkëtuar mujore. Vija blu tregon shkallën e rikuperimit." },
        ]}
      />

      <div className="p-4 md:p-6 space-y-5">

        {/* Filters */}
        <div className="flex items-center gap-2 flex-wrap">
          <DatePresetPicker
            label="Periudha"
            value={datePreset}
            presets={ANALYTICS_PRESETS}
            customRange={datePreset === "custom" ? customRange : undefined}
            onChange={(p, r) => {
              setDatePreset(p);
              setDateFrom(r.from);
              setDateTo(r.to);
              if (p === "custom") setCustomRange(r);
              else setCustomRange(undefined);
            }}
          />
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

        {/* KPI tiles */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <KpiCard
            label="Arkëtuar në Periudhë"
            value={loading ? "—" : fmtShort(stats?.collectionsThisMonth ?? 0)}
            sub={rangeLabel}
            loading={loading}
          />
          <KpiCard
            label="Shkalla e Arkëtimit"
            value={loading ? "—" : `${currentRate.toFixed(2)}%`}
            sub={rangeLabel}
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

        {/* Monthly collections + Collection rate */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div>
            <MonthlyCollectionsChart
              data={chartData}
              loading={loading}
              kpiValue={loading ? "—" : fmtFull(prevMonthTotal)}
              kpiLabel={`në ${prevMonthLabel}`}
              rangeLabel={rangeLabel}
            />
          </div>
          <div>
            <CollectionRateChart
              data={chartData}
              loading={loading}
              kpiValue={loading ? "—" : `${prevMonthRate.toFixed(2)}%`}
              kpiLabel={`në ${prevMonthLabel}`}
              rangeLabel="Rikuperim ndaj borxhit fillestar"
            />
          </div>
        </div>

        {/* Phase breakdown + Institution outstanding */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
          <OutcomeChart data={outcomeData} loading={loading} dateLabel={dateFrom && dateTo ? `${new Date(dateFrom).toLocaleDateString("sq-AL", { day: "2-digit", month: "short", year: "numeric" })} – ${new Date(dateTo).toLocaleDateString("sq-AL", { day: "2-digit", month: "short", year: "numeric" })}` : "Periudha e zgjedhur"} />
          <InstitutionChart
            data={institutionData}
            totalOutstanding={stats?.totalOutstanding ?? 0}
            loading={loading}
          />
        </div>

        {/* Branch comparison */}
        <BranchComparisonChart
          data={officeData}
          rangeLabel={rangeLabel}
          loading={loading}
          isAdmin={isAdmin}
        />

        {/* Portfolio aging */}
        <AgingChart data={agingData} />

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
