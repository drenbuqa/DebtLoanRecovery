"use client";

import { useIsMobile } from "@/lib/useIsMobile";
import { ActivityRow } from "@/components/mobile/ActivityRow";
import { CaseRow } from "@/components/mobile/CaseRow";
import { MCard, MChips, MEmpty, MError, MFilter, MList, MPager, MScreen, MSearch, MSkeleton, MStat, MStats, MTabs } from "@/components/mobile/ui";
import { fmtEuroCompact } from "@/components/charts/kit";
import { fmtDate, fmtTime, fmtWeekdayDate } from "@/lib/date";
import { useEffect, useMemo, useState } from "react";
import { useRefreshing } from "@/lib/useRefreshing";
import useSWR from "swr";
import { useParams, useRouter } from "next/navigation";

import Topbar from "@/components/layout/Topbar";
import { AccessGuard } from "@/components/AccessGuard";
import { formatCurrency } from "@/lib/utils";
import { monitoring as monitoringApi } from "@/lib/api";
import { CaseTable } from "@/components/cases/CaseTable";
import { VIEWS, STATUS_OPTIONS, casePeriod } from "@/lib/case-views";
import { DatePresetPicker, DatePreset, presetToRange } from "@/components/ui/DatePresetPicker";
import { Select } from "@/components/ui/Select";
import { Pagination } from "@/components/ui/Pagination";
import {
  ArrowLeft, Users, TrendingUp, AlertTriangle,
  Activity, CheckCircle, Clock,
  ChevronRight, RefreshCw, Phone, MapPin, MessageSquare,
  XCircle, Mail, FileText, CreditCard, CheckSquare, Search,
} from "lucide-react";

// ── Label maps ───────────────────────────────────────────────

const TYPE_META: Record<string, { icon: any; label: string; color: string; bg: string }> = {
  CALL:              { icon: Phone,         label: "Telefonatë",           color: "text-gray-500",    bg: "bg-gray-100" },
  CALL_BORROWER:     { icon: Phone,         label: "Tel. Huamarrës",       color: "text-gray-500",    bg: "bg-gray-100" },
  CALL_GUARANTOR:    { icon: Phone,         label: "Tel. Garantori",       color: "text-gray-500",    bg: "bg-gray-100" },
  VISIT:             { icon: MapPin,        label: "Vizitë",               color: "text-gray-500",    bg: "bg-gray-100" },
  VISIT_BORROWER:    { icon: MapPin,        label: "Vizitë Huamarrës",     color: "text-gray-500",    bg: "bg-gray-100" },
  VISIT_GUARANTOR:   { icon: MapPin,        label: "Vizitë Garantori",     color: "text-gray-500",    bg: "bg-gray-100" },
  FIELD_VISIT:       { icon: MapPin,        label: "Vizitë në Terren",     color: "text-brand-600",   bg: "bg-brand-50" },
  SMS:               { icon: MessageSquare, label: "SMS",                  color: "text-gray-500",    bg: "bg-gray-100" },
  EMAIL:             { icon: Mail,          label: "Email",                color: "text-gray-500",    bg: "bg-gray-100" },
  LETTER:            { icon: FileText,      label: "Letër",                color: "text-gray-500",    bg: "bg-gray-100" },
  WARNING_LETTER:    { icon: AlertTriangle, label: "Letër Paralajmëruese", color: "text-amber-600",   bg: "bg-amber-50" },
  PROMISE_TO_PAY:    { icon: CheckSquare,   label: "Premtim Pagese",       color: "text-amber-600",   bg: "bg-amber-50" },
  PAYMENT_RECEIVED:  { icon: CreditCard,    label: "Pagesë e Marrë",       color: "text-emerald-600", bg: "bg-emerald-50" },
  LEGAL_ACTION:      { icon: FileText,      label: "Veprim Ligjor",        color: "text-brand-600",   bg: "bg-brand-50" },
  MEETING_BORROWER:  { icon: Activity,      label: "Takim Huamarrës",      color: "text-gray-500",    bg: "bg-gray-100" },
  MEETING_GUARANTOR: { icon: Activity,      label: "Takim Garantori",      color: "text-gray-500",    bg: "bg-gray-100" },
  NOTE:              { icon: Clock,         label: "Shënim",               color: "text-gray-500",    bg: "bg-gray-100" },
};

const OUTCOME_META: Record<string, { label: string; color: string; bg: string }> = {
  NO_ANSWER:        { label: "Nuk Është Përgjigjur",    color: "text-gray-500",    bg: "bg-gray-100" },
  CONTACTED:        { label: "Kontaktuar — Pa Premtim", color: "text-gray-600",    bg: "bg-gray-100" },
  PROMISE_RECEIVED: { label: "Kontaktuar — Me Premtim", color: "text-amber-700",   bg: "bg-amber-50" },
  REFUSED:          { label: "Ka Refuzuar",             color: "text-red-700",     bg: "bg-red-50" },
  DISPUTE:          { label: "Ka Kundërshtuar Borxhin", color: "text-orange-700",  bg: "bg-orange-50" },
  DECEASED:         { label: "I/E Ndjerë",              color: "text-gray-600",    bg: "bg-gray-200" },
};

// ── Helpers ──────────────────────────────────────────────────

function initials(name: string) {
  return name.split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase();
}
function fmtDayHeader(d: string | Date): string {
  const date = new Date(d);
  const today = new Date(); today.setHours(0,0,0,0);
  const yesterday = new Date(today); yesterday.setDate(yesterday.getDate()-1);
  date.setHours(0,0,0,0);
  if (date.getTime() === today.getTime()) return "Sot";
  if (date.getTime() === yesterday.getTime()) return "Dje";
  return fmtWeekdayDate(date);
}
function isSameDay(a: Date, b: Date) {
  return a.getFullYear()===b.getFullYear() && a.getMonth()===b.getMonth() && a.getDate()===b.getDate();
}

// ── KPI card ─────────────────────────────────────────────────

function KpiCard({ label, value, icon: Icon, urgent, onClick }: { label: string; value: string | number; icon: React.ElementType; urgent?: boolean; onClick?: () => void }) {
  return (
    <button type="button" onClick={onClick}
      className={`bg-white rounded-xl border px-4 py-3.5 flex items-center gap-3 text-left transition-colors ${onClick ? "cursor-pointer hover:border-brand-300" : "cursor-default"} ${urgent ? "border-red-200" : "border-gray-200"}`}
      style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
      <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${urgent ? "bg-red-50" : "bg-gray-100"}`}>
        <Icon size={15} className={urgent ? "text-red-500" : "text-gray-500"} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-[10.5px] font-medium text-gray-400 uppercase tracking-wide leading-tight mb-1.5">{label}</div>
        <div className={`text-[19px] font-bold tabular-nums leading-none ${urgent ? "text-red-600" : "text-gray-900"}`}>{value}</div>
      </div>
    </button>
  );
}

// ── Activities tab — grouped by day, matches activities page ──

function ActivitiesTab({ activities }: { activities: any[] }) {
  if (activities.length === 0) return (
    <div className="flex flex-col items-center justify-center py-14 text-center">
      <Activity size={24} className="text-gray-200 mb-2" />
      <p className="text-[13px] text-gray-400">Nuk ka aktivitete të regjistruara</p>
    </div>
  );

  // Group by day
  const grouped: { day: string; date: Date; items: any[] }[] = [];
  for (const a of activities) {
    const d = a.occurredAt ? new Date(a.occurredAt) : new Date();
    const dayKey = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    const existing = grouped.find(g => `${g.date.getFullYear()}-${g.date.getMonth()}-${g.date.getDate()}` === dayKey);
    if (existing) { existing.items.push(a); }
    else { grouped.push({ day: fmtDayHeader(d), date: d, items: [a] }); }
  }

  return (
    <div className="space-y-4">
      {grouped.map(({ day, items }) => (
        <div key={day}>
          <div className="flex items-center gap-3 mb-2">
            <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider">{day}</span>
            <div className="flex-1 h-px bg-gray-100" />
            <span className="text-[10px] text-gray-300">{items.length} {items.length === 1 ? "regjistrim" : "regjistrime"}</span>
          </div>
          <div className="bg-white rounded-xl border border-gray-100 divide-y divide-gray-50"
            style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}>
            {items.map((a: any) => {
              const tm = TYPE_META[a.activityType] ?? { icon: Clock, label: a.activityType?.replace(/_/g, " ") ?? "—", color: "text-gray-500", bg: "bg-gray-100" };
              const Icon = tm.icon;
              const om = a.outcome ? (OUTCOME_META[a.outcome] ?? { label: a.outcome, color: "text-gray-500", bg: "bg-gray-100" }) : null;
              const debtor = a.case?.loan?.borrower?.fullName ?? null;
              const caseRef = a.case?.loan?.loanNumber ?? null;
              const isToday = a.occurredAt ? isSameDay(new Date(a.occurredAt), new Date()) : false;
              const time = a.occurredAt ? (isToday ? fmtTime(a.occurredAt) : fmtDate(a.occurredAt)) : null;
              const nextAction = a.nextActionDate
                ? fmtDate(new Date(a.nextActionDate), "dayMonth")
                : null;
              return (
                <div key={a.id}
                  onClick={() => a.case?.id && (window.location.href = `/cases/${a.case.id}`)}
                  className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50/60 cursor-pointer transition-colors group">
                  <div className={`w-8 h-8 rounded-xl ${tm.bg} flex items-center justify-center shrink-0`}>
                    <Icon size={14} className={tm.color} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className={`text-[11px] font-semibold shrink-0 ${tm.color}`}>{tm.label}</span>
                      {debtor && <span className="text-[13px] font-semibold text-gray-900 truncate">{debtor}</span>}
                      {caseRef && <span className="text-[10px] font-mono text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded shrink-0 hidden sm:inline">{caseRef}</span>}
                      {om && <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded shrink-0 ${om.bg} ${om.color}`}>{om.label}</span>}
                    </div>
                    <div className="flex items-center gap-2 mt-0.5 min-w-0">
                      {a.notes && <span className="text-[11px] text-gray-400 truncate">{a.notes}</span>}
                      {a.promiseAmount > 0 && (
                        <span className="text-[11px] font-semibold text-emerald-700 shrink-0">
                          · {a.activityType === "PAYMENT_RECEIVED" ? "Pagesë" : "Premtim"} €{Number(a.promiseAmount).toLocaleString()}
                        </span>
                      )}
                      {nextAction && <span className="text-[11px] text-gray-400 shrink-0">· Ndjekja: {nextAction}</span>}
                    </div>
                  </div>
                  <div className="shrink-0 flex flex-col items-end gap-1">
                    {time && <span className="text-[11px] text-gray-400 whitespace-nowrap">{time}</span>}
                    <ChevronRight size={13} className="text-gray-200 group-hover:text-brand-400 transition-colors" />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Tabs: the same sections as the Klientët page, plus the officer's activities ──

const TAB_ICONS: Record<string, React.ElementType> = {
  "": Users, ndjekja_radhes: Clock, all_promises: CheckCircle, vonesa: AlertTriangle,
  premtime_thyera: XCircle, signal_90: TrendingUp, inactive: Users, activities: Activity,
};
const TABS = [...VIEWS, { key: "activities", label: "Aktivitetet" }];


type Picked = { preset: DatePreset; from: string; to: string };
const ALL_TIME: Picked = { preset: "", from: "", to: "" };
const PAGE_SIZE = 50;

// ── Page ─────────────────────────────────────────────────────

export default function OfficerDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;
  const [tab, setTab] = useState("");
  const [picked, setPicked] = useState<Picked | null>(null); // null = each section's default period
  const [status, setStatus] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [refreshing, triggerRefresh] = useRefreshing();
  const isMobile = useIsMobile();

  useEffect(() => {
    const t = setTimeout(() => { setSearch(searchInput.trim()); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const isActivities = tab === "activities";

  const { dateFrom, dateTo, pickerValue } = useMemo(() => {
    if (!isActivities) return casePeriod(tab, picked);
    const range = picked ?? { preset: "month" as DatePreset, ...presetToRange("month") };
    return { dateFrom: range.from, dateTo: range.to, pickerValue: range.preset };
  }, [tab, picked, isActivities]);

  const { data: detail, error: detailError, isLoading, mutate: mutateDetail } = useSWR(
    id ? ["monitoring-officer", id] : null,
    () => monitoringApi.officerDetail(id),
  );

  const listParams = {
    page, limit: PAGE_SIZE,
    search: search || undefined,
    from: dateFrom || undefined,
    to: dateTo || undefined,
    ...(isActivities ? {} : { view: tab || undefined, status: status || undefined }),
  };
  const { data: list, error: listError, isLoading: listLoading, mutate: mutateList } = useSWR(
    id ? ["monitoring-officer-list", id, isActivities, listParams] : null,
    () => isActivities ? monitoringApi.officerActivities(id, listParams) : monitoringApi.officerCases(id, listParams),
    { keepPreviousData: false },
  );

  const officer = detail?.officer;
  const stats = detail?.stats;
  const rows = list?.data ?? [];
  const total = list?.meta.total ?? 0;
  const pages = list?.meta.pages ?? 1;
  const error = detailError ?? listError;

  function openTab(key: string, period: Picked | null = null, newStatus = "") {
    setTab(key); setPicked(period); setStatus(newStatus); setSearchInput(""); setSearch(""); setPage(1);
  }

  // Activities under one header per day, for the phone list
  const days: Record<string, any[]> = {};
  if (isMobile && isActivities) for (const a of rows as any[]) (days[fmtDayHeader(a.occurredAt ?? new Date())] ??= []).push(a);

  return (
    <AccessGuard permission="page:monitoring">
      <div className="min-h-screen bg-gray-50">
        <Topbar title={officer?.fullName ?? "Monitorimi"} subtitle={officer?.office?.name ?? ""} onBack={() => router.push("/monitoring")} />

        {isMobile ? (
          <MScreen>
            {error && <MError message={`Ka ndodhur një gabim: ${error.message ?? String(error)}`} onRetry={() => { mutateDetail(); mutateList(); }} />}
            {isLoading && <MSkeleton />}
            {stats && (<>
              <MStats>
                <MStat label="Klientë aktiv" value={stats.activeCases} onClick={() => openTab("", ALL_TIME, "ACTIVE")} />
                <MStat label="Portofoli total" value={fmtEuroCompact(stats.portfolioBalance)} onClick={() => openTab("", ALL_TIME, "ACTIVE")} />
                <MStat label="Premtime hapura" value={stats.promisesPending} onClick={() => openTab("all_promises", ALL_TIME)} />
                <MStat label="Premtime vonuara" value={stats.promisesLate} tone={stats.promisesLate > 0 ? "red" : undefined} onClick={() => openTab("vonesa", ALL_TIME)} />
                <MStat label="Premtime dështuara" value={stats.promisesFailed} tone={stats.promisesFailed > 0 ? "red" : undefined} onClick={() => openTab("premtime_thyera", ALL_TIME)} />
                <MStat label="Premtime të mbajtura" value={stats.promisesKept} />
                <MStat label="Aktivitete (muaj)" value={stats.activitiesThisMonth} onClick={() => openTab("activities")} />
              </MStats>

              <MSearch value={searchInput} onChange={setSearchInput} placeholder={isActivities ? "Kërko në aktivitete…" : "Emri, mbiemri, nr. kredisë…"} />
              <MTabs value={tab} onChange={(key) => openTab(key)} options={TABS.map((t) => ({ value: t.key, label: t.label }))} />
              <MChips>
                <DatePresetPicker label="Periudha" value={pickerValue}
                  customRange={pickerValue === "custom" ? { from: dateFrom, to: dateTo } : undefined}
                  onChange={(preset, r) => { setPicked({ preset, from: r.from, to: r.to }); setPage(1); }} />
                {!isActivities && <MFilter label="Statusi" value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={STATUS_OPTIONS} />}
              </MChips>
              <div className="-mb-1 flex items-center justify-between px-1">
                <span className="text-[13px] text-gray-500">{!listLoading && `${total.toLocaleString("sq-AL")} ${isActivities ? "aktivitete" : "klient"}`}</span>
                <button type="button" aria-label="Rifresko" onClick={() => triggerRefresh(() => { mutateDetail(); mutateList(); })} className="-mr-2 flex h-9 w-9 items-center justify-center text-gray-400">
                  <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />
                </button>
              </div>

              {listLoading ? <MSkeleton rows={6} /> : rows.length === 0 ? (
                <MCard><MEmpty icon={isActivities ? Activity : Users} title={isActivities ? "Nuk ka aktivitete të regjistruara" : "Nuk u gjetën klient për këtë periudhë"} /></MCard>
              ) : isActivities ? Object.entries(days).map(([day, items]) => (
                <div key={day} className="flex flex-col gap-2">
                  <div className="px-1 pt-1 text-[13px] font-semibold text-gray-500">{day}</div>
                  <MList>
                    {items.map((a: any) => (
                      <ActivityRow key={a.id} a={a}
                        type={TYPE_META[a.activityType] ?? { icon: Clock, label: a.activityType?.replace(/_/g, " ") ?? "—", color: "text-gray-500", bg: "bg-gray-100" }}
                        outcome={a.outcome ? (OUTCOME_META[a.outcome] ?? { label: a.outcome, color: "text-gray-500", bg: "bg-gray-100" }) : null}
                        onClick={() => a.case?.id && router.push(`/cases/${a.case.id}`)} />
                    ))}
                  </MList>
                </div>
              )) : <MList>{rows.map((c: any) => <CaseRow key={c.id} c={c} view={tab} onClick={() => router.push(`/cases/${c.id}`)} />)}</MList>}
              {!listLoading && <MPager page={page} pages={pages} onPage={setPage} />}
            </>)}
          </MScreen>
        ) : (
        <div className="p-4 md:p-6">
          {/* Breadcrumb */}
          <div className="flex items-center gap-2 mb-5 text-[13px]">
            <button onClick={() => router.push("/monitoring")}
              className="flex items-center gap-1 text-gray-500 hover:text-gray-900 transition-colors cursor-pointer">
              <ArrowLeft size={13} />
              Monitorimi
            </button>
            <span className="text-gray-300">/</span>
            <span className="text-gray-700 font-medium">{officer?.fullName}</span>
          </div>

          {error && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-[13px] text-red-700">
              Ka ndodhur një gabim: {error.message ?? String(error)}
              <button onClick={() => { mutateDetail(); mutateList(); }} className="underline ml-2">Riprovo</button>
            </div>
          )}

          {isLoading && (
            <div className="flex items-center justify-center py-20 gap-2 text-[13px] text-gray-400">
              <RefreshCw size={16} className="animate-spin" /> Duke ngarkuar…
            </div>
          )}

          {stats && (
            <>
              {/* Officer identity */}
              <div className="bg-white rounded-xl border border-gray-200 p-4 mb-4 flex items-center gap-3"
                style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
                <div className="w-10 h-10 rounded-lg bg-gray-100 flex items-center justify-center shrink-0">
                  <span className="text-gray-600 text-[13px] font-bold">{initials(officer.fullName)}</span>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-[15px] font-bold text-gray-900">{officer.fullName}</div>
                  <div className="text-[12px] text-gray-500">
                    {officer.office?.name ?? "Pa zyrë"} · #{officer.userCode ?? "—"} · {officer.role}
                  </div>
                </div>
              </div>

              {/* Stats — clicking a card opens exactly the list it counts */}
              <div className="grid grid-cols-2 md:grid-cols-4 2xl:grid-cols-7 gap-3 mb-4">
                <KpiCard label="Klientë aktiv" value={stats.activeCases} icon={Users} onClick={() => openTab("", ALL_TIME, "ACTIVE")} />
                <KpiCard label="Portofoli total" value={formatCurrency(stats.portfolioBalance)} icon={TrendingUp} onClick={() => openTab("", ALL_TIME, "ACTIVE")} />
                <KpiCard label="Premtime hapura" value={stats.promisesPending} icon={Clock} onClick={() => openTab("all_promises", ALL_TIME)} />
                <KpiCard label="Premtime vonuara" value={stats.promisesLate} icon={AlertTriangle} urgent={stats.promisesLate > 0} onClick={() => openTab("vonesa", ALL_TIME)} />
                <KpiCard label="Premtime dështuara" value={stats.promisesFailed} icon={XCircle} urgent={stats.promisesFailed > 0} onClick={() => openTab("premtime_thyera", ALL_TIME)} />
                <KpiCard label="Premtime të mbajtura" value={stats.promisesKept} icon={CheckCircle} />
                <KpiCard label="Aktivitete (muaj)" value={stats.activitiesThisMonth} icon={Activity} onClick={() => openTab("activities")} />
              </div>

              {/* Filters */}
              <div className="flex flex-wrap gap-2.5 items-center mb-3">
                <div className="relative w-64">
                  <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                  <input value={searchInput} onChange={(e) => setSearchInput(e.target.value)}
                    placeholder={isActivities ? "Kërko në aktivitete…" : "Emri, mbiemri, nr. kredisë…"}
                    className="w-full pl-8 pr-3 h-[34px] text-[13px] border border-gray-200 rounded-lg bg-white focus:outline-none focus:border-brand-400 transition-colors" />
                </div>
                <DatePresetPicker label="Periudha" value={pickerValue}
                  customRange={pickerValue === "custom" ? { from: dateFrom, to: dateTo } : undefined}
                  onChange={(preset, r) => { setPicked({ preset, from: r.from, to: r.to }); setPage(1); }} />
                {!isActivities && (
                  <Select value={status} onChange={(v) => { setStatus(v); setPage(1); }} placeholder="Statusi" clearable className="w-40" options={STATUS_OPTIONS} />
                )}
              </div>

              {/* Tab bar */}
              <div className="flex items-center border-b border-gray-200 mb-3 overflow-x-auto">
                {TABS.map(({ key, label }) => {
                  const Icon = TAB_ICONS[key];
                  return (
                    <button key={key} onClick={() => openTab(key)}
                      className={`flex items-center gap-1.5 px-3 py-2 text-[12px] font-medium whitespace-nowrap border-b-2 -mb-px transition-colors cursor-pointer ${
                        tab === key ? "border-brand-600 text-brand-700" : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                      }`}>
                      <Icon size={12} />
                      {label}
                    </button>
                  );
                })}
                <div className="ml-auto flex items-center gap-1 pb-px shrink-0 pl-3">
                  <span className="text-[12px] text-gray-400 whitespace-nowrap">
                    {!listLoading && `${total.toLocaleString("sq-AL")} ${isActivities ? "aktivitete" : "klient"}`}
                  </span>
                  <button onClick={() => triggerRefresh(() => { mutateDetail(); mutateList(); })}
                    className="p-1.5 text-gray-400 hover:text-gray-600 transition-colors cursor-pointer">
                    <RefreshCw size={14} className={refreshing ? "animate-spin" : ""} />
                  </button>
                </div>
              </div>

              {/* Tab content */}
              {/* Activities already sit in their own cards (one per day), so no outer box around them */}
              <div className={isActivities && !listLoading && rows.length > 0 ? "" : "bg-white rounded-xl border border-gray-200 min-h-56 overflow-hidden"}>
                {listLoading ? (
                  <div className="flex items-center justify-center py-20 gap-2 text-[13px] text-gray-400">
                    <RefreshCw size={16} className="animate-spin" /> Duke ngarkuar…
                  </div>
                ) : isActivities ? (
                  <ActivitiesTab activities={rows} />
                ) : rows.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-14 text-center">
                    <Users size={24} className="text-gray-200 mb-2" />
                    <p className="text-[13px] text-gray-400">Nuk u gjetën klient për këtë periudhë</p>
                  </div>
                ) : (
                  <div id="officer-table-scroll" className="overflow-x-auto">
                    <CaseTable rows={rows} view={tab} />
                  </div>
                )}
                {pages > 1 && !listLoading && (
                  <div className={isActivities ? "py-3" : "px-5 py-3 border-t border-gray-100"}>
                    <Pagination page={page} pages={pages} total={total} perPage={PAGE_SIZE} onPage={setPage} scrollId="officer-table-scroll" />
                  </div>
                )}
              </div>
            </>
          )}
        </div>
        )}
      </div>
    </AccessGuard>
  );
}
