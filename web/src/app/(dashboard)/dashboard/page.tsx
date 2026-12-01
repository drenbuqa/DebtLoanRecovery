"use client";

import React, { useState, useEffect, useRef } from "react";
import useSWR from "swr";
import { useRouter } from "next/navigation";
import Topbar from "@/components/layout/Topbar";
import { Table, Thead, Tbody, Th, Td, Tr } from "@/components/ui/Table";
import { formatCurrency } from "@/lib/utils";
import { cases as casesApi, payments as paymentsApi, performance as perfApi, activities as activitiesApi } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatEnum } from "@/lib/utils";
import { downloadExcel } from "@/lib/exportExcel";
import {
  ArrowUpRight, FolderOpen, ChevronRight,
  BarChart3, CheckSquare, AlertCircle, FileCheck,
  Phone, Calendar, Banknote, AlertTriangle,
  TrendingUp, Scale, FileSpreadsheet, Download, Users, Clock,
  TrendingDown, Award, Target,
} from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  LineChart, Line, Area, AreaChart, Cell, PieChart, Pie,
} from "recharts";

const MONTHS = ["Janar","Shkurt","Mars","Prill","Maj","Qershor","Korrik","Gusht","Shtator","Tetor","Nëntor","Dhjetor"];

function fmtShort(v: number) {
  if (v >= 1_000_000) return `€${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 10_000) return `€${(v / 1_000).toFixed(0)}k`;
  if (v >= 1_000) return `€${(v / 1_000).toFixed(1)}k`;
  return `€${v}`;
}

function timeAgo(date: string | Date) {
  const diff = Date.now() - new Date(date).getTime();
  if (diff < 0) return "tani";
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "tani";
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  return `${Math.floor(hrs / 24)}d`;
}

const FAZA_LABEL: Record<string, string> = {
  KLIENT_I_RI:           "Klienti i Ri",
  PAKONTAKTUAR:          "I Pakontaktuar",
  ZOTIM_PAGESE:          "Zotim Pagese",
  ME_MARREVESHJE:        "Me Marrëveshje",
  KONTESTIM_BORGJI:      "Kontestim Borgji",
  NUK_PRANON_MARREVESHJE:"Nuk Pranon",
  JURIDIKE:              "Juridike",
  TJERA:                 "Të Tjera",
};

const ACT_LABEL: Record<string, string> = {
  CALL: "Telefonatë", CALL_BORROWER: "Telefonatë", CALL_GUARANTOR: "Telefonatë",
  VISIT: "Vizitë", FIELD_VISIT: "Vizitë", VISIT_BORROWER: "Vizitë",
  MEETING_BORROWER: "Takim", MEETING_GUARANTOR: "Takim",
  PROMISE_TO_PAY: "Premtim", PAYMENT_RECEIVED: "Pagesë",
  LEGAL_ACTION: "Juridike", SMS: "SMS", WARNING_LETTER: "Letër",
};

// ── KPI Card ─────────────────────────────────────────────────────────────────

function KpiCard({
  label, value, icon: Icon, urgent, href, loading,
}: {
  label: string; value: string | number; icon: React.ElementType;
  urgent?: boolean; href?: string; loading?: boolean;
}) {
  const inner = loading ? (
    <div className="bg-white rounded-xl border border-gray-200 px-4 py-3.5 flex items-center gap-3">
      <div className="w-8 h-8 rounded-lg bg-gray-100 animate-pulse shrink-0" />
      <div className="flex-1 space-y-2">
        <div className="h-2 bg-gray-100 animate-pulse rounded w-20" />
        <div className="h-5 bg-gray-100 animate-pulse rounded w-14" />
      </div>
    </div>
  ) : (
    <div className={`bg-white rounded-xl border px-4 py-3.5 flex items-center gap-3 transition-colors min-h-[76px] ${
      href ? "hover:border-gray-300 cursor-pointer" : ""
    } ${urgent ? "border-red-200" : "border-gray-200"}`}
      style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
      <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${urgent ? "bg-red-50" : "bg-gray-100"}`}>
        <Icon size={15} className={urgent ? "text-red-500" : "text-gray-500"} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-[10.5px] font-medium text-gray-400 uppercase tracking-wide leading-tight mb-1.5">{label}</div>
        <div className={`text-[19px] font-bold tabular leading-none ${urgent ? "text-red-600" : "text-gray-900"}`}>{value}</div>
      </div>
    </div>
  );
  if (href && !loading) return <a href={href}>{inner}</a>;
  return inner;
}

// ── Section wrapper ───────────────────────────────────────────────────────────

function Section({ title, sub, action, onAction, children }: {
  title: string; sub?: string;
  action?: string; onAction?: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 overflow-hidden"
      style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
      <div className="px-5 pt-4 pb-3 border-b border-gray-100 flex items-center justify-between">
        <div>
          <h3 className="text-[13px] font-semibold text-gray-900">{title}</h3>
          {sub && <p className="text-[11.5px] text-gray-400 mt-0.5">{sub}</p>}
        </div>
        {action && onAction && (
          <button onClick={onAction} className="text-[12px] text-brand-600 font-medium hover:underline flex items-center gap-1">
            {action} <ArrowUpRight size={12} />
          </button>
        )}
      </div>
      {children}
    </div>
  );
}

function EmptyRow({ message }: { message: string }) {
  return (
    <div className="px-5 py-8 text-center text-[12.5px] text-gray-400">{message}</div>
  );
}

function RowSkeleton({ n = 4 }: { n?: number }) {
  return (
    <div className="divide-y divide-gray-50">
      {Array.from({ length: n }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 px-5 py-3">
          <div className="w-7 h-7 rounded-full bg-gray-100 animate-pulse shrink-0" />
          <div className="flex-1 space-y-1.5">
            <div className="h-2.5 bg-gray-100 animate-pulse rounded" style={{ width: `${50 + (i % 3) * 18}%` }} />
            <div className="h-2 bg-gray-100 animate-pulse rounded w-24" />
          </div>
          <div className="w-10 h-2.5 bg-gray-100 animate-pulse rounded" />
        </div>
      ))}
    </div>
  );
}

// ── Reports section ───────────────────────────────────────────────────────────

const FAZA_LABEL_FULL: Record<string, string> = {
  KLIENT_I_RI: "Klienti i Ri", PAKONTAKTUAR: "I Pakontaktuar",
  ZOTIM_PAGESE: "Zotim Pagese", ME_MARREVESHJE: "Me Marrëveshje",
  KONTESTIM_BORGJI: "Kontestim Borgji", NUK_PRANON_MARREVESHJE: "Nuk Pranon Marrëveshje",
  JURIDIKE: "Juridike", TJERA: "Të Tjera",
};
const STATUS_LABEL: Record<string, string> = {
  ACTIVE: "Aktive", LEGAL: "Juridike", SUSPENDED: "Pezulluar",
  CLOSED: "Mbyllur", ANKES: "Ankesë", AKTGJYKIM: "Aktgjykim",
};

type ReportDef = {
  id: string;
  icon: React.ElementType;
  title: string;
  desc: string;
  run: () => Promise<void>;
};

function ReportsSection({ reports }: { reports: ReportDef[] }) {
  const [loading, setLoading] = React.useState<string | null>(null);

  async function run(r: ReportDef) {
    if (loading) return;
    setLoading(r.id);
    try { await r.run(); } finally { setLoading(null); }
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200 overflow-hidden"
      style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
      <div className="px-5 pt-4 pb-3 border-b border-gray-100 flex items-center justify-between">
        <div>
          <h3 className="text-[13px] font-semibold text-gray-900">Raporte</h3>
          <p className="text-[11.5px] text-gray-400 mt-0.5">Shkarkoni të dhëna si Excel</p>
        </div>
        <FileSpreadsheet size={16} className="text-gray-300" />
      </div>
      <div className="divide-y divide-gray-50">
        {reports.map((r) => {
          const isRunning = loading === r.id;
          return (
            <div key={r.id} className="flex items-center gap-4 px-5 py-3.5">
              <div className="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center shrink-0">
                <r.icon size={14} className="text-gray-500" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-[13px] font-medium text-gray-900">{r.title}</div>
                <div className="text-[11.5px] text-gray-400 mt-0.5">{r.desc}</div>
              </div>
              <button
                onClick={() => run(r)}
                disabled={!!loading}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 text-[12px] font-medium text-gray-700 hover:bg-gray-50 hover:border-gray-300 transition-colors disabled:opacity-50 shrink-0">
                {isRunning
                  ? <><span className="w-3 h-3 border-2 border-gray-400 border-t-transparent rounded-full animate-spin" />Duke gjeneruar…</>
                  : <><Download size={12} />Shkarko</>}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Case row (reused in multiple sections) ────────────────────────────────────

function CaseRow({ c, note, onClick }: { c: any; note?: string; onClick: () => void }) {
  const name  = c.loan?.borrower?.fullName ?? "—";
  const faza  = c.collectionStatus ?? "";
  const fazaText = FAZA_LABEL[faza] ?? faza;
  const isLegal  = faza === "JURIDIKE";
  return (
    <div onClick={onClick}
      className="flex items-center gap-3 px-5 py-3 hover:bg-gray-50 cursor-pointer transition-colors">
      <div className="w-7 h-7 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
        <span className="text-gray-500 text-[9px] font-bold">
          {name.split(" ").map((n: string) => n[0]).join("").slice(0, 2).toUpperCase()}
        </span>
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-[13px] font-medium text-gray-900 truncate">{name}</div>
        <div className="text-[11px] text-gray-400">{c.caseReference}{note ? ` · ${note}` : ""}</div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {fazaText && (
          <span className={`text-[10.5px] font-medium px-1.5 py-0.5 rounded ${isLegal ? "bg-brand-50 text-brand-700" : "bg-gray-100 text-gray-600"}`}>
            {fazaText}
          </span>
        )}
        <ChevronRight size={13} className="text-gray-300" />
      </div>
    </div>
  );
}

// ── OFFICER dashboard ─────────────────────────────────────────────────────────

function OfficerDashboard({ user }: { user: any }) {
  const router = useRouter();
  const now    = new Date();
  const yr = now.getFullYear(); const mo = now.getMonth();
  const monthFrom = new Date(yr, mo, 1).toISOString().slice(0, 10);
  const monthTo   = new Date(yr, mo + 1, 0).toISOString().slice(0, 10);

  const { data: myCasesRes, isLoading: casesLoading } = useSWR(
    user?.id ? ["officer-cases", user.id] : null,
    () => casesApi.list({ officerId: user.id, limit: 1, page: 1 }),
  );

  const { data: myPerf, isLoading: perfLoading } = useSWR(
    user?.id ? ["officer-perf", user.id, monthFrom] : null,
    async () => {
      const res = await perfApi.officers({ from: monthFrom, to: monthTo, officerId: user.id });
      return res?.[0] ?? null;
    },
  );

  const { data: todayRes, isLoading: todayLoading } = useSWR(
    user?.id ? ["officer-today", user.id] : null,
    () => casesApi.list({ officerId: user.id, view: "ndjekja_sot", limit: 20, page: 1 }),
  );

  const { data: overdueRes, isLoading: overdueLoading } = useSWR(
    user?.id ? ["officer-overdue", user.id] : null,
    () => casesApi.list({ officerId: user.id, view: "vonesa", limit: 8, page: 1 }),
  );

  const { data: brokenRes, isLoading: brokenLoading } = useSWR(
    user?.id ? ["officer-broken", user.id] : null,
    () => casesApi.list({ officerId: user.id, view: "premtime_thyera", limit: 20, page: 1 }),
  );

  const { data: soonRes, isLoading: soonLoading } = useSWR(
    user?.id ? ["officer-soon", user.id] : null,
    () => casesApi.list({ officerId: user.id, view: "promises_soon", limit: 20, page: 1 }),
  );

  const todayCases   = todayRes?.data ?? [];
  const activeCases  = myCasesRes?.meta?.total ?? 0;
  const overdueCases = overdueRes?.data ?? [];
  const brokenCases  = brokenRes?.data  ?? [];
  const soonCases    = soonRes?.data    ?? [];

  const collectedThisMonth = myPerf?.primary?.collectedAmount ?? 0;
  const callsThisMonth     = myPerf?.primary?.calls ?? 0;
  const loading = casesLoading || perfLoading;

  const hour = now.getHours();
  const greeting = hour < 12 ? "Mirëmëngjes" : hour < 17 ? "Mirëdita" : "Mirëmbrëma";
  const firstName = user?.fullName?.split(" ")[0] ?? "";

  return (
    <div className="flex flex-col">
      <Topbar
        title="Ballina Ime"
        subtitle={`${greeting}, ${firstName} · ${MONTHS[mo]} ${now.getDate()}, ${yr}`}
        help={[
          { title: "Çfarë shfaq ballina juaj?", body: "Pamja e përditshme e punës suaj: klientët me veprime të planifikuara sot, premtimet e vonuara, premtimet afër skadencës dhe statistikat tuaja të muajit. Klikoni çdo rresht për të hapur klientin direkt." },
          { title: "Klientë me veprim sot", body: "Klientët që kanë datën e ndjekjes ose takimit sot. Duhet t'i kontaktoni ose vizitoni gjatë ditës. Klikoni mbi ta për të parë detajet dhe regjistruar aktivitetin pas kontaktit." },
          { title: "Premtime me vonesë", body: "Klientët që kanë dhënë premtim pagese por data ka kaluar pa pagesë. Kontaktojini menjëherë — premtimet e thyera ndikojnë drejtpërdrejt në performancën tuaj. Klikoni 'Shiko të gjitha' për listën e plotë." },
          { title: "Premtime afër skadencës", body: "Klientët me premtim aktiv që skadon brenda 7 ditëve. Kontaktojini para se premtimi të bjerë dhe konfirmoni nëse pagesa do të bëhet. Kjo parandalon kalimin e tyre te 'Premtime të Thyera'." },
          { title: "Si të regjistroni një aktivitet pas kontaktit", body: "Shkoni te klienti (klikoni mbi të ose kërkoni emrin në krye), hapni skedën 'Aktivitete' dhe klikoni 'Regjistro Aktivitet'. Zgjidhni llojin (telefonatë, vizitë), rezultatin dhe vendosni premtim pagese nëse klienti ka premtuar." },
        ]}
      />
      <div className="p-4 md:p-6 space-y-5">

        {/* KPIs */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
          <KpiCard label="Klient Aktive"        value={loading ? "—" : activeCases.toLocaleString()}           icon={FolderOpen}  href="/cases"    loading={loading} />
          <KpiCard label="Telefonata Këtë Muaj" value={loading ? "—" : callsThisMonth.toLocaleString()}        icon={Phone}                        loading={loading} />
          <KpiCard label="Arkëtuar Këtë Muaj"   value={loading ? "—" : fmtShort(collectedThisMonth)}           icon={Banknote}                      loading={loading} />
          <KpiCard label="Ndjekje Sot"          value={loading || todayLoading ? "—" : (todayRes?.meta?.total ?? 0).toLocaleString()} icon={Calendar} href="/cases" loading={loading || todayLoading} />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-5">

          {/* Today's follow-ups */}
          <Section title="Ndjekje Sot" sub="Klientët me datë veprimi sot" action="Shiko të gjitha" onAction={() => router.push("/cases")}>
            {todayLoading ? <RowSkeleton n={3} /> : todayCases.length === 0 ? (
              <EmptyRow message="Nuk ka ndjekje të planifikuara për sot" />
            ) : todayCases.map((c: any) => (
              <CaseRow key={c.id} c={c} onClick={() => router.push(`/cases/${c.id}`)} />
            ))}
          </Section>

          {/* Overdue promises */}
          <Section title="Premtime me Vonesë" sub="Klientë me premtim të kaluar pa pagesë" action="Shiko të gjitha" onAction={() => router.push("/cases?view=vonesa")}>
            {overdueLoading ? <RowSkeleton n={3} /> : overdueCases.length === 0 ? (
              <EmptyRow message="Nuk ka premtime me vonesë" />
            ) : overdueCases.map((c: any) => {
              const p = c.latestPromise;
              const due = p?.promiseDate ? new Date(p.promiseDate).toLocaleDateString("sq-AL", { day: "2-digit", month: "short" }) : null;
              return (
                <CaseRow key={c.id} c={c}
                  note={due ? `Premtim ${due}` : undefined}
                  onClick={() => router.push(`/cases/${c.id}`)} />
              );
            })}
          </Section>

          {/* Broken promises (no action taken) */}
          <Section title="Premtime të Thyera" sub="Premtime pa asnjë kontakt pas datës" action="Shiko të gjitha" onAction={() => router.push("/cases?view=premtime_thyera")}>
            {brokenLoading ? <RowSkeleton n={3} /> : brokenCases.length === 0 ? (
              <EmptyRow message="Nuk ka premtime të thyera" />
            ) : brokenCases.map((c: any) => {
              const p = c.latestPromise;
              const due = p?.promiseDate ? new Date(p.promiseDate).toLocaleDateString("sq-AL", { day: "2-digit", month: "short" }) : null;
              return (
                <CaseRow key={c.id} c={c}
                  note={due ? `Premtim ${due}` : undefined}
                  onClick={() => router.push(`/cases/${c.id}`)} />
              );
            })}
          </Section>

          {/* My cases with promises due soon */}
          <Section title="Premtime Afër Skadencës" sub="Premtime aktive që skadojnë brenda 7 ditëve" action="Shiko të gjitha" onAction={() => router.push("/cases?view=all_promises")}>
            {soonLoading ? <RowSkeleton n={3} /> : soonCases.length === 0 ? (
              <EmptyRow message="Nuk ka premtime afër skadencës" />
            ) : soonCases.map((c: any) => {
              const p = c.latestPromise;
              const due = p?.promiseDate ? new Date(p.promiseDate).toLocaleDateString("sq-AL", { day: "2-digit", month: "short" }) : null;
              return (
                <CaseRow key={c.id} c={c}
                  note={due ? `${due}${p?.promisedAmount ? ` · ${fmtShort(p.promisedAmount)}` : ""}` : undefined}
                  onClick={() => router.push(`/cases/${c.id}`)} />
              );
            })}
          </Section>

        </div>

        {/* Reports */}
        <ReportsSection reports={[
          {
            id: "my-clients",
            icon: FolderOpen,
            title: "Klientët e Mi",
            desc: "Të gjithë klientët aktive të caktuar tek ju — me borxhin, fazën dhe oficerin",
            run: async () => {
              const all: any[] = [];
              let p = 1;
              while (true) {
                const r = await casesApi.list({ officerId: user.id, page: p, limit: 500 });
                all.push(...r.data);
                if (p >= r.meta.pages) break; p++;
              }
              const today = new Date().toISOString().slice(0, 10);
              downloadExcel(all.map((c: any) => ({
                "Ref. Klientit":      c.caseReference ?? "",
                "Emri i Plotë":       c.loan?.borrower?.fullName ?? "",
                "Nr. Personal":       (c.loan?.borrower?.personalId?.startsWith("NOID-") ? "" : c.loan?.borrower?.personalId) ?? "",
                "Telefon":            c.loan?.borrower?.phones?.[0]?.phoneNumber ?? "",
                "Banka":              c.loan?.institution?.name ?? "",
                "Nr. Kredie":         c.loan?.loanNumber ?? "",
                "Borxhi Aktual (€)":  Number(c.loan?.currentOutstandingBalance ?? 0),
                "Faza":               FAZA_LABEL_FULL[c.collectionStatus] ?? c.collectionStatus ?? "",
                "Statusi":            STATUS_LABEL[c.status] ?? c.status ?? "",
                "Data Premtimit":     c.latestPromise?.promiseDate ? new Date(c.latestPromise.promiseDate).toLocaleDateString("sq-AL") : "",
                "Shuma Premtimit (€)":c.latestPromise?.promisedAmount ? Number(c.latestPromise.promisedAmount) : "",
                "Data Veprimit":      c.nextActionDate ? new Date(c.nextActionDate).toLocaleDateString("sq-AL") : "",
              })), `DLR-Klientet-e-Mi-${today}`);
            },
          },
          {
            id: "my-activities",
            icon: Clock,
            title: "Aktivitetet e Muajit",
            desc: `Të gjitha aktivitetet tuaja në ${MONTHS[new Date().getMonth()]} ${new Date().getFullYear()}`,
            run: async () => {
              const now2 = new Date();
              const mo2 = now2.getMonth(); const yr2 = now2.getFullYear();
              const from = `${yr2}-${String(mo2 + 1).padStart(2, "0")}-01`;
              const to   = new Date(yr2, mo2 + 1, 0).toISOString().slice(0, 10);
              const all: any[] = [];
              let p = 1;
              while (true) {
                const r = await activitiesApi.listAll({ officerId: user.id, from, to, page: p, limit: 500 });
                all.push(...r.data);
                if (p >= r.meta.pages) break; p++;
              }
              const actLabel: Record<string, string> = {
                CALL: "Telefonatë", CALL_BORROWER: "Telefonatë", CALL_GUARANTOR: "Telefonatë",
                VISIT: "Vizitë", FIELD_VISIT: "Vizitë", VISIT_BORROWER: "Vizitë",
                MEETING_BORROWER: "Takim", PROMISE_TO_PAY: "Premtim", PAYMENT_RECEIVED: "Pagesë",
                SMS: "SMS", WARNING_LETTER: "Letër", LEGAL_ACTION: "Juridike",
              };
              const today = new Date().toISOString().slice(0, 10);
              downloadExcel(all.map((a: any) => ({
                "Data":          a.occurredAt ? new Date(a.occurredAt).toLocaleDateString("sq-AL") : "",
                "Ora":           a.occurredAt ? new Date(a.occurredAt).toLocaleTimeString("sq-AL", { hour: "2-digit", minute: "2-digit" }) : "",
                "Lloji":         actLabel[a.activityType] ?? formatEnum(a.activityType ?? ""),
                "Debitori":      a.case?.loan?.borrower?.fullName ?? "",
                "Ref. Klientit": a.case?.caseReference ?? "",
                "Shënime":       a.notes ?? "",
                "Oficeri":       a.officer?.fullName ?? "",
              })), `DLR-Aktivitetet-${MONTHS[mo2]}-${yr2}`);
            },
          },
        ]} />

      </div>
    </div>
  );
}

// ── Chart tooltip formatters ──────────────────────────────────────────────────

function ChartTooltipBar({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white border border-gray-200 rounded-lg px-3 py-2 shadow-lg text-[12px]">
      <p className="font-semibold text-gray-700 mb-1">{label}</p>
      <p className="text-emerald-600 font-bold">{fmtShort(payload[0]?.value ?? 0)}</p>
    </div>
  );
}

function ChartTooltipLine({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white border border-gray-200 rounded-lg px-3 py-2 shadow-lg text-[12px]">
      <p className="font-semibold text-gray-700 mb-1">{label}</p>
      {payload.map((p: any) => (
        <p key={p.name} style={{ color: p.color }} className="font-semibold">{fmtShort(p.value)}</p>
      ))}
    </div>
  );
}

// ── Animated counter ──────────────────────────────────────────────────────────

function AnimatedValue({ value, format }: { value: number; format?: (v: number) => string }) {
  const [displayed, setDisplayed] = useState(0);
  const rafRef = useRef<number | null>(null);
  const startRef = useRef<number | null>(null);
  const duration = 900;

  useEffect(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    startRef.current = null;
    const target = value;
    function step(ts: number) {
      if (!startRef.current) startRef.current = ts;
      const progress = Math.min((ts - startRef.current) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayed(Math.round(eased * target));
      if (progress < 1) rafRef.current = requestAnimationFrame(step);
    }
    rafRef.current = requestAnimationFrame(step);
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); };
  }, [value]);

  return <>{format ? format(displayed) : displayed.toLocaleString()}</>;
}

// ── MANAGER / ADMIN dashboard ─────────────────────────────────────────────────

const PHASE_COLORS: Record<string, string> = {
  KLIENT_I_RI:              "#6366f1",
  PAKONTAKTUAR:             "#f59e0b",
  ZOTIM_PAGESE:             "#10b981",
  ME_MARREVESHJE:           "#3b82f6",
  KONTESTIM_BORGJI:         "#ef4444",
  NUK_PRANON_MARREVESHJE:   "#f97316",
  JURIDIKE:                 "#7c3aed",
  TJERA:                    "#9ca3af",
};

const PHASE_LABEL_SHORT: Record<string, string> = {
  KLIENT_I_RI:              "I Ri",
  PAKONTAKTUAR:             "Pakontakt.",
  ZOTIM_PAGESE:             "Zotim",
  ME_MARREVESHJE:           "Marr.",
  KONTESTIM_BORGJI:         "Kontestim",
  NUK_PRANON_MARREVESHJE:   "Nuk Pranon",
  JURIDIKE:                 "Juridike",
  TJERA:                    "Tjera",
};

function ManagerDashboard({ user, isAdmin }: { user: any; isAdmin: boolean }) {
  const router = useRouter();
  const now    = new Date();
  const yr = now.getFullYear(); const mo = now.getMonth();
  const monthFrom = new Date(yr, mo, 1).toISOString().slice(0, 10);
  const monthTo   = new Date(yr, mo + 1, 0).toISOString().slice(0, 10);
  const officeId  = isAdmin ? undefined : user?.officeId;

  const { data: dashData, error, isLoading: loading, mutate } = useSWR(
    user ? ["dashboard", officeId, monthFrom] : null,
    async () => {
      const [s, p] = await Promise.all([
        casesApi.dashboardStats(officeId),
        paymentsApi.list({ limit: 8, ...(officeId ? { officeId } : {}) }),
      ]);
      return { stats: s, recentPayments: p.data };
    },
    { revalidateOnFocus: true },
  );

  const { data: recentActs, isLoading: actsLoading } = useSWR(
    user ? ["dash-activities", officeId] : null,
    () => activitiesApi.listAll({ limit: 6, ...(officeId ? { officeId } : {}) }),
  );

  const { data: overdueRes, isLoading: overdueLoading } = useSWR(
    user ? ["dash-overdue", officeId] : null,
    () => casesApi.list({ view: "vonesa", limit: 5, ...(officeId ? { officeId } : {}), page: 1 }),
  );

  const { data: officerPerfData, isLoading: perfLoading } = useSWR(
    user ? ["dash-officer-perf", officeId, monthFrom] : null,
    () => perfApi.officers({ from: monthFrom, to: monthTo, ...(officeId ? { officeId } : {}) }),
  );

  const stats          = dashData?.stats ?? null;
  const recentPayments = dashData?.recentPayments ?? [];
  const activities     = recentActs?.data ?? [];
  const overdueCases   = overdueRes?.data ?? [];
  const officerPerf    = (officerPerfData ?? []).slice(0, 6);

  // Build monthly chart data — fill in missing months
  const chartData = React.useMemo(() => {
    const monthly: { month: string; total: number }[] = stats?.monthlyCollections ?? [];
    const map: Record<string, number> = {};
    for (const m of monthly) map[m.month] = m.total;
    const result = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(yr, mo - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      result.push({ label: MONTHS[d.getMonth()].slice(0, 3), total: map[key] ?? 0 });
    }
    return result;
  }, [stats?.monthlyCollections, yr, mo]);

  // Build phase distribution for donut chart
  const phaseData = React.useMemo(() => {
    const raw: { status: string; count: number }[] = stats?.casesByStatus ?? [];
    return raw
      .filter((r) => r.count > 0)
      .sort((a, b) => b.count - a.count)
      .map((r) => ({
        name: FAZA_LABEL_FULL[r.status] ?? r.status,
        shortName: PHASE_LABEL_SHORT[r.status] ?? r.status,
        value: r.count,
        color: PHASE_COLORS[r.status] ?? "#9ca3af",
      }));
  }, [stats?.casesByStatus]);

  const totalCases = phaseData.reduce((s, r) => s + r.value, 0) || stats?.activeCases || 0;

  // Collection rate = this month collected / total outstanding * 100
  const collectionRate = stats?.totalOutstanding
    ? Math.min(((stats.collectionsThisMonth ?? 0) / stats.totalOutstanding) * 100, 100)
    : 0;

  // Month-over-month trend (last vs second-to-last in chart)
  const prevMonth = chartData[chartData.length - 2]?.total ?? 0;
  const thisMonth = chartData[chartData.length - 1]?.total ?? 0;
  const trend = prevMonth > 0 ? ((thisMonth - prevMonth) / prevMonth) * 100 : 0;

  const subtitle = `Pasqyrë ${isAdmin ? "Administrator" : "Menaxher"} · ${MONTHS[mo]} ${yr}`;

  if (error) return (
    <div className="flex flex-col">
      <Topbar title="Ballina" subtitle={subtitle} />
      <div className="m-4 p-3 bg-red-50 border border-red-200 rounded-lg text-[13px] text-red-700">
        Gabim gjatë ngarkimit: {error?.message ?? String(error)}.{" "}
        <button onClick={() => mutate()} className="underline ml-1">Riprovo</button>
      </div>
    </div>
  );

  return (
    <div className="flex flex-col">
      <Topbar title="Ballina" subtitle={subtitle} help={[
        { title: "Çfarë shfaq ballina?", body: `Pasqyrë e gjendjes së portofolit${isAdmin ? "" : " të ekipit tuaj"} — arkëtimet e muajit, klientët aktiv, premtimet dhe marrëveshjet. Statistikat përditësohen në kohë reale.` },
        { title: "Grafikët e arkëtimeve", body: "Grafiku me shtylla tregon arkëtimet mujore 6 muajt e fundit. Grafikut me shumë ngjyra tregon shpërndarjen e klientëve sipas fazave të arkëtimit." },
        { title: "Performanca e oficerëve", body: "Lista tregon oficerët me më shumë arkëtime këtë muaj, numrin e klientëve dhe kontakteve të bëra." },
        ...( isAdmin ? [{ title: "Menaxhimi i sistemit", body: "Si administrator keni akses te 'Import Portofoli' për ngarkimin e klientëve me shumicë, 'Raporte' për eksportin e të dhënave, dhe 'Admin' për menaxhimin e stafit dhe zyrave." }] : [] ),
      ]} />
      <div className="p-4 md:p-6 space-y-5">

        {/* ── KPI Cards ── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Total outstanding */}
          <div className="bg-white rounded-xl border border-gray-200 p-4 flex flex-col gap-2"
            style={{ boxShadow: "0 1px 4px rgba(0,0,0,0.06)" }}>
            <div className="flex items-center justify-between">
              <span className="text-[10.5px] font-semibold text-gray-400 uppercase tracking-wide">Portofoli Total</span>
              <div className="w-7 h-7 rounded-lg bg-violet-50 flex items-center justify-center">
                <Target size={13} className="text-violet-500" />
              </div>
            </div>
            <div className="text-[22px] font-bold text-gray-900 leading-none tabular">
              {loading ? <div className="h-6 w-20 bg-gray-100 animate-pulse rounded" /> :
                <AnimatedValue value={stats?.totalOutstanding ?? 0} format={fmtShort} />}
            </div>
            <div className="text-[11px] text-gray-400">
              {loading ? <div className="h-3 w-24 bg-gray-100 animate-pulse rounded" /> :
                <span>{(stats?.activeCases ?? 0).toLocaleString()} klientë aktiv</span>}
            </div>
          </div>

          {/* Collections this month */}
          <a href="/payments" className="bg-white rounded-xl border border-gray-200 p-4 flex flex-col gap-2 hover:border-gray-300 transition-colors"
            style={{ boxShadow: "0 1px 4px rgba(0,0,0,0.06)" }}>
            <div className="flex items-center justify-between">
              <span className="text-[10.5px] font-semibold text-gray-400 uppercase tracking-wide">Arkëtuar Këtë Muaj</span>
              <div className="w-7 h-7 rounded-lg bg-emerald-50 flex items-center justify-center">
                <Banknote size={13} className="text-emerald-500" />
              </div>
            </div>
            <div className="text-[22px] font-bold text-emerald-700 leading-none tabular">
              {loading ? <div className="h-6 w-20 bg-gray-100 animate-pulse rounded" /> :
                <AnimatedValue value={stats?.collectionsThisMonth ?? 0} format={fmtShort} />}
            </div>
            <div className="flex items-center gap-1 text-[11px]">
              {loading ? <div className="h-3 w-28 bg-gray-100 animate-pulse rounded" /> : (
                trend !== 0 ? (
                  <>
                    {trend > 0
                      ? <TrendingUp size={11} className="text-emerald-500" />
                      : <TrendingDown size={11} className="text-red-400" />}
                    <span className={trend > 0 ? "text-emerald-600 font-medium" : "text-red-500 font-medium"}>
                      {trend > 0 ? "+" : ""}{trend.toFixed(1)}%
                    </span>
                    <span className="text-gray-400">nga muaji i kaluar</span>
                  </>
                ) : <span className="text-gray-400">Muaji i parë i të dhënave</span>
              )}
            </div>
          </a>

          {/* Collection rate */}
          <div className="bg-white rounded-xl border border-gray-200 p-4 flex flex-col gap-2"
            style={{ boxShadow: "0 1px 4px rgba(0,0,0,0.06)" }}>
            <div className="flex items-center justify-between">
              <span className="text-[10.5px] font-semibold text-gray-400 uppercase tracking-wide">Shkalla e Arkëtimit</span>
              <div className="w-7 h-7 rounded-lg bg-blue-50 flex items-center justify-center">
                <BarChart3 size={13} className="text-blue-500" />
              </div>
            </div>
            <div className="text-[22px] font-bold text-gray-900 leading-none tabular">
              {loading ? <div className="h-6 w-16 bg-gray-100 animate-pulse rounded" /> :
                <>{collectionRate.toFixed(2)}%</>}
            </div>
            <div className="mt-1">
              <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                <div className="h-full bg-blue-500 rounded-full transition-all duration-1000"
                  style={{ width: `${loading ? 0 : Math.min(collectionRate * 10, 100)}%` }} />
              </div>
            </div>
          </div>

          {/* Urgent items */}
          <a href="/agreements" className={`bg-white rounded-xl border p-4 flex flex-col gap-2 hover:border-gray-300 transition-colors ${(stats?.overdueInstallments ?? 0) > 0 ? "border-red-200" : "border-gray-200"}`}
            style={{ boxShadow: "0 1px 4px rgba(0,0,0,0.06)" }}>
            <div className="flex items-center justify-between">
              <span className="text-[10.5px] font-semibold text-gray-400 uppercase tracking-wide">Këste me Vonesë</span>
              <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${(stats?.overdueInstallments ?? 0) > 0 ? "bg-red-50" : "bg-gray-100"}`}>
                <AlertTriangle size={13} className={(stats?.overdueInstallments ?? 0) > 0 ? "text-red-500" : "text-gray-400"} />
              </div>
            </div>
            <div className={`text-[22px] font-bold leading-none tabular ${(stats?.overdueInstallments ?? 0) > 0 ? "text-red-600" : "text-gray-900"}`}>
              {loading ? <div className="h-6 w-12 bg-gray-100 animate-pulse rounded" /> :
                <AnimatedValue value={stats?.overdueInstallments ?? 0} />}
            </div>
            <div className="text-[11px] text-gray-400">
              {loading ? <div className="h-3 w-24 bg-gray-100 animate-pulse rounded" /> : (
                <span>{(stats?.promisesToday ?? 0).toLocaleString()} premtime sot</span>
              )}
            </div>
          </a>
        </div>

        {/* ── Charts row ── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">

          {/* Monthly collections bar chart */}
          <div className="lg:col-span-2 bg-white rounded-xl border border-gray-200 p-5"
            style={{ boxShadow: "0 1px 4px rgba(0,0,0,0.06)" }}>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-[13px] font-semibold text-gray-900">Arkëtimet Mujore</h3>
                <p className="text-[11.5px] text-gray-400 mt-0.5">6 muajt e fundit</p>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-emerald-600 font-medium bg-emerald-50 px-2.5 py-1 rounded-full">
                <TrendingUp size={11} />
                {fmtShort(thisMonth)} {MONTHS[mo]}
              </div>
            </div>
            {loading ? (
              <div className="h-48 bg-gray-50 animate-pulse rounded-lg" />
            ) : (
              <ResponsiveContainer width="100%" height={192}>
                <BarChart data={chartData} barSize={28} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#9ca3af" }} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={(v) => fmtShort(v)} tick={{ fontSize: 11, fill: "#9ca3af" }} axisLine={false} tickLine={false} width={48} />
                  <Tooltip content={<ChartTooltipBar />} cursor={{ fill: "#f9fafb" }} />
                  <Bar dataKey="total" radius={[4, 4, 0, 0]}>
                    {chartData.map((entry, index) => (
                      <Cell key={index}
                        fill={index === chartData.length - 1 ? "#10b981" : "#d1fae5"}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>

          {/* Phase distribution donut */}
          <div className="bg-white rounded-xl border border-gray-200 p-5"
            style={{ boxShadow: "0 1px 4px rgba(0,0,0,0.06)" }}>
            <div className="mb-4">
              <h3 className="text-[13px] font-semibold text-gray-900">Sipas Fazës</h3>
              <p className="text-[11.5px] text-gray-400 mt-0.5">{totalCases.toLocaleString()} klientë aktiv</p>
            </div>
            {loading ? (
              <div className="h-36 bg-gray-50 animate-pulse rounded-lg mb-3" />
            ) : phaseData.length === 0 ? (
              <div className="h-36 flex items-center justify-center text-[12px] text-gray-400">Nuk ka të dhëna</div>
            ) : (
              <ResponsiveContainer width="100%" height={144}>
                <PieChart>
                  <Pie
                    data={phaseData} dataKey="value" nameKey="name"
                    cx="50%" cy="50%" innerRadius={42} outerRadius={64}
                    paddingAngle={2} strokeWidth={0}
                  >
                    {phaseData.map((entry, i) => (
                      <Cell key={i} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v: any) => [`${v} klientë`]} contentStyle={{ fontSize: 11, borderRadius: 8, border: "1px solid #e5e7eb" }} />
                </PieChart>
              </ResponsiveContainer>
            )}
            {!loading && (
              <div className="space-y-1.5 mt-2">
                {phaseData.slice(0, 5).map((d) => (
                  <div key={d.name} className="flex items-center gap-2">
                    <div className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: d.color }} />
                    <span className="text-[11px] text-gray-600 flex-1 truncate">{d.shortName}</span>
                    <span className="text-[11px] font-semibold text-gray-700 tabular">{d.value}</span>
                    <span className="text-[10px] text-gray-400 w-9 text-right tabular">
                      {totalCases > 0 ? `${((d.value / totalCases) * 100).toFixed(0)}%` : ""}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* ── Officer performance ── */}
        {(isAdmin || !officeId) && (
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden"
            style={{ boxShadow: "0 1px 4px rgba(0,0,0,0.06)" }}>
            <div className="px-5 pt-4 pb-3 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h3 className="text-[13px] font-semibold text-gray-900">Performanca e Oficerëve</h3>
                <p className="text-[11.5px] text-gray-400 mt-0.5">{MONTHS[mo]} {yr} — arkëtimet dhe aktiviteti</p>
              </div>
              <button onClick={() => router.push("/performance")} className="text-[12px] text-brand-600 font-medium hover:underline flex items-center gap-1">
                Shiko të gjitha <ArrowUpRight size={12} />
              </button>
            </div>
            {perfLoading ? <RowSkeleton n={5} /> : officerPerf.length === 0 ? (
              <EmptyRow message="Nuk ka të dhëna për këtë muaj" />
            ) : (
              <div className="divide-y divide-gray-50">
                {officerPerf.map((o: any, idx: number) => {
                  const collected = (o.primary?.collectedAmount ?? 0) + (o.secondary?.collectedAmount ?? 0);
                  const calls = (o.primary?.calls ?? 0) + (o.secondary?.calls ?? 0);
                  const cases = (o.primary?.activeCases ?? 0) + (o.secondary?.activeCases ?? 0);
                  const maxCollected = officerPerf.reduce((m: number, x: any) =>
                    Math.max(m, (x.primary?.collectedAmount ?? 0) + (x.secondary?.collectedAmount ?? 0)), 1);
                  const pct = maxCollected > 0 ? (collected / maxCollected) * 100 : 0;
                  return (
                    <div key={o.officer?.id ?? idx} className="flex items-center gap-4 px-5 py-3">
                      <div className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-[10px] font-bold ${
                        idx === 0 ? "bg-amber-100 text-amber-700" :
                        idx === 1 ? "bg-gray-200 text-gray-600" :
                        idx === 2 ? "bg-orange-100 text-orange-600" :
                        "bg-gray-100 text-gray-500"
                      }`}>{idx + 1}</div>
                      <div className="w-7 h-7 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
                        <span className="text-gray-500 text-[9px] font-bold">
                          {(o.officer?.fullName ?? "?").split(" ").map((n: string) => n[0]).join("").slice(0, 2).toUpperCase()}
                        </span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-[13px] font-medium text-gray-900 truncate">{o.officer?.fullName ?? "—"}</div>
                        <div className="flex items-center gap-2 mt-1">
                          <div className="flex-1 h-1 bg-gray-100 rounded-full overflow-hidden">
                            <div className="h-full bg-emerald-400 rounded-full transition-all duration-700"
                              style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-[13px] font-bold text-emerald-700 tabular">{fmtShort(collected)}</div>
                        <div className="text-[10.5px] text-gray-400">{cases} klientë · {calls} kontakte</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ── Admin: office breakdown ── */}
        {isAdmin && (stats?.officeStats?.length ?? 0) > 0 && (() => {
          const offices: any[] = stats?.officeStats ?? [];
          const maxCases = Math.max(...offices.map((o: any) => o.activeCases), 1);
          return (
            <div className="bg-white rounded-xl border border-gray-200 px-5 py-4"
              style={{ boxShadow: "0 1px 4px rgba(0,0,0,0.06)" }}>
              <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wide mb-4">Klientë Sipas Zyrës</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-3">
                {offices.map((o: any) => (
                  <div key={o.id} className="flex items-center gap-3">
                    <span className="text-[12px] text-gray-600 w-28 shrink-0 truncate">{o.name}</span>
                    <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                      <div className="h-full bg-brand-400 rounded-full transition-all duration-700"
                        style={{ width: `${(o.activeCases / maxCases) * 100}%` }} />
                    </div>
                    <span className={`text-[12px] font-semibold tabular w-7 text-right shrink-0 ${o.activeCases > 0 ? "text-gray-800" : "text-gray-300"}`}>
                      {o.activeCases}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          );
        })()}

        {/* ── Team activity + overdue promises ── */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-5">

          <Section
            title={isAdmin ? "Aktivitete të Fundit" : "Aktivitete të Ekipit"}
            sub={isAdmin ? "Aktivitetet e fundit të regjistruara" : "Aktivitetet e fundit të ekipit tuaj"}
            action="Shiko të gjitha"
            onAction={() => router.push("/activities")}
          >
            {actsLoading ? <RowSkeleton n={5} /> : activities.length === 0 ? (
              <EmptyRow message="Nuk ka aktivitete të regjistruara" />
            ) : (
              <div className="divide-y divide-gray-50">
                {activities.map((a: any) => {
                  const name = a.case?.loan?.borrower?.fullName ?? "—";
                  const type = ACT_LABEL[a.activityType] ?? formatEnum(a.activityType);
                  return (
                    <div key={a.id} onClick={() => router.push(`/cases/${a.caseId ?? a.case?.id}`)}
                      className="flex items-center gap-3 px-5 py-3 hover:bg-gray-50 cursor-pointer transition-colors">
                      <div className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
                        <span className="text-gray-500 text-[9px] font-bold">
                          {name.split(" ").map((n: string) => n[0]).join("").slice(0, 2).toUpperCase()}
                        </span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-[13px] font-medium text-gray-900 truncate">{name}</div>
                        <div className="text-[11px] text-gray-400">
                          {type}{a.officer?.fullName ? ` · ${a.officer.fullName}` : ""}
                        </div>
                      </div>
                      <span className="text-[11px] text-gray-400 tabular shrink-0">
                        {timeAgo(a.occurredAt)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </Section>

          <Section
            title="Premtime me Vonesë"
            sub="Klientë me premtim të kaluar — kërkojnë vëmendje"
            action="Shiko të gjitha"
            onAction={() => router.push("/cases?view=vonesa")}
          >
            {overdueLoading ? <RowSkeleton n={5} /> : overdueCases.length === 0 ? (
              <EmptyRow message="Nuk ka premtime me vonesë" />
            ) : overdueCases.map((c: any) => {
              const p = c.latestPromise;
              const due = p?.promiseDate
                ? new Date(p.promiseDate).toLocaleDateString("sq-AL", { day: "2-digit", month: "short" })
                : null;
              return (
                <CaseRow key={c.id} c={c}
                  note={due ? `Premtim ${due}${p?.promisedAmount ? ` · ${fmtShort(p.promisedAmount)}` : ""}` : undefined}
                  onClick={() => router.push(`/cases/${c.id}`)} />
              );
            })}
          </Section>
        </div>

        {/* ── Recent payments ── */}
        <Section title="Pagesat e Fundit" sub="8 transaksionet e fundit" action="Shiko të gjitha" onAction={() => router.push("/payments")}>
          {loading ? <RowSkeleton n={5} /> : recentPayments.length === 0 ? (
            <EmptyRow message="Nuk ka pagesa të regjistruara akoma" />
          ) : (
            <Table>
              <Thead><tr><Th>Debitor</Th><Th>Shuma</Th><Th>Data</Th><Th>Oficer</Th></tr></Thead>
              <Tbody>
                {recentPayments.map((p: any) => (
                  <Tr key={p.id} onClick={() => router.push(`/cases/${p.case?.id}`)}>
                    <Td><span className="font-medium text-gray-900">{p.case?.loan?.borrower?.fullName ?? "—"}</span></Td>
                    <Td><span className="font-semibold text-gray-900 tabular">{formatCurrency(Number(p.amount))}</span></Td>
                    <Td><span className="tabular text-gray-500">{new Date(p.paymentDate).toLocaleDateString("sq-AL", { day: "2-digit", month: "short" })}</span></Td>
                    <Td><span className="text-gray-500">{p.officer?.fullName ?? "—"}</span></Td>
                  </Tr>
                ))}
              </Tbody>
            </Table>
          )}
        </Section>

        {/* Reports */}
        {(() => {
          const now2 = new Date();
          const mo2 = now2.getMonth(); const yr2 = now2.getFullYear();
          const monthFrom2 = `${yr2}-${String(mo2 + 1).padStart(2, "0")}-01`;
          const monthTo2   = new Date(yr2, mo2 + 1, 0).toISOString().slice(0, 10);
          const today2     = now2.toISOString().slice(0, 10);
          const officeParam = officeId ? { officeId } : {};
          const actLabel: Record<string, string> = {
            CALL: "Telefonatë", CALL_BORROWER: "Telefonatë", CALL_GUARANTOR: "Telefonatë",
            VISIT: "Vizitë", FIELD_VISIT: "Vizitë", VISIT_BORROWER: "Vizitë",
            MEETING_BORROWER: "Takim", PROMISE_TO_PAY: "Premtim", PAYMENT_RECEIVED: "Pagesë",
            SMS: "SMS", WARNING_LETTER: "Letër", LEGAL_ACTION: "Juridike",
          };
          return (
            <ReportsSection reports={[
              {
                id: "clients-all",
                icon: FolderOpen,
                title: isAdmin ? "Të gjithë Klientët Aktive" : "Klientët e Zyrës",
                desc: isAdmin
                  ? "Portofoli i plotë — borxhi, faza, oficeri dhe kontaktet"
                  : "Klientët aktive të zyrës suaj me borxhin, fazën dhe oficerin",
                run: async () => {
                  const all: any[] = [];
                  let p = 1;
                  while (true) {
                    const r = await casesApi.list({ ...officeParam, page: p, limit: 500 });
                    all.push(...r.data);
                    if (p >= r.meta.pages) break; p++;
                  }
                  downloadExcel(all.map((c: any) => {
                    const b = c.loan?.borrower;
                    const parties = c.loan?.relatedParties ?? [];
                    const guarantors = parties.filter((x: any) => x.role === "GUARANTOR");
                    const coborrower = parties.find((x: any) => x.role === "CO_BORROWER");
                    return {
                      "Ref. Klientit":      c.caseReference ?? "",
                      "Emri i Plotë":       b?.fullName ?? "",
                      "Nr. Personal":       (b?.personalId?.startsWith("NOID-") ? "" : b?.personalId) ?? "",
                      "Telefon":            b?.phones?.[0]?.phoneNumber ?? "",
                      "Adresa":             b?.address ?? "",
                      "Qyteti":             b?.city ?? "",
                      "Banka":              c.loan?.institution?.name ?? "",
                      "Nr. Kredie":         c.loan?.loanNumber ?? "",
                      "Borxhi Aktual (€)":  Number(c.loan?.currentOutstandingBalance ?? 0),
                      "Faza":               FAZA_LABEL_FULL[c.collectionStatus] ?? c.collectionStatus ?? "",
                      "Statusi":            STATUS_LABEL[c.status] ?? c.status ?? "",
                      "Zyrtari Kryesor":    c.assignedOfficer?.fullName ?? "",
                      "Zyrtari Dytësor":    c.secondaryOfficer?.fullName ?? "",
                      "Garant 1":           guarantors[0]?.person?.fullName ?? "",
                      "Garant 2":           guarantors[1]?.person?.fullName ?? "",
                      "Bashkëkreditues":    coborrower?.person?.fullName ?? "",
                      "Data Premtimit":     c.latestPromise?.promiseDate ? new Date(c.latestPromise.promiseDate).toLocaleDateString("sq-AL") : "",
                      "Data Veprimit":      c.nextActionDate ? new Date(c.nextActionDate).toLocaleDateString("sq-AL") : "",
                    };
                  }), `DLR-Lista-Klienteve-${today2}`);
                },
              },
              {
                id: "payments-month",
                icon: Banknote,
                title: `Pagesat — ${MONTHS[mo2]} ${yr2}`,
                desc: "Të gjitha pagesat e regjistruara këtë muaj",
                run: async () => {
                  const all: any[] = [];
                  let p = 1;
                  while (true) {
                    const r = await paymentsApi.listAll({ ...officeParam, dateFrom: monthFrom2, dateTo: monthTo2, page: p, limit: 500 });
                    all.push(...r.data);
                    if (p >= r.meta.pages) break; p++;
                  }
                  downloadExcel(all.map((pay: any) => ({
                    "Referenca":       pay.paymentReference ?? "",
                    "Data":            pay.paymentDate ? new Date(pay.paymentDate).toLocaleDateString("sq-AL") : "",
                    "Debitori":        pay.case?.loan?.borrower?.fullName ?? "",
                    "Ref. Klientit":   pay.case?.caseReference ?? "",
                    "Nr. Kredie":      pay.case?.loan?.loanNumber ?? "",
                    "Institucioni":    pay.case?.loan?.institution?.shortName ?? "",
                    "Shuma (€)":       pay.amount ? Number(pay.amount) : "",
                    "Oficeri":         pay.officer?.fullName ?? "",
                    "Shënime":         pay.notes ?? "",
                  })), `DLR-Pagesat-${MONTHS[mo2]}-${yr2}`);
                },
              },
              {
                id: "overdue-clients",
                icon: AlertTriangle,
                title: "Klientët me Vonesë",
                desc: "Klientët me premtim të kaluar pa pagesë — kërkojnë vëmendje urgjente",
                run: async () => {
                  const all: any[] = [];
                  let p = 1;
                  while (true) {
                    const r = await casesApi.list({ ...officeParam, view: "vonesa", page: p, limit: 500 });
                    all.push(...r.data);
                    if (p >= r.meta.pages) break; p++;
                  }
                  downloadExcel(all.map((c: any) => ({
                    "Ref. Klientit":       c.caseReference ?? "",
                    "Emri i Plotë":        c.loan?.borrower?.fullName ?? "",
                    "Telefon":             c.loan?.borrower?.phones?.[0]?.phoneNumber ?? "",
                    "Borxhi Aktual (€)":   Number(c.loan?.currentOutstandingBalance ?? 0),
                    "Faza":                FAZA_LABEL_FULL[c.collectionStatus] ?? c.collectionStatus ?? "",
                    "Data Premtimit":      c.latestPromise?.promiseDate ? new Date(c.latestPromise.promiseDate).toLocaleDateString("sq-AL") : "",
                    "Shuma Premtimit (€)": c.latestPromise?.promisedAmount ? Number(c.latestPromise.promisedAmount) : "",
                    "Ditë Vonesë":         c.latestPromise?.promiseDate ? (() => { const t = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Belgrade' }).format(new Date()); const p = new Date(c.latestPromise.promiseDate).toISOString().slice(0,10); return p >= t ? 0 : Math.round((new Date(t).getTime() - new Date(p).getTime()) / 86400000); })() : "",
                    "Zyrtari Kryesor":     c.assignedOfficer?.fullName ?? "",
                  })), `DLR-Klientet-me-Vonese-${today2}`);
                },
              },
              {
                id: "activities-month",
                icon: Clock,
                title: `Aktivitetet — ${MONTHS[mo2]} ${yr2}`,
                desc: isAdmin ? "Të gjitha aktivitetet e regjistruara këtë muaj" : "Aktivitetet e ekipit tuaj këtë muaj",
                run: async () => {
                  const all: any[] = [];
                  let p = 1;
                  while (true) {
                    const r = await activitiesApi.listAll({ ...officeParam, from: monthFrom2, to: monthTo2, page: p, limit: 500 });
                    all.push(...r.data);
                    if (p >= r.meta.pages) break; p++;
                  }
                  downloadExcel(all.map((a: any) => ({
                    "Data":          a.occurredAt ? new Date(a.occurredAt).toLocaleDateString("sq-AL") : "",
                    "Ora":           a.occurredAt ? new Date(a.occurredAt).toLocaleTimeString("sq-AL", { hour: "2-digit", minute: "2-digit" }) : "",
                    "Lloji":         actLabel[a.activityType] ?? formatEnum(a.activityType ?? ""),
                    "Debitori":      a.case?.loan?.borrower?.fullName ?? "",
                    "Ref. Klientit": a.case?.caseReference ?? "",
                    "Oficeri":       a.officer?.fullName ?? "",
                    "Zyra":          a.officer?.office?.name ?? "",
                    "Shënime":       a.notes ?? "",
                  })), `DLR-Aktivitetet-${MONTHS[mo2]}-${yr2}`);
                },
              },
            ]} />
          );
        })()}

      </div>
    </div>
  );
}

// ── VIEWER dashboard ──────────────────────────────────────────────────────────

function ViewerDashboard() {
  const router = useRouter();
  const now = new Date();
  const yr = now.getFullYear(); const mo = now.getMonth();

  const { data: stats, error, isLoading: loading, mutate } = useSWR(
    "viewer-dashboard",
    () => casesApi.dashboardStats(),
    { revalidateOnFocus: true },
  );

  if (error) return (
    <div className="flex flex-col">
      <Topbar title="Ballina" subtitle="Pasqyrë e portofolit" />
      <div className="m-4 p-3 bg-red-50 border border-red-200 rounded-lg text-[13px] text-red-700">
        Gabim: {error?.message ?? String(error)}.{" "}
        <button onClick={() => mutate()} className="underline ml-1">Riprovo</button>
      </div>
    </div>
  );

  return (
    <div className="flex flex-col">
      <Topbar title="Ballina" subtitle={`Pasqyrë e portofolit · ${MONTHS[mo]} ${yr}`} />
      <div className="p-4 md:p-6 space-y-5">

        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
          <KpiCard label="Borxhi Aktual"      value={loading ? "—" : fmtShort(stats?.totalOutstanding ?? 0)}      icon={AlertCircle}  loading={loading} />
          <KpiCard label="Arkëtuar Këtë Muaj" value={loading ? "—" : fmtShort(stats?.collectionsThisMonth ?? 0)} icon={Banknote}      loading={loading} />
          <KpiCard label="Klient Aktive"       value={loading ? "—" : (stats?.activeCases ?? 0).toLocaleString()} icon={FolderOpen}   href="/cases"      loading={loading} />
          <KpiCard label="Klient Juridike"     value={loading ? "—" : (stats?.legalCases ?? 0).toLocaleString()}  icon={Scale}        href="/legal"      loading={loading} />
        </div>

        {(stats?.officeStats?.length ?? 0) > 0 && (() => {
          const offices: any[] = stats?.officeStats ?? [];
          const maxCases = Math.max(...offices.map((o: any) => o.activeCases), 1);
          return (
            <div className="bg-white rounded-xl border border-gray-200 px-5 py-4"
              style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
              <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wide mb-4">Sipas Zyrës</p>
              {loading ? (
                <div className="space-y-3">
                  {[80, 55, 70, 40].map((w, i) => (
                    <div key={i} className="flex items-center gap-3">
                      <div className="h-2.5 bg-gray-100 animate-pulse rounded w-24 shrink-0" />
                      <div className="flex-1 h-1.5 bg-gray-100 animate-pulse rounded-full" />
                      <div className="h-2.5 w-6 bg-gray-100 animate-pulse rounded shrink-0" />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-3">
                  {offices.map((o: any) => (
                    <div key={o.id} className="flex items-center gap-3">
                      <span className="text-[12px] text-gray-600 w-28 shrink-0 truncate">{o.name}</span>
                      <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                        <div className="h-full bg-brand-400 rounded-full transition-all"
                          style={{ width: `${(o.activeCases / maxCases) * 100}%` }} />
                      </div>
                      <span className={`text-[12px] font-semibold tabular w-7 text-right shrink-0 ${o.activeCases > 0 ? "text-gray-800" : "text-gray-300"}`}>
                        {o.activeCases}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })()}
      </div>
    </div>
  );
}

// ── Root ──────────────────────────────────────────────────────────────────────

export default function DashboardPage() {
  const { user, loading } = useAuth();

  if (loading) return (
    <div className="flex flex-col">
      <Topbar title="Ballina" subtitle="Duke ngarkuar…" />
      <div className="p-4 md:p-6">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="bg-white rounded-xl border border-gray-200 px-4 py-3.5 flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-gray-100 animate-pulse shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-2 bg-gray-100 animate-pulse rounded w-20" />
                <div className="h-5 bg-gray-100 animate-pulse rounded w-14" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  const role = user?.role ?? "VIEWER";
  if (role === "OFFICER") return <OfficerDashboard user={user} />;
  if (role === "ADMIN")   return <ManagerDashboard user={user} isAdmin />;
  if (role === "MANAGER") return <ManagerDashboard user={user} isAdmin={false} />;
  return <ViewerDashboard />;
}
