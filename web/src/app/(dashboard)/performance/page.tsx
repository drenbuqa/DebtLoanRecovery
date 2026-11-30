"use client";

import { useState, useMemo } from "react";
import useSWR from "swr";
import Topbar from "@/components/layout/Topbar";
import { Table, Thead, Tbody, Th, Td, Tr } from "@/components/ui/Table";
import { formatCurrency } from "@/lib/utils";
import { performance as perfApi, offices as officesApi, cases as casesApi } from "@/lib/api";
import { RefreshCw } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { AccessGuard } from "@/components/AccessGuard";
import { Select } from "@/components/ui/Select";
import { DatePresetPicker, DatePreset, presetToRange, PERFORMANCE_PRESETS } from "@/components/ui/DatePresetPicker";
import { CollectionsChart } from "@/components/charts/CollectionsChart";
import { ActivityTrendChart } from "@/components/charts/ActivityTrendChart";

// ── Officer table ────────────────────────────────────────────────────────────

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
                      <div className="w-16 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                        <div className="h-full bg-brand-400 rounded-full" style={{ width: "0%" }} />
                      </div>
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

// ── Table skeleton ────────────────────────────────────────────────────────────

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

// ── Chart skeletons — shaped to match the real charts ────────────────────────

// Matches CollectionsChart: 12 vertical bars + Y-axis labels + X-axis month labels
function BarChartSkeleton() {
  // Use the same proportions as CollectionsChart (W=600, PL=46, PR=16, PT=24, PB=28)
  const bars = 12;
  // Heights that look like a realistic monthly collection curve
  const heights = [30, 42, 55, 48, 38, 62, 70, 58, 44, 35, 50, 40];
  return (
    <div className="w-full animate-pulse" style={{ minHeight: 200 }}>
      <svg viewBox="0 0 600 340" className="w-full" style={{ display: "block", overflow: "visible" }}>
        {/* Y-axis tick labels */}
        {[85, 170, 255, 340 - 28].map((y, i) => (
          <rect key={i} x={0} y={y - 5} width={34} height={9} rx={3} fill="#f1f5f9" />
        ))}
        {/* Baseline */}
        <line x1={46} y1={312} x2={584} y2={312} stroke="#e5e7eb" strokeWidth={1} />
        {/* Grid lines */}
        {[85, 170, 255].map((y) => (
          <line key={y} x1={46} y1={y} x2={584} y2={y} stroke="#f3f4f6" strokeWidth={1} />
        ))}
        {/* Bars */}
        {Array.from({ length: bars }).map((_, i) => {
          const colW = 538 / bars;
          const barW = Math.max(Math.floor(colW * 0.52), 8);
          const chartH = 288 - 24; // H-PT-PB
          const barH = (heights[i] / 100) * chartH;
          const cx = 46 + colW * i + colW / 2;
          const x = cx - barW / 2;
          const y = 24 + chartH - barH;
          return (
            <g key={i}>
              <rect x={x} y={y} width={barW} height={barH} rx={3} fill="#ede9fe" />
              {/* X-axis month label placeholder */}
              <rect x={cx - 10} y={317} width={20} height={8} rx={3} fill="#f1f5f9" />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

// Matches ActivityTrendChart: smooth area+line chart with Y-axis numbers + X-axis labels
function LineChartSkeleton({ points = 8 }: { points?: number }) {
  // Same viewport as ActivityTrendChart (W=560, H=260, PL=26, PR=22, PT=8, PB=18)
  const W = 560; const H = 260;
  const PL = 26; const PR = 22; const PT = 8; const PB = 18;
  const chartW = W - PL - PR;
  const chartH = H - PT - PB;
  const baseY = PT + chartH;

  // Plausible activity heights (0–1 scale)
  const rawHeights = [0.3, 0.55, 0.45, 0.72, 0.6, 0.8, 0.5, 0.65].slice(0, points);
  const xPos = (i: number) => PL + (points === 1 ? chartW / 2 : (i / (points - 1)) * chartW);
  const yPos = (v: number) => PT + chartH - v * chartH;

  const pts: [number, number][] = rawHeights.map((v, i) => [xPos(i), yPos(v)]);

  // Simple polyline path
  const linePath = "M " + pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" L ");
  const areaPath = `M ${pts[0][0].toFixed(1)},${baseY} L ${linePath.slice(2)} L ${pts[pts.length - 1][0].toFixed(1)},${baseY} Z`;

  return (
    <div className="w-full animate-pulse" style={{ minHeight: 240 }}>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ display: "block", overflow: "visible" }}>
        <defs>
          <linearGradient id="skelFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ede9fe" stopOpacity="0.7" />
            <stop offset="100%" stopColor="#ede9fe" stopOpacity="0" />
          </linearGradient>
        </defs>
        {/* Grid lines */}
        {[0.25, 0.5, 0.75, 1].map((t) => {
          const y = PT + chartH - t * chartH;
          return (
            <g key={t}>
              <line x1={PL} y1={y} x2={W - PR} y2={y} stroke="#f1f5f9" strokeWidth={1} />
              <rect x={0} y={y - 4} width={18} height={8} rx={3} fill="#f1f5f9" />
            </g>
          );
        })}
        {/* Baseline */}
        <line x1={PL} y1={baseY} x2={W - PR} y2={baseY} stroke="#e2e8f0" strokeWidth={1} />
        {/* Area fill */}
        <path d={areaPath} fill="url(#skelFill)" />
        {/* Line */}
        <path d={linePath} fill="none" stroke="#ddd6fe" strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round" />
        {/* X-axis label placeholders */}
        {pts.map(([cx], i) => (
          <rect key={i} x={cx - 12} y={baseY + 6} width={24} height={8} rx={3} fill="#f1f5f9" />
        ))}
      </svg>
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
  const yr  = now.getFullYear();
  const mo  = now.getMonth();
  const currentMonth = `${yr}-${String(mo + 1).padStart(2, "0")}`;

  const [datePreset, setDatePreset] = useState<DatePreset>("month");
  const [dateFrom,   setDateFrom]   = useState(() => presetToRange("month").from);
  const [dateTo,     setDateTo]     = useState(() => presetToRange("month").to);
  const [officeFilter, setOfficeFilter] = useState("");
  const [roleTab, setRoleTab] = useState<"primary" | "secondary">("primary");

  // ── Officers + offices ──
  const swrKey = useMemo(
    () => ["performance", dateFrom, dateTo, officeFilter, isAdmin, isManager, isOfficer],
    [dateFrom, dateTo, officeFilter, isAdmin, isManager, isOfficer],
  );

  const { data: perfData, error, isLoading: loading, isValidating: refreshing, mutate } = useSWR(
    swrKey,
    async () => {
      const params: any = { from: dateFrom, to: dateTo };
      if (!isOfficer && officeFilter) params.officeId = officeFilter;
      const [o, off] = await Promise.all([
        perfApi.officers(params),
        (isAdmin || isManager) ? officesApi.list() : Promise.resolve([]),
      ]);
      return { officers: o, offices: off };
    },
    { keepPreviousData: true },
  );


  // ── Activity trend ──
  const trendKey = useMemo(
    () => ["perf-trend", dateFrom, dateTo, officeFilter, isOfficer ? user?.id : null],
    [dateFrom, dateTo, officeFilter, isOfficer, user?.id],
  );

  const { data: trendData, isLoading: trendLoading } = useSWR(
    trendKey,
    () => {
      const params: any = { from: dateFrom, to: dateTo };
      if (!isOfficer && officeFilter) params.officeId = officeFilter;
      return perfApi.activityTrend(params);
    },
    { keepPreviousData: true },
  );

  // ── Monthly chart (all roles, scoped appropriately) ──
  const { data: chartStats, isLoading: chartLoading } = useSWR(
    ["perf-monthly-chart", isOfficer ? user?.id : isAdmin ? undefined : user?.officeId],
    () => isOfficer
      ? casesApi.dashboardStats(undefined, user?.id)
      : casesApi.dashboardStats(isAdmin ? undefined : user?.officeId),
  );

  const allMonths = useMemo(() =>
    Array.from({ length: 12 }, (_, i) => `${yr}-${String(i + 1).padStart(2, "0")}`), [yr]);

  const monthlyData = useMemo(() => {
    const m: Record<string, number> = {};
    for (const x of (chartStats?.monthlyCollections ?? [])) m[x.month] = x.total;
    return allMonths.map((month) => ({ month, total: m[month] ?? 0 }));
  }, [chartStats?.monthlyCollections, allMonths]);

  const officers = perfData?.officers ?? [];
  const offices  = perfData?.offices  ?? [];

  const activeStats     = officers.map((o: any) => o[roleTab] ?? {});
  const totalCollected  = activeStats.reduce((s: number, o: any) => s + (o.collectedAmount ?? 0), 0);
  const totalActivities = activeStats.reduce((s: number, o: any) => s + (o.totalActivities ?? 0), 0);
  const totalCalls      = activeStats.reduce((s: number, o: any) => s + (o.calls ?? 0), 0);
  const totalVisits     = activeStats.reduce((s: number, o: any) => s + (o.visits ?? 0), 0);

  const fmtShort = (v: number) => {
    if (v >= 1_000_000) return `€${(v / 1_000_000).toFixed(1)}M`;
    if (v >= 10_000) return `€${(v / 1_000).toFixed(0)}k`;
    if (v >= 1_000) return `€${(v / 1_000).toFixed(1)}k`;
    return `€${v}`;
  };

  const trendBuckets = trendData?.buckets ?? [];
  const trendMode    = trendData?.mode ?? "month";
  const trendLabel   = trendMode === "day" ? "Ditore" : trendMode === "week" ? "Javore" : "Mujore";

  return (
    <div className="flex flex-col">
      <Topbar title="Performanca" subtitle="KPI-të e oficerëve dhe zyrave" help={[
        { title: "Çfarë tregon kjo faqe?", body: isOfficer ? "Statistikat tuaja personale — aktivitetet e bëra, pagesat e arkëtuara, premtimet dhe marrëveshjet. Kjo është pasqyra e punës suaj për periudhën e zgjedhur." : "Pasqyrë e performancës së çdo ofceri dhe zyre — aktivitetet, arkëtimet, premtimet dhe marrëveshjet. Krahasoni oficerët ose zyrat për të identifikuar trendët." },
        { title: "Çfarë janë KPI-të?", body: "Kontakte = numri i debitorëve të kontaktuar. Premtime = premtime pagese të marra. Arkëtime = shuma totale e arkëtuar. Marrëveshje = plane pagese të lidhura. Vizita = vizita fizike në terren." },
        { title: "Si të ndryshoni periudhën kohore", body: "Përdorni butonat e shpejtë (Sot, Kjo Javë, Ky Muaj) ose zgjedhësin e datave në krye. Krahasimi muaj me muaj ndihmon të identifikoni nëse performanca është duke u përmirësuar ose ulur." },
        ...(!isOfficer ? [{ title: "Skedat Oficerë dhe Zyra", body: "Skeda 'Oficerë' tregon secilin anëtar të ekipit veç e veç. Skeda 'Zyra' tregon performancën të grupuar sipas degës. Klikoni mbi emrin e një ofceri për të parë detajet e tij." }] : []),
      ]} />
      <div className="p-4 md:p-6 space-y-4">

        {/* 1. Filters */}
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

        {/* 2. KPI cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
          {[
            { label: isOfficer ? "Klientë Aktive" : "Oficerë Aktive", value: loading ? "—" : isOfficer ? (officers[0]?.[roleTab]?.activeCases ?? 0) : officers.length },
            { label: "Telefonata",  value: loading ? "—" : totalCalls.toLocaleString() },
            { label: "Vizita",      value: loading ? "—" : totalVisits.toLocaleString() },
            { label: "I Mbledhur",  value: loading ? "—" : fmtShort(totalCollected) },
          ].map((s) => (
            <div key={s.label} className="bg-white rounded-xl border border-gray-200 px-4 py-3.5"
              style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
              {loading ? (
                <>
                  <div className="h-2 bg-gray-100 animate-pulse rounded w-24 mb-2" />
                  <div className="h-6 bg-gray-100 animate-pulse rounded w-16" />
                </>
              ) : (
                <>
                  <div className="text-[10.5px] font-medium text-gray-400 uppercase tracking-wide">{s.label}</div>
                  <div className="text-[19px] font-bold text-gray-900 tabular leading-tight mt-1">{s.value}</div>
                </>
              )}
            </div>
          ))}
        </div>

        {/* 3. Charts */}
        <div className="grid gap-4 grid-cols-1 md:grid-cols-2">

          {/* Activity trend line (all roles) */}
          <div className="bg-white rounded-xl border border-gray-200 flex flex-col"
            style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
            <div className="flex items-center justify-between px-5 pt-4 pb-2">
              <div>
                <h3 className="text-[13px] font-semibold text-gray-900">Aktivitet — {trendLabel}</h3>
                <p className="text-[11.5px] text-gray-400 mt-0.5">Gjithsej aktivitete sipas periudhës</p>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-gray-500">
                <span className="w-2.5 h-2.5 rounded-full bg-brand-500 inline-block" />
                <span>Aktivitete totale</span>
              </div>
            </div>
            <div className="px-3 pb-3 flex-1" style={{ minHeight: 240 }}>
              {trendLoading
                ? <LineChartSkeleton points={trendBuckets.length || 8} />
                : <ActivityTrendChart buckets={trendBuckets} mode={trendMode} />}
            </div>
          </div>

          {/* Monthly collections — all roles, scoped to own data for officers */}
          <div className="bg-white rounded-xl border border-gray-200 flex flex-col"
              style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
              <div className="flex items-start justify-between px-5 pt-4 pb-2">
                <div>
                  <h3 className="text-[13px] font-semibold text-gray-900">Arkëtime Mujore {yr}</h3>
                  <p className="text-[11.5px] text-gray-400 mt-0.5">{isOfficer ? "Portofoli juaj — EUR" : "Para të arkëtuara — EUR"}</p>
                </div>
                {chartStats && (
                  <div className="text-right">
                    <div className="text-[10.5px] text-gray-400 uppercase tracking-wide">Këtë muaj</div>
                    <div className="text-[17px] font-bold text-gray-900 tabular leading-none mt-0.5">
                      {fmtShort(monthlyData[mo]?.total ?? 0)}
                    </div>
                  </div>
                )}
              </div>
              <div className="px-3 pb-3 flex-1" style={{ minHeight: 200 }}>
                {chartLoading
                  ? <BarChartSkeleton />
                  : <CollectionsChart data={monthlyData} currentMonth={currentMonth} />}
              </div>
          </div>
        </div>

        {error && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-[13px] text-red-700">
            {error?.message ?? String(error)}
          </div>
        )}

        {/* 4. Role tabs + officer table — hidden for officers */}
        {!isOfficer && (
          <>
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
            {loading ? <TableSkeleton /> : <OfficerTable officers={officers} role={roleTab} />}
          </>
        )}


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
