"use client";

// Phone version of the home page. The data comes from page.tsx; only the layout is different.
import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Banknote, ChevronRight, Download, FolderOpen, Loader2 } from "lucide-react";
import Topbar from "@/components/layout/Topbar";
import { fmtDate } from "@/lib/date";
import { formatCurrency } from "@/lib/utils";
import {
  MAvatar, MCall, MCard, MEmpty, MError, MList, MRow, MScreen, MSectionTitle, MSkeleton, MStat, MStats, MTabs,
} from "@/components/mobile/ui";

export type MobileReport = { id: string; icon: React.ElementType; title: string; desc: string; run: () => Promise<void> };

function shortPromise(c: any, money: (v: number) => string) {
  const p = c.latestPromise;
  if (!p?.promiseDate) return c.caseReference;
  return `Premtim ${fmtDate(new Date(p.promiseDate), "dayMonth")}${p.promisedAmount ? ` · ${money(Number(p.promisedAmount))}` : ""}`;
}

function ClientRows({ rows, loading, empty, note }: { rows: any[]; loading: boolean; empty: string; note: (c: any) => string }) {
  const router = useRouter();
  if (loading) return <MSkeleton rows={3} />;
  if (!rows.length) return <MCard><p className="px-4 py-8 text-center text-[14px] text-gray-500">{empty}</p></MCard>;
  return (
    <MList>
      {rows.map((c) => {
        const b = c.loan?.borrower;
        return (
          <MRow key={c.id} onClick={() => router.push(`/cases/${c.id}`)}
            leading={<MAvatar name={b?.fullName} />}
            title={b?.fullName ?? "—"} subtitle={note(c)}
            trailing={<MCall phone={b?.phones?.[0]?.phoneNumber} name={b?.fullName} />}
            chevron={!b?.phones?.[0]?.phoneNumber} />
        );
      })}
    </MList>
  );
}

function Reports({ reports }: { reports: MobileReport[] }) {
  const [busy, setBusy] = useState<string | null>(null);
  async function run(r: MobileReport) {
    if (busy) return;
    setBusy(r.id);
    try { await r.run(); } finally { setBusy(null); }
  }
  return (
    <>
      <MSectionTitle title="Raporte" hint="Shkarkoni të dhëna si Excel" />
      <MList>
        {reports.map((r) => (
          <button key={r.id} type="button" onClick={() => run(r)} disabled={!!busy}
            className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-gray-50 disabled:opacity-60">
            <MAvatar icon={r.icon} />
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold leading-snug text-gray-900">{r.title}</span>
              <span className="block text-[12.5px] leading-snug text-gray-500">{r.desc}</span>
            </span>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-600">
              {busy === r.id ? <Loader2 size={17} className="animate-spin" /> : <Download size={17} />}
            </span>
          </button>
        ))}
      </MList>
    </>
  );
}

function Offices({ offices }: { offices: any[] }) {
  if (!offices.length) return null;
  const max = Math.max(...offices.map((o) => o.activeCases), 1);
  return (
    <>
      <MSectionTitle title="Klientë sipas zyrës" />
      <MCard className="space-y-3 px-4 py-4">
        {offices.map((o) => (
          <div key={o.id} className="flex items-center gap-3">
            <span className="w-24 shrink-0 truncate text-[13.5px] text-gray-700">{o.name}</span>
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-gray-100">
              <div className="h-full rounded-full bg-brand-400" style={{ width: `${(o.activeCases / max) * 100}%` }} />
            </div>
            <span className={`w-9 shrink-0 text-right text-[13.5px] font-semibold tabular ${o.activeCases > 0 ? "text-gray-900" : "text-gray-300"}`}>{o.activeCases}</span>
          </div>
        ))}
      </MCard>
    </>
  );
}

const seeAll = (label: string, onClick: () => void) => (
  <button type="button" onClick={onClick}
    className="flex h-11 w-full items-center justify-center gap-1 text-[14px] font-semibold text-brand-600 active:opacity-60">
    {label} <ChevronRight size={15} />
  </button>
);

// ── Officer ─────────────────────────────────────────────────
export function MobileOfficerHome({ subtitle, loading, active, calls, collected, followUps, today, overdue, broken, soon, money, reports }: {
  subtitle: string; loading: boolean; active: number; calls: number; collected: string; followUps: number;
  today: { rows: any[]; loading: boolean }; overdue: { rows: any[]; loading: boolean };
  broken: { rows: any[]; loading: boolean }; soon: { rows: any[]; loading: boolean };
  money: (v: number) => string; reports: MobileReport[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"overdue" | "broken" | "soon">("overdue");
  const lists = {
    overdue: { ...overdue, empty: "Nuk ka premtime me vonesë", href: "/cases?view=vonesa" },
    broken:  { ...broken,  empty: "Nuk ka premtime të thyera", href: "/cases?view=premtime_thyera" },
    soon:    { ...soon,    empty: "Nuk ka premtime afër skadencës", href: "/cases?view=all_promises" },
  };
  const list = lists[tab];
  return (
    <div className="flex flex-col">
      <Topbar title="Ballina Ime" subtitle={subtitle} />
      <MScreen>
        <MStats>
          <MStat label="Ndjekje Sot" value={loading ? "—" : followUps.toLocaleString()} tone="brand" onClick={() => router.push("/cases")} />
          <MStat label="Arkëtuar këtë muaj" value={loading ? "—" : collected} tone="green" />
          <MStat label="Klient Aktive" value={loading ? "—" : active.toLocaleString()} onClick={() => router.push("/cases?status=ACTIVE&period=all")} />
          <MStat label="Telefonata këtë muaj" value={loading ? "—" : calls.toLocaleString()} />
        </MStats>

        <MSectionTitle title="Ndjekje Sot" hint="Klientët me datë veprimi sot" />
        <ClientRows rows={today.rows} loading={today.loading} empty="Nuk ka ndjekje të planifikuara për sot" note={(c) => c.caseReference} />
        {today.rows.length > 0 && seeAll("Shiko të gjitha", () => router.push("/cases"))}

        <MSectionTitle title="Premtimet" />
        <MTabs value={tab} onChange={setTab} options={[
          { value: "overdue", label: "Me vonesë", count: overdue.rows.length },
          { value: "broken", label: "Të thyera", count: broken.rows.length },
          { value: "soon", label: "Brenda 7 ditëve", count: soon.rows.length },
        ]} />
        <ClientRows rows={list.rows} loading={list.loading} empty={list.empty} note={(c) => shortPromise(c, money)} />
        {list.rows.length > 0 && seeAll("Shiko të gjitha", () => router.push(list.href))}

        <Reports reports={reports} />
      </MScreen>
    </div>
  );
}

// ── Manager and administrator ───────────────────────────────
export function MobileManagerHome({ isAdmin, subtitle, loading, stats, offices, activities, overdue, payments, money, ago, activityLabel, reports }: {
  isAdmin: boolean; subtitle: string; loading: boolean; stats: any; offices: any[];
  activities: { rows: any[]; loading: boolean }; overdue: { rows: any[]; loading: boolean }; payments: any[];
  money: (v: number) => string; ago: (d: string) => string; activityLabel: (type: string) => string; reports: MobileReport[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"overdue" | "activity" | "payments">("overdue");
  const late = stats?.overdueInstallments ?? 0;
  return (
    <div className="flex flex-col">
      <Topbar title="Ballina" subtitle={subtitle} />
      <MScreen>
        <MStats>
          <MStat label="Arkëtuar këtë muaj" value={loading ? "—" : money(stats?.collectionsThisMonth ?? 0)} tone="green" onClick={() => router.push("/payments")} />
          <MStat label="Portofoli total" value={loading ? "—" : money(stats?.totalOutstanding ?? 0)} />
          <MStat label="Klientë aktive" value={loading ? "—" : (stats?.activeCases ?? 0).toLocaleString()} onClick={() => router.push("/cases?status=ACTIVE&period=all")} />
          <MStat label="Këste me vonesë" value={loading ? "—" : late.toLocaleString()} tone={late > 0 ? "red" : undefined} onClick={() => router.push("/agreements")} />
        </MStats>

        <MTabs className="mt-1" value={tab} onChange={setTab} options={[
          { value: "overdue", label: "Me vonesë" },
          { value: "activity", label: "Aktivitetet" },
          { value: "payments", label: "Pagesat" },
        ]} />

        {tab === "overdue" && <>
          <ClientRows rows={overdue.rows} loading={overdue.loading} empty="Nuk ka premtime me vonesë" note={(c) => shortPromise(c, money)} />
          {seeAll("Shiko të gjitha", () => router.push("/cases?view=vonesa"))}
        </>}

        {tab === "activity" && <>
          {activities.loading ? <MSkeleton /> : activities.rows.length === 0
            ? <MCard><MEmpty icon={FolderOpen} title="Nuk ka aktivitete të regjistruara" /></MCard>
            : (
              <MList>
                {activities.rows.map((a) => {
                  const name = a.case?.loan?.borrower?.fullName ?? "—";
                  return (
                    <MRow key={a.id} onClick={() => router.push(`/cases/${a.caseId ?? a.case?.id}`)}
                      leading={<MAvatar name={name} />} title={name}
                      subtitle={`${activityLabel(a.activityType)}${a.officer?.fullName ? ` · ${a.officer.fullName}` : ""}`}
                      trailingSub={ago(a.occurredAt)} />
                  );
                })}
              </MList>
            )}
          {seeAll("Shiko të gjitha", () => router.push("/activities"))}
        </>}

        {tab === "payments" && <>
          {loading ? <MSkeleton /> : payments.length === 0
            ? <MCard><MEmpty icon={Banknote} title="Nuk ka pagesa të regjistruara akoma" /></MCard>
            : (
              <MList>
                {payments.map((p) => (
                  <MRow key={p.id} onClick={() => router.push(`/cases/${p.case?.id}`)}
                    leading={<MAvatar icon={Banknote} tone="green" />}
                    title={p.case?.loan?.borrower?.fullName ?? "—"} subtitle={p.officer?.fullName ?? "—"}
                    trailing={formatCurrency(Number(p.amount))} trailingSub={fmtDate(new Date(p.paymentDate), "dayMonth")}
                    chevron={false} />
                ))}
              </MList>
            )}
          {seeAll("Shiko të gjitha", () => router.push("/payments"))}
        </>}

        {isAdmin && <Offices offices={offices} />}
        <Reports reports={reports} />
      </MScreen>
    </div>
  );
}

// ── Viewer ──────────────────────────────────────────────────
export function MobileViewerHome({ subtitle, loading, stats, money, error, retry }: {
  subtitle: string; loading: boolean; stats: any; money: (v: number) => string; error?: string; retry: () => void;
}) {
  const router = useRouter();
  return (
    <div className="flex flex-col">
      <Topbar title="Ballina" subtitle={subtitle} />
      <MScreen>
        {error ? <MError message={`Gabim: ${error}`} onRetry={retry} /> : <>
          <MStats>
            <MStat label="Arkëtuar këtë muaj" value={loading ? "—" : money(stats?.collectionsThisMonth ?? 0)} tone="green" />
            <MStat label="Borxhi aktual" value={loading ? "—" : money(stats?.totalOutstanding ?? 0)} />
            <MStat label="Klient aktive" value={loading ? "—" : (stats?.activeCases ?? 0).toLocaleString()} onClick={() => router.push("/cases?status=ACTIVE&period=all")} />
            <MStat label="Klient juridike" value={loading ? "—" : (stats?.legalCases ?? 0).toLocaleString()} onClick={() => router.push("/legal")} />
          </MStats>
          <Offices offices={stats?.officeStats ?? []} />
        </>}
      </MScreen>
    </div>
  );
}
