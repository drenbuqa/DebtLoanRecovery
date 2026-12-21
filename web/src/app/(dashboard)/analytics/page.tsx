"use client";

import React, { useState, useMemo } from "react";
import useSWR from "swr";
import Topbar from "@/components/layout/Topbar";
import { cases as casesApi, offices as officesApi, performance as perfApi } from "@/lib/api";
import { Banknote, CreditCard, History, MessageSquareText, Percent, ShieldAlert, Users, Wallet } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { AccessGuard } from "@/components/AccessGuard";
import { Select } from "@/components/ui/Select";
import { DatePresetPicker, DatePreset, ANALYTICS_PRESETS, presetToRange } from "@/components/ui/DatePresetPicker";
import { ChartCard as PremiumCard, HeaderStat, KpiTile, fmtEuroCompact, fmtInt } from "@/components/charts/kit";
import { MonthlyBarChart, OutcomeDonut, OverdueMonitor, PaymentHistoryChart } from "@/components/charts/premium";

type CustomRange = { from: string; to: string };

const MONTHS = ["Janar","Shkurt","Mars","Prill","Maj","Qershor","Korrik","Gusht","Shtator","Tetor","Nëntor","Dhjetor"];
const MONTHS_SHORT = ["Jan","Shk","Mar","Pri","Maj","Qer","Kor","Gus","Sht","Tet","Nën","Dhj"];

function fmtShort(v: number) {
  if (v >= 1_000_000) return `€${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 10_000)    return `€${(v / 1_000).toFixed(0)}k`;
  if (v >= 1_000)     return `€${(v / 1_000).toFixed(1)}k`;
  return `€${v.toLocaleString()}`;
}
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
    <div className={`chart-rise bg-white rounded-2xl border border-gray-200/80 overflow-hidden flex flex-col ${className}`}
      style={{ boxShadow: "0 1px 2px rgba(16,24,40,0.04), 0 10px 28px -14px rgba(16,24,40,0.10)" }}>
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
                  <div className="flex-1 relative h-5 overflow-hidden rounded-full bg-gray-100">
                    <div className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${barPct}%`, backgroundColor: isHov ? "#6d28d9" : "#8b5cf6" }} />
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
            <div className="text-violet-300 font-semibold">{tooltip.outstanding.toLocaleString("sq-AL", { style: "currency", currency: "EUR", maximumFractionDigits: 0 })}</div>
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
    <span className="text-[10px] font-medium text-violet-600 bg-violet-50 px-2 py-0.5 rounded-full">Vetëm Admin</span>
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
                    <div className="flex-1 relative h-5 overflow-hidden rounded-full bg-gray-100">
                      <div className="h-full rounded-full transition-all duration-500"
                        style={{ width: `${casesPct}%`, backgroundColor: isHov ? "#6d28d9" : "#8b5cf6" }} />
                    </div>
                    <span className="text-[12px] font-semibold text-gray-800 tabular shrink-0" style={{ minWidth: 44, textAlign: "right" }}>
                      {r.activeCases.toLocaleString()}
                    </span>
                  </div>
                  {/* Collections bar */}
                  <div className="flex items-center gap-2">
                    <div className="flex-1 relative h-5 overflow-hidden rounded-full bg-gray-100">
                      <div className="h-full rounded-full transition-all duration-500"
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
            <div className="text-violet-300">{tooltip.activeCases.toLocaleString()} klientë aktiv</div>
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
  const isOfficer = user?.role === "OFFICER";
  const isManager = user?.role === "MANAGER";

  const now = new Date();
  const yr  = now.getFullYear();
  const mo  = now.getMonth();

  const [datePreset, setDatePreset] = useState<DatePreset>("6months");
  const [customRange, setCustomRange] = useState<CustomRange | undefined>();
  const [dateFrom, setDateFrom] = useState(() => presetToRange("6months").from);
  const [dateTo,   setDateTo]   = useState(() => presetToRange("6months").to);
  const [officeFilter, setOfficeFilter] = useState("");

  // Admin picks an office; managers are limited to their own; officers to their own clients (the server enforces it)
  const officeId = isAdmin ? (officeFilter || undefined) : user?.officeId ?? undefined;
  const chartOffice = isAdmin ? (officeFilter || undefined) : undefined;

  const { data: offices } = useSWR(isAdmin ? "offices-list" : null, () => officesApi.list(), { revalidateOnFocus: false });
  const { data: series, isLoading: seriesLoading } = useSWR(
    !isOfficer ? ["analytics-series", chartOffice ?? "-"] : null,
    () => perfApi.monthlySeries({ officeId: chartOffice }),
    { revalidateOnFocus: false },
  );
  const { data: monitor, isLoading: monitorLoading } = useSWR(
    ["analytics-monitor", chartOffice ?? "-"],
    () => perfApi.overdueMonitor({ officeId: chartOffice }),
    { revalidateOnFocus: false },
  );
  const { data: history, isLoading: historyLoading } = useSWR(
    ["analytics-history", chartOffice ?? "-"],
    () => perfApi.paymentHistory({ officeId: chartOffice }),
    { revalidateOnFocus: false },
  );

  const isWeekly = useWeeklyGranularity(datePreset, customRange);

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

  const chartWeeks = useMemo(() => {
    const weeks: Date[] = [];
    const currentMonday = getMondayOfWeek(new Date());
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
  }, [datePreset, customRange]);

  // Month-based periods start on the 1st of the first month shown, so the totals, the KPI tile and the bars always agree
  const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const queryFrom = !isWeekly && datePreset !== "custom" && chartMonths[0] ? ymd(chartMonths[0]) : dateFrom;
  const { data: stats, isLoading: loading } = useSWR(
    ["analytics-stats", officeId, queryFrom, dateTo],
    () => casesApi.dashboardStats(officeId, undefined, queryFrom, dateTo),
    { revalidateOnFocus: false },
  );

  const rangeStart = isWeekly ? (chartWeeks[0] ?? now) : (chartMonths[0] ?? new Date(yr, mo, 1));
  const rangeEnd   = isWeekly ? (chartWeeks[chartWeeks.length - 1] ?? now) : (chartMonths[chartMonths.length - 1] ?? new Date(yr, mo, 1));
  const rangeLabel = isWeekly
    ? `${fmtWeekLabel(rangeStart, yr)} – ${fmtWeekLabel(rangeEnd, yr)} (javore)`
    : `${MONTHS[rangeStart.getMonth()]} ${rangeStart.getFullYear()} – ${MONTHS[rangeEnd.getMonth()]} ${rangeEnd.getFullYear()}`;

  // Collections for the chosen period (bars)
  const periodPoints = useMemo(() => {
    if (isWeekly) {
      const weekMap = new Map(((stats as any)?.weeklyCollections ?? []).map((w: { week: string; total: number }) => [w.week, w]));
      const currentMonday = getMondayOfWeek(new Date());
      const keyOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      return chartWeeks.map((monday) => {
        const key = keyOf(monday);
        const label = fmtWeekLabel(monday, yr);
        return { key, label, fullLabel: `Java e ${label}`, value: (weekMap.get(key) as any)?.total ?? 0, isCurrent: key === keyOf(currentMonday) };
      });
    }
    const map: Record<string, number> = {};
    for (const m of ((stats?.monthlyCollections ?? []) as { month: string; total: number }[])) map[m.month] = m.total;
    return chartMonths.map((d) => {
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      return {
        key,
        label: MONTHS_SHORT[d.getMonth()] + (d.getFullYear() !== yr ? ` '${String(d.getFullYear()).slice(2)}` : ""),
        fullLabel: `${MONTHS[d.getMonth()]} ${d.getFullYear()}`,
        value: map[key] ?? 0,
        isCurrent: key === `${yr}-${String(mo + 1).padStart(2, "0")}`,
      };
    });
  }, [isWeekly, stats, chartWeeks, chartMonths, yr, mo]);
  const periodTotal = periodPoints.reduce((s, p) => s + p.value, 0);

  const seriesPoints = (series?.months ?? []).map((m) => ({ key: m.key, label: m.label, fullLabel: m.fullLabel, value: m.payments, isCurrent: m.isCurrent }));

  const outcomeData: { outcome: string | null; count: number }[] = stats?.activitiesByOutcome ?? [];
  const institutionData: { institutionId: string; name: string; shortName: string; outstanding: number }[] = stats?.outstandingByInstitution ?? [];
  const officeData: { id: string; name: string; activeCases: number; collectionsThisMonth: number }[] = stats?.officeComparison ?? [];
  const currentRate = stats?.totalOutstanding ? ((stats.collectionsThisMonth ?? 0) / stats.totalOutstanding) * 100 : 0;
  const todayLabel = new Date().toLocaleDateString("sq-AL", { day: "2-digit", month: "short", year: "numeric" });
  const periodHint = queryFrom && dateTo
    ? `${new Date(queryFrom).toLocaleDateString("sq-AL", { day: "2-digit", month: "short", year: "numeric" })} – ${new Date(dateTo).toLocaleDateString("sq-AL", { day: "2-digit", month: "short", year: "numeric" })}`
    : "Periudha e zgjedhur";

  const filters = (
    <div className="flex items-center gap-2 flex-wrap">
      <DatePresetPicker
        label="Periudha"
        value={datePreset}
        presets={ANALYTICS_PRESETS}
        customRange={datePreset === "custom" ? customRange : undefined}
        onChange={(p, r) => {
          setDatePreset(p); setDateFrom(r.from); setDateTo(r.to);
          if (p === "custom") setCustomRange(r); else setCustomRange(undefined);
        }}
      />
      {isAdmin && (
        <div className="w-44">
          <Select label="Zyra" value={officeFilter} onChange={setOfficeFilter} placeholder="Të gjitha zyrat" clearable
            options={(offices ?? []).map((o: any) => ({ value: o.id, label: o.name }))} />
        </div>
      )}
    </div>
  );

  // ── Officer: focused on their own work ──
  if (isOfficer) {
    return (
      <div className="flex flex-col">
        <Topbar
          title="Analitikë"
          subtitle="Çfarë ka kaluar datën, rezultatet e aktiviteteve dhe historia e pagesave"
          help={[
            { title: "Çfarë tregon kjo faqe?", body: "Numri i klientëve tuaj që kanë një datë të kaluar (ndjekje, premtim, vonesë, dështim), rezultatet e aktiviteteve tuaja dhe si paguajnë klientët tuaj." },
            { title: "Klikoni mbi një kartë", body: "Çdo kartë hap listën e atyre klientëve te faqja 'Klientët', që të dini saktësisht kë të telefononi." },
          ]}
        />
        <div className="p-4 md:p-6 space-y-5">
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
            <KpiTile label="Arkëtuar në periudhë" value={stats?.collectionsThisMonth ?? 0} format={fmtEuroCompact} sub={rangeLabel} icon={<Banknote size={18} />} tone="emerald" loading={loading} delay={0} />
            <KpiTile label="Klientë aktivë" value={stats?.activeCases ?? 0} sub={`Deri më ${todayLabel}`} icon={<Users size={18} />} tone="violet" loading={loading} delay={60} />
            <KpiTile label="Borxhi aktual" value={stats?.totalOutstanding ?? 0} format={fmtEuroCompact} sub="i portofolit tuaj" icon={<Wallet size={18} />} tone="amber" loading={loading} delay={120} />
            <KpiTile label="Premtime për sot" value={stats?.promisesToday ?? 0} sub="klientë me afat sot" icon={<ShieldAlert size={18} />} tone="rose" loading={loading} delay={180} />
          </div>

          <PremiumCard title="Klientët me datë të kaluar" subtitle="Sa nga klientët tuaj kanë kaluar datën — klikoni për t'i parë"
            icon={<ShieldAlert size={18} />} delay={220}
            info="Ndjekja e radhës: data e ndjekjes ka kaluar. Premtimet: data e premtimit ka kaluar dhe klienti nuk ka paguar. Vonesat: 1–30 ditë pas afatit. Dështimet: mbi 30 ditë pas afatit. Një pagesë e plotë e heq klientin nga lista.">
            <OverdueMonitor data={monitor} loading={monitorLoading} />
          </PremiumCard>

          <div className="flex items-center gap-2 flex-wrap">{filters}</div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <PremiumCard title="Rezultatet e aktiviteteve" subtitle={periodHint} icon={<MessageSquareText size={18} />} delay={280}
              info="Çfarë ka dalë nga telefonatat, vizitat dhe takimet tuaja në periudhën e zgjedhur: sa klientë kanë premtuar, sa kanë refuzuar, sa nuk janë përgjigjur etj.">
              <OutcomeDonut data={outcomeData} loading={loading} />
            </PremiumCard>
            <PremiumCard title="Historia e pagesave" subtitle={history ? `Si paguajnë klientët tuaj · ${history.month}` : "Si paguajnë klientët tuaj"} icon={<History size={18} />} delay={340}
              right={<HeaderStat value={fmtInt((history?.segments ?? []).reduce((s, x) => s + x.paidThisMonth, 0))} label="kanë paguar këtë muaj" tone="emerald" />}
              info="Klientët ndahen sipas kohës kur kanë paguar për herë të fundit para këtij muaji. Shtylla jeshile tregon sa prej tyre kanë paguar sërish këtë muaj.">
              <PaymentHistoryChart segments={history?.segments ?? []} loading={historyLoading} />
            </PremiumCard>
          </div>
        </div>
      </div>
    );
  }

  // ── Manager / Admin / Viewer ──
  return (
    <div className="flex flex-col">
      <Topbar
        title="Analitikë"
        subtitle="Arkëtimet, pagesat, klientët me datë të kaluar dhe shpërndarja e portofolit"
        help={[
          { title: "Çfarë tregon kjo faqe?", body: "Pasqyrë e shëndetit të portofolit: arkëtimet dhe pagesat mujore, klientët me datë të kaluar, rezultatet e aktiviteteve dhe historia e pagesave." },
          { title: "Klientët me datë të kaluar", body: "Monitoron filtrat e faqes 'Klientët': ndjekja e radhës, premtimet, vonesat dhe dështimet që kanë kaluar datën. Klikoni një kartë për të hapur listën." },
          { title: "Historia e pagesave", body: "Klientët ndahen sipas kohës së pagesës së fundit para këtij muaji, dhe shihni sa prej tyre kanë paguar sërish këtë muaj." },
        ]}
      />
      <div className="p-4 md:p-6 space-y-5">
        {filters}

        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
          <KpiTile label="Arkëtuar në periudhë" value={stats?.collectionsThisMonth ?? 0} format={fmtEuroCompact} sub={rangeLabel} icon={<Banknote size={18} />} tone="emerald" loading={loading} delay={0} />
          <KpiTile label="Shkalla e arkëtimit" value={currentRate} format={(v) => `${v.toFixed(2)}%`} sub="arkëtuar ndaj borxhit aktual" icon={<Percent size={18} />} tone="violet" loading={loading} delay={60} />
          <KpiTile label="Borxhi aktual" value={stats?.totalOutstanding ?? 0} format={fmtEuroCompact} sub={`Deri më ${todayLabel}`} icon={<Wallet size={18} />} tone="amber" loading={loading} delay={120} />
          <KpiTile label="Klientë aktivë" value={stats?.activeCases ?? 0} sub={`Deri më ${todayLabel}`} icon={<Users size={18} />} tone="violet" loading={loading} delay={180} />
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <PremiumCard title="Arkëtimet" subtitle={rangeLabel} icon={<Banknote size={18} />} delay={220}
            right={<HeaderStat value={fmtEuroCompact(periodTotal)} label="në periudhë" tone="emerald" />}
            info="Shuma e arkëtuar për çdo muaj (ose javë) të periudhës së zgjedhur. Shtylla e errët është periudha aktuale.">
            <MonthlyBarChart data={periodPoints} kind="money" tone="emerald" loading={loading} valueLabel="arkëtuar" />
          </PremiumCard>
          <PremiumCard title="Numri i pagesave — 12 muajt e fundit" subtitle={isAdmin && !officeFilter ? "Gjithë DLR" : isManager ? "Zyra juaj" : "Sa pagesa kanë hyrë çdo muaj"} icon={<CreditCard size={18} />} delay={280}
            right={<HeaderStat value={fmtInt(series?.totals.payments ?? 0)} label="pagesa gjithsej" tone="violet" />}
            info="Sa pagesa janë regjistruar çdo muaj, pavarësisht shumës. Shtylla e errët është muaji aktual.">
            <MonthlyBarChart data={seriesPoints} kind="count" tone="violet" loading={seriesLoading} valueLabel="pagesa" />
          </PremiumCard>
        </div>

        <PremiumCard title="Monitorimi i filtrave — klientë me datë të kaluar" subtitle="Ndjekja e radhës, premtimet, vonesat dhe dështimet që kanë kaluar datën" icon={<ShieldAlert size={18} />} delay={340}
          info="Numri i klientëve në çdo filter të faqes 'Klientët' që e ka kaluar datën. Numrat janë të njëjtë me ato që shihni kur hapni filterin. Klikoni një shtyllë për të hapur listën. Një pagesë e plotë e heq klientin nga lista.">
          <OverdueMonitor data={monitor} loading={monitorLoading} variant="chart" />
        </PremiumCard>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <PremiumCard title="Rezultatet e aktiviteteve" subtitle={periodHint} icon={<MessageSquareText size={18} />} delay={400}
            info="Çfarë ka dalë nga telefonatat, vizitat dhe takimet në periudhën e zgjedhur.">
            <OutcomeDonut data={outcomeData} loading={loading} />
          </PremiumCard>
          <PremiumCard title="Historia e pagesave" subtitle={history ? `Klientët sipas pagesës së fundit · ${history.month}` : "Klientët sipas pagesës së fundit"} icon={<History size={18} />} delay={460}
            right={<HeaderStat value={fmtInt((history?.segments ?? []).reduce((s, x) => s + x.paidThisMonth, 0))} label="kanë paguar këtë muaj" tone="emerald" />}
            info="Klientët ndahen sipas kohës kur kanë paguar për herë të fundit para këtij muaji. Shtylla jeshile tregon sa prej tyre kanë paguar sërish këtë muaj.">
            <PaymentHistoryChart segments={history?.segments ?? []} loading={historyLoading} />
          </PremiumCard>
        </div>

        <div className="grid grid-cols-1 gap-4">
          <InstitutionChart data={institutionData} totalOutstanding={stats?.totalOutstanding ?? 0} loading={loading} />
          {isAdmin && <BranchComparisonChart data={officeData} rangeLabel={rangeLabel} loading={loading} isAdmin={isAdmin} />}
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
