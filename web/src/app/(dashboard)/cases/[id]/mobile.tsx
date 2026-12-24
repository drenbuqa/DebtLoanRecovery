"use client";

// Phone version of the client page. All data, actions and pop-ups come from page.tsx.
import React, { useState } from "react";
import {
  ChevronDown, ClipboardList, Clock, CreditCard, Download, FileSpreadsheet, FileText, Loader2, MoreHorizontal,
  Pencil, Phone, Plus, Scale, Trash2, Upload, Users,
} from "lucide-react";
import Topbar from "@/components/layout/Topbar";
import { Sheet } from "@/components/mobile/Sheet";
import {
  MActionSheet, MAvatar, MBadge, MButton, MCall, MCard, MEmpty, MFields, MList, MScreen, MSectionTitle, MSkeleton,
  MTabs, StatusBadge, useShowMore, type MAction,
} from "@/components/mobile/ui";
import { fmtDate } from "@/lib/date";
import { formatCurrency, formatEnum } from "@/lib/utils";

const PARTY_ROLE: Record<string, string> = { GUARANTOR: "Garantor", CO_BORROWER: "Bashkëkreditues", BORROWER: "Huamarrës" };

export interface MobileCaseProps {
  caseData: any;
  labels: { activity: Record<string, string>; outcome: Record<string, string>; icon: Record<string, any> };
  tabs: string[]; tab: string; setTab: (t: string) => void;
  back: () => void;
  can: (p: any) => boolean;
  canVoidPayment: boolean;
  numbers: { outstanding: number; totalCollected: number; recoveryRate: string; daysSincePay: number | null; disbursed: number };
  parties: any[];
  history: { loading: boolean; activities: any[]; payments: any[]; exportExcel: () => void };
  docs: { loading: boolean; rows: any[]; download: (id: string, name: string) => void; remove: (id: string) => void };
  act: {
    logActivity: () => void; addPayment: () => void; agreement: () => void; editCase: () => void; status: () => void;
    archive: () => void; addLegal: () => void; upload: () => void;
    editActivity: (a: any) => void; deleteActivity: (a: any) => void; voidPayment: (p: any) => void;
    payInstallment: (id: string) => Promise<void>;
  };
  modals: React.ReactNode;
}

const date = (d: any, style: "short" | "long" = "short") => (d ? fmtDate(new Date(d), style) : "—");

function Activity({ a, labels, onMore }: { a: any; labels: MobileCaseProps["labels"]; onMore?: () => void }) {
  const Icon = labels.icon[a.activityType] ?? Clock;
  const isPromise = a.activityType === "PROMISE_TO_PAY" || a.outcome === "PROMISE_RECEIVED";
  const outcome = a.outcome ? (labels.outcome[a.outcome] ?? formatEnum(a.outcome)) : null;
  return (
    <div className="flex gap-3 px-4 py-3.5">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-500"><Icon size={16} /></span>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <span className="text-[14.5px] font-semibold leading-snug text-gray-900">{labels.activity[a.activityType] ?? a.activityType}</span>
          <span className="shrink-0 text-[12.5px] leading-snug text-gray-500">{a.occurredAt ? date(a.occurredAt) : ""}</span>
        </div>
        {a.officer?.fullName && <div className="text-[12.5px] text-gray-500">{a.officer.fullName}</div>}
        {outcome && <MBadge className="mt-1.5" tone={isPromise ? "amber" : "gray"}>{outcome}</MBadge>}
        {a.notes && <p className="mt-1.5 break-words text-[14px] leading-relaxed text-gray-700">{a.notes}</p>}
        <div className="mt-1 space-y-0.5 text-[13px] text-gray-500 empty:hidden">
          {isPromise && a.promiseAmount && <div>Shuma premtimit: <b className="font-semibold text-gray-800">{formatCurrency(Number(a.promiseAmount))}</b></div>}
          {isPromise && a.nextActionDate && <div>Data premtimit: <b className="font-semibold text-gray-800">{date(a.nextActionDate)}</b></div>}
          {!isPromise && a.nextActionDate && <div>Ndjekja e radhës: <b className="font-semibold text-gray-800">{date(a.nextActionDate)}</b></div>}
          {a.updatedPhone && <div>Tel. i siguruar: <b className="font-semibold text-gray-800">{a.updatedPhone}</b></div>}
          {a.updatedAddress && <div>Adresa e re: <b className="font-semibold text-gray-800">{a.updatedAddress}</b></div>}
        </div>
      </div>
      {onMore && (
        <button type="button" onClick={onMore} aria-label="Veprime për aktivitetin"
          className="-mr-2 -mt-1 flex h-9 w-8 shrink-0 items-center justify-center text-gray-400">
          <MoreHorizontal size={17} />
        </button>
      )}
    </div>
  );
}

function Payment({ p, onRemove }: { p: any; onRemove?: () => void }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <MAvatar icon={CreditCard} tone="green" />
      <div className="min-w-0 flex-1">
        <div className="text-[15.5px] font-bold tabular text-gray-900">{formatCurrency(Number(p.amount))}</div>
        <div className="text-[13px] text-gray-500">{date(p.paymentDate, "long")}</div>
        {(p.paymentReference || p.notes) && <div className="break-all text-[12px] text-gray-400">{[p.paymentReference, p.notes].filter(Boolean).join(" · ")}</div>}
      </div>
      {onRemove && (
        <button type="button" onClick={onRemove} aria-label="Fshi pagesën"
          className="-mr-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-gray-400 active:bg-red-50 active:text-red-600">
          <Trash2 size={17} />
        </button>
      )}
    </div>
  );
}

function Agreement({ a, onPay }: { a: any; onPay: (id: string) => Promise<void> }) {
  const installments: any[] = a.installments ?? [];
  const paid = installments.filter((i) => i.status === "PAID").length;
  const total = installments.length || a.installmentCount;
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  // Closed: only the next instalment to pay; the whole plan opens on demand
  const next = installments.find((i) => i.status !== "PAID" && i.status !== "WAIVED");
  const shown = open ? installments : next ? [next] : [];
  return (
    <MCard className="overflow-hidden">
      <div className="px-4 pt-3.5 pb-3">
        <div className="flex items-baseline justify-between gap-3">
          <span className="break-all font-mono text-[13px] text-gray-500">{a.agreementReference}</span>
          <span className="shrink-0 text-[17px] font-bold tabular text-gray-900">{formatCurrency(Number(a.totalAmount))}</span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-gray-100">
          <div className="h-full rounded-full bg-emerald-500" style={{ width: `${total ? (paid / total) * 100 : 0}%` }} />
        </div>
        <div className="mt-1.5 text-[12.5px] text-gray-500">{paid} nga {total} këste të paguara</div>
      </div>
      {shown.length > 0 && (
        <div className="divide-y divide-gray-100 border-t border-gray-100">
          {shown.map((i) => (
            <div key={i.id} className="flex items-center gap-3 px-4 py-2.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gray-100 text-[12px] font-semibold text-gray-600">{i.installmentNumber}</span>
              <div className="min-w-0 flex-1">
                <div className="text-[14.5px] font-semibold tabular text-gray-900">
                  {formatCurrency(Number(i.amount))}
                  {Number(i.paidAmount) > 0 && i.status !== "PAID" && <span className="font-normal text-gray-500"> · paguar {formatCurrency(Number(i.paidAmount))}</span>}
                </div>
                <div className={`text-[12.5px] ${i.status === "OVERDUE" ? "font-semibold text-red-600" : "text-gray-500"}`}>
                  {i.dueDate ? date(i.dueDate, "long") : "—"} · {formatEnum(i.status)}
                </div>
              </div>
              {i.status !== "PAID" && i.status !== "WAIVED" && (
                <button type="button" disabled={!!busy}
                  onClick={async () => { setBusy(i.id); await onPay(i.id); setBusy(null); }}
                  className="flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-emerald-50 px-3.5 text-[13px] font-semibold text-emerald-700 active:bg-emerald-100 disabled:opacity-50">
                  {busy === i.id && <Loader2 size={13} className="animate-spin" />} Paguaj Këst
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      {installments.length > shown.length && (
        <button type="button" onClick={() => setOpen(true)} className="flex h-11 w-full items-center justify-center gap-1 border-t border-gray-100 text-[13.5px] font-semibold text-brand-600">
          Shiko të gjitha këstet <ChevronDown size={15} />
        </button>
      )}
      {open && (
        <button type="button" onClick={() => setOpen(false)} className="h-11 w-full border-t border-gray-100 text-[13.5px] font-semibold text-gray-500">
          Mbyll këstet
        </button>
      )}
    </MCard>
  );
}

export function MobileCase(p: MobileCaseProps) {
  const { caseData, labels, can, act, numbers } = p;
  const [menu, setMenu] = useState(false);
  const [calling, setCalling] = useState(false);
  const [activityMenu, setActivityMenu] = useState<any>(null);

  const borrower = caseData.loan?.borrower;
  const name: string = borrower?.fullName ?? "—";
  const pid = borrower?.personalId;
  const activities: any[] = caseData.activities ?? [];
  const payments: any[] = caseData.payments ?? [];
  const agreements: any[] = caseData.agreements ?? [];
  const proceedings: any[] = caseData.legalProceedings ?? [];

  // Every number we know for this client, for the call button
  const phones = [
    ...(borrower?.phones ?? []).map((ph: any) => ({ phone: ph.phoneNumber, who: name, role: "Debitor" })),
    ...p.parties.slice(1).filter((x) => x.phone).map((x) => ({ phone: x.phone, who: x.name, role: PARTY_ROLE[x.role] ?? x.role })),
  ];

  const menuActions: MAction[] = [
    ...(can("case:assign") ? [{ label: "Ndrysho Detajet e Klientit", icon: Pencil, onClick: act.editCase }] : []),
    ...(can("case:edit") ? [{ label: "Ndrysho Statusin / Fazën", icon: ClipboardList, onClick: act.status }] : []),
    ...(can("agreement:create") ? [{ label: "Krijo Marrëveshje", icon: FileText, onClick: act.agreement }] : []),
    ...(can("case:delete") ? [{ label: "Fshi Klientin", icon: Trash2, onClick: act.archive, danger: true }] : []),
  ];

  // The history tab mixes activities and payments, newest first
  const history = [
    ...p.history.activities.map((a: any) => ({ kind: "activity" as const, at: new Date(a.occurredAt ?? 0).getTime(), data: a })),
    ...p.history.payments.map((x: any) => ({ kind: "payment" as const, at: new Date(x.paymentDate ?? 0).getTime(), data: x })),
  ].sort((a, b) => b.at - a.at);
  const [historyShown, historyMore] = useShowMore(history, 25);

  const moreFor = (a: any) => (can("activity:delete") && a.id ? () => setActivityMenu(a) : undefined);

  const quick = [
    can("activity:create") && { label: "Aktivitet", icon: ClipboardList, onClick: act.logActivity, primary: true },
    can("payment:create") && { label: "Pagesë", icon: CreditCard, onClick: act.addPayment },
    phones.length > 0 && { label: "Telefono", icon: Phone, onClick: () => setCalling(true) },
  ].filter(Boolean) as { label: string; icon: React.ElementType; onClick: () => void; primary?: boolean }[];

  return (
    <div className="flex min-h-full flex-col">
      {p.modals}
      <Topbar title="Klienti" subtitle={caseData.caseReference} onBack={p.back}>
        {menuActions.length > 0 && (
          <button type="button" onClick={() => setMenu(true)} aria-label="Veprime"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-gray-500 active:bg-gray-100">
            <MoreHorizontal size={20} />
          </button>
        )}
      </Topbar>

      <MScreen>
        {/* Who and how much */}
        <MCard className="px-4 py-4">
          <div className="flex items-start justify-between gap-3">
            <h2 className="min-w-0 break-words text-[20px] font-bold leading-tight text-gray-900">{name}</h2>
            {caseData.status !== "ACTIVE" && <StatusBadge status={caseData.status} />}
          </div>
          <div className="mt-1 flex flex-wrap gap-x-2 text-[13px] text-gray-500">
            <span>{caseData.loan?.institution?.name ?? "—"}</span>
            <span className="break-all font-mono">{caseData.loan?.loanNumber ?? "—"}</span>
          </div>
          <div className="mt-3 text-[12.5px] text-gray-500">Borxhi Aktual</div>
          <div className="text-[30px] font-bold leading-tight tabular text-gray-900">{formatCurrency(numbers.outstanding)}</div>

          {quick.length > 0 && (
            <div className="mt-3.5 flex gap-2">
              {quick.map((q) => (
                <button key={q.label} type="button" onClick={q.onClick}
                  className={`flex h-[58px] flex-1 flex-col items-center justify-center gap-1 rounded-xl text-[12.5px] font-semibold active:scale-[0.97] ${
                    q.primary ? "bg-brand-600 text-white active:bg-brand-700" : "bg-brand-50 text-brand-700 active:bg-brand-100"}`}>
                  <q.icon size={18} /> {q.label}
                </button>
              ))}
            </div>
          )}
        </MCard>

        <div className="sticky top-14 z-20 -mx-4 bg-[#F4F5F7] px-4 py-1.5">
          <MTabs value={p.tab} onChange={p.setTab} options={p.tabs.map((t) => ({ value: t, label: t }))} />
        </div>

        {p.tab === "Pasqyrë" && <>
          <MCard className="px-4 py-1">
            <MFields rows={[
              { label: "Totali i Arkëtuar", value: formatCurrency(numbers.totalCollected), tone: numbers.totalCollected > 0 ? "green" : undefined },
              { label: "Shkalla e Arkëtimit", value: `${numbers.recoveryRate}%` },
              { label: "Ditë nga Pagesa e Fundit", value: numbers.daysSincePay != null ? `${numbers.daysSincePay} ditë` : "—" },
              { label: "Zyrtari", value: caseData.assignedOfficer?.fullName ?? "Pa caktuar" },
              ...(caseData.secondaryOfficer?.fullName ? [{ label: "Zyrtari sekondar", value: caseData.secondaryOfficer.fullName }] : []),
            ]} />
          </MCard>

          <MSectionTitle title="Të Dhënat e Debitorit" />
          <MCard className="px-4 py-1">
            <MFields rows={[
              { label: "Nr. personal", value: !pid || pid.startsWith("NOID-") ? "—" : pid },
              ...((borrower?.phones ?? []).length ? borrower.phones : [null]).map((ph: any, i: number) => ({
                label: i === 0 ? "Telefon" : `Telefon ${i + 1}`,
                value: ph ? <a href={`tel:${ph.phoneNumber}`} className="text-brand-600">{ph.phoneNumber}</a> : "—",
              })),
              { label: "Adresa", value: borrower?.address ?? "—" },
              { label: "Qyteti", value: borrower?.city ?? "—" },
            ]} />
          </MCard>

          {p.parties.length > 1 && <>
            <MSectionTitle title="Kontaktet" />
            <MList>
              {p.parties.slice(1).map((x, i) => (
                <div key={i} className="flex items-center gap-3 px-4 py-3">
                  <MAvatar name={x.name} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[15px] font-semibold text-gray-900">{x.name}</div>
                    <div className="text-[13px] text-gray-500">{PARTY_ROLE[x.role] ?? x.role}{x.phone ? ` · ${x.phone}` : ""}</div>
                  </div>
                  <MCall phone={x.phone} name={x.name} />
                </div>
              ))}
            </MList>
          </>}

          <MSectionTitle title="Detajet e Kredisë" />
          <MCard className="px-4 py-1">
            <MFields rows={[
              { label: "Numër Kredie", value: caseData.loan?.loanNumber ?? "—" },
              { label: "Institucioni", value: caseData.loan?.institution?.name ?? "—" },
              { label: "Shuma e Disbursuar", value: formatCurrency(numbers.disbursed) },
              { label: "Pagesa e Fundit", value: date(caseData.loan?.lastPaymentDate, "long") },
              { label: "Zyra", value: caseData.office?.name ?? "—" },
              { label: "Rasti u hap", value: date(caseData.createdAt, "long") },
            ]} />
          </MCard>

          <MSectionTitle title="Aktivitetet e fundit" action={activities.length > 3 ? "Shiko të gjitha" : undefined} onAction={() => p.setTab("Aktivitete")} />
          {activities.length === 0
            ? <MCard><MEmpty icon={Clock} title="Nuk ka aktivitete" text="Regjistroni një telefonatë, vizitë ose shënim për këtë klient." /></MCard>
            : <MList>{activities.slice(0, 3).map((a, i) => <Activity key={a.id ?? i} a={a} labels={labels} onMore={moreFor(a)} />)}</MList>}
        </>}

        {p.tab === "Aktivitete" && <>
          {p.history.loading ? <MSkeleton /> : history.length === 0
            ? <MCard><MEmpty icon={Clock} title="Nuk ka aktivitete" text="Nuk ka aktivitete të regjistruara për këtë klient." /></MCard>
            : <>
              <MButton icon={FileSpreadsheet} onClick={p.history.exportExcel} disabled={p.history.activities.length === 0} className="self-start !h-10 !text-[13.5px]">Excel</MButton>
              <MList>
                {historyShown.map((r, i) => r.kind === "payment"
                  ? <Payment key={`pay-${r.data.id ?? i}`} p={r.data} />
                  : <Activity key={`act-${r.data.id ?? i}`} a={r.data} labels={labels} onMore={moreFor(r.data)} />)}
              </MList>
              {historyMore}
            </>}
        </>}

        {p.tab === "Pagesa" && <>
          {can("payment:create") && payments.length > 0 && <MButton variant="primary" icon={Plus} onClick={act.addPayment}>Regjistro Pagesën</MButton>}
          {payments.length === 0
            ? <MCard><MEmpty icon={CreditCard} title="Nuk ka pagesa" text="Pagesat e këtij klienti shfaqen këtu."
                action={can("payment:create") ? { label: "Regjistro Pagesën", onClick: act.addPayment } : undefined} /></MCard>
            : <MList>{payments.map((x) => <Payment key={x.id} p={x} onRemove={p.canVoidPayment ? () => act.voidPayment(x) : undefined} />)}</MList>}
        </>}

        {p.tab === "Marrëveshjet" && (agreements.length === 0
          ? <MCard><MEmpty icon={FileText} title="Nuk ka marrëveshje" text="Plani i kësteve për këtë debitor shfaqet këtu."
              action={can("agreement:create") ? { label: "Krijo Marrëveshje", onClick: act.agreement } : undefined} /></MCard>
          : agreements.map((a) => <Agreement key={a.id} a={a} onPay={act.payInstallment} />))}

        {p.tab === "Juridike" && <>
          {can("legal:create") && proceedings.length > 0 && <MButton variant="primary" icon={Plus} onClick={act.addLegal}>Regjistro Procedim</MButton>}
          {proceedings.length === 0
            ? <MCard><MEmpty icon={Scale} title="Nuk ka procedime juridike" text="Veprimet juridike për këtë klient shfaqen këtu."
                action={can("legal:create") ? { label: "Regjistro Procedim", onClick: act.addLegal } : undefined} /></MCard>
            : proceedings.map((x) => (
              <MCard key={x.id} className="px-4 py-3">
                <div className="flex items-start justify-between gap-2">
                  <span className="break-all font-mono text-[14px] font-semibold text-gray-900">{x.proceedingRef}</span>
                  <MBadge>{formatEnum(x.status)}</MBadge>
                </div>
                {x.court && <div className="mt-0.5 text-[13px] text-gray-500">{x.court}</div>}
                <MFields className="mt-1" rows={[
                  { label: "C.nr.", value: x.legalCaseNumber || "—" },
                  { label: "P.nr.", value: x.legalCaseNumberP || "—" },
                  { label: "Data e Inicimit", value: date(x.initiationDate, "long") },
                  { label: "Data e Seancës", value: date(x.hearingDate, "long") },
                  { label: "Seanca Tjetër", value: date(x.nextHearingDate, "long") },
                  { label: "Data e Vendimit", value: date(x.judgmentDate, "long") },
                  { label: "Shuma e Vendimit", value: x.judgmentAmount ? formatCurrency(Number(x.judgmentAmount)) : "—" },
                ]} />
                {x.notes && <p className="border-t border-gray-100 pt-2.5 text-[14px] leading-relaxed text-gray-700">{x.notes}</p>}
              </MCard>
            ))}
        </>}

        {p.tab === "Dokumenta" && <>
          {p.docs.loading ? <MSkeleton rows={3} /> : p.docs.rows.length === 0
            ? <MCard><MEmpty icon={FileText} title="Nuk ka dokumente të ngarkuara" text="Kontrata, kopje identiteti, vërtetime pagese dhe korrespondencë."
                action={{ label: "Ngarko Dokument", onClick: act.upload }} /></MCard>
            : <>
              <MButton variant="primary" icon={Upload} onClick={act.upload}>Ngarko Dokument</MButton>
              <MList>
                {p.docs.rows.map((d) => (
                  <div key={d.id} className="flex items-center gap-3 px-4 py-3">
                    <MAvatar icon={FileText} />
                    <button type="button" onClick={() => p.docs.download(d.id, d.fileName)} className="min-w-0 flex-1 text-left">
                      <span className="block break-words text-[14.5px] font-semibold leading-snug text-gray-900">{d.fileName}</span>
                      <span className="block text-[12.5px] text-gray-500">
                        {[d.documentType?.replace(/_/g, " "), d.fileSize && `${(d.fileSize / 1024).toFixed(0)} KB`, d.uploadedAt && date(d.uploadedAt)].filter(Boolean).join(" · ")}
                      </span>
                      {(d.notes || d.uploadedBy?.fullName) && <span className="block text-[12px] text-gray-400">{[d.uploadedBy?.fullName, d.notes].filter(Boolean).join(" · ")}</span>}
                    </button>
                    <button type="button" onClick={() => p.docs.download(d.id, d.fileName)} aria-label="Shkarko"
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-brand-600 active:bg-brand-50"><Download size={18} /></button>
                    {can("document:delete") && (
                      <button type="button" onClick={() => p.docs.remove(d.id)} aria-label="Fshi"
                        className="-ml-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-gray-400 active:bg-red-50 active:text-red-600"><Trash2 size={17} /></button>
                    )}
                  </div>
                ))}
              </MList>
            </>}
        </>}
      </MScreen>

      <MActionSheet open={menu} onClose={() => setMenu(false)} subtitle={name} actions={menuActions} />

      <Sheet open={calling} onClose={() => setCalling(false)} title="Telefono">
        <div className="py-1">
          {phones.map((x, i) => (
            <a key={i} href={`tel:${x.phone}`} onClick={() => setCalling(false)} className="flex min-h-[58px] items-center gap-3 px-5 py-2 active:bg-gray-50">
              <MAvatar icon={x.role === "Debitor" ? Phone : Users} tone="green" />
              <span className="min-w-0">
                <span className="block text-[16px] font-semibold tabular text-gray-900">{x.phone}</span>
                <span className="block truncate text-[13px] text-gray-500">{x.who} · {x.role}</span>
              </span>
            </a>
          ))}
        </div>
      </Sheet>

      <MActionSheet open={!!activityMenu} onClose={() => setActivityMenu(null)} title="Aktiviteti" actions={activityMenu ? [
        { label: "Ndrysho aktivitetin", icon: Pencil, onClick: () => act.editActivity(activityMenu) },
        { label: "Fshi aktivitetin", icon: Trash2, onClick: () => act.deleteActivity(activityMenu), danger: true },
      ] : []} />
    </div>
  );
}
