"use client";

import { MONTHS_FULL as MONTHS, MONTHS_SHORT, fmtDate } from "@/lib/date";
import React, { useState, useMemo } from "react";
import useSWR from "swr";
import Topbar from "@/components/layout/Topbar";
import { cases as casesApi, offices as officesApi, performance as perfApi } from "@/lib/api";
import { Banknote, CreditCard, History, MessageSquareText, Percent, ShieldAlert, Users, Wallet } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { AccessGuard } from "@/components/AccessGuard";
import { Select } from "@/components/ui/Select";
import { DatePresetPicker, DatePreset, ANALYTICS_PRESETS, presetToRange } from "@/components/ui/DatePresetPicker";
import { ChartCard as PremiumCard, HeaderStat, KpiTile, SegmentToggle, fmtEuroCompact, fmtInt, useHoverTip } from "@/components/charts/kit";
import { MonthlyBarChart, OutcomeDonut, OverdueByOfficer, OverdueMonitor, PaymentHistoryChart } from "@/components/charts/premium";

type CustomRange = { from: string; to: string };


function fmtShort(v: number) {
  if (v >= 1_000_000) return `€${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 10_000)    return `€${(v / 1_000).toFixed(0)}k`;
  if (v >= 1_000)     return `€${(v / 1_000).toFixed(1)}k`;
  return `€${v.toLocaleString()}`;
}
function presetToNMonths(preset: DatePreset): number {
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

function fmtWeekLabel(day: Date, currentYear: number): string {
  const suffix = day.getFullYear() !== currentYear ? ` '${String(day.getFullYear()).slice(2)}` : "";
  return `${day.getDate()} ${MONTHS_SHORT[day.getMonth()]}${suffix}`;
}

/** Short periods are shown week by week, long ones month by month. */
function useWeeklyGranularity(preset: DatePreset, customRange?: { from: string; to: string }): boolean {
  if (preset === "month" || preset === "last_month" || preset === "3months") return true;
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
  const { show, hide, tipNode } = useHoverTip();
  const maxVal = data[0]?.outstanding ?? 1;

  return (
    <ChartCard
      title="Borxhi sipas Institucionit"
      subtitle={`Ekspozimi i portofolit · ${fmtDate(new Date(), "short")}`}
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
                  onMouseMove={(e) => { setHovered(r.institutionId); show(e, <>
                    <div className="text-[12px] font-semibold">{r.name}</div>
                    <div className="text-[15px] font-bold tabular mt-1">{r.outstanding.toLocaleString("sq-AL", { style: "currency", currency: "EUR", maximumFractionDigits: 0 })}</div>
                    <div className="text-[11px] text-gray-400">{pct.toFixed(1)}% e totalit</div>
                  </>); }}
                  onMouseLeave={() => { setHovered(null); hide(); }}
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
      {tipNode}
    </ChartCard>
  );
}

// ── Branch comparison (dual horizontal bars) ──────────────────────────────────

function BranchComparisonChart({ data, rangeLabel, loading, isAdmin }: {
  data: { id: string; name: string; activeCases: number; collectionsThisMonth: number }[];
  rangeLabel: string; loading: boolean; isAdmin: boolean;
}) {
  const [hovered, setHovered] = useState<string | null>(null);
  const { show, hide, tipNode } = useHoverTip();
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
          <div className="grid gap-6 mb-4 max-md:!gap-3 max-md:![grid-template-columns:5.5rem_1fr_1fr]" style={{ gridTemplateColumns: "120px 1fr 1fr" }}>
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
          <div className="grid gap-6 mb-4 max-md:!gap-3 max-md:![grid-template-columns:5.5rem_1fr_1fr]" style={{ gridTemplateColumns: "120px 1fr 1fr" }}>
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
                <div key={r.id} className="grid gap-6 items-center transition-colors max-md:!gap-3 max-md:![grid-template-columns:5.5rem_1fr_1fr]"
                  style={{ gridTemplateColumns: "120px 1fr 1fr" }}
                  onMouseMove={(e) => { setHovered(r.id); show(e, <>
                    <div className="text-[12px] font-semibold">{r.name}</div>
                    <div className="text-[12px] text-violet-300 mt-1">{r.activeCases.toLocaleString()} klientë aktivë</div>
                    <div className="text-[12px] text-emerald-400 font-semibold">{r.collectionsThisMonth.toLocaleString("sq-AL", { style: "currency", currency: "EUR", maximumFractionDigits: 0 })} arkëtuar në periudhë</div>
                  </>); }}
                  onMouseLeave={() => { setHovered(null); hide(); }}>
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
      {tipNode}
    </ChartCard>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

function AnalyticsPageInner() {
  const { user } = useAuth();
  const isAdmin   = user?.role === "ADMIN";
  const isOfficer = user?.role === "OFFICER";

  const now = new Date();
  const yr  = now.getFullYear();
  const mo  = now.getMonth();

  const [datePreset, setDatePreset] = useState<DatePreset>("month");
  const [customRange, setCustomRange] = useState<CustomRange | undefined>();
  const [dateFrom, setDateFrom] = useState(() => presetToRange("month").from);
  const [dateTo,   setDateTo]   = useState(() => presetToRange("month").to);
  const [officeFilter, setOfficeFilter] = useState("");
  const [officerFilter, setOfficerFilter] = useState("");
  const [monitorView, setMonitorView] = useState<"officers" | "total">("officers");

  // Admin picks an office; managers are limited to their own; officers to their own clients (the server enforces it)
  const isManager = user?.role === "MANAGER";
  const officeId = isAdmin ? (officeFilter || undefined) : isManager ? user?.officeId ?? undefined : undefined;
  const chartOffice = isAdmin ? (officeFilter || undefined) : undefined;
  // Admins and managers can look at one officer; every graph then shows only that officer
  const canPickOfficer = isAdmin || isManager;
  const officerId = canPickOfficer ? officerFilter || undefined : undefined;

  const { data: team } = useSWR(canPickOfficer ? "analytics-team" : null, () => perfApi.teamMonth(), { revalidateOnFocus: false });
  const officerOptions = (team?.officers ?? [])
    .filter((o) => !officeId || o.officeId === officeId)
    .sort((a, b) => a.fullName.localeCompare(b.fullName))
    .map((o) => ({ value: o.id, label: o.fullName }));
  const { data: offices } = useSWR(isAdmin ? "offices-list" : null, () => officesApi.list(), { revalidateOnFocus: false });
  const { data: monitor, isLoading: monitorLoading } = useSWR(
    ["analytics-monitor", chartOffice ?? "-", officerId ?? "-"],
    () => perfApi.overdueMonitor({ officeId: chartOffice, officerId }),
    { revalidateOnFocus: false },
  );
  const { data: history, isLoading: historyLoading } = useSWR(
    ["analytics-history", chartOffice ?? "-", officerId ?? "-"],
    () => perfApi.paymentHistory({ officeId: chartOffice, officerId }),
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
    if (!dateFrom || !dateTo) return weeks;
    const d = getMondayOfWeek(new Date(`${dateFrom}T00:00:00`));
    const end = new Date(`${dateTo}T00:00:00`);
    while (d <= end) { weeks.push(new Date(d)); d.setDate(d.getDate() + 7); }
    return weeks;
  }, [dateFrom, dateTo]);

  // Month-based periods start on the 1st of the first month shown, so the totals, the KPI tile and the bars always agree
  const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const queryFrom = !isWeekly && datePreset !== "custom" && chartMonths[0] ? ymd(chartMonths[0]) : dateFrom;
  const { data: stats, isLoading: loading } = useSWR(
    ["analytics-stats", officeId, officerId, queryFrom, dateTo],
    () => casesApi.dashboardStats(officeId, officerId, queryFrom, dateTo),
    { revalidateOnFocus: false },
  );

  // Weekly periods are named by their real first and last day
  const rangeStart = isWeekly ? new Date(`${dateFrom}T00:00:00`) : (chartMonths[0] ?? new Date(yr, mo, 1));
  const rangeEnd   = isWeekly ? new Date(`${dateTo}T00:00:00`) : (chartMonths[chartMonths.length - 1] ?? new Date(yr, mo, 1));
  const rangeLabel = datePreset === "month"
    ? `${MONTHS[mo]} ${yr}`
    : isWeekly
      ? `${fmtWeekLabel(rangeStart, yr)} – ${fmtWeekLabel(rangeEnd, yr)} (javore)`
      : `${MONTHS[rangeStart.getMonth()]} ${rangeStart.getFullYear()} – ${MONTHS[rangeEnd.getMonth()]} ${rangeEnd.getFullYear()}`;

  // Collections for the chosen period (bars)
  const periodPoints = useMemo(() => {
    if (isWeekly) {
      const weekMap = new Map<string, { total: number; count?: number }>(((stats as any)?.weeklyCollections ?? []).map((w: any) => [w.week, w]));
      const currentMonday = getMondayOfWeek(new Date());
      const keyOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const start = new Date(`${dateFrom}T00:00:00`);
      return chartWeeks.map((monday) => {
        const key = keyOf(monday);
        // the first week counts only from the first day of the period
        const label = fmtWeekLabel(monday < start ? start : monday, yr);
        return { key, label, fullLabel: `Java nga ${label}`, value: weekMap.get(key)?.total ?? 0, count: weekMap.get(key)?.count ?? 0, isCurrent: key === keyOf(currentMonday) };
      });
    }
    const map = new Map<string, { total: number; count?: number }>(((stats as any)?.monthlyCollections ?? []).map((m: any) => [m.month, m]));
    return chartMonths.map((d) => {
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      return {
        key,
        label: MONTHS_SHORT[d.getMonth()] + (d.getFullYear() !== yr ? ` '${String(d.getFullYear()).slice(2)}` : ""),
        fullLabel: `${MONTHS[d.getMonth()]} ${d.getFullYear()}`,
        value: map.get(key)?.total ?? 0,
        count: map.get(key)?.count ?? 0,
        isCurrent: key === `${yr}-${String(mo + 1).padStart(2, "0")}`,
      };
    });
  }, [isWeekly, stats, chartWeeks, chartMonths, dateFrom, yr, mo]);
  const periodTotal = periodPoints.reduce((s, p) => s + p.value, 0);
  const countPoints = periodPoints.map((p) => ({ ...p, value: p.count }));
  const paymentCount = countPoints.reduce((s, p) => s + p.value, 0);

  const outcomeData: { outcome: string | null; count: number }[] = stats?.activitiesByOutcome ?? [];
  const institutionData: { institutionId: string; name: string; shortName: string; outstanding: number }[] = stats?.outstandingByInstitution ?? [];
  const officeData: { id: string; name: string; activeCases: number; collectionsThisMonth: number }[] = stats?.officeComparison ?? [];
  const currentRate = stats?.totalOutstanding ? ((stats.collectionsThisMonth ?? 0) / stats.totalOutstanding) * 100 : 0;
  const todayLabel = fmtDate(new Date(), "short");
  const periodHint = queryFrom && dateTo
    ? `${fmtDate(new Date(queryFrom), "short")} – ${fmtDate(new Date(dateTo), "short")}`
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
          <Select label="Zyra" value={officeFilter} onChange={(v) => { setOfficeFilter(v); setOfficerFilter(""); }} placeholder="Të gjitha zyrat" clearable
            options={(offices ?? []).map((o: any) => ({ value: o.id, label: o.name }))} />
        </div>
      )}
      {canPickOfficer && (
        <div className="w-52">
          <Select label="Oficeri" value={officerFilter} onChange={setOfficerFilter} placeholder="Të gjithë" clearable searchable
            options={officerOptions} />
        </div>
      )}
    </div>
  );

  const officerName = officerOptions.find((o) => o.value === officerId)?.label;
  // carried into the client list when a number on the passed-dates graph is clicked
  const listFilter = officerId ? `&officer=${officerId}` : chartOffice ? `&office=${chartOffice}` : "";

  // ── Officer: focused on their own work ──
  if (isOfficer) {
    return (
      <div className="flex flex-col">
        <Topbar
          title="Analitikë"
          subtitle="Çfarë ka kaluar datën, rezultatet e aktiviteteve dhe historia e pagesave"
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
            <MonthlyBarChart data={periodPoints} kind="money" tone="emerald" loading={loading} valueLabel="arkëtuar" unit={isWeekly ? "week" : "month"} />
          </PremiumCard>
          <PremiumCard title="Numri i pagesave" subtitle={rangeLabel} icon={<CreditCard size={18} />} delay={280}
            right={<HeaderStat value={fmtInt(paymentCount)} label="pagesa në periudhë" tone="violet" />}
            info="Sa pagesa janë regjistruar në çdo javë (ose muaj) të periudhës së zgjedhur, pavarësisht shumës. Shtylla e errët është periudha aktuale.">
            <MonthlyBarChart data={countPoints} kind="count" tone="violet" loading={loading} valueLabel="pagesa" unit={isWeekly ? "week" : "month"} />
          </PremiumCard>
        </div>

        <PremiumCard title="Monitorimi i filtrave — klientë me datë të kaluar" subtitle={officerName ? `Klientët e ${officerName}` : monitorView === "officers" ? "Cilët zyrtarë kanë klientë me datë të kaluar" : "Ndjekja e radhës, premtimet, vonesat dhe dështimet që kanë kaluar datën"} icon={<ShieldAlert size={18} />} delay={340}
          actions={officerId ? undefined : (
            <SegmentToggle value={monitorView} onChange={setMonitorView} options={[{ value: "officers", label: "Sipas zyrtarit" }, { value: "total", label: "Gjithsej" }]} />
          )}
          info="Numri i klientëve që e kanë kaluar datën, i njëjtë me atë që shihni kur hapni listën. Klikoni një numër ose shtyllë për të hapur listën. Një klient llogaritet te zyrtari kryesor. Premtimet = Vonesat + Dështimet. Një pagesë e plotë e heq klientin nga lista.">
          {!officerId && monitorView === "officers"
            ? <OverdueByOfficer data={monitor} loading={monitorLoading} filter={listFilter} />
            : <OverdueMonitor data={monitor} loading={monitorLoading} variant="chart" filter={listFilter} />}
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
          {isAdmin && !officerId && <BranchComparisonChart data={officeData} rangeLabel={rangeLabel} loading={loading} isAdmin={isAdmin} />}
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
