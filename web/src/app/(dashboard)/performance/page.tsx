"use client";

import { useState, useMemo, useEffect } from "react";
import useSWR from "swr";
import Topbar from "@/components/layout/Topbar";
import { Table, Thead, Tbody, Th, Td, Tr } from "@/components/ui/Table";
import { formatCurrency } from "@/lib/utils";
import { performance as perfApi, offices as officesApi } from "@/lib/api";
import { RefreshCw, Maximize2, X } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { AccessGuard } from "@/components/AccessGuard";
import { Select } from "@/components/ui/Select";
import { DatePresetPicker, DatePreset, presetToRange, PERFORMANCE_PRESETS } from "@/components/ui/DatePresetPicker";
import { ChartCard as PremiumCard, HeaderStat, KpiTile, SegmentToggle, fmtEuroCompact, fmtInt, useMounted } from "@/components/charts/kit";
import { MonthlyBarChart, OfficerBarChart } from "@/components/charts/premium";
import { Activity, BarChart3, Banknote, CreditCard, Trophy, Users } from "lucide-react";

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmtShort(v: number) {
  if (v >= 1_000_000) return `€${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 10_000)    return `€${(v / 1_000).toFixed(0)}k`;
  if (v >= 1_000)     return `€${(v / 1_000).toFixed(1)}k`;
  return `€${v}`;
}

function shortName(full: string) {
  const parts = full.trim().split(" ");
  return parts[0] + (parts[1] ? ` ${parts[1][0]}.` : "");
}

// ── Fullscreen modal ──────────────────────────────────────────────────────────

function FullscreenModal({ title, onClose, children }: {
  title: string; onClose: () => void; children: React.ReactNode;
}) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: "rgba(0,0,0,0.55)", backdropFilter: "blur(4px)" }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="bg-white rounded-2xl w-full max-h-[90vh] flex flex-col overflow-hidden"
        style={{ maxWidth: 860, boxShadow: "0 24px 64px rgba(0,0,0,0.25)" }}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 shrink-0">
          <div>
            <h2 className="text-[14px] font-semibold text-gray-900">{title}</h2>
            <p className="text-[11px] text-gray-400 mt-0.5">Të gjithë oficerët</p>
          </div>
          <button onClick={onClose}
            className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors">
            <X size={15} />
          </button>
        </div>
        <div className="overflow-y-auto flex-1 py-2">
          {children}
        </div>
      </div>
    </div>
  );
}

// ── Shared chart card ─────────────────────────────────────────────────────────

function RoleToggle({ role, onChange }: { role: "primary" | "secondary"; onChange: (r: "primary" | "secondary") => void }) {
  return (
    <div className="flex items-center gap-0.5 bg-gray-100 rounded-lg p-0.5 shrink-0">
      {(["primary", "secondary"] as const).map((r) => (
        <button key={r} onClick={() => onChange(r)}
          className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-all ${
            role === r ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-700"
          }`}>
          {r === "primary" ? "Primar" : "Sekondar"}
        </button>
      ))}
    </div>
  );
}

function ChartCard({
  title, subtitle, kpiValue, kpiLabel, children, className = "", onExpand, actions,
}: {
  title: string; subtitle?: string; kpiValue?: string; kpiLabel?: string;
  children: React.ReactNode; className?: string; onExpand?: () => void; actions?: React.ReactNode;
}) {
  return (
    <div className={`chart-rise bg-white rounded-2xl border border-gray-200/80 overflow-hidden ${className}`}
      style={{ boxShadow: "0 1px 2px rgba(16,24,40,0.04), 0 10px 28px -14px rgba(16,24,40,0.10)" }}>
      <div className="px-5 pt-4 pb-3 flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="text-[14px] font-semibold text-gray-900">{title}</h3>
          {subtitle && <p className="text-[11.5px] text-gray-400 mt-0.5">{subtitle}</p>}
        </div>
        {actions && <div className="shrink-0">{actions}</div>}
        <div className="flex items-center gap-2 shrink-0">
          {onExpand && (
            <button onClick={onExpand} title="Shiko të gjithë oficerët"
              className="p-1 rounded-md text-gray-300 hover:text-gray-600 hover:bg-gray-100 transition-colors">
              <Maximize2 size={13} />
            </button>
          )}
          {kpiValue && (
            <div className="text-right">
              <div className="text-[17px] font-bold text-gray-900 leading-tight">{kpiValue}</div>
              {kpiLabel && <div className="text-[11px] text-gray-400 mt-0.5">{kpiLabel}</div>}
            </div>
          )}
        </div>
      </div>
      {children}
    </div>
  );
}

// ── KPI card ──────────────────────────────────────────────────────────────────

function KpiCard({ label, value, sub, loading }: { label: string; value: string; sub?: string; loading?: boolean }) {
  return (
    <div className="chart-rise bg-white rounded-2xl border border-gray-200/80 px-4 py-3.5"
      style={{ boxShadow: "0 1px 2px rgba(16,24,40,0.04), 0 8px 22px -14px rgba(16,24,40,0.10)" }}>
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

function Leaderboard({ officers, loading, maxRows = 7, forModal = false, roleOverride }: {
  officers: any[]; loading: boolean;
  maxRows?: number; forModal?: boolean; roleOverride?: "primary" | "secondary";
}) {
  const [hovered, setHovered] = useState<string | null>(null);
  const [tooltip, setTooltip] = useState<{ x: number; y: number; name: string; collected: number; cases: number; office: string } | null>(null);
  const [showModal, setShowModal] = useState(false);
  const mounted = useMounted();
  const [role, setRole] = useState<"primary" | "secondary">(roleOverride ?? "primary");
  const effectiveRole = roleOverride ?? role;

  const totalCollected = officers.reduce((s: number, o: any) => s + (o[effectiveRole]?.collectedAmount ?? 0), 0);

  const allRows = [...officers]
    .map((o) => ({
      id: o.id ?? o.officer?.id ?? Math.random().toString(),
      name: o.fullName ?? o.officer?.fullName ?? "—",
      office: o.office?.name ?? o.officer?.office?.name ?? "—",
      collected: o[effectiveRole]?.collectedAmount ?? 0,
      cases: o[effectiveRole]?.activeCases ?? 0,
    }))
    .sort((a, b) => b.collected - a.collected);
  const rows = maxRows === Infinity ? allRows : allRows.slice(0, maxRows);
  const hasMore = !forModal && allRows.length > maxRows;

  const maxCollected = rows[0]?.collected ?? 1;

  if (loading) {
    return (
      <ChartCard title="Klasifikimi i Oficerëve" subtitle="Sipas shumës së arkëtuar">
        <div className="divide-y divide-gray-50">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="flex items-center gap-4 px-5 py-1">
              <div className="w-5 h-3.5 bg-gray-100 animate-pulse rounded shrink-0" />
              <div className="flex-1 space-y-1.5">
                <div className="h-2.5 bg-gray-100 animate-pulse rounded" style={{ width: `${50 + i * 6}%` }} />
                <div className="h-1.5 bg-gray-100 animate-pulse rounded-full" style={{ width: `${82 - i * 7}%` }} />
              </div>
              <div className="text-right space-y-1">
                <div className="h-3 bg-gray-100 animate-pulse rounded w-12" />
                <div className="h-2 bg-gray-100 animate-pulse rounded w-16" />
              </div>
            </div>
          ))}
        </div>
      </ChartCard>
    );
  }

  if (rows.length === 0) {
    return (
      <ChartCard title="Klasifikimi i Oficerëve" subtitle="Sipas shumës së arkëtuar">
        <div className="py-10 text-center text-[12.5px] text-gray-400">Nuk ka të dhëna për periudhën e zgjedhur</div>
      </ChartCard>
    );
  }

  const maxCollectedAll = allRows[0]?.collected ?? 1;

  const content = (
    <ChartCard
      title="Klasifikimi i Oficerëve"
      subtitle={forModal ? `Të gjithë ${allRows.length} oficerët` : "Renditur sipas arkëtimeve mujore"}
      kpiValue={fmtShort(totalCollected)}
      kpiLabel="total i arkëtuar"
      onExpand={!forModal && hasMore ? () => setShowModal(true) : undefined}
      actions={!forModal ? <RoleToggle role={effectiveRole} onChange={setRole} /> : undefined}
    >
      <div className="divide-y divide-gray-50">
        {rows.map((o, idx) => {
          const pct = maxCollectedAll > 0 ? (o.collected / maxCollectedAll) * 100 : 0;
          const isFirst = idx === 0;
          const isHov = hovered === o.id;
          return (
            <div key={o.id}
              className="flex items-center gap-4 px-5 py-1 transition-colors"
              style={{ background: isHov ? "#f9fafb" : "white" }}
              onMouseEnter={(e) => { setHovered(o.id); const r = e.currentTarget.getBoundingClientRect(); setTooltip({ x: r.left + r.width / 2, y: r.top, name: o.name, collected: o.collected, cases: o.cases, office: o.office }); }}
              onMouseLeave={() => { setHovered(null); setTooltip(null); }}>
              <div className="text-[13px] font-bold w-5 text-center shrink-0 tabular"
                style={{ color: isFirst ? "#059669" : "#d1d5db" }}>
                {idx + 1}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-[12.5px] font-medium text-gray-900 mb-0.5">{o.name}</div>
                <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                  <div className="h-full rounded-full transition-[width] duration-[900ms] ease-out"
                    style={{ width: mounted ? `${pct}%` : "0%", background: isFirst ? "linear-gradient(90deg,#34d399,#059669)" : "linear-gradient(90deg,#a7f3d0,#34d399)" }} />
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-[13px] font-bold tabular" style={{ color: isFirst ? "#059669" : "#374151" }}>
                  {fmtShort(o.collected)}
                </div>
                <div className="text-[10px] text-gray-400 mt-0.5">{o.office}</div>
              </div>
            </div>
          );
        })}
        {!forModal && hasMore && (
          <button onClick={() => setShowModal(true)}
            className="w-full text-[11.5px] text-gray-400 hover:text-gray-600 px-5 py-3 transition-colors flex items-center justify-center gap-1.5">
            <Maximize2 size={11} />
            Shiko të gjithë {allRows.length} oficerët
          </button>
        )}
      </div>
    </ChartCard>
  );

  return (
    <>
      {content}
      {tooltip && (
        <div className="fixed z-[9999] pointer-events-none" style={{ left: tooltip.x, top: tooltip.y - 8, transform: "translate(-50%, -100%)" }}>
          <div className="bg-gray-900 text-white rounded-lg px-2.5 py-1.5 shadow-xl text-[11px] whitespace-nowrap space-y-0.5">
            <div className="font-semibold text-[11.5px]">{tooltip.name}</div>
            <div className="text-gray-300">{tooltip.office}</div>
            <div className="text-emerald-400 font-semibold">{tooltip.collected.toLocaleString("sq-AL", { style: "currency", currency: "EUR", maximumFractionDigits: 0 })}</div>
            <div className="text-gray-400">{tooltip.cases} raste aktive</div>
          </div>
        </div>
      )}
      {showModal && (
        <FullscreenModal title="Klasifikimi i Oficerëve" onClose={() => setShowModal(false)}>
          <Leaderboard officers={officers} loading={false} roleOverride={effectiveRole}
            maxRows={Infinity} forModal />
        </FullscreenModal>
      )}
    </>
  );
}

// ── Activity by officer (stacked horizontal bars) ─────────────────────────────

const ACT_TYPES = [
  { key: "calls",    label: "Telefonata",  color: "#6d28d9" },
  { key: "visits",   label: "Vizita",      color: "#8b5cf6" },
  { key: "meetings", label: "Takime",      color: "#a78bfa" },
  { key: "sms",      label: "SMS",         color: "#c4b5fd" },
  { key: "letters",  label: "Letra",       color: "#ddd6fe" },
  { key: "legal",    label: "Juridike",    color: "#4c1d95" },
] as const;

function ActivityBreakdownChart({ data, loading, totalActivities, maxRows = 10, forModal = false }: {
  data: { id: string; fullName: string; calls: number; visits: number; meetings: number; sms: number; letters: number; legal: number; total: number }[];
  loading: boolean; totalActivities: number; maxRows?: number; forModal?: boolean;
}) {
  const [hovered, setHovered] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  const sorted = [...data].sort((a, b) => b.total - a.total);
  const rows = maxRows === Infinity ? sorted : sorted.slice(0, maxRows);
  const maxTotal = rows[0]?.total ?? 1;
  const hasMore = !forModal && data.length > maxRows;

  if (loading) {
    return (
      <ChartCard title="Aktivitete sipas Oficerit dhe Tipit" subtitle="Shpërndarje e llojeve të aktiviteteve">
        <div className="space-y-4 px-5 py-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex items-center gap-4">
              <div className="h-3 bg-gray-100 animate-pulse rounded shrink-0" style={{ width: 100 }} />
              <div className="flex-1 h-6 bg-gray-100 animate-pulse rounded" style={{ width: `${80 - i * 10}%` }} />
              <div className="w-8 h-3 bg-gray-100 animate-pulse rounded shrink-0" />
            </div>
          ))}
        </div>
      </ChartCard>
    );
  }

  if (rows.length === 0) {
    return (
      <ChartCard title="Aktivitete sipas Oficerit dhe Tipit" subtitle="Shpërndarje e llojeve të aktiviteteve">
        <div className="py-10 text-center text-[12.5px] text-gray-400">Nuk ka të dhëna</div>
      </ChartCard>
    );
  }

  const content = (
    <ChartCard
      title="Aktivitete sipas Oficerit dhe Tipit"
      subtitle={forModal ? `Të gjithë ${data.length} oficerët` : "Veprime të regjistruara sipas oficerit"}
      kpiValue={totalActivities.toLocaleString()}
      kpiLabel="aktivitete gjithsej"
      onExpand={!forModal && hasMore ? () => setShowModal(true) : undefined}
    >
      <div className="px-5 py-4 space-y-3">
        {rows.map((o) => {
          const totalW = maxTotal > 0 ? (o.total / maxTotal) * 100 : 0;
          const isHov = hovered === o.id;
          let offset = 0;
          const segments = ACT_TYPES.map(({ key, color }) => {
            const val = o[key] ?? 0;
            const pct = o.total > 0 ? (val / o.total) * 100 : 0;
            const seg = { key, color, pct, offset, val };
            offset += pct;
            return seg;
          }).filter((s) => s.val > 0);

          return (
            <div key={o.id} className="flex items-center gap-4"
              onMouseEnter={() => setHovered(o.id)} onMouseLeave={() => setHovered(null)}>
              <div className="text-[12px] font-medium shrink-0 truncate"
                style={{ width: 100, color: isHov ? "#111827" : "#374151", transition: "color 0.1s" }}>
                {shortName(o.fullName)}
              </div>
              <div className="flex-1 relative group">
                <div className="h-5 bg-gray-100 rounded-full overflow-hidden">
                  <div className="relative h-full overflow-hidden rounded-full transition-all duration-500"
                    style={{ width: `${totalW}%` }}>
                    {segments.map((s) => (
                      <div key={s.key} className="absolute top-0 bottom-0"
                        style={{ left: `${s.offset}%`, width: `${s.pct}%`, backgroundColor: s.color }} />
                    ))}
                  </div>
                </div>
                {isHov && segments.length > 0 && (
                  <div className="absolute left-0 top-8 z-20 pointer-events-none">
                    <div className="bg-gray-900 border border-gray-700 rounded-xl px-3 py-2 text-white whitespace-nowrap"
                      style={{ boxShadow: "0 4px 12px rgba(0,0,0,0.3)" }}>
                      {segments.map((s) => (
                        <div key={s.key} className="flex items-center gap-2 py-0.5">
                          <div className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: s.color }} />
                          <span className="text-[11px] text-gray-300">{ACT_TYPES.find((t) => t.key === s.key)?.label}:</span>
                          <span className="text-[11px] font-semibold">{s.val}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <span className="text-[12.5px] font-semibold text-gray-700 tabular w-10 text-right shrink-0">{o.total}</span>
            </div>
          );
        })}

        {!forModal && hasMore && (
          <button onClick={() => setShowModal(true)}
            className="w-full text-[11.5px] text-gray-400 hover:text-gray-600 py-1.5 transition-colors flex items-center justify-center gap-1.5">
            <Maximize2 size={11} />
            Shiko të gjithë {data.length} oficerët
          </button>
        )}

        <div className="flex flex-wrap gap-x-5 gap-y-1.5 pt-3 border-t border-gray-100">
          {ACT_TYPES.map(({ key, label, color }) => (
            <div key={key} className="flex items-center gap-1.5">
              <div className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: color }} />
              <span className="text-[11px] text-gray-500">{label}</span>
            </div>
          ))}
        </div>
      </div>
    </ChartCard>
  );

  return (
    <>
      {content}
      {showModal && (
        <FullscreenModal title="Aktivitete sipas Oficerit dhe Tipit" onClose={() => setShowModal(false)}>
          <ActivityBreakdownChart data={data} loading={false} totalActivities={totalActivities}
            maxRows={Infinity} forModal />
        </FullscreenModal>
      )}
    </>
  );
}

// ── Promise fulfillment (stacked bars) ────────────────────────────────────────

function PromiseFulfillmentChart({ data, loading, maxRows = 10, forModal = false }: {
  data: { id: string; fullName: string; office: any; made: number; kept: number; missed: number; due: number; rate: number | null }[];
  loading: boolean; maxRows?: number; forModal?: boolean;
}) {
  const [hovered, setHovered] = useState<string | null>(null);
  const [tooltip, setTooltip] = useState<{ x: number; y: number; name: string; kept: number; missed: number; made: number; rate: number } | null>(null);
  const [showModal, setShowModal] = useState(false);
  const sorted = [...data].sort((a, b) => (b.rate ?? -1) - (a.rate ?? -1));
  const rows = maxRows === Infinity ? sorted : sorted.slice(0, maxRows);
  const totalKept = sorted.reduce((s, r) => s + r.kept, 0);
  const totalMade = sorted.reduce((s, r) => s + r.made, 0);
  const hasMore = !forModal && data.length > maxRows;

  if (loading) {
    return (
      <ChartCard title="Realizimi i Premtimeve" subtitle="Premtime të mbajtura kundrejt të bërave">
        <div className="divide-y divide-gray-50">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex items-center gap-4 px-5 py-3">
              <div className="h-3 bg-gray-100 animate-pulse rounded shrink-0" style={{ width: 90 }} />
              <div className="flex-1 h-5 bg-gray-100 animate-pulse rounded" />
              <div className="h-3 w-10 bg-gray-100 animate-pulse rounded shrink-0" />
            </div>
          ))}
        </div>
      </ChartCard>
    );
  }

  if (rows.length === 0) {
    return (
      <ChartCard title="Realizimi i Premtimeve" subtitle="Premtime të mbajtura kundrejt të bërave">
        <div className="py-10 text-center text-[12.5px] text-gray-400">Nuk ka premtime për periudhën e zgjedhur</div>
      </ChartCard>
    );
  }

  const content = (
    <ChartCard
      title="Realizimi i Premtimeve"
      subtitle={forModal ? `Të gjithë ${data.length} oficerët` : "E gjelbra = mbajtur në kohë · e kuqja = e prishur"}
      kpiValue={`${totalKept} nga ${totalMade}`}
      kpiLabel="premtime të mbajtura"
      onExpand={!forModal && hasMore ? () => setShowModal(true) : undefined}
    >
      <div className="px-5 py-4 space-y-3">
        {rows.map((o) => {
          const isHov = hovered === o.id;
          const hasData = o.made > 0;
          const keptPct   = hasData ? (o.kept / o.made) * 100 : 0;
          const missedPct = hasData ? (o.missed / o.made) * 100 : 0;
          const rate = o.rate ?? 0;

          return (
            <div key={o.id} className="flex items-center gap-4"
              onMouseEnter={(e) => { setHovered(o.id); const r = e.currentTarget.getBoundingClientRect(); setTooltip({ x: r.left + r.width / 2, y: r.top, name: shortName(o.fullName), kept: o.kept, missed: o.missed, made: o.made, rate }); }}
              onMouseLeave={() => { setHovered(null); setTooltip(null); }}>
              <div className="text-[12.5px] font-medium shrink-0 truncate"
                style={{ width: 90, color: isHov ? "#111827" : "#374151", transition: "color 0.1s" }}>
                {shortName(o.fullName)}
              </div>
              {hasData ? (
                <>
                  <div className="flex-1 relative">
                    <div className="h-4 bg-gray-100 rounded-full overflow-hidden flex">
                      <div className="h-full transition-all duration-500"
                        style={{ width: `${keptPct}%`, background: "linear-gradient(90deg,#34d399,#059669)" }} />
                      <div className="h-full transition-all duration-500"
                        style={{ width: `${missedPct}%`, backgroundColor: "#fecdd3" }} />
                    </div>
                  </div>
                  <div className="shrink-0 flex items-center gap-3 tabular">
                    <span className="text-[12.5px] font-bold"
                      style={{ color: rate >= 70 ? "#059669" : rate >= 40 ? "#d97706" : "#dc2626", minWidth: 36, textAlign: "right" }}>
                      {rate.toFixed(0)}%
                    </span>
                    <span className="text-[11px] text-gray-400" style={{ minWidth: 36, textAlign: "right" }}>
                      {o.kept}/{o.made}
                    </span>
                  </div>
                </>
              ) : (
                <span className="text-[12px] text-gray-400 italic">Nuk ka premtime</span>
              )}
            </div>
          );
        })}

        {!forModal && hasMore && (
          <button onClick={() => setShowModal(true)}
            className="w-full text-[11.5px] text-gray-400 hover:text-gray-600 py-1.5 transition-colors flex items-center justify-center gap-1.5">
            <Maximize2 size={11} />
            Shiko të gjithë {data.length} oficerët
          </button>
        )}
      </div>
    </ChartCard>
  );

  return (
    <>
      {content}
      {tooltip && (
        <div className="fixed z-[9999] pointer-events-none" style={{ left: tooltip.x, top: tooltip.y - 8, transform: "translate(-50%, -100%)" }}>
          <div className="bg-gray-900 text-white rounded-lg px-2.5 py-1.5 shadow-xl text-[11px] whitespace-nowrap space-y-0.5">
            <div className="font-semibold text-[11.5px]">{tooltip.name}</div>
            <div className="flex gap-2"><span className="text-emerald-400">✓ {tooltip.kept} mbajtura</span><span className="text-red-400">✗ {tooltip.missed} të prishuara</span></div>
            <div className="text-gray-400">{tooltip.made} gjithsej · <span style={{ color: tooltip.rate >= 70 ? "#34d399" : tooltip.rate >= 40 ? "#fbbf24" : "#f87171" }}>{tooltip.rate.toFixed(0)}%</span></div>
          </div>
        </div>
      )}
      {showModal && (
        <FullscreenModal title="Realizimi i Premtimeve" onClose={() => setShowModal(false)}>
          <PromiseFulfillmentChart data={data} loading={false} maxRows={Infinity} forModal />
        </FullscreenModal>
      )}
    </>
  );
}

// ── Office performance summary ─────────────────────────────────────────────────

function OfficePerformanceChart({ rows, loading, dateFrom, dateTo }: {
  rows: { name: string; officers: number; collected: number; calls: number; kept: number; due: number }[];
  loading: boolean; dateFrom: string; dateTo: string;
}) {
  const [tooltip, setTooltip] = useState<{ x: number; y: number; name: string; collected: number; officers: number; rate: number | null } | null>(null);
  const maxColl = Math.max(...rows.map((r) => r.collected), 1);
  return (
    <ChartCard title="Performanca e Zyrave" subtitle={`Përmbledhje sipas zyrës — ${dateFrom} deri ${dateTo}`}>
      {loading ? (
        <div>
          {/* Column header */}
          <div className="grid px-5 pb-2 pt-3 border-b border-gray-100 gap-x-4" style={{ gridTemplateColumns: "7rem 1fr auto auto" }}>
            <div className="h-2 bg-gray-100 animate-pulse rounded w-10" />
            <div className="h-2 bg-gray-100 animate-pulse rounded w-16" />
            <div className="h-2 bg-gray-100 animate-pulse rounded w-12" />
            <div className="h-2 bg-gray-100 animate-pulse rounded w-16" />
          </div>
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="grid items-center px-5 py-3 gap-x-4" style={{ gridTemplateColumns: "7rem 1fr auto auto" }}>
              <div className="h-3 bg-gray-100 animate-pulse rounded" style={{ width: `${60 + (i % 3) * 15}%` }} />
              <div className="h-2 bg-gray-100 animate-pulse rounded-full" style={{ width: `${90 - i * 12}%` }} />
              <div className="h-3 bg-gray-100 animate-pulse rounded w-12" />
              <div className="h-3 bg-gray-100 animate-pulse rounded w-8" />
            </div>
          ))}
        </div>
      ) : rows.length === 0 ? (
        <div className="py-10 text-center text-[12.5px] text-gray-400">Nuk ka të dhëna</div>
      ) : (
        <div>
          <div className="grid px-5 pb-2 pt-3 border-b border-gray-100 text-[10.5px] font-semibold text-gray-400 uppercase tracking-wide gap-x-4"
            style={{ gridTemplateColumns: "7rem 1fr auto auto" }}>
            <span>Zyra</span><span>Arkëtime</span><span className="text-right">Shuma</span><span className="text-right">Premtime %</span>
          </div>
          {rows.map((r) => {
            const rate = r.due > 0 ? Math.round((r.kept / r.due) * 100) : null;
            const rateColor = rate === null ? "#9ca3af" : rate >= 70 ? "#059669" : rate >= 40 ? "#d97706" : "#dc2626";
            return (
              <div key={r.name} className="grid items-center px-5 py-3 hover:bg-gray-50 transition-colors gap-x-4 cursor-default"
                style={{ gridTemplateColumns: "7rem 1fr auto auto" }}
                onMouseEnter={(e) => { const rect = e.currentTarget.getBoundingClientRect(); setTooltip({ x: rect.left + rect.width / 2, y: rect.top, name: r.name, collected: r.collected, officers: r.officers, rate }); }}
                onMouseLeave={() => setTooltip(null)}>
                <span className="text-[12.5px] font-medium text-gray-800 truncate">{r.name}</span>
                <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                  <div className="h-full rounded-full transition-all duration-700" style={{ width: `${(r.collected / maxColl) * 100}%`, background: "linear-gradient(90deg,#a7f3d0,#10b981)" }} />
                </div>
                <span className="text-[13px] font-bold text-emerald-700 tabular text-right">{fmtShort(r.collected)}</span>
                <span className="text-[12.5px] font-semibold tabular text-right" style={{ color: rateColor }}>{rate !== null ? `${rate}%` : "—"}</span>
              </div>
            );
          })}
        </div>
      )}
      {tooltip && (
        <div className="fixed z-[9999] pointer-events-none" style={{ left: tooltip.x, top: tooltip.y - 8, transform: "translate(-50%, -100%)" }}>
          <div className="bg-gray-900 text-white rounded-lg px-2.5 py-1.5 shadow-xl text-[11px] whitespace-nowrap space-y-0.5">
            <div className="font-semibold text-[11.5px]">{tooltip.name}</div>
            <div className="text-emerald-400 font-semibold">{tooltip.collected.toLocaleString("sq-AL", { style: "currency", currency: "EUR", maximumFractionDigits: 0 })}</div>
            <div className="text-gray-400">{tooltip.officers} oficerë</div>
            {tooltip.rate !== null && <div style={{ color: tooltip.rate >= 70 ? "#34d399" : tooltip.rate >= 40 ? "#fbbf24" : "#f87171" }}>{tooltip.rate}% premtime të mbajtura</div>}
          </div>
        </div>
      )}
    </ChartCard>
  );
}

// ── Full officer table ─────────────────────────────────────────────────────────

function OfficerTable({ officers }: { officers: any[] }) {
  const [role, setRole] = useState<"primary" | "secondary">("primary");
  const rows = [...officers]
    .map((o) => ({ ...o, stats: o[role] }))
    .sort((a, b) => b.stats.collectedAmount - a.stats.collectedAmount);

  return (
    <div className="chart-rise bg-white rounded-2xl border border-gray-200/80 overflow-hidden"
      style={{ boxShadow: "0 1px 2px rgba(16,24,40,0.04), 0 10px 28px -14px rgba(16,24,40,0.10)" }}>
      <div className="px-5 py-3 border-b border-gray-100 flex items-center justify-between gap-3">
        <div>
          <h3 className="text-[13px] font-semibold text-gray-900">Të gjithë Oficerët</h3>
          <p className="text-[11.5px] text-gray-400 mt-0.5">Statistika të detajuara për çdo oficer</p>
        </div>
        <RoleToggle role={role} onChange={setRole} />
      </div>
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
                    <div className="w-7 h-7 rounded-full bg-violet-50 flex items-center justify-center shrink-0">
                      <span className="text-violet-700 text-[10px] font-bold">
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
                        <div className="h-full bg-violet-400 rounded-full" style={{ width: `${Math.min(s.collectionRate, 100)}%` }} />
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

function TableSkeleton() {
  return (
    <div className="bg-white rounded-xl border border-gray-200 overflow-hidden" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.06)" }}>
      {/* Header */}
      <div className="px-5 py-3 border-b border-gray-100 flex items-center justify-between gap-3">
        <div className="space-y-1.5">
          <div className="h-3 bg-gray-100 animate-pulse rounded w-32" />
          <div className="h-2 bg-gray-100 animate-pulse rounded w-48" />
        </div>
        <div className="h-6 bg-gray-100 animate-pulse rounded w-28" />
      </div>
      {/* Column headers */}
      <div className="flex gap-4 px-5 py-2.5 border-b border-gray-100">
        <div className="h-2 bg-gray-100 animate-pulse rounded w-20 shrink-0" />
        {[14, 16, 14, 12, 10, 10, 12, 16, 14, 18].map((w, i) => (
          <div key={i} className="h-2 bg-gray-100 animate-pulse rounded flex-1" style={{ maxWidth: `${w * 4}px` }} />
        ))}
      </div>
      {/* Rows */}
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 px-5 py-3 border-b border-gray-50 last:border-0">
          <div className="flex items-center gap-2 shrink-0">
            <div className="w-7 h-7 rounded-full bg-gray-100 animate-pulse" />
            <div className="h-3 bg-gray-100 animate-pulse rounded w-24" />
          </div>
          <div className="h-3 bg-gray-100 animate-pulse rounded flex-1 w-16" />
          <div className="h-3 bg-gray-100 animate-pulse rounded w-16 shrink-0" />
          <div className="h-3 bg-gray-100 animate-pulse rounded w-8 shrink-0" />
          <div className="h-3 bg-gray-100 animate-pulse rounded w-8 shrink-0" />
          <div className="h-3 bg-gray-100 animate-pulse rounded w-8 shrink-0" />
          <div className="h-3 bg-gray-100 animate-pulse rounded w-8 shrink-0" />
          <div className="h-3 bg-gray-100 animate-pulse rounded w-16 shrink-0" />
          <div className="h-3 bg-gray-100 animate-pulse rounded w-16 shrink-0" />
          <div className="flex items-center gap-2 shrink-0">
            <div className="w-16 h-1.5 bg-gray-100 animate-pulse rounded-full" />
            <div className="h-3 bg-gray-100 animate-pulse rounded w-8" />
          </div>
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
  const meId = user?.id;

  // Officers / managers can switch the 12-month charts between "mine" and the whole of DLR
  const canToggleScope = isOfficer || isManager;
  const [scope, setScope] = useState<"mine" | "all">("mine");
  // Managers / admins: "this month" (the four charts) or the detailed analysis by period
  const [tab, setTab] = useState<"month" | "period">("month");
  const [officeFilter, setOfficeFilter] = useState("");

  // Detailed analysis (managers / admins): chosen period
  const [datePreset, setDatePreset] = useState<DatePreset>("last_month");
  const [dateFrom,   setDateFrom]   = useState(() => presetToRange("last_month").from);
  const [dateTo,     setDateTo]     = useState(() => presetToRange("last_month").to);

  // ── The four charts ──
  const { data: team, isLoading: teamLoading } = useSWR("perf-team-month", () => perfApi.teamMonth(), { revalidateOnFocus: false });
  const { data: series, isLoading: seriesLoading } = useSWR(
    ["perf-series", canToggleScope ? scope : "-", isAdmin ? officeFilter : ""],
    () => perfApi.monthlySeries({
      scope: canToggleScope ? scope : undefined,
      officeId: !canToggleScope && officeFilter ? officeFilter : undefined,
    }),
    { keepPreviousData: true, revalidateOnFocus: false },
  );

  const monthPoints = (key: "collected" | "payments") =>
    (series?.months ?? []).map((m) => ({ key: m.key, label: m.label, fullLabel: m.fullLabel, value: m[key], isCurrent: m.isCurrent }));

  const allTeam = team?.officers ?? [];
  const officeLimit = isManager ? (scope === "mine" ? user?.officeId ?? undefined : undefined) : (!isOfficer && officeFilter ? officeFilter : undefined);
  const teamOfficers = officeLimit ? allTeam.filter((o) => o.officeId === officeLimit) : allTeam;
  const collectedRows = teamOfficers.map((o) => ({ id: o.id, name: o.fullName, office: o.office, value: o.collected, detail: `${o.payments} pagesa këtë muaj` }));
  const activityRows  = teamOfficers.map((o) => ({
    id: o.id, name: o.fullName, office: o.office, value: o.activities,
    detail: `${o.calls} telefonata · ${o.visits} vizita/takime · ${o.other} të tjera`,
  }));
  const me = allTeam.find((o) => o.id === meId);
  const rankByCollected = [...allTeam].sort((a, b) => b.collected - a.collected || a.fullName.localeCompare(b.fullName));
  const myRank = me ? rankByCollected.findIndex((o) => o.id === me.id) + 1 : 0;
  const teamTotals = teamOfficers.reduce((t, o) => ({ collected: t.collected + o.collected, payments: t.payments + o.payments, activities: t.activities + o.activities, withPay: t.withPay + (o.collected > 0 ? 1 : 0) }), { collected: 0, payments: 0, activities: 0, withPay: 0 });

  const scopeLabels = isOfficer
    ? [{ value: "mine" as const, label: "Të miat" }, { value: "all" as const, label: "Gjithë DLR" }]
    : [{ value: "mine" as const, label: "Zyra ime" }, { value: "all" as const, label: "Gjithë DLR" }];
  const scopeText = canToggleScope ? (scope === "mine" ? (isOfficer ? "klientët e mi" : "zyra ime") : "gjithë DLR") : (officeFilter ? "zyra e zgjedhur" : "gjithë DLR");
  const scopeToggle = isOfficer ? <SegmentToggle value={scope} options={scopeLabels} onChange={setScope} /> : undefined;

  // ── Detailed analysis data (managers / admins) ──
  const params = useMemo(() => {
    const p: any = { from: dateFrom, to: dateTo };
    if (!isOfficer && officeFilter) p.officeId = officeFilter;
    return p;
  }, [dateFrom, dateTo, officeFilter, isOfficer]);

  const { data: perfData, error, isLoading: loading, isValidating: refreshing, mutate } = useSWR(
    !isOfficer && tab === "period" ? ["perf-officers", params] : null,
    async () => {
      const [officers, offices] = await Promise.all([
        perfApi.officers(params),
        officesApi.list(),
      ]);
      return { officers, offices };
    },
    { keepPreviousData: true },
  );
  const { data: breakdownData, isLoading: breakdownLoading } = useSWR(
    !isOfficer && tab === "period" ? ["perf-breakdown", params] : null,
    () => perfApi.activityBreakdown(params),
    { keepPreviousData: true },
  );
  const { data: promiseData, isLoading: promiseLoading } = useSWR(
    isOfficer || tab === "period" ? ["perf-promises", params] : null,
    () => perfApi.promiseFulfillment(params),
    { keepPreviousData: true },
  );

  const { data: officeList } = useSWR(!isOfficer && !isManager ? "perf-offices" : null, () => officesApi.list(), { revalidateOnFocus: false });
  const officers = perfData?.officers ?? [];
  const offices  = perfData?.offices  ?? officeList ?? [];
  const promiseRows = promiseData ?? [];
  const withRate = promiseRows.filter((r: any) => r.rate !== null);
  const myPromise = promiseRows.find((r: any) => r.id === meId);
  const avgRate = isOfficer
    ? (myPromise?.rate ?? null)
    : withRate.length > 0 ? withRate.reduce((s: number, r: any) => s + (r.rate ?? 0), 0) / withRate.length : null;
  const breakdownRows = breakdownData ?? [];
  const totalActivitiesPeriod = officers.reduce((s: number, o: any) => s + (o["primary"]?.totalActivities ?? 0), 0);

  const kpiLoading = teamLoading;

  return (
    <div className="flex flex-col">
      <Topbar
        title="Performanca"
        subtitle={isOfficer ? "Rezultatet tuaja dhe krahasimi me ekipin" : "Statistikat e ekipit dhe oficerëve"}
        help={[
          { title: "Çfarë tregon kjo faqe?", body: isOfficer ? "Rezultatet tuaja të këtij muaji dhe krahasimi me kolegët: sa keni arkëtuar, sa pagesa kanë hyrë dhe sa aktivitete keni bërë." : "Pasqyrë e plotë e performancës: arkëtimet dhe pagesat e 12 muajve të fundit, krahasimi i oficerëve këtë muaj, dhe më poshtë analiza e detajuar sipas periudhës." },
          { title: "Si t'i lexoj grafikët?", body: "Çdo shtyllë është një muaj ose një oficer. Shtylla më e errët është muaji aktual ose ju. Kaloni miun mbi një shtyllë për të parë shumën e saktë. Shkronjat 'Ju' tregojnë rreshtin tuaj." },
          { title: "Kush merr kredi për një arkëtim?", body: "Arkëtimi llogaritet për oficerin kryesor të klientit — pavarësisht kush e ka regjistruar pagesën." },
        ]}
      />

      <div className="p-4 md:p-6 space-y-5">

        {/* ── Managers / admins: this month ↔ detailed analysis; manager: own office ↔ all of DLR; admin: office ── */}
        {!isOfficer && (
          <div className="flex items-center gap-3 flex-wrap">
            <SegmentToggle value={tab} onChange={setTab}
              options={[{ value: "month", label: "Ky muaj" }, { value: "period", label: "Analizë sipas periudhës" }]} />
            {tab === "month" && isManager && (
              <SegmentToggle value={scope} onChange={setScope}
                options={[{ value: "mine", label: "Zyra ime" }, { value: "all", label: "Gjithë DLR" }]} />
            )}
            {!isManager && (
              <div className="w-44 md:w-52">
                <Select label="Zyra" value={officeFilter} onChange={setOfficeFilter} placeholder="Të gjitha zyrat" clearable
                  options={offices.map((o: any) => ({ value: o.id, label: o.name }))} />
              </div>
            )}
          </div>
        )}

        {(isOfficer || tab === "month") && (
          <>
        {/* ── KPI tiles ── */}
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
          {isOfficer ? (
            <>
              <KpiTile label="Arkëtuar këtë muaj" value={me?.collected ?? 0} format={fmtEuroCompact} sub={team?.month} icon={<Banknote size={18} />} tone="emerald" loading={kpiLoading} delay={0} />
              <KpiTile label="Pagesa këtë muaj" value={me?.payments ?? 0} sub="pagesa të regjistruara" icon={<CreditCard size={18} />} tone="violet" loading={kpiLoading} delay={60} />
              <KpiTile label="Aktivitete këtë muaj" value={me?.activities ?? 0} sub={`${me?.calls ?? 0} telefonata · ${me?.visits ?? 0} vizita/takime`} icon={<Activity size={18} />} tone="violet" loading={kpiLoading} delay={120} />
              <KpiTile label="Renditja juaj" value={myRank > 0 ? `#${myRank} nga ${allTeam.length}` : "—"} sub="sipas arkëtimeve këtë muaj" icon={<Trophy size={18} />} tone="amber" loading={kpiLoading} delay={180} />
            </>
          ) : (
            <>
              <KpiTile label="Arkëtuar këtë muaj" value={teamTotals.collected} format={fmtEuroCompact} sub={`${team?.month ?? ""} · ${officeLimit ? (isManager ? "zyra ime" : "zyra e zgjedhur") : "gjithë DLR"}`} icon={<Banknote size={18} />} tone="emerald" loading={kpiLoading} delay={0} />
              <KpiTile label="Pagesa këtë muaj" value={teamTotals.payments} sub={officeLimit ? (isManager ? "zyra ime" : "zyra e zgjedhur") : "gjithë DLR"} icon={<CreditCard size={18} />} tone="violet" loading={kpiLoading} delay={60} />
              <KpiTile label="Aktivitete këtë muaj" value={teamTotals.activities} sub="telefonata, vizita, takime, SMS, letra" icon={<Activity size={18} />} tone="violet" loading={kpiLoading} delay={120} />
              <KpiTile label="Oficerë me arkëtime" value={teamTotals.withPay} format={(v) => `${Math.round(v)} nga ${teamOfficers.length}`} sub="këtë muaj" icon={<Users size={18} />} tone="amber" loading={kpiLoading} delay={180} />
            </>
          )}
        </div>

        {/* ── Charts 1 + 2: the last 12 months ── */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <PremiumCard
            title="Arkëtimet — 12 muajt e fundit"
            subtitle={`Shuma e arkëtuar çdo muaj · ${scopeText}`}
            icon={<Banknote size={18} />}
            info="Çdo shtyllë është shuma e pagesave të arkëtuara në atë muaj. Shtylla e errët është muaji aktual (ende në vazhdim). Vija e ndërprerë është mesatarja mujore."
            actions={scopeToggle}
            right={<HeaderStat value={fmtEuroCompact(series?.totals.collected ?? 0)} label="gjithsej 12 muaj" tone="emerald" />}
            delay={240}
          >
            <MonthlyBarChart data={monthPoints("collected")} kind="money" tone="emerald" loading={seriesLoading} valueLabel="arkëtuar" />
          </PremiumCard>

          <PremiumCard
            title="Numri i pagesave — 12 muajt e fundit"
            subtitle={`Sa pagesa kanë hyrë çdo muaj · ${scopeText}`}
            icon={<CreditCard size={18} />}
            info="Çdo shtyllë tregon sa pagesa janë regjistruar në atë muaj, pavarësisht shumës. Shtylla e errët është muaji aktual."
            actions={scopeToggle}
            right={<HeaderStat value={fmtInt(series?.totals.payments ?? 0)} label="pagesa gjithsej" tone="violet" />}
            delay={300}
          >
            <MonthlyBarChart data={monthPoints("payments")} kind="count" tone="violet" loading={seriesLoading} valueLabel="pagesa" />
          </PremiumCard>
        </div>

        {/* ── Charts 3 + 4: every officer of DLR this month ── */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <PremiumCard
            title={`Arkëtimet sipas oficerit — ${team?.month ?? "muaji aktual"}`}
            subtitle={isOfficer && myRank > 0 ? `Ju jeni #${myRank} nga ${allTeam.length} oficerë` : officeLimit ? (isManager ? "Oficerët e zyrës suaj" : "Oficerët e zyrës së zgjedhur") : "Të gjithë oficerët e DLR"}
            icon={<Trophy size={18} />}
            info="Sa ka arkëtuar secili oficer këtë muaj nga klientët e vet. Rreshti 'Ju' është i juaji. Renditja është nga më i larti te më i ulëti."
            right={<HeaderStat value={fmtEuroCompact(teamTotals.collected)} label={officeLimit ? "zyra" : "gjithë ekipi"} tone="emerald" />}
            delay={360}
          >
            <OfficerBarChart rows={collectedRows} meId={meId} kind="money" tone="emerald" loading={teamLoading} valueLabel="arkëtuar" />
          </PremiumCard>

          <PremiumCard
            title={`Aktivitetet sipas oficerit — ${team?.month ?? "muaji aktual"}`}
            subtitle={officeLimit ? (isManager ? "Oficerët e zyrës suaj · telefonata, vizita, takime, SMS, letra" : "Oficerët e zyrës së zgjedhur · telefonata, vizita, takime, SMS, letra") : "Telefonata, vizita, takime, SMS, letra dhe veprime juridike"}
            icon={<Activity size={18} />}
            info="Sa aktivitete ka regjistruar secili oficer këtë muaj. Nuk numërohen shënimet e thjeshta dhe pagesat. Kaloni miun mbi një shtyllë për ndarjen sipas llojit."
            right={<HeaderStat value={fmtInt(teamTotals.activities)} label={officeLimit ? "zyra" : "gjithë ekipi"} tone="violet" />}
            delay={420}
          >
            <OfficerBarChart rows={activityRows} meId={meId} kind="count" tone="violet" loading={teamLoading} valueLabel="aktivitete" />
          </PremiumCard>
        </div>

          </>
        )}

        {/* ── Detailed analysis by period (managers / admins) ── */}
        {!isOfficer && tab === "period" && (
          <>
            <div className="flex items-center gap-3 flex-wrap">
              <div className="flex items-center gap-2 mr-2">
                <BarChart3 size={16} className="text-brand-600" />
                <h2 className="text-[14px] font-semibold text-gray-900">Analizë e detajuar sipas periudhës</h2>
              </div>
              <DatePresetPicker
                label="Periudha"
                value={datePreset}
                presets={PERFORMANCE_PRESETS}
                customRange={datePreset === "custom" ? { from: dateFrom, to: dateTo } : undefined}
                onChange={(p, r) => { setDatePreset(p); setDateFrom(r.from); setDateTo(r.to); }}
              />
              <button onClick={() => mutate()} className="p-1.5 text-gray-400 hover:text-gray-600 transition-colors shrink-0 ml-auto" title="Rifresko">
                <RefreshCw size={14} className={refreshing ? "animate-spin" : ""} />
              </button>
            </div>

            {error && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-[13px] text-red-700">
                {error?.message ?? String(error)}
              </div>
            )}

            <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
              <KpiCard label="I Mbledhur" value={loading ? "—" : fmtShort(officers.reduce((s: number, o: any) => s + (o["primary"]?.collectedAmount ?? 0), 0))} sub="në periudhën e zgjedhur" loading={loading} />
              <KpiCard label="Aktivitete Totale" value={loading ? "—" : totalActivitiesPeriod.toLocaleString()} sub="në periudhën e zgjedhur" loading={loading} />
              <KpiCard label="Premtime Realizuar" value={promiseLoading ? "—" : avgRate !== null ? `${avgRate.toFixed(0)}%` : "—"} sub={`${withRate.length} oficerë me premtime`} loading={promiseLoading} />
              <KpiCard label="Oficerë" value={loading ? "—" : officers.length.toString()} sub="në periudhën e zgjedhur" loading={loading} />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <Leaderboard officers={officers} loading={loading} />
              <ActivityBreakdownChart data={breakdownRows} loading={breakdownLoading} totalActivities={totalActivitiesPeriod} />
            </div>

            <PromiseFulfillmentChart data={promiseRows} loading={promiseLoading} />

            {(() => {
              const byOffice: Record<string, { name: string; officers: number; collected: number; calls: number; kept: number; due: number }> = {};
              for (const o of officers) {
                const key = o.office?.name ?? "—";
                if (!byOffice[key]) byOffice[key] = { name: key, officers: 0, collected: 0, calls: 0, kept: 0, due: 0 };
                byOffice[key].officers++;
                byOffice[key].collected += o["primary"]?.collectedAmount ?? 0;
                byOffice[key].calls += o["primary"]?.calls ?? 0;
              }
              for (const r of promiseRows) {
                const key = r.office?.name ?? "—";
                if (byOffice[key]) { byOffice[key].kept += r.kept ?? 0; byOffice[key].due += r.due ?? 0; }
              }
              const officeRows = Object.values(byOffice).sort((a, b) => b.collected - a.collected);
              return <OfficePerformanceChart rows={officeRows} loading={loading} dateFrom={dateFrom} dateTo={dateTo} />;
            })()}

            {loading ? <TableSkeleton /> : <OfficerTable officers={officers} />}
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
