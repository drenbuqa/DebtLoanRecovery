"use client";

import { useState, useMemo } from "react";
import useSWR from "swr";
import Topbar from "@/components/layout/Topbar";
import { Table, Thead, Tbody, Th, Td, Tr } from "@/components/ui/Table";
import { formatCurrency } from "@/lib/utils";
import { performance as perfApi, offices as officesApi } from "@/lib/api";
import { RefreshCw } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { AccessGuard } from "@/components/AccessGuard";
import { Select } from "@/components/ui/Select";
import { DatePresetPicker, DatePreset, presetToRange, PERFORMANCE_PRESETS } from "@/components/ui/DatePresetPicker";
import { ActivityTrendChart } from "@/components/charts/ActivityTrendChart";

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmtShort(v: number) {
  if (v >= 1_000_000) return `€${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 10_000)    return `€${(v / 1_000).toFixed(0)}k`;
  if (v >= 1_000)     return `€${(v / 1_000).toFixed(1)}k`;
  return `€${v}`;
}

function initials(name: string) {
  return name.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase();
}

// ── KPI card ──────────────────────────────────────────────────────────────────

function KpiCard({ label, value, sub, loading }: { label: string; value: string; sub?: string; loading?: boolean }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 px-4 py-3.5"
      style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
      {loading ? (
        <>
          <div className="h-2 bg-gray-100 animate-pulse rounded w-24 mb-2.5" />
          <div className="h-6 bg-gray-100 animate-pulse rounded w-16 mb-1.5" />
          <div className="h-2 bg-gray-100 animate-pulse rounded w-20" />
        </>
      ) : (
        <>
          <div className="text-[10.5px] font-semibold text-gray-400 uppercase tracking-wide mb-1.5">{label}</div>
          <div className="text-[19px] font-bold text-gray-900 tabular leading-none">{value}</div>
          {sub && <div className="text-[11px] text-gray-400 mt-1.5">{sub}</div>}
        </>
      )}
    </div>
  );
}

// ── Officer Leaderboard ───────────────────────────────────────────────────────

function Leaderboard({ officers, role, loading }: {
  officers: any[]; role: "primary" | "secondary"; loading: boolean;
}) {
  const rows = [...officers]
    .map((o) => ({
      id: o.id ?? o.officer?.id,
      name: o.fullName ?? o.officer?.fullName ?? "—",
      office: o.office?.name ?? o.officer?.office?.name ?? "—",
      collected: (o[role]?.collectedAmount ?? 0),
      cases: (o[role]?.activeCases ?? 0),
      calls: (o[role]?.calls ?? 0),
    }))
    .sort((a, b) => b.collected - a.collected)
    .slice(0, 10);

  const maxCollected = rows[0]?.collected ?? 1;

  if (loading) {
    return (
      <div className="divide-y divide-gray-50">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3 px-5 py-3">
            <div className="w-6 h-6 rounded-full bg-gray-100 animate-pulse shrink-0" />
            <div className="w-7 h-7 rounded-full bg-gray-100 animate-pulse shrink-0" />
            <div className="flex-1 space-y-1.5">
              <div className="h-2.5 bg-gray-100 animate-pulse rounded" style={{ width: `${50 + i * 10}%` }} />
              <div className="h-1.5 bg-gray-100 animate-pulse rounded-full" style={{ width: `${80 - i * 10}%` }} />
            </div>
            <div className="w-16 h-4 bg-gray-100 animate-pulse rounded" />
          </div>
        ))}
      </div>
    );
  }

  if (rows.length === 0) {
    return <div className="py-8 text-center text-[12.5px] text-gray-400">Nuk ka të dhëna për periudhën e zgjedhur</div>;
  }

  return (
    <div className="divide-y divide-gray-50 overflow-y-auto" style={{ maxHeight: 480 }}>
      {rows.map((o, idx) => {
        const pct = maxCollected > 0 ? (o.collected / maxCollected) * 100 : 0;
        const medal = idx === 0 ? "bg-amber-100 text-amber-700"
          : idx === 1 ? "bg-gray-200 text-gray-600"
          : idx === 2 ? "bg-orange-100 text-orange-600"
          : "bg-gray-100 text-gray-500";
        return (
          <div key={o.id ?? idx} className="flex items-center gap-3 px-5 py-2.5 hover:bg-gray-50 transition-colors">
            <div className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-[10px] font-bold ${medal}`}>
              {idx + 1}
            </div>
            <div className="w-8 h-8 rounded-full bg-indigo-50 flex items-center justify-center shrink-0">
              <span className="text-indigo-600 text-[10px] font-semibold">{initials(o.name)}</span>
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[13px] font-medium text-gray-900 truncate">{o.name}</div>
              <div className="mt-1 flex items-center gap-2">
                <div className="flex-1 h-1 bg-gray-100 rounded-full overflow-hidden" style={{ maxWidth: 120 }}>
                  <div className="h-full bg-emerald-400 rounded-full transition-all duration-700"
                    style={{ width: `${pct}%` }} />
                </div>
                <span className="text-[10.5px] text-gray-400">{o.calls} kontakte · {o.cases} klientë</span>
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="text-[13px] font-bold text-emerald-700 tabular">{fmtShort(o.collected)}</div>
              <div className="text-[10px] text-gray-400">{o.office}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── Activity by officer (stacked horizontal bars) ─────────────────────────────

const ACT_TYPES = [
  { key: "calls",    label: "Telefonata",  color: "#6366f1" },
  { key: "visits",   label: "Vizita",      color: "#10b981" },
  { key: "meetings", label: "Takime",      color: "#3b82f6" },
  { key: "sms",      label: "SMS",         color: "#f59e0b" },
  { key: "letters",  label: "Letra",       color: "#f97316" },
  { key: "legal",    label: "Juridike",    color: "#7c3aed" },
] as const;

function ActivityBreakdownChart({ data, loading }: {
  data: { id: string; fullName: string; calls: number; visits: number; meetings: number; sms: number; letters: number; legal: number; total: number }[];
  loading: boolean;
}) {
  const rows = [...data].sort((a, b) => b.total - a.total).slice(0, 10);
  const maxTotal = rows[0]?.total ?? 1;

  if (loading) {
    return (
      <div className="space-y-3 px-5 py-3">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3">
            <div className="h-3 bg-gray-100 animate-pulse rounded w-28 shrink-0" />
            <div className="flex-1 h-5 bg-gray-100 animate-pulse rounded" style={{ width: `${80 - i * 10}%` }} />
            <div className="w-8 h-3 bg-gray-100 animate-pulse rounded" />
          </div>
        ))}
      </div>
    );
  }

  if (rows.length === 0) {
    return <div className="py-8 text-center text-[12.5px] text-gray-400">Nuk ka të dhëna</div>;
  }

  return (
    <div className="px-5 py-3 space-y-2.5">
      {rows.map((o) => {
        const totalW = maxTotal > 0 ? (o.total / maxTotal) * 100 : 0;
        let offset = 0;
        const segments = ACT_TYPES.map(({ key, color }) => {
          const val = o[key] ?? 0;
          const pct = o.total > 0 ? (val / o.total) * 100 : 0;
          const seg = { key, color, pct, offset, val };
          offset += pct;
          return seg;
        }).filter((s) => s.val > 0);

        return (
          <div key={o.id} className="flex items-center gap-3">
            <div className="text-[12px] font-medium text-gray-700 truncate shrink-0" style={{ width: 110 }}>
              {o.fullName.split(" ")[0]}
            </div>
            <div className="flex-1 relative h-5 group" style={{ maxWidth: 300 }}>
              {/* Background bar (shows full range) */}
              <div className="absolute inset-0 h-5 bg-gray-100 rounded-full overflow-hidden">
                <div className="relative h-full rounded-full overflow-hidden"
                  style={{ width: `${totalW}%`, transition: "width 0.6s ease" }}>
                  {segments.map((s) => (
                    <div key={s.key} className="absolute top-0 bottom-0"
                      style={{ left: `${s.offset}%`, width: `${s.pct}%`, backgroundColor: s.color }} />
                  ))}
                </div>
              </div>
              {/* Tooltip on hover */}
              <div className="absolute left-0 top-7 z-10 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                <div className="bg-gray-900 border border-gray-700 rounded-lg px-2.5 py-1.5 text-white text-[11px] whitespace-nowrap"
                  style={{ boxShadow: "0 4px 12px rgba(0,0,0,0.3)" }}>
                  {segments.map((s) => (
                    <div key={s.key} className="flex items-center gap-1.5">
                      <div className="w-2 h-2 rounded-sm shrink-0" style={{ backgroundColor: s.color }} />
                      <span className="text-gray-300">{ACT_TYPES.find((t) => t.key === s.key)?.label}:</span>
                      <span className="font-semibold">{s.val}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <span className="text-[12px] font-semibold text-gray-700 tabular w-8 text-right shrink-0">{o.total}</span>
          </div>
        );
      })}
      {/* Legend */}
      <div className="flex flex-wrap gap-x-4 gap-y-1 pt-2 border-t border-gray-100">
        {ACT_TYPES.map(({ key, label, color }) => (
          <div key={key} className="flex items-center gap-1.5">
            <div className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: color }} />
            <span className="text-[11px] text-gray-500">{label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Promise fulfillment table ─────────────────────────────────────────────────

function PromiseFulfillmentTable({ data, loading }: {
  data: { id: string; fullName: string; office: any; made: number; kept: number; missed: number; due: number; rate: number | null }[];
  loading: boolean;
}) {
  const rows = [...data].sort((a, b) => (b.rate ?? -1) - (a.rate ?? -1));

  if (loading) {
    return (
      <div className="divide-y divide-gray-50">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex items-center gap-4 px-5 py-3">
            <div className="w-28 h-3 bg-gray-100 animate-pulse rounded shrink-0" />
            <div className="w-8 h-3 bg-gray-100 animate-pulse rounded" />
            <div className="flex-1 h-3 bg-gray-100 animate-pulse rounded" />
            <div className="w-12 h-3 bg-gray-100 animate-pulse rounded" />
          </div>
        ))}
      </div>
    );
  }

  if (rows.length === 0) {
    return <div className="py-8 text-center text-[12.5px] text-gray-400">Nuk ka premtime për periudhën e zgjedhur</div>;
  }

  return (
    <div>
      {/* Header */}
      <div className="grid px-5 pb-2 border-b border-gray-100 text-[10.5px] font-semibold text-gray-400 uppercase tracking-wide"
        style={{ gridTemplateColumns: "1fr 56px 1fr 72px" }}>
        <span>Oficer</span>
        <span className="text-right">Të bëra</span>
        <span className="pl-3">Realizimi</span>
        <span className="text-right">Shkalla</span>
      </div>
      {rows.map((o) => {
        const rate = o.rate ?? 0;
        const keptPct = o.made > 0 ? Math.min((o.kept / o.made) * 100, 100) : 0;
        const missedPct = o.made > 0 ? Math.min((o.missed / o.made) * 100, 100) : 0;
        const color = rate >= 70 ? "#10b981" : rate >= 40 ? "#f59e0b" : "#ef4444";
        return (
          <div key={o.id} className="grid items-center px-5 py-2.5 hover:bg-gray-50 transition-colors border-b border-gray-50 last:border-0"
            style={{ gridTemplateColumns: "1fr 56px 1fr 72px" }}>
            <div className="min-w-0 pr-2">
              <div className="text-[12.5px] font-medium text-gray-900 truncate">{o.fullName}</div>
              <div className="text-[10.5px] text-gray-400 truncate">{o.office?.name ?? "—"}</div>
            </div>
            <div className="text-right">
              <span className="text-[13px] font-semibold text-gray-700 tabular">{o.made}</span>
              <div className="text-[10px] text-gray-400">{o.kept} mbaj.</div>
            </div>
            <div className="pl-3 relative">
              <div className="h-2 bg-gray-100 rounded-full overflow-hidden flex">
                <div className="h-full bg-emerald-400 rounded-l-full transition-all duration-700"
                  style={{ width: `${keptPct}%` }} />
                <div className="h-full bg-red-300 transition-all duration-700"
                  style={{ width: `${missedPct}%` }} />
              </div>
              <div className="flex justify-between mt-0.5">
                <span className="text-[9.5px] text-emerald-500">{o.kept} ✓</span>
                <span className="text-[9.5px] text-red-400">{o.missed} ✗</span>
              </div>
            </div>
            <div className="text-right">
              <span className="text-[13px] font-bold tabular" style={{ color }}>
                {o.rate !== null ? `${o.rate.toFixed(0)}%` : "—"}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── Full officer table ─────────────────────────────────────────────────────────

function OfficerTable({ officers, role }: { officers: any[]; role: "primary" | "secondary" }) {
  const rows = [...officers]
    .map((o) => ({ ...o, stats: o[role] }))
    .sort((a, b) => b.stats.collectedAmount - a.stats.collectedAmount);

  return (
    <div className="bg-white rounded-xl border border-gray-200 overflow-hidden"
      style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.06)" }}>
      <Table>
        <Thead>
          <tr>
            <Th>Oficer</Th>
            <Th>Zyrë</Th>
            <Th>Portofoli</Th>
            <Th>Klient Aktive</Th>
            <Th>Telefonata</Th>
            <Th>Vizita</Th>
            <Th>Premtime</Th>
            <Th>Shuma e Premtimit</Th>
            <Th>I Mbledhur</Th>
            <Th>Mbledhur/Portfolio %</Th>
          </tr>
        </Thead>
        <Tbody>
          {rows.length === 0 ? (
            <tr><td colSpan={10} className="text-center py-8 text-gray-400 text-[13px]">
              Nuk ka të dhëna për periudhën e zgjedhur
            </td></tr>
          ) : rows.map((o) => {
            const s = o.stats;
            return (
              <Tr key={o.id}>
                <Td>
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-full bg-brand-100 flex items-center justify-center shrink-0">
                      <span className="text-brand-700 text-[10px] font-bold">
                        {o.fullName.split(" ").map((n: string) => n[0]).join("").slice(0, 2)}
                      </span>
                    </div>
                    <span className="font-medium text-gray-900">{o.fullName}</span>
                  </div>
                </Td>
                <Td><span className="text-gray-500">{o.office?.name ?? "—"}</span></Td>
                <Td><span className="tabular text-gray-700 font-medium">{formatCurrency(s.portfolio ?? 0)}</span></Td>
                <Td><span className="tabular text-gray-700 font-medium">{s.activeCases}</span></Td>
                <Td><span className="tabular text-gray-700">{s.calls}</span></Td>
                <Td><span className="tabular text-gray-700">{s.visits}</span></Td>
                <Td><span className="tabular text-gray-700">{s.promises}</span></Td>
                <Td><span className="tabular text-gray-600">{formatCurrency(s.promiseAmount)}</span></Td>
                <Td>
                  <span className={`tabular font-semibold ${s.collectedAmount > 0 ? "text-gray-900" : "text-gray-400"}`}>
                    {formatCurrency(s.collectedAmount)}
                  </span>
                </Td>
                <Td>
                  {s.collectionRate !== null ? (
                    <div className="flex items-center gap-2">
                      <div className="w-16 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                        <div className="h-full bg-brand-400 rounded-full" style={{ width: `${Math.min(s.collectionRate, 100)}%` }} />
                      </div>
                      <span className="text-[12px] text-gray-600 tabular">{s.collectionRate}%</span>
                    </div>
                  ) : s.activeCases > 0 && s.collectedAmount === 0 ? (
                    <div className="flex items-center gap-2">
                      <div className="w-16 h-1.5 bg-gray-100 rounded-full overflow-hidden" />
                      <span className="text-[12px] text-gray-400 tabular">0%</span>
                    </div>
                  ) : <span className="text-gray-300">—</span>}
                </Td>
              </Tr>
            );
          })}
        </Tbody>
      </Table>
    </div>
  );
}

// ── Table skeleton ─────────────────────────────────────────────────────────────

function TableSkeleton() {
  return (
    <div className="bg-white rounded-xl border border-gray-200 overflow-hidden"
      style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.06)" }}>
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 px-5 py-3.5 border-b border-gray-50 last:border-0">
          <div className="w-7 h-7 rounded-full bg-gray-100 animate-pulse shrink-0" />
          <div className="flex-1 h-3 bg-gray-100 animate-pulse rounded" style={{ width: `${40 + (i % 3) * 15}%` }} />
          <div className="w-16 h-3 bg-gray-100 animate-pulse rounded" />
          <div className="w-12 h-3 bg-gray-100 animate-pulse rounded" />
          <div className="w-20 h-3 bg-gray-100 animate-pulse rounded" />
        </div>
      ))}
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

function PerformancePageInner() {
  const { user } = useAuth();
  const isOfficer = user?.role === "OFFICER";
  const isManager = user?.role === "MANAGER";
  const isAdmin   = user?.role === "ADMIN";

  const now = new Date();
  const mo  = now.getMonth();
  const yr  = now.getFullYear();

  const [datePreset, setDatePreset] = useState<DatePreset>("last_month");
  const [dateFrom,   setDateFrom]   = useState(() => presetToRange("last_month").from);
  const [dateTo,     setDateTo]     = useState(() => presetToRange("last_month").to);
  const [officeFilter, setOfficeFilter] = useState("");
  const [roleTab, setRoleTab] = useState<"primary" | "secondary">("primary");
  const [showFullTable, setShowFullTable] = useState(false);

  const params = useMemo(() => {
    const p: any = { from: dateFrom, to: dateTo };
    if (!isOfficer && officeFilter) p.officeId = officeFilter;
    return p;
  }, [dateFrom, dateTo, officeFilter, isOfficer]);

  // Officers (leaderboard + full table)
  const { data: perfData, error, isLoading: loading, isValidating: refreshing, mutate } = useSWR(
    ["perf-officers", params],
    async () => {
      const [officers, offices] = await Promise.all([
        perfApi.officers(params),
        (isAdmin || isManager) ? officesApi.list() : Promise.resolve([]),
      ]);
      return { officers, offices };
    },
    { keepPreviousData: true },
  );

  // Activity trend
  const { data: trendData, isLoading: trendLoading } = useSWR(
    ["perf-trend", params],
    () => perfApi.activityTrend(params),
    { keepPreviousData: true },
  );

  // Activity breakdown by officer
  const { data: breakdownData, isLoading: breakdownLoading } = useSWR(
    !isOfficer ? ["perf-breakdown", params] : null,
    () => perfApi.activityBreakdown(params),
    { keepPreviousData: true },
  );

  // Promise fulfillment
  const { data: promiseData, isLoading: promiseLoading } = useSWR(
    !isOfficer ? ["perf-promises", params] : null,
    () => perfApi.promiseFulfillment(params),
    { keepPreviousData: true },
  );

  const officers = perfData?.officers ?? [];
  const offices  = perfData?.offices  ?? [];

  const activeStats     = officers.map((o: any) => o[roleTab] ?? {});
  const totalCollected  = activeStats.reduce((s: number, o: any) => s + (o.collectedAmount ?? 0), 0);
  const totalActivities = activeStats.reduce((s: number, o: any) => s + (o.totalActivities ?? 0), 0);
  const totalCalls      = activeStats.reduce((s: number, o: any) => s + (o.calls ?? 0), 0);

  // Officers who collected > 0
  const officersWithCollections = activeStats.filter((o: any) => (o.collectedAmount ?? 0) > 0).length;

  // Avg promise rate
  const promiseRows = promiseData ?? [];
  const withRate = promiseRows.filter((r: any) => r.rate !== null);
  const avgRate = withRate.length > 0
    ? withRate.reduce((s: number, r: any) => s + (r.rate ?? 0), 0) / withRate.length
    : null;

  const trendBuckets = trendData?.buckets ?? [];
  const trendMode    = trendData?.mode ?? "month";
  const trendLabel   = trendMode === "day" ? "Ditore" : trendMode === "week" ? "Javore" : "Mujore";
  const breakdownRows = breakdownData ?? [];

  return (
    <div className="flex flex-col">
      <Topbar
        title="Performanca"
        subtitle="Statistikat e ekipit dhe oficerëve"
        help={[
          { title: "Çfarë tregon kjo faqe?", body: isOfficer ? "Statistikat tuaja personale — aktivitetet, arkëtimet dhe premtimet e bëra në periudhën e zgjedhur." : "Pasqyrë e plotë e performancës së ekipit — kush po arrin targetin, cili tip aktiviteti dominon dhe si po realizohen premtimet." },
          { title: "Kualiteti i premtimeve", body: "Shkalla e realizimit tregon % e premtimeve të mbajtura nga totali i premtimeve të bëra. Mbi 70% konsiderohet e mirë; nën 40% kërkon vëmendje." },
          { title: "Aktivitetet sipas tipit", body: "Grafiku horizontal tregon shpërndarjen e aktiviteteve: telefonata, vizita, takime, SMS, letra paralajmëruese dhe veprime juridike — me ngjyra për çdo tip." },
        ]}
      />
      <div className="p-4 md:p-6 space-y-4">

        {/* Filters */}
        <div className="flex items-center gap-2 flex-wrap">
          <DatePresetPicker
            label="Periudha"
            value={datePreset}
            presets={PERFORMANCE_PRESETS}
            onChange={(p, r) => { setDatePreset(p); setDateFrom(r.from); setDateTo(r.to); }}
          />
          {(isAdmin || isManager) && (
            <div className="w-44 md:w-52">
              <Select
                label="Zyra"
                value={officeFilter}
                onChange={setOfficeFilter}
                placeholder="Të gjitha"
                clearable
                options={offices.map((o: any) => ({ value: o.id, label: o.name }))}
              />
            </div>
          )}
          <button onClick={() => mutate()} className="p-1.5 text-gray-400 hover:text-gray-600 transition-colors shrink-0 ml-auto">
            <RefreshCw size={14} className={refreshing ? "animate-spin" : ""} />
          </button>
        </div>

        {/* KPI cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
          <KpiCard
            label="I Mbledhur"
            value={loading ? "—" : fmtShort(totalCollected)}
            sub={`${officersWithCollections} oficerë aktiv`}
            loading={loading}
          />
          <KpiCard
            label="Aktivitete Totale"
            value={loading ? "—" : totalActivities.toLocaleString()}
            sub={`${totalCalls.toLocaleString()} telefonata`}
            loading={loading}
          />
          <KpiCard
            label="Premtime Realizuar"
            value={promiseLoading ? "—" : avgRate !== null ? `${avgRate.toFixed(0)}%` : "—"}
            sub={`${withRate.length} oficerë me premtime`}
            loading={promiseLoading}
          />
          <KpiCard
            label={isOfficer ? "Klientë Aktive" : "Oficerë"}
            value={loading ? "—" : isOfficer ? (officers[0]?.[roleTab]?.activeCases ?? 0).toString() : officers.length.toString()}
            sub={isOfficer ? "portofoli juaj" : "në periudhën e zgjedhur"}
            loading={loading}
          />
        </div>

        {error && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-[13px] text-red-700">
            {error?.message ?? String(error)}
          </div>
        )}

        {/* Primary/Secondary role tabs (manager/admin only) */}
        {!isOfficer && (
          <div className="flex items-center gap-1 bg-gray-100 rounded-lg p-1 w-fit">
            {(["primary", "secondary"] as const).map((r) => (
              <button key={r} onClick={() => setRoleTab(r)}
                className={`px-3 py-1.5 rounded-md text-[12px] font-medium transition-all ${
                  roleTab === r ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-700"
                }`}>
                {r === "primary" ? "Primar" : "Sekondar"}
              </button>
            ))}
          </div>
        )}

        {/* Main grid: leaderboard + activity trend */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

          {/* Officer leaderboard */}
          {!isOfficer && (
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden"
              style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
              <div className="px-5 pt-4 pb-3 border-b border-gray-100">
                <h3 className="text-[13px] font-semibold text-gray-900">Klasifikimi i Oficerëve</h3>
                <p className="text-[11.5px] text-gray-400 mt-0.5">Sipas shumës së arkëtuar — {dateFrom} deri {dateTo}</p>
              </div>
              <Leaderboard officers={officers} role={roleTab} loading={loading} />
            </div>
          )}

          {/* Activity trend */}
          <div className={`bg-white rounded-xl border border-gray-200 flex flex-col ${isOfficer ? "" : ""}`}
            style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
            <div className="px-5 pt-4 pb-2 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h3 className="text-[13px] font-semibold text-gray-900">Trendi i Aktiviteteve — {trendLabel}</h3>
                <p className="text-[11.5px] text-gray-400 mt-0.5">Gjithsej aktivitete sipas periudhës</p>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-gray-500">
                <span className="w-2.5 h-2.5 rounded-full bg-indigo-500 inline-block" />
                <span>Aktivitete totale</span>
              </div>
            </div>
            <div className="px-3 pb-3 flex-1" style={{ minHeight: 240 }}>
              {trendLoading ? (
                <div className="h-52 bg-gray-50 animate-pulse rounded-lg mt-2" />
              ) : (
                <ActivityTrendChart buckets={trendBuckets} mode={trendMode} />
              )}
            </div>
          </div>
        </div>

        {/* Activity breakdown by officer */}
        {!isOfficer && (
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden"
            style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
            <div className="px-5 pt-4 pb-3 border-b border-gray-100">
              <h3 className="text-[13px] font-semibold text-gray-900">Aktivitete Sipas Oficerit dhe Tipit</h3>
              <p className="text-[11.5px] text-gray-400 mt-0.5">Shpërndarje e llojeve të aktiviteteve për çdo oficer</p>
            </div>
            <ActivityBreakdownChart data={breakdownRows} loading={breakdownLoading} />
          </div>
        )}

        {/* Promise fulfillment */}
        {!isOfficer && (
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden"
            style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
            <div className="px-5 pt-4 pb-3 border-b border-gray-100">
              <h3 className="text-[13px] font-semibold text-gray-900">Realizimi i Premtimeve</h3>
              <p className="text-[11.5px] text-gray-400 mt-0.5">Premtime të mbajtura kundrejt të bërave — sipas oficerit</p>
            </div>
            <PromiseFulfillmentTable data={promiseRows} loading={promiseLoading} />
          </div>
        )}

        {/* Full officer table (collapsible) */}
        {!isOfficer && (
          <div>
            <button
              onClick={() => setShowFullTable((v) => !v)}
              className="flex items-center gap-2 text-[12.5px] font-medium text-gray-500 hover:text-gray-800 transition-colors mb-3">
              <span className={`transition-transform duration-200 ${showFullTable ? "rotate-90" : ""}`}>▶</span>
              {showFullTable ? "Fshih tabelën e plotë" : "Tabela e plotë e të dhënave"}
            </button>
            {showFullTable && (
              loading ? <TableSkeleton /> : <OfficerTable officers={officers} role={roleTab} />
            )}
          </div>
        )}

        {/* Office performance summary */}
        {!isOfficer && (() => {
          const byOffice: Record<string, { name: string; officers: number; collected: number; calls: number; kept: number; due: number }> = {};
          for (const o of officers) {
            const key = o.office?.name ?? "—";
            if (!byOffice[key]) byOffice[key] = { name: key, officers: 0, collected: 0, calls: 0, kept: 0, due: 0 };
            byOffice[key].officers++;
            byOffice[key].collected += o[roleTab]?.collectedAmount ?? 0;
            byOffice[key].calls += o[roleTab]?.calls ?? 0;
          }
          for (const r of promiseRows) {
            const key = r.office?.name ?? "—";
            if (byOffice[key]) { byOffice[key].kept += r.kept ?? 0; byOffice[key].due += r.due ?? 0; }
          }
          const rows = Object.values(byOffice).sort((a, b) => b.collected - a.collected);
          const maxColl = Math.max(...rows.map(r => r.collected), 1);

          return (
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
              <div className="px-5 pt-4 pb-3 border-b border-gray-100">
                <h3 className="text-[13px] font-semibold text-gray-900">Performanca e Zyrave</h3>
                <p className="text-[11.5px] text-gray-400 mt-0.5">Përmbledhje sipas zyrës — {dateFrom} deri {dateTo}</p>
              </div>
              {loading ? (
                <div className="p-5 space-y-3">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="flex items-center gap-4">
                      <div className="h-2.5 w-24 bg-gray-100 animate-pulse rounded" />
                      <div className="flex-1 h-2 bg-gray-100 animate-pulse rounded-full" />
                      <div className="h-2.5 w-16 bg-gray-100 animate-pulse rounded" />
                      <div className="h-2.5 w-12 bg-gray-100 animate-pulse rounded" />
                    </div>
                  ))}
                </div>
              ) : rows.length === 0 ? (
                <div className="py-8 text-center text-[12.5px] text-gray-400">Nuk ka të dhëna për periudhën e zgjedhur</div>
              ) : (
                <div>
                  <div className="grid px-5 pb-2 pt-1 border-b border-gray-100 text-[10.5px] font-semibold text-gray-400 uppercase tracking-wide gap-x-4"
                    style={{ gridTemplateColumns: "7rem 1fr auto auto auto" }}>
                    <span>Zyra</span>
                    <span>I Mbledhur</span>
                    <span className="text-right">Shuma</span>
                    <span className="text-right">Oficerë</span>
                    <span className="text-right">Premtime %</span>
                  </div>
                  {rows.map((r) => {
                    const rate = r.due > 0 ? Math.round((r.kept / r.due) * 100) : null;
                    const rateColor = rate === null ? "#9ca3af" : rate >= 70 ? "#059669" : rate >= 40 ? "#d97706" : "#dc2626";
                    return (
                      <div key={r.name} className="grid items-center px-5 py-3 hover:bg-gray-50 transition-colors gap-x-4"
                        style={{ gridTemplateColumns: "7rem 1fr auto auto auto" }}>
                        <span className="text-[12.5px] font-medium text-gray-800 truncate">{r.name}</span>
                        <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                          <div className="h-full bg-emerald-400 rounded-full transition-all duration-700" style={{ width: `${(r.collected / maxColl) * 100}%` }} />
                        </div>
                        <span className="text-[13px] font-bold text-emerald-700 tabular text-right">{fmtShort(r.collected)}</span>
                        <span className="text-[12px] text-gray-500 tabular text-right">{r.officers} of.</span>
                        <span className="text-[12.5px] font-semibold tabular text-right" style={{ color: rateColor }}>
                          {rate !== null ? `${rate}%` : "—"}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()}

      </div>
    </div>
  );
}

export default function PerformancePage() {
  return (
    <AccessGuard permission="page:performance">
      <PerformancePageInner />
    </AccessGuard>
  );
}
