"use client";

import { fmtDate, fmtTime } from "@/lib/date";
import { useState, useMemo, useCallback } from "react";
import { useRefreshing } from "@/lib/useRefreshing";
import useSWR from "swr";
import { useRouter } from "next/navigation";
import Topbar from "@/components/layout/Topbar";
import { AccessGuard } from "@/components/AccessGuard";
import { formatCurrency } from "@/lib/utils";
import { monitoring as monitoringApi, offices as officesApi, auditApi } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { Select } from "@/components/ui/Select";
import { DatePicker } from "@/components/ui/DatePicker";
import { Pagination } from "@/components/ui/Pagination";
import { useIsMobile } from "@/lib/useIsMobile";
import { fmtEuroCompact } from "@/components/charts/kit";
import { MCard, MChip, MChips, MEmpty, MFilter, MList, MPager, MScreen, MSearch, MSkeleton, MStat, MStats, MTabs } from "@/components/mobile/ui";
import {
  Eye, AlertTriangle, RefreshCw, ChevronRight,
  Users, TrendingUp, Search, Shield, LogIn, LogOut,
  Key, Upload, CreditCard, FileEdit, UserCog, X,
} from "lucide-react";

// ── Helpers ──────────────────────────────────────────────────

function initials(name: string) {
  return name.split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase();
}

function relativeDate(d: string | Date | null): string {
  if (!d) return "Asnjëherë";
  const diff = Date.now() - new Date(d).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return "Dje";
  if (days < 7) return `${days} ditë`;
  return fmtDate(new Date(d), "dayMonth");
}

// ── KPI card — matches dashboard style exactly ────────────────

function KpiCard({ label, value, icon: Icon, urgent }: { label: string; value: string | number; icon: React.ElementType; urgent?: boolean }) {
  return (
    <div className={`bg-white rounded-xl border px-4 py-3.5 flex items-center gap-3 ${urgent ? "border-red-200" : "border-gray-200"}`}
      style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
      <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${urgent ? "bg-red-50" : "bg-gray-100"}`}>
        <Icon size={15} className={urgent ? "text-red-500" : "text-gray-500"} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-[10.5px] font-medium text-gray-400 uppercase tracking-wide leading-tight mb-1.5">{label}</div>
        <div className={`text-[19px] font-bold tabular-nums leading-none ${urgent ? "text-red-600" : "text-gray-900"}`}>{value}</div>
      </div>
    </div>
  );
}

// ── Officer card — compact ────────────────────────────────────

function OfficerCard({ o, onClick }: { o: any; onClick: () => void }) {
  const hasOverdue = o.promisesLate > 0;

  return (
    <button
      onClick={onClick}
      className="w-full bg-white rounded-xl border border-gray-200 px-4 py-3.5 text-left max-md:rounded-2xl max-md:active:bg-gray-50 hover:border-brand-300 hover:shadow-sm transition-all group cursor-pointer"
      style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}
    >
      <div className="flex items-center gap-3 mb-3">
        <div className="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center shrink-0">
          <span className="text-gray-600 text-[11px] font-bold">{initials(o.fullName)}</span>
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[13px] max-md:text-[15.5px] font-semibold text-gray-900 truncate leading-tight">{o.fullName}</div>
          <div className="text-[11px] max-md:text-[12.5px] max-md:text-gray-500 text-gray-400 truncate">{o.office?.name ?? "Pa zyrë"} · #{o.userCode ?? "—"}</div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {hasOverdue && (
            <span className="text-[10px] font-semibold text-red-600 bg-red-50 px-1.5 py-0.5 rounded">
              {o.promisesLate} von.
            </span>
          )}
          <ChevronRight size={13} className="text-gray-300 group-hover:text-brand-500 transition-colors" />
        </div>
      </div>

      <div className="text-[16px] max-md:text-[19px] font-bold text-gray-900 tabular-nums mb-3">
        {formatCurrency(o.portfolioBalance)}
      </div>

      <div className="flex items-center gap-4 pt-2.5 border-t border-gray-50 text-[11px] max-md:border-gray-100 max-md:text-[12.5px] max-md:flex-wrap max-md:gap-x-4 max-md:gap-y-1">
        <div>
          <span className="font-semibold text-gray-800">{o.activeCases}</span>
          <span className="text-gray-400 ml-1">klientë</span>
        </div>
        <div>
          <span className={`font-semibold ${o.promisesPending > 0 ? "text-gray-800" : "text-gray-400"}`}>{o.promisesPending}</span>
          <span className="text-gray-400 ml-1">premtime</span>
        </div>
        <div>
          <span className="font-semibold text-gray-800">{o.activitiesThisMonth}</span>
          <span className="text-gray-400 ml-1">akt./muaj</span>
        </div>
        <div className="ml-auto text-gray-400">{relativeDate(o.lastActivityAt)}</div>
      </div>
    </button>
  );
}

// ── Action icon helper ────────────────────────────────────────

function ActionIcon({ action }: { action: string }) {
  const a = action.toUpperCase();
  if (a === "LOGIN")            return <LogIn size={13} className="text-emerald-500" />;
  if (a === "LOGOUT")           return <LogOut size={13} className="text-gray-400" />;
  if (a.includes("LOGIN_FAIL") || a.includes("LOGIN_BLOCK")) return <Shield size={13} className="text-red-500" />;
  if (a.includes("PASSWORD"))   return <Key size={13} className="text-amber-500" />;
  if (a.includes("IMPORT") || a.includes("LOAN_IMPORT")) return <Upload size={13} className="text-brand-500" />;
  if (a.includes("PAYMENT"))    return <CreditCard size={13} className="text-emerald-600" />;
  if (a.includes("USER"))       return <UserCog size={13} className="text-violet-500" />;
  return <FileEdit size={13} className="text-gray-400" />;
}

function actionColor(action: string) {
  const a = action.toUpperCase();
  if (a === "LOGIN")            return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (a === "LOGOUT")           return "bg-gray-100 text-gray-600 border-gray-200";
  if (a.includes("LOGIN_FAIL") || a.includes("LOGIN_BLOCK")) return "bg-red-50 text-red-700 border-red-200";
  if (a.includes("PASSWORD"))   return "bg-amber-50 text-amber-700 border-amber-200";
  if (a.includes("IMPORT") || a.includes("LOAN_IMPORT")) return "bg-brand-50 text-brand-700 border-brand-200";
  if (a.includes("PAYMENT"))    return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (a.includes("USER"))       return "bg-violet-50 text-violet-700 border-violet-200";
  return "bg-gray-100 text-gray-600 border-gray-200";
}

function fmtDateTime(d: string) {
  return `${fmtDate(d, "short")}, ${fmtTime(d)}`;
}

// ── Audit log tab ─────────────────────────────────────────────

const AUDIT_PAGE_SIZE = 50;

// Every action the API writes to the audit log
const ACTION_OPTIONS = [
  "LOGIN",
  "LOGOUT",
  "LOGIN_FAILED",
  "LOGIN_BLOCKED",
  "PASSWORD_CHANGED",
  "MFA_ENABLED",
  "MFA_DISABLED",
  "CREATE_CASE",
  "UPDATE_CASE",
  "UPDATE_CASE_STATUS",
  "ARCHIVE_CASE",
  "LOG_ACTIVITY",
  "UPDATE_ACTIVITY",
  "DELETE_ACTIVITY",
  "REGISTER_PAYMENT",
  "UPDATE_PAYMENT",
  "VOID_PAYMENT",
  "CREATE_AGREEMENT",
  "UPDATE_AGREEMENT_STATUS",
  "PAY_INSTALLMENT",
  "CREATE_LEGAL_PROCEEDING",
  "UPDATE_LEGAL_PROCEEDING",
  "LEGAL_ACTION",
  "DOCUMENT_UPLOAD",
  "DOCUMENT_DOWNLOAD",
  "DOCUMENT_DELETE",
  "LOAN_IMPORT",
  "USER_CREATE",
  "USER_UPDATE",
  "USER_DEACTIVATE",
].map((v) => ({ value: v, label: v }));

function AuditLogTab() {
  const [action,   setAction]   = useState("");
  const [username, setUsername] = useState("");
  const [from,     setFrom]     = useState("");
  const [to,       setTo]       = useState("");
  const [page,     setPage]     = useState(1);

  const skip = (page - 1) * AUDIT_PAGE_SIZE;

  const { data, isLoading, isValidating, mutate: mutateAudit } = useSWR(
    ["audit-log", action, username, from, to, page],
    () => auditApi.list({
      ...(action   && { action }),
      ...(username && { username }),
      ...(from     && { from }),
      ...(to       && { to }),
      take: AUDIT_PAGE_SIZE,
      skip,
    }),
    { revalidateOnFocus: false },
  );

  const logs  = data?.data ?? [];
  const total = data?.meta.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / AUDIT_PAGE_SIZE));

  const hasFilters = !!(action || username || from || to);

  function resetFilters() { setAction(""); setUsername(""); setFrom(""); setTo(""); setPage(1); }

  const isMobile = useIsMobile();
  if (isMobile) return (
    <>
      <MSearch value={username} onChange={v => { setUsername(v); setPage(1); }} placeholder="Kërko përdorues…" />
      <MChips>
        <MFilter label="Veprimi" value={action} onChange={v => { setAction(v); setPage(1); }} options={ACTION_OPTIONS} />
        {hasFilters && <MChip icon={X} onClick={resetFilters}>Pastro filtrat</MChip>}
      </MChips>
      <div className="grid grid-cols-2 gap-2.5">
        <DatePicker value={from} onChange={v => { setFrom(v); if (to && v > to) setTo(""); setPage(1); }} placeholder="Nga data" />
        <DatePicker value={to} onChange={v => { setTo(v); setPage(1); }} minDate={from || undefined} placeholder="Deri në datë" />
      </div>
      <div className="-mb-1 flex items-center justify-between px-1">
        <span className="text-[13px] text-gray-500">{!isLoading && total > 0 && `${total.toLocaleString("sq-AL")} regjistrime`}</span>
        <button type="button" aria-label="Rifresko" onClick={() => mutateAudit()} className="-mr-2 flex h-9 w-9 items-center justify-center text-gray-400">
          <RefreshCw size={16} className={isValidating ? "animate-spin" : ""} />
        </button>
      </div>
      {isLoading ? <MSkeleton rows={6} /> : logs.length === 0 ? (
        <MCard><MEmpty icon={Shield} title="Nuk u gjetën regjistrime" /></MCard>
      ) : (
        <MList>
          {logs.map((log: any) => (
            <div key={log.id} className="px-4 py-3">
              <div className="flex items-center justify-between gap-2">
                <span className={`inline-flex min-w-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11.5px] font-semibold ${actionColor(log.action)}`}>
                  <ActionIcon action={log.action} />
                  <span className="truncate">{log.action}</span>
                </span>
                <span className="shrink-0 text-[12px] tabular-nums text-gray-500">{fmtDateTime(log.occurredAt)}</span>
              </div>
              <div className="mt-1.5 text-[14px] font-semibold text-gray-900">{log.username ?? "—"}</div>
              <div className="break-words text-[13px] leading-snug text-gray-600">{log.details ?? log.entity ?? "—"}</div>
              {log.ipAddress && <div className="mt-0.5 font-mono text-[11.5px] text-gray-400">{log.ipAddress}</div>}
            </div>
          ))}
        </MList>
      )}
      <MPager page={page} pages={pages} onPage={setPage} />
    </>
  );

  return (
    <div className="space-y-4">
      {/* Filter row — matches the style used across all other pages */}
      <div className="flex flex-wrap gap-2.5 items-center">
        {/* Username search */}
        <div className="relative w-44">
          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
          <input
            value={username}
            onChange={e => { setUsername(e.target.value); setPage(1); }}
            placeholder="Kërko përdorues…"
            className="w-full pl-8 pr-3 h-[34px] text-[13px] border border-gray-200 rounded-lg bg-white focus:outline-none focus:border-brand-400 transition-colors"
          />
        </div>
        <Select
          value={action}
          onChange={v => { setAction(v); setPage(1); }}
          placeholder="Filtro sipas veprimit…"
          clearable
          className="w-52"
          options={ACTION_OPTIONS}
        />
        <DatePicker
          value={from}
          onChange={v => { setFrom(v); if (to && v > to) setTo(""); setPage(1); }}
          placeholder="Nga data"
          className="w-40"
        />
        <DatePicker
          value={to}
          minDate={from || undefined}
          onChange={v => { setTo(v); setPage(1); }}
          placeholder="Deri në datë"
          className="w-40"
        />
        {hasFilters && (
          <button onClick={resetFilters}
            className="px-3 h-[34px] text-[12px] text-gray-500 border border-gray-200 rounded-lg bg-white hover:bg-gray-50 transition-colors">
            Pastro filtrat
          </button>
        )}
        <div className="ml-auto flex items-center gap-3">
          <span className="text-[12px] text-gray-400">
            {!isLoading && total > 0 && `${total.toLocaleString("sq-AL")} regjistrime`}
          </span>
          <button onClick={() => mutateAudit()}
            className="p-1.5 text-gray-400 hover:text-gray-600 transition-colors cursor-pointer shrink-0">
            <RefreshCw size={14} className={isValidating ? "animate-spin" : ""} />
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden"
        style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
        {isLoading ? (
          <div className="divide-y divide-gray-50">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="flex items-center gap-4 px-5 py-3 animate-pulse">
                <div className="w-36 h-3 bg-gray-100 rounded" />
                <div className="w-24 h-5 bg-gray-100 rounded-full" />
                <div className="w-28 h-3 bg-gray-100 rounded" />
                <div className="flex-1 h-3 bg-gray-100 rounded" />
                <div className="w-24 h-3 bg-gray-100 rounded" />
              </div>
            ))}
          </div>
        ) : logs.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16">
            <Shield size={28} className="text-gray-200 mb-3" />
            <p className="text-[13px] text-gray-400">Nuk u gjetën regjistrime</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-50">
            {/* Header */}
            <div className="grid grid-cols-[180px_170px_130px_1fr_120px] gap-4 px-5 py-2.5 bg-gray-50 border-b border-gray-100">
              {["Data & ora", "Veprimi", "Përdoruesi", "Detaje", "IP"].map(h => (
                <span key={h} className="text-[10.5px] font-semibold text-gray-400 uppercase tracking-wide">{h}</span>
              ))}
            </div>
            {logs.map((log: any) => (
              <div key={log.id}
                className="grid grid-cols-[180px_170px_130px_1fr_120px] gap-4 px-5 py-3 items-center hover:bg-gray-50/60 transition-colors">
                <span className="text-[11.5px] text-gray-500 tabular-nums">{fmtDateTime(log.occurredAt)}</span>
                <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold border w-fit ${actionColor(log.action)}`}>
                  <ActionIcon action={log.action} />
                  {log.action}
                </span>
                <span className="text-[12px] text-gray-700 font-medium truncate">{log.username ?? "—"}</span>
                <span className="text-[12px] text-gray-500 truncate">{log.details ?? log.entity ?? "—"}</span>
                <span className="text-[11px] text-gray-400 font-mono">{log.ipAddress ?? "—"}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Pagination — uses the shared component matching all other pages */}
      <Pagination
        page={page}
        pages={pages}
        total={total}
        perPage={AUDIT_PAGE_SIZE}
        onPage={setPage}
        scrollId="main-scroll"
      />
    </div>
  );
}

// ── Page ─────────────────────────────────────────────────────

export default function MonitoringPage() {
  const router = useRouter();
  const { can, user } = useAuth();
  const isAdmin = user?.role === "ADMIN";
  const [tab, setTab]           = useState<"officers" | "audit">("officers");
  const [officeId, setOfficeId] = useState("");
  const [search, setSearch]     = useState("");
  const [sortBy, setSortBy]     = useState<"cases" | "portfolio" | "activity" | "">("");
  const [refreshing, triggerRefresh] = useRefreshing();
  const isMobile = useIsMobile();

  const { data: officers = [], isLoading, mutate } = useSWR(
    ["monitoring-officers", officeId],
    () => monitoringApi.officers(officeId || undefined),
    { revalidateOnFocus: false },
  );

  const { data: officeList = [] } = useSWR("offices-all", () => officesApi.list(), { revalidateOnFocus: false });

  const filtered = useMemo(() => {
    let list = [...officers];
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(o => o.fullName.toLowerCase().includes(q) || o.office?.name?.toLowerCase().includes(q));
    }
    list.sort((a, b) => {
      if (sortBy === "cases")     return b.activeCases - a.activeCases;
      if (sortBy === "portfolio") return b.portfolioBalance - a.portfolioBalance;
      if (sortBy === "activity") return b.activitiesThisMonth - a.activitiesThisMonth;
      return 0;
    });
    return list;
  }, [officers, search, sortBy]);

  const totalPortfolio  = officers.reduce((s: number, o: any) => s + o.portfolioBalance, 0);
  const totalCases      = officers.reduce((s: number, o: any) => s + o.activeCases, 0);
  const totalOverdue    = officers.reduce((s: number, o: any) => s + o.promisesLate, 0);

  return (
    <AccessGuard permission="page:monitoring">
      <div className="min-h-screen bg-gray-50">
        <Topbar
          title="Monitorimi"
          subtitle="Shikoni aktivitetin dhe portofolin e secilit oficer"
        />

        {isMobile ? (
          <MScreen>
            {isAdmin && (
              <MTabs value={tab} onChange={setTab} options={[{ value: "officers", label: "Oficerët" }, { value: "audit", label: "Regjistri i Auditimit" }]} />
            )}
            {tab === "audit" ? <AuditLogTab /> : (<>
              <MStats>
                <MStat label="Oficerë aktiv" value={isLoading ? "—" : officers.length} />
                <MStat label="Klientë aktiv" value={isLoading ? "—" : totalCases} />
                <MStat label="Portofoli total" value={isLoading ? "—" : fmtEuroCompact(totalPortfolio)} />
                <MStat label="Premtime të vonuara" value={isLoading ? "—" : totalOverdue} tone={totalOverdue > 0 ? "red" : undefined} />
              </MStats>
              <MSearch value={search} onChange={setSearch} placeholder="Kërko oficer…" />
              <MChips>
                <MFilter label="Zyra" value={officeId} onChange={setOfficeId} allLabel="Të gjitha zyret"
                  options={officeList.map((o: any) => ({ value: o.id, label: o.name }))} />
                <MFilter label="Rendit sipas" value={sortBy} onChange={v => setSortBy(v as any)} allLabel="Pa renditje"
                  options={[
                    { value: "portfolio", label: "Portofoli (më i madh)" },
                    { value: "cases",     label: "Klientë aktivë (më shumë)" },
                    { value: "activity",  label: "Aktivitete (më shumë)" },
                  ]} />
              </MChips>
              {isLoading ? <MSkeleton rows={6} /> : filtered.length === 0
                ? <MCard><MEmpty icon={Users} title="Nuk u gjetën oficerë" /></MCard>
                : filtered.map(o => <OfficerCard key={o.id} o={o} onClick={() => router.push(`/monitoring/${o.id}`)} />)}
            </>)}
          </MScreen>
        ) : (
        <div className="p-4 md:p-6">
          {/* Tab selector — only admins see Audit Log */}
          {isAdmin && (
            <div className="flex gap-1 mb-5 bg-white rounded-xl border border-gray-200 p-1 w-fit"
              style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
              {([
                { key: "officers", label: "Oficerët" },
                { key: "audit",    label: "Regjistri i Auditimit" },
              ] as const).map(t => (
                <button key={t.key} onClick={() => setTab(t.key)}
                  className={`px-4 py-1.5 rounded-lg text-[13px] font-medium transition-colors ${
                    tab === t.key
                      ? "bg-brand-600 text-white shadow-sm"
                      : "text-gray-500 hover:text-gray-700 hover:bg-gray-50"
                  }`}>
                  {t.label}
                </button>
              ))}
            </div>
          )}

          {tab === "audit" ? (
            <AuditLogTab />
          ) : (<>

          {/* KPI summary */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
            {isLoading ? (
              [0,1,2,3].map(i => (
                <div key={i} className="bg-white rounded-xl border border-gray-200 px-4 py-3.5 flex items-center gap-3 animate-pulse" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
                  <div className="w-8 h-8 rounded-lg bg-gray-100 shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="h-2 w-20 bg-gray-100 rounded" />
                    <div className="h-5 w-12 bg-gray-100 rounded" />
                  </div>
                </div>
              ))
            ) : (
              <>
                <KpiCard label="Oficerë aktiv"       value={officers.length} icon={Users} />
                <KpiCard label="Portofoli total"      value={formatCurrency(totalPortfolio)} icon={TrendingUp} />
                <KpiCard label="Klientë aktiv"        value={totalCases} icon={Eye} />
                <KpiCard label="Premtime të vonuara"  value={totalOverdue} icon={AlertTriangle} urgent={totalOverdue > 0} />
              </>
            )}
          </div>

          {/* Filters — bare row, no container */}
          <div className="flex flex-wrap gap-2.5 items-center mb-4">
            <div className="relative flex-1 min-w-48 max-w-72 shrink-0">
              <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Kërko oficer…"
                className="w-full pl-8 pr-3 py-2 text-[13px] border border-gray-200 rounded-lg bg-white focus:outline-none focus:border-brand-400 transition-colors"
              />
            </div>
            <Select
              value={officeId}
              onChange={setOfficeId}
              className="w-44"
              placeholder="Të gjitha zyret"
              clearable
              options={officeList.map((o: any) => ({ value: o.id, label: o.name }))}
            />
            <Select
              value={sortBy}
              onChange={v => setSortBy(v as any)}
              className="w-52"
              placeholder="Rendit sipas…"
              clearable
              options={[
                { value: "portfolio", label: "Portofoli (më i madh)" },
                { value: "cases",     label: "Klientë aktivë (më shumë)" },
                { value: "activity",  label: "Aktivitete (më shumë)" },
              ]}
            />
            <div className="flex-1" />
            <button onClick={() => triggerRefresh(() => { mutate(); })}
              className="p-1.5 text-gray-400 hover:text-gray-600 transition-colors cursor-pointer shrink-0">
              <RefreshCw size={14} className={refreshing ? "animate-spin" : ""} />
            </button>
          </div>

          {/* Loading skeleton */}
          {isLoading && (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3">
              {[1,2,3,4,5,6,7,8].map(i => (
                <div key={i} className="bg-white rounded-xl border border-gray-200 px-4 py-3.5 animate-pulse" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
                  {/* Avatar + name row */}
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-8 h-8 rounded-lg bg-gray-100 shrink-0" />
                    <div className="flex-1 space-y-1.5">
                      <div className="h-3 w-28 bg-gray-100 rounded" />
                      <div className="h-2 w-20 bg-gray-100 rounded" />
                    </div>
                  </div>
                  {/* Balance */}
                  <div className="h-5 w-24 bg-gray-100 rounded mb-3" />
                  {/* Stat footer */}
                  <div className="flex gap-4 pt-2.5 border-t border-gray-50">
                    <div className="h-2.5 w-12 bg-gray-100 rounded" />
                    <div className="h-2.5 w-14 bg-gray-100 rounded" />
                    <div className="h-2.5 w-14 bg-gray-100 rounded" />
                    <div className="ml-auto h-2.5 w-8 bg-gray-100 rounded" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Empty */}
          {!isLoading && filtered.length === 0 && (
            <div className="flex flex-col items-center justify-center py-20 bg-white rounded-xl border border-gray-200">
              <Users size={24} className="text-gray-200 mb-3" />
              <p className="text-[13px] text-gray-400">Nuk u gjetën oficerë</p>
            </div>
          )}

          {/* Grid */}
          {!isLoading && filtered.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3">
              {filtered.map(o => (
                <OfficerCard key={o.id} o={o} onClick={() => router.push(`/monitoring/${o.id}`)} />
              ))}
            </div>
          )}
          </>)}
        </div>
        )}
      </div>
    </AccessGuard>
  );
}
