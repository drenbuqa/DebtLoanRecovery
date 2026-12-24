"use client";

import { fmtDate } from "@/lib/date";
import { useEffect, useState, useCallback, useMemo } from "react";
import useSWR from "swr";
import { useRouter } from "next/navigation";
import Topbar from "@/components/layout/Topbar";
import { Card } from "@/components/ui/Card";
import { Table, Thead, Tbody, Th, Td, Tr } from "@/components/ui/Table";
import { formatCurrency, formatEnum } from "@/lib/utils";
import { payments as paymentsApi, cases as casesApi, fetchAllPages } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useRefreshing } from "@/lib/useRefreshing";
import { RefreshCw, CreditCard, Search, X, FileSpreadsheet, Plus, Pencil, Trash2, MoreVertical } from "lucide-react";
import { Modal, ModalHeader, ModalBody, ModalFooter } from "@/components/ui/Modal";
import { Pagination } from "@/components/ui/Pagination";
import { useToast } from "@/components/ui/Toast";
import { downloadExcel, exportProgress, EXPORT_PAGE_SIZE } from "@/lib/exportExcel";
import { DatePicker } from "@/components/ui/DatePicker";
import { DatePresetPicker, DatePreset } from "@/components/ui/DatePresetPicker";
import { MActionSheet, MCard, MChip, MChips, MEmpty, MError, MFab, MList, MPager, MScreen, MSearch, MSkeleton, MStat, MStats } from "@/components/mobile/ui";
import { useIsMobile } from "@/lib/useIsMobile";
import { ClientSearchFallback } from "@/components/ClientSearchFallback";

function AddPaymentModal({ officerId, onClose, onSuccess }: { officerId?: string; onClose: () => void; onSuccess: () => void }) {
  const [caseQuery, setCaseQuery] = useState("");
  const [caseResults, setCaseResults] = useState<any[]>([]);
  const [selectedCase, setSelectedCase] = useState<any>(null);
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState("");
  const [nextDate, setNextDate] = useState("");
  const [nextAmount, setNextAmount] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function searchCases(q: string) {
    setCaseQuery(q);
    if (q.length < 2) { setCaseResults([]); return; }
    try { const r = await casesApi.list({ search: q, limit: 6 }); setCaseResults(r.data); } catch {}
  }

  async function submit() {
    if (!selectedCase) { setError("Ju lutem zgjidhni një klient"); return; }
    if (!amount || parseFloat(amount) <= 0) { setError("Vendosni një shumë të vlefshme"); return; }
    if (nextDate && (!nextAmount || parseFloat(nextAmount) <= 0)) { setError("Vendosni shumën për pagesën e ardhshme"); return; }
    if (nextDate && date && nextDate <= date) { setError("Data e pagesës së ardhshme duhet të jetë pas datës së pagesës"); return; }
    setLoading(true); setError("");
    try {
      await paymentsApi.register({
        caseId: selectedCase.id,
        officerId,
        amount: parseFloat(amount),
        paymentDate: date,
        notes: notes || undefined,
        nextPaymentDate: nextDate || undefined,
        nextPaymentAmount: nextAmount ? parseFloat(nextAmount) : undefined,
      });
      onSuccess(); onClose();
    } catch (e: any) { setError(e.message); } finally { setLoading(false); }
  }

  const inp = "w-full px-3 py-2 text-[13px] border border-gray-200 rounded-lg focus:outline-none focus:border-brand-400 transition-colors";

  return (
    <Modal onClose={onClose} maxWidth="max-w-sm">
      <ModalHeader title="Regjistro Pagesë" onClose={onClose} />
      <ModalBody className="space-y-4">
        {error && <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-[13px] text-red-700">{error}</div>}

        {/* Case search */}
        <div>
          <label className="text-[11px] font-medium text-gray-400 uppercase tracking-wide mb-1.5 block">Klienti *</label>
          {selectedCase ? (
            <div className="flex items-center justify-between px-3 py-2.5 border border-brand-300 bg-brand-50 rounded-lg">
              <div>
                <span className="text-[12px] font-semibold text-brand-700 font-mono">{selectedCase.loan?.loanNumber ?? "—"}</span>
                <span className="text-[12px] text-gray-700 ml-2">{selectedCase.loan?.borrower?.fullName ?? ""}</span>
              </div>
              <button onClick={() => { setSelectedCase(null); setCaseQuery(""); setCaseResults([]); }}
                className="text-brand-400 hover:text-brand-600"><X size={13} /></button>
            </div>
          ) : (
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
              <input value={caseQuery} onChange={(e) => searchCases(e.target.value)}
                placeholder="Kërko emër, mbiemër ose nr. kredie…"
                className="w-full pl-9 pr-3 py-2 text-[13px] border border-gray-200 rounded-lg focus:outline-none focus:border-brand-400 transition-colors" />
              {caseResults.length > 0 && (
                <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-gray-200 rounded-xl shadow-lg z-20 overflow-hidden">
                  {caseResults.map((c) => (
                    <button key={c.id} onClick={() => { setSelectedCase(c); setCaseQuery(""); setCaseResults([]); }}
                      className="flex items-center gap-3 w-full px-4 py-2.5 text-left hover:bg-gray-50 border-b border-gray-50 last:border-0">
                      <span className="text-[11px] font-mono font-semibold text-brand-600">{c.loan?.loanNumber ?? "—"}</span>
                      <span className="text-[12px] text-gray-700 truncate">{c.loan?.borrower?.fullName ?? "—"}</span>
                      <span className="ml-auto text-[11px] text-gray-400 shrink-0">{c.loan?.institution?.shortName}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div>
          <label className="text-[11px] font-medium text-gray-400 uppercase tracking-wide mb-1.5 block">Shuma (€) *</label>
          <input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00"
            className="w-full px-3 py-2.5 text-[17px] font-bold border border-gray-200 rounded-lg focus:outline-none focus:border-brand-400 transition-colors tabular" />
        </div>
        <div>
          <label className="text-[11px] font-medium text-gray-400 uppercase tracking-wide mb-1.5 block">Data e Pagesës</label>
          <DatePicker value={date} onChange={setDate} />
        </div>
        <div>
          <label className="text-[11px] font-medium text-gray-400 uppercase tracking-wide mb-1.5 block">Shënim</label>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Referencë (opsionale)" className={inp} />
        </div>
        <div className="border-t border-gray-100 pt-3">
          <div className="text-[11px] font-semibold text-gray-500 uppercase tracking-wide mb-3">Pagesa e Ardhshme (Premtim)</div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-medium text-gray-400 uppercase tracking-wide mb-1.5 block">Data</label>
              <DatePicker value={nextDate} onChange={setNextDate} placeholder="Opsionale" minDate={date || undefined} />
            </div>
            <div>
              <label className="text-[11px] font-medium text-gray-400 uppercase tracking-wide mb-1.5 block">Shuma (€)</label>
              <input type="number" value={nextAmount} onChange={(e) => setNextAmount(e.target.value)} placeholder="0.00" className={inp} />
            </div>
          </div>
          {nextDate && <p className="text-[11px] text-gray-400 mt-1.5">Do të krijohet premtim pagese automatikisht.</p>}
        </div>
      </ModalBody>
      <ModalFooter onClose={onClose} onConfirm={submit} confirmLabel={loading ? "Duke ruajtur…" : "Regjistro Pagesën"} loading={loading} variant="brand" />
    </Modal>
  );
}

function EditPaymentModal({ payment, onClose, onSaved }: { payment: any; onClose: () => void; onSaved: () => void }) {
  const [amount, setAmount] = useState(String(Number(payment.amount)));
  const [date, setDate] = useState(payment.paymentDate ? payment.paymentDate.slice(0, 10) : "");
  const [notes, setNotes] = useState(payment.notes ?? "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    const amt = parseFloat(amount);
    if (!amount || isNaN(amt) || amt <= 0) { setError("Vendosni një shumë të vlefshme."); return; }
    setLoading(true); setError(null);
    try {
      await paymentsApi.update(payment.id, {
        amount: amt,
        paymentDate: date || undefined,
        notes: notes.trim() || undefined,
      });
      onSaved();
    } catch (e: any) { setError(e.message); setLoading(false); }
  };

  const inp = "w-full px-3 py-2 text-[13px] border border-gray-200 rounded-lg focus:outline-none focus:border-brand-400 transition-colors";

  return (
    <Modal onClose={onClose} maxWidth="max-w-sm">
      <ModalHeader title="Ndrysho Pagesën" subtitle={payment.paymentReference} onClose={onClose} />
      <ModalBody className="space-y-4">
        {error && <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-[13px] text-red-700">{error}</div>}
        <div>
          <label className="text-[11px] font-medium text-gray-400 uppercase tracking-wide mb-1.5 block">Shuma (€) *</label>
          <input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00"
            className="w-full px-3 py-2.5 text-[17px] font-bold border border-gray-200 rounded-lg focus:outline-none focus:border-brand-400 transition-colors tabular" />
        </div>
        <div>
          <label className="text-[11px] font-medium text-gray-400 uppercase tracking-wide mb-1.5 block">Data e Pagesës</label>
          <DatePicker value={date} onChange={setDate} />
        </div>
        <div>
          <label className="text-[11px] font-medium text-gray-400 uppercase tracking-wide mb-1.5 block">Shënim</label>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Referencë (opsionale)" className={inp} />
        </div>
      </ModalBody>
      <ModalFooter onClose={onClose} onConfirm={submit} confirmLabel={loading ? "Duke ruajtur…" : "Ruaj Ndryshimet"} loading={loading} variant="brand" />
    </Modal>
  );
}

function VoidPaymentModal({ payment, onClose, onVoided }: { payment: any; onClose: () => void; onVoided: () => void }) {
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const confirm = async () => {
    if (!reason.trim()) { setError("Arsyeja është e detyrueshme."); return; }
    setLoading(true); setError(null);
    try {
      await paymentsApi.void(payment.id, reason.trim());
      onVoided();
    } catch (e: any) { setError(e.message); setLoading(false); }
  };

  return (
    <Modal onClose={onClose} maxWidth="max-w-sm">
      <ModalHeader title="Fshi Pagesën" subtitle={payment.paymentReference} onClose={onClose} />
      <ModalBody className="space-y-3">
        <p className="text-[13px] text-gray-500 leading-relaxed">
          Pagesa prej <strong>{new Intl.NumberFormat("sq-AL", { style: "currency", currency: "EUR" }).format(Number(payment.amount))}</strong> do të shënohet si e fshirë dhe balanca e kredisë do të rikthehet. Të dhënat ruhen për auditim.
        </p>
        <div>
          <label className="text-[11px] font-medium text-gray-400 uppercase tracking-wide mb-1.5 block">
            Pse po fshini këtë pagesë? <span className="text-red-500">*</span>
          </label>
          <textarea
            value={reason}
            onChange={(e) => { setReason(e.target.value); setError(null); }}
            placeholder="p.sh. U regjistrua gabimisht, dublikatë e pagesës…"
            rows={3}
            className="w-full px-3 py-2.5 text-[13px] border border-gray-200 rounded-xl focus:outline-none focus:border-brand-400 transition-colors resize-none"
          />
        </div>
        {error && <p className="text-[12px] text-red-600">{error}</p>}
      </ModalBody>
      <ModalFooter onClose={onClose} onConfirm={confirm} confirmLabel={loading ? "Duke fshirë…" : "Fshi Pagesën"} loading={loading} disabled={!reason.trim()} variant="danger" />
    </Modal>
  );
}


// ── Phone: one payment ───────────────────────────────────────
function PaymentRow({ p, onClick, showOfficer, onMore }: { p: any; onClick: () => void; showOfficer: boolean; onMore?: () => void }) {
  return (
    <div role="button" onClick={onClick} className="flex items-center gap-3 px-4 py-3 active:bg-gray-50">
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px] font-semibold text-gray-900">{p.case?.loan?.borrower?.fullName ?? "—"}</div>
        <div className="mt-0.5 truncate text-[12.5px] text-gray-500">
          <span className="font-mono">{p.case?.loan?.loanNumber ?? "—"}</span>
          {showOfficer && p.officer?.fullName ? ` · ${p.officer.fullName}` : ""}
        </div>
      </div>
      <span className="shrink-0 text-[15.5px] font-bold tabular text-gray-900">{formatCurrency(Number(p.amount))}</span>
      {onMore && (
        <button type="button" onClick={(e) => { e.stopPropagation(); onMore(); }} aria-label="Veprime për pagesën"
          className="-mr-2 flex h-10 w-8 shrink-0 items-center justify-center text-gray-400">
          <MoreVertical size={17} />
        </button>
      )}
    </div>
  );
}

export default function PaymentsPage() {
  const router = useRouter();
  const isMobile = useIsMobile();
  const { toast } = useToast();
  const { user, scopedToSelf, scopedToOffice } = useAuth();
  const [refreshing, triggerRefresh] = useRefreshing();

  const [page, setPage] = useState(1);
  const [datePreset, setDatePreset] = useState<DatePreset>("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [editTarget, setEditTarget] = useState<any>(null);
  const [menuTarget, setMenuTarget] = useState<any>(null);
  const [deleteTarget, setDeleteTarget] = useState<any>(null);

  const canEdit = user?.role === "ADMIN" || user?.role === "MANAGER";
  const [showAddPayment, setShowAddPayment] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  // Search runs on the server (all rows, not only the 100 loaded): name, surname, bank loan number…
  const [search, setSearch] = useState("");
  useEffect(() => {
    const t = setTimeout(() => { setSearch(searchQuery.trim()); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [searchQuery]);
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState("");

  async function exportToExcel() {
    setExporting(true);
    try {
      const exportParams = {
        search: search || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        officerId: scopedToSelf && user?.id ? user.id : undefined,
        officeId: scopedToOffice && user?.officeId ? user.officeId : undefined,
      };
      const allPayments = await fetchAllPages<any>((p) => paymentsApi.listAll({ ...exportParams, ...p }), {}, EXPORT_PAGE_SIZE,
        (done, total) => setProgress(exportProgress(done, total)));
      const rows = allPayments.map((p) => ({
        "Referenca": p.paymentReference ?? "",
        "Data": p.paymentDate ? fmtDate(new Date(p.paymentDate), "numeric") : "",
        "Debitori": p.case?.loan?.borrower?.fullName ?? "",
        "Klienti (Ref)": p.case?.caseReference ?? "",
        "Kredia #": p.case?.loan?.loanNumber ?? "",
        "Institucioni": p.case?.loan?.institution?.shortName ?? "",
        "Shuma (€)": p.amount ? Number(p.amount) : "",
        "Oficeri": p.officer?.fullName ?? "",
        "Shënime": p.notes ?? "",
      }));
      const date = new Date().toISOString().slice(0, 10);
      await downloadExcel(rows, `DLR-Pagesat-${date}`);
      toast("Skedari Excel u shkarkua");
    } catch (e: any) {
      toast(`Eksporti dështoi: ${e.message}`, "error");
    } finally {
      setExporting(false);
      setProgress("");
    }
  }

  const swrKey = useMemo(() => ['payments-list', {
    page, search: search || undefined, dateFrom: dateFrom || undefined, dateTo: dateTo || undefined,
    officerId: scopedToSelf && user?.id ? user.id : undefined,
    officeId: scopedToOffice && user?.officeId ? user.officeId : undefined,
  }], [page, search, dateFrom, dateTo, scopedToSelf, scopedToOffice, user?.id, user?.officeId]);

  const { data: result, error, isLoading, isValidating, mutate } = useSWR(
    swrKey,
    ([, params]: [string, any]) => paymentsApi.list({ limit: 100, ...params }),
    { keepPreviousData: true },
  );

  const data = result?.data ?? [];
  const meta = result?.meta ?? null;
  const stats = result?.stats ?? null;
  const loading = isLoading;
  const paging = isValidating && !isLoading;

  useEffect(() => { setPage(1); }, [dateFrom, dateTo]);

  const total = meta?.total ?? 0;
  const pages = meta?.pages ?? 1;

  const filtered = data; // already filtered by the server

  const subtitle = scopedToSelf
    ? "Pagesat që keni regjistruar"
    : `${total.toLocaleString()} transaksione gjithsej`;

  return (
    <div className="flex flex-col">
      {showAddPayment && (
        <AddPaymentModal
          officerId={user?.id}
          onClose={() => setShowAddPayment(false)}
          onSuccess={() => { setShowAddPayment(false); mutate(); toast("Pagesa u regjistrua me sukses"); }}
        />
      )}

      {editTarget && (
        <EditPaymentModal
          payment={editTarget}
          onClose={() => setEditTarget(null)}
          onSaved={() => { setEditTarget(null); mutate(); toast("Pagesa u përditësua"); }}
        />
      )}
      {deleteTarget && (
        <VoidPaymentModal
          payment={deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onVoided={() => { setDeleteTarget(null); mutate(); toast("Pagesa u fshi me sukses."); }}
        />
      )}
      <Topbar title="Pagesa" subtitle={loading ? "Duke ngarkuar…" : subtitle} />

      {isMobile ? (
        <MScreen>
          <MStats>
            <MStat label={scopedToSelf ? "Arkëtimet e Mia Sot" : "Arkëtime Sot"} value={stats ? formatCurrency(stats.todayTotal ?? 0) : "—"} />
            <MStat label="Këtë Muaj" tone="green" value={stats ? formatCurrency(stats.monthTotal ?? 0) : "—"} />
          </MStats>
          <MSearch value={searchQuery} onChange={setSearchQuery} placeholder="Emër, mbiemër ose nr. kredie…" />
          <MChips>
            <DatePresetPicker label="Periudha" value={datePreset} customRange={datePreset === "custom" ? { from: dateFrom, to: dateTo } : undefined}
              onChange={(p, r) => { setDatePreset(p); setDateFrom(r.from); setDateTo(r.to); }} />
            <MChip icon={FileSpreadsheet} onClick={exportToExcel} disabled={exporting || loading}>
              {exporting ? progress || "Duke përgatitur…" : "Excel"}
            </MChip>
          </MChips>

          <div className="-mb-1 flex items-center justify-between px-1">
            <span className="text-[13px] text-gray-500">{!loading && `${total.toLocaleString()} transaksion${total !== 1 ? "e" : ""}`}</span>
            <button type="button" aria-label="Rifresko" onClick={() => triggerRefresh(() => { mutate(); })} className="-mr-2 flex h-9 w-9 items-center justify-center text-gray-400">
              <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />
            </button>
          </div>

          {error && <MError message={error?.message ?? String(error)} onRetry={() => mutate()} />}

          {loading ? (
            <MSkeleton rows={7} />
          ) : filtered.length === 0 && !paging ? (
            <MCard className="pb-4">
              <MEmpty icon={CreditCard} title="Nuk u gjetën pagesa"
                text={dateFrom || dateTo ? "Provoni të ndryshoni intervalin e datave." : "Pagesat e regjistruara ndaj klientëve do të shfaqen këtu."} />
              {search && <div className="px-4"><ClientSearchFallback query={search} what="pagesa" /></div>}
            </MCard>
          ) : (
            <div className={`flex flex-col gap-3 ${paging ? "pointer-events-none opacity-50" : ""}`}>
              {Object.entries(filtered.reduce((days: Record<string, any[]>, p: any) => {
                const day = fmtDate(new Date(p.paymentDate), "long");
                (days[day] ??= []).push(p);
                return days;
              }, {} as Record<string, any[]>)).map(([day, items]) => (
                <div key={day} className="flex flex-col gap-2">
                  <div className="px-1 pt-1 text-[13px] font-semibold text-gray-500">{day}</div>
                  <MList>
                    {(items as any[]).map((p) => (
                      <PaymentRow key={p.id} p={p} showOfficer={!scopedToSelf}
                        onClick={() => p.case?.id && router.push(`/cases/${p.case.id}`)}
                        onMore={canEdit ? () => setMenuTarget(p) : undefined} />
                    ))}
                  </MList>
                </div>
              ))}
              <MPager page={page} pages={pages} onPage={setPage} busy={paging} />
            </div>
          )}

          <MFab icon={Plus} label="Regjistro Pagesë" onClick={() => setShowAddPayment(true)} />
          <MActionSheet open={!!menuTarget} onClose={() => setMenuTarget(null)}
            title={menuTarget ? formatCurrency(Number(menuTarget.amount)) : undefined}
            subtitle={menuTarget?.case?.loan?.borrower?.fullName}
            actions={menuTarget ? [
              { label: "Ndrysho pagesën", icon: Pencil, onClick: () => setEditTarget(menuTarget) },
              { label: "Fshi pagesën", icon: Trash2, onClick: () => setDeleteTarget(menuTarget), danger: true },
            ] : []} />
        </MScreen>
      ) : (<>
      <div className="p-3 md:p-6 pb-0">

        {/* Stats */}
        <div className="grid grid-cols-3 gap-2 md:gap-3">
          {[
            {
              label: scopedToSelf ? "Arkëtimet e Mia Sot" : "Arkëtime Sot",
              value: stats ? formatCurrency(stats.todayTotal ?? 0) : null,
            },
            {
              label: scopedToSelf ? "Arkëtimet e Mia Këtë Muaj" : "Arkëtime Këtë Muaj",
              value: stats ? formatCurrency(stats.monthTotal ?? 0) : null,
            },
            {
              label: scopedToSelf ? "Transaksionet e Mia" : "Gjithsej Transaksione",
              value: stats ? total.toLocaleString() : null,
            },
          ].map((s) => (
            <div key={s.label} className="bg-white rounded-xl border border-gray-200 px-3 py-3 md:px-5 md:py-4 flex flex-col justify-between min-h-[72px] md:min-h-0"
              style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.06)" }}>
              <div className="text-[10px] md:text-[11px] font-medium text-gray-400 uppercase tracking-wide leading-tight">{s.label}</div>
              {s.value !== null
                ? <div className="text-[15px] md:text-[22px] font-bold text-gray-900 tabular leading-tight mt-auto pt-1">{s.value}</div>
                : <div className="h-5 md:h-7 w-full bg-gray-100 rounded-lg mt-auto pt-1 animate-pulse" />}
            </div>
          ))}
        </div>

      </div>
      <div className="sticky top-14 z-10 bg-[#F4F5F7] px-3 md:px-6 py-3">
        {/* Filter bar */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative flex-1 max-w-xs">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
              <input value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Kërko emër, mbiemër ose nr. kredie…"
                className="w-full pl-9 pr-3 py-1.5 text-[13px] border border-gray-200 rounded-lg bg-white focus:outline-none focus:border-brand-400" />
            </div>
            <DatePresetPicker label="Periudha" value={datePreset} customRange={datePreset === "custom" ? { from: dateFrom, to: dateTo } : undefined} onChange={(p, r) => { setDatePreset(p); setDateFrom(r.from); setDateTo(r.to); }} />
          </div>
      </div>
      <div className="px-3 md:px-6 pb-3 md:pb-6 space-y-4 md:space-y-5">

          {/* ── Desktop table ── */}
          <Card padding="none">
            <div className="px-5 pt-4 pb-3 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h3 className="text-[13px] font-semibold text-gray-900">Regjistri i Pagesave</h3>
                {meta && <p className="text-[12px] text-gray-400">{total} transaksion{total !== 1 ? "e" : ""}</p>}
              </div>
              <div className="flex items-center gap-2">
                <button onClick={exportToExcel} disabled={exporting || loading}
                  className="flex items-center gap-1.5 px-3 py-1.5 border border-gray-200 bg-white rounded-lg text-[12px] font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-50 transition-colors">
                  <FileSpreadsheet size={13} />
                  {exporting ? progress || "Duke përgatitur…" : "Excel"}
                </button>
                <button onClick={() => setShowAddPayment(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-brand-600 text-white rounded-lg text-[13px] font-medium hover:bg-brand-700 transition-colors">
                  <Plus size={14} /> Regjistro Pagesë
                </button>
                <button onClick={() => triggerRefresh(() => { mutate(); })} className="p-1.5 text-gray-400 hover:text-gray-600 transition-colors">
                  <RefreshCw size={14} className={refreshing ? "animate-spin" : ""} />
                </button>
              </div>
            </div>

            {error && (
              <div className="m-4 p-3 bg-red-50 border border-red-200 rounded-lg text-[13px] text-red-700">
                {error?.message ?? String(error)} — <button onClick={() => mutate()} className="underline">Riprovo</button>
              </div>
            )}

            {loading ? (
              <div className="divide-y divide-gray-50">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="flex gap-4 px-5 py-3.5 animate-pulse">
                    <div className="flex-1 space-y-2"><div className="h-3 w-40 bg-gray-100 rounded" /><div className="h-2.5 w-24 bg-gray-100 rounded" /></div>
                    <div className="h-3 w-16 bg-gray-100 rounded" />
                  </div>
                ))}
              </div>
            ) : filtered.length === 0 && !paging ? (
              <div className="flex flex-col items-center justify-center py-16 px-6 text-center gap-4">
                <div className="w-14 h-14 rounded-2xl bg-gray-100 flex items-center justify-center">
                  <CreditCard size={22} className="text-gray-400" />
                </div>
                <div>
                  <div className="text-[13px] font-semibold text-gray-700 mb-1">Nuk u gjetën pagesa</div>
                  {search && <ClientSearchFallback query={search} what="pagesa" />}
                  <div className="text-[12px] text-gray-400 max-w-xs">
                    {dateFrom || dateTo ? "Provoni të ndryshoni intervalin e datave." : "Pagesat e regjistruara ndaj klientëve do të shfaqen këtu."}
                  </div>
                </div>
              </div>
            ) : (
              <div className={`transition-opacity duration-150 ${paging ? "opacity-50 pointer-events-none" : ""}`}>
                <Table>
                  <Thead>
                    <tr>
                      <Th>Referenca</Th>
                      <Th>Debitori</Th>
                      <Th>Kredia #</Th>
                      <Th>Institucioni</Th>
                      <Th>Shuma</Th>
                      <Th>Data</Th>
                      {!scopedToSelf && <Th>Oficeri</Th>}
                      {canEdit && <Th />}
                    </tr>
                  </Thead>
                  <Tbody>
                    {filtered.map((p) => (
                      <Tr key={p.id} onClick={() => p.case?.id && router.push(`/cases/${p.case.id}`)}>
                        <Td><span className="font-mono text-[12px] text-gray-500">{p.paymentReference}</span></Td>
                        <Td>
                          <span className="font-medium text-gray-900">
                            {p.case?.loan?.borrower
                              ? `${p.case.loan.borrower.fullName}`
                              : "—"}
                          </span>
                        </Td>
                        <Td><span className="tabular text-gray-500 font-mono text-[12px]">{p.case?.loan?.loanNumber ?? "—"}</span></Td>
                        <Td><span className="text-gray-500 text-[12px]">{p.case?.loan?.institution?.shortName ?? "—"}</span></Td>
                        <Td><span className="font-semibold text-gray-900 tabular">{formatCurrency(Number(p.amount))}</span></Td>
                        <Td>
                          <span className="tabular text-gray-500 text-[12px]">
                            {fmtDate(new Date(p.paymentDate), "long")}
                          </span>
                        </Td>
                        {!scopedToSelf && <Td><span className="text-gray-500 text-[12px]">{p.officer?.fullName ?? "—"}</span></Td>}
                        {canEdit && (
                          <Td className="pr-6">
                            <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity justify-end" onClick={(e) => e.stopPropagation()}>
                              {canEdit && (
                                <button
                                  onClick={(e) => { e.stopPropagation(); setEditTarget(p); }}
                                  className="p-1.5 text-gray-400 hover:text-brand-500 transition-colors rounded"
                                  title="Ndrysho pagesën"
                                >
                                  <Pencil size={13} />
                                </button>
                              )}
                              {canEdit && (
                                <button
                                  onClick={(e) => { e.stopPropagation(); setDeleteTarget(p); }}
                                  className="p-1.5 text-gray-400 hover:text-red-500 transition-colors rounded"
                                  title="Fshi pagesën"
                                >
                                  <Trash2 size={13} />
                                </button>
                              )}
                            </div>
                          </Td>
                        )}
                      </Tr>
                    ))}
                  </Tbody>
                </Table>

                {pages > 1 && (
                  <div className="sticky bottom-0 bg-white px-5 py-3 border-t border-gray-100 rounded-b-xl">
                    <Pagination page={page} pages={pages} total={total} perPage={100} paging={paging} scrollId="main-scroll" onPage={setPage} />
                  </div>
                )}
              </div>
            )}
          </Card>

      </div>
      </>)}
    </div>
  );
}
