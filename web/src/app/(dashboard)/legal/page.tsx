"use client";

import { fmtDate } from "@/lib/date";
import React, { useEffect, useState, useRef, useMemo } from "react";
import useSWR from "swr";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import Topbar from "@/components/layout/Topbar";
import { useFormErrors } from "@/lib/form";
import { Card } from "@/components/ui/Card";
import { Table, Thead, Tbody, Th, Td, Tr } from "@/components/ui/Table";
import { formatCurrency } from "@/lib/utils";
import { legal as legalApi, cases as casesApi, documents as docsApi } from "@/lib/api";
import { RefreshCw, Scale, Plus, X, Search, Pencil } from "lucide-react";
import { Modal, ModalHeader, ModalBody, ModalFooter } from "@/components/ui/Modal";
import { Pagination } from "@/components/ui/Pagination";
import { useRefreshing } from "@/lib/useRefreshing";
import { DatePresetPicker, DatePreset } from "@/components/ui/DatePresetPicker";
import { MBadge, MCard, MChips, MEmpty, MError, MFab, MPager, MScreen, MSearch, MSkeleton, MTabs, type Tone } from "@/components/mobile/ui";
import { useIsMobile } from "@/lib/useIsMobile";
import { formatEnum } from "@/lib/utils";
import { DatePicker } from "@/components/ui/DatePicker";
import { Select } from "@/components/ui/Select";
import { useToast } from "@/components/ui/Toast";
import { ClientSearchFallback } from "@/components/ClientSearchFallback";

const STATUS_LABELS: Record<string, string> = {
  INITIATED:   "Iniciuar",
  IN_PROGRESS: "Në Progres",
  JUDGMENT:    "Vendim",
  ENFORCEMENT: "Ekzekutim",
  CLOSED:      "Mbyllur",
};

const STATUS_DOT: Record<string, string> = {
  INITIATED:   "bg-gray-300",
  IN_PROGRESS: "bg-amber-400",
  JUDGMENT:    "bg-red-400",
  ENFORCEMENT: "bg-amber-500",
  CLOSED:      "bg-gray-300",
};

function LF({ label, required, error, children }: { label: string; required?: boolean; error?: string | null; children: React.ReactNode }) {
  return (
    <div>
      <label className="text-[11px] font-medium text-gray-400 uppercase tracking-wide mb-1.5 flex items-center gap-1">
        {label}
        {required ? <span className="text-red-500 font-bold">*</span> : <span className="text-gray-300 font-normal normal-case tracking-normal text-[10px]">(opsionale)</span>}
      </label>
      {children}
      {error && <p className="mt-1 text-[11px] text-red-500">↑ {error}</p>}
    </div>
  );
}

function NewProceedingModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [caseSearch, setCaseSearch] = useState("");
  const [caseResults, setCaseResults] = useState<any[]>([]);
  const [selectedCase, setSelectedCase] = useState<any>(null);
  const [caseAttempted, setCaseAttempted] = useState(false);
  const [court, setCourt] = useState("");
  const [courtLocked, setCourtLocked] = useState(false);
  const [legalCaseNumber, setLegalCaseNumber] = useState("");
  const [legalCaseNumberLocked, setLegalCaseNumberLocked] = useState(false);
  const [legalCaseNumberP, setLegalCaseNumberP] = useState("");
  const [hearingDate, setHearingDate] = useState("");
  const [initiationDate, setInitiationDate] = useState("");
  const [initiationDateLocked, setInitiationDateLocked] = useState(false);
  const [nextHearing, setNextHearing] = useState("");
  const [notes, setNotes] = useState("");
  const [docFile, setDocFile] = useState<File | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const { touch, touchAll, fieldError } = useFormErrors();

  async function searchCases(q: string) {
    setCaseSearch(q);
    if (q.length < 2) { setCaseResults([]); return; }
    try {
      const res = await casesApi.list({ search: q, limit: 6 });
      setCaseResults(res.data);
    } catch {}
  }

  async function selectCase(c: any) {
    setSelectedCase(c);
    setCaseSearch("");
    setCaseResults([]);
    // Fetch existing proceeding for this case to auto-fill locked fields
    try {
      const existing = await legalApi.getByCaseId(c.id);
      if (existing) {
        setLegalCaseNumber(existing.legalCaseNumber ?? "");
        setLegalCaseNumberLocked(true);
        setLegalCaseNumberP(existing.legalCaseNumberP ?? ""); // P.nr. stays editable (it is often added later)
        setCourt(existing.court ?? "");
        setCourtLocked(!!existing.court);
        setInitiationDate(existing.initiationDate ? existing.initiationDate.slice(0, 10) : "");
        setInitiationDateLocked(!!existing.initiationDate);
      } else {
        setLegalCaseNumberLocked(false);
        setCourtLocked(false);
        setInitiationDateLocked(false);
      }
    } catch {
      setLegalCaseNumberLocked(false);
      setCourtLocked(false);
      setInitiationDateLocked(false);
    }
  }

  const hearingDateError = fieldError("hearingDate", hearingDate, { required: true });
  const courtError = fieldError("court", court, { required: true });
  const initiationDateError = fieldError("initiationDate", initiationDate, { required: true });
  const caseError = caseAttempted && !selectedCase ? "Ju lutem zgjidhni një klient" : null;

  async function submit() {
    setCaseAttempted(true);
    touchAll(["hearingDate", "court", "initiationDate"]);
    if (!selectedCase || hearingDateError || courtError || initiationDateError) return;

    setSaving(true); setSubmitError("");
    try {
      const lp: any = await legalApi.create({
        caseId: selectedCase.id,
        court: court.trim(),
        legalCaseNumber: legalCaseNumber.trim() || undefined,
        legalCaseNumberP: legalCaseNumberP.trim() || undefined,
        hearingDate,
        initiationDate,
        nextHearingDate: nextHearing || undefined,
        notes: notes.trim() || undefined,
      });
      if (docFile && lp?.caseId) {
        try { await docsApi.upload(lp.caseId, docFile, "LEGAL"); } catch {}
      }
      onCreated();
    } catch (e: any) {
      setSubmitError(e.message);
      setSaving(false);
    }
  }

  const inp = (hasErr: boolean) =>
    `w-full px-3 py-2 text-[13px] border rounded-lg focus:outline-none transition-colors ${hasErr ? "border-red-400 focus:border-red-400 bg-red-50/30" : "border-gray-200 focus:border-brand-400"}`;

  return (
    <Modal onClose={onClose} maxWidth="max-w-lg">
      <ModalHeader title="Procedim i Ri Gjyqësor" subtitle="Inicioni një procedim gjyqësor ndaj një debitori" onClose={onClose} />
      <div className="p-4 md:p-6 space-y-4 overflow-y-auto max-h-[65vh]">
          {submitError && <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-[13px] text-red-700">{submitError}</div>}

          {/* Case search */}
          <LF label="Klient" required error={caseError}>
            {selectedCase ? (
              <div className="flex items-center justify-between px-3 py-2.5 border border-brand-300 bg-brand-50 rounded-xl">
                <div>
                  <span className="text-[12px] font-semibold text-brand-700 font-mono">{selectedCase.loan?.loanNumber ?? "—"}</span>
                  <span className="text-[12px] text-gray-600 ml-2">
                    {selectedCase.loan?.borrower ? `${selectedCase.loan.borrower.fullName}` : ""}
                  </span>
                </div>
                <button onClick={() => { setSelectedCase(null); setCaseSearch(""); setCaseResults([]); setLegalCaseNumber(""); setCourt(""); setInitiationDate(""); setLegalCaseNumberLocked(false); setCourtLocked(false); setInitiationDateLocked(false); }}
                  className="text-brand-400 hover:text-brand-600"><X size={13} /></button>
              </div>
            ) : (
              <div className="relative">
                <input value={caseSearch} onChange={(e) => searchCases(e.target.value)}
                  placeholder="Kërko emër, mbiemër, nr. kredie ose gjykatë…"
                  className={inp(!!caseError)} />
                {caseResults.length > 0 && (
                  <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-gray-200 rounded-xl shadow-lg z-20 overflow-hidden">
                    {caseResults.map((c) => (
                      <button key={c.id} onClick={() => selectCase(c)}
                        className="flex items-center gap-3 w-full px-4 py-2.5 text-left hover:bg-gray-50 border-b border-gray-50 last:border-0">
                        <span className="text-[11px] font-mono font-semibold text-brand-600">{c.loan?.loanNumber ?? "—"}</span>
                        <span className="text-[12px] text-gray-700">
                          {c.loan?.borrower ? `${c.loan.borrower.fullName}` : "—"}
                        </span>
                        <span className="ml-auto text-[11px] text-gray-400">{c.loan?.institution?.shortName}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </LF>

          <div className="grid grid-cols-2 gap-3">
            <LF label="C.nr.">
              <input value={legalCaseNumber} onChange={(e) => { if (!legalCaseNumberLocked) setLegalCaseNumber(e.target.value); }}
                placeholder="p.sh. C.nr.123/2026"
                readOnly={legalCaseNumberLocked}
                className={legalCaseNumberLocked ? `${inp(false)} bg-gray-50 text-gray-500 cursor-not-allowed` : inp(false)} />
            </LF>
            <LF label="P.nr.">
              <input value={legalCaseNumberP} onChange={(e) => setLegalCaseNumberP(e.target.value)}
                placeholder="p.sh. P.nr.456/2026" className={inp(false)} />
            </LF>
          </div>
          <div>
            <LF label="Gjykata/Përmbaruesi" required error={courtError}>
              <input value={court} onChange={(e) => { if (!courtLocked) { setCourt(e.target.value); touch("court"); } }}
                placeholder="p.sh. Gjykata Themelore e Prishtinës"
                readOnly={courtLocked}
                className={courtLocked ? `${inp(false)} bg-gray-50 text-gray-500 cursor-not-allowed` : inp(!!courtError)} />
            </LF>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <LF label="Data e Inicimit" required error={initiationDateError}>
              {initiationDateLocked ? (
                <div className={`${inp(false)} bg-gray-50 text-gray-500 cursor-not-allowed`}>
                  {initiationDate ? fmtDate(new Date(initiationDate), "short") : "—"}
                </div>
              ) : (
                <DatePicker value={initiationDate} onChange={(v) => { setInitiationDate(v); touch("initiationDate"); }} placeholder="Zgjidhni datën" />
              )}
            </LF>
            <LF label="Data e Seancës" required error={hearingDateError}>
              <DatePicker value={hearingDate} onChange={(v) => { setHearingDate(v); touch("hearingDate"); }} placeholder="Zgjidhni datën" />
            </LF>
          </div>

          <LF label="Seanca Tjetër">
            <DatePicker value={nextHearing} onChange={setNextHearing} placeholder="Zgjidhni datën" />
          </LF>

          <LF label="Shënime">
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3}
              placeholder="Shënime mbi klientin, të dhëna të avokatit, shuma e kërkesës…"
              className={`${inp(false)} resize-none`} />
          </LF>

          <LF label="Ngarko Dokument (PDF / Word)">
            <input ref={fileRef} type="file"
              accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              onChange={(e) => setDocFile(e.target.files?.[0] ?? null)}
              className="w-full text-[13px] text-gray-700 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-[12px] file:font-medium file:bg-brand-50 file:text-brand-700 hover:file:bg-brand-100 cursor-pointer" />
            {docFile && <p className="mt-1 text-[11px] text-gray-400">{docFile.name} · {(docFile.size / 1024).toFixed(0)} KB</p>}
          </LF>
        </div>

      <ModalFooter onClose={onClose} onConfirm={submit} confirmLabel={saving ? "Duke krijuar…" : "Krijo Procedimin"} loading={saving} variant="brand" />
    </Modal>
  );
}

// ── Phone: one court proceeding ──────────────────────────────
const STATUS_TONE: Record<string, Tone> = { INITIATED: "gray", IN_PROGRESS: "amber", JUDGMENT: "red", ENFORCEMENT: "amber", CLOSED: "gray" };

function ProceedingCard({ lp, showOfficer, onClick, onEdit }: { lp: any; showOfficer: boolean; onClick: () => void; onEdit: () => void }) {
  const day = (d: any) => d ? fmtDate(new Date(d), "short") : "—";
  const numbers = [
    lp.legalCaseNumber && `C.nr. ${lp.legalCaseNumber.replace(/^c\.?\s*nr\.?\s*/i, "")}`,
    lp.legalCaseNumberP && `P.nr. ${lp.legalCaseNumberP.replace(/^p\.?\s*nr\.?\s*/i, "")}`,
  ].filter(Boolean).join(" · ");
  const judgment = lp.judgmentAmount != null ? formatCurrency(Number(lp.judgmentAmount)) : null;
  return (
    <MCard onClick={onClick} className="px-4 py-3.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="line-clamp-2 break-words text-[15.5px] font-semibold leading-snug text-gray-900">{lp.case?.loan?.borrower?.fullName ?? "—"}</div>
          <div className="mt-0.5 break-all text-[12.5px] text-gray-500">
            <span className="font-mono">{lp.case?.loan?.loanNumber ?? "—"}</span>
            {lp.case?.loan?.institution?.shortName ? ` · ${lp.case.loan.institution.shortName}` : ""}
          </div>
        </div>
        <button type="button" onClick={(e) => { e.stopPropagation(); onEdit(); }} aria-label="Ndrysho procedimin"
          className="-mr-2 -mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-gray-400 active:bg-gray-100">
          <Pencil size={16} />
        </button>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <MBadge tone={STATUS_TONE[lp.status] ?? "gray"}>{STATUS_LABELS[lp.status] ?? formatEnum(lp.status)}</MBadge>
        {judgment && <MBadge tone="blue">Vendimi {judgment}</MBadge>}
      </div>
      {(lp.court || numbers) && (
        <div className="mt-2 text-[13px] leading-snug text-gray-700">
          {lp.court && <div>{lp.court}</div>}
          {numbers && <div className="break-all font-mono text-[12px] text-gray-500">{numbers}</div>}
        </div>
      )}
      <div className="mt-2.5 grid grid-cols-3 gap-2 border-t border-gray-100 pt-2.5">
        {[["Inicimi", lp.initiationDate], ["Seanca", lp.hearingDate], ["Seanca tjetër", lp.nextHearingDate]].map(([label, value]) => (
          <div key={label as string}>
            <div className="text-[11.5px] text-gray-500">{label}</div>
            <div className="text-[12.5px] font-semibold tabular text-gray-800">{day(value)}</div>
          </div>
        ))}
      </div>
      {showOfficer && lp.case?.assignedOfficer?.fullName && <div className="mt-2 text-[12.5px] text-gray-500">Zyrtari: {lp.case.assignedOfficer.fullName}</div>}
    </MCard>
  );
}

export default function LegalPage() {
  const router = useRouter();
  const isMobile = useIsMobile();
  const { can, user, scopedToSelf, scopedToOffice } = useAuth();
  const { toast } = useToast();
  const [refreshing, triggerRefresh] = useRefreshing();
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState("INITIATED");
  const [searchQuery, setSearchQuery] = useState("");
  // Search runs on the server (all rows, not only the 100 loaded): name, surname, bank loan number…
  const [search, setSearch] = useState("");
  useEffect(() => {
    const t = setTimeout(() => { setSearch(searchQuery.trim()); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const [datePreset, setDatePreset] = useState<DatePreset>("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [showNew, setShowNew] = useState(false);

  const [editLp, setEditLp] = useState<any>(null);
  const [editStatus, setEditStatus] = useState("");
  const [editNextHearing, setEditNextHearing] = useState("");
  const [editJudgmentDate, setEditJudgmentDate] = useState("");
  const [editJudgmentAmount, setEditJudgmentAmount] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [editCnr, setEditCnr] = useState("");
  const [editPnr, setEditPnr] = useState("");
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState("");

  function openEdit(lp: any) {
    setEditLp(lp);
    setEditStatus(lp.status ?? "");
    setEditNextHearing(lp.nextHearingDate ? lp.nextHearingDate.slice(0, 10) : "");
    setEditJudgmentDate(lp.judgmentDate ? lp.judgmentDate.slice(0, 10) : "");
    setEditJudgmentAmount(lp.judgmentAmount != null ? String(lp.judgmentAmount) : "");
    setEditNotes(lp.notes ?? "");
    setEditCnr(lp.legalCaseNumber ?? "");
    setEditPnr(lp.legalCaseNumberP ?? "");
    setEditError("");
  }

  async function saveEdit() {
    setEditSaving(true); setEditError("");
    try {
      await legalApi.update(editLp.id, {
        status: editStatus || undefined,
        nextHearingDate: editNextHearing || undefined,
        judgmentDate: editJudgmentDate || undefined,
        judgmentAmount: editJudgmentAmount !== "" ? parseFloat(editJudgmentAmount) : undefined,
        notes: editNotes || undefined,
        legalCaseNumber: editCnr,
        legalCaseNumberP: editPnr,
      });
      setEditLp(null);
      mutate();
      toast("Procedimi u përditësua");
    } catch (e: any) { setEditError(e.message); }
    finally { setEditSaving(false); }
  }

  const swrKey = useMemo(() => {
    const params: any = {
      page, limit: 100, search: search || undefined,
      dateFrom: dateFrom || undefined, dateTo: dateTo || undefined,
      officerId: scopedToSelf && user?.id ? user.id : undefined,
      officeId: scopedToOffice && user?.officeId ? user.officeId : undefined,
    };
    if (statusFilter === "IN_PROGRESS_VIEW")  params.view = "in_progress";
    else if (statusFilter === "JUDGMENT_VIEW")    params.view = "judgment";
    else if (statusFilter === "ENFORCEMENT_VIEW") params.view = "enforcement";
    else if (statusFilter === "INITIATED") params.view = "initiated";
    else if (statusFilter) params.status = statusFilter;
    return ['legal-list', params];
  }, [page, search, statusFilter, dateFrom, dateTo, scopedToSelf, scopedToOffice, user?.id, user?.officeId]);

  const { data: result, error, isLoading, mutate } = useSWR(
    swrKey,
    ([, params]: [string, any]) => legalApi.list(params),
    { keepPreviousData: true },
  );

  const data = result?.data ?? [];
  const meta = result?.meta ?? null;
  const stats = result?.stats ?? {};
  const loading = isLoading;

  useEffect(() => { setPage(1); }, [statusFilter, dateFrom, dateTo]);

  const filterOptions = [
    { key: "", label: "Të gjitha" },
    { key: "INITIATED", label: "Iniciuar" },
    { key: "IN_PROGRESS_VIEW", label: "Në Progres" },
    { key: "JUDGMENT_VIEW", label: "Vendim" },
    { key: "ENFORCEMENT_VIEW", label: "Ekzekutim" },
    { key: "CLOSED", label: "Mbyllur" },
  ];

  const filtered = data; // already filtered by the server

  return (
    <div className="flex flex-col">
      {showNew && (
        <NewProceedingModal
          onClose={() => setShowNew(false)}
          onCreated={() => { setShowNew(false); mutate(); toast("Procedimi gjyqësor u krijua"); }}
        />
      )}
      <Topbar title="Procedime Gjyqësore" subtitle={scopedToSelf ? "Klientët tuaja në procedim gjyqësor" : "Procedime aktive dhe të mbyllura"} />

      {isMobile ? (
        <MScreen>
          <MSearch value={searchQuery} onChange={setSearchQuery} placeholder="Emër, nr. kredie ose gjykatë…" />
          <MTabs value={statusFilter} onChange={setStatusFilter} options={filterOptions.map((o) => ({ value: o.key, label: o.label }))} />
          <MChips>
            <DatePresetPicker label="Periudha" value={datePreset} customRange={datePreset === "custom" ? { from: dateFrom, to: dateTo } : undefined}
              onChange={(p, r) => { setDatePreset(p); setDateFrom(r.from); setDateTo(r.to); }} />
          </MChips>
          <div className="-mb-1 flex items-center justify-between px-1">
            <span className="text-[13px] text-gray-500">{meta && `${meta.total} procedime`}</span>
            <button type="button" aria-label="Rifresko" onClick={() => triggerRefresh(() => { mutate(); })} className="-mr-2 flex h-9 w-9 items-center justify-center text-gray-400">
              <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />
            </button>
          </div>

          {error && <MError message={error?.message ?? String(error)} onRetry={() => mutate()} />}
          {loading ? <MSkeleton rows={5} /> : filtered.length === 0 ? (
            <MCard className="pb-4">
              <MEmpty icon={Scale} title="Nuk ka procedime gjyqësore" text="Klientët e eskaluara në veprim gjyqësor do të shfaqen këtu." />
              {search && <div className="px-4"><ClientSearchFallback query={search} what="procedime" /></div>}
            </MCard>
          ) : (
            <>
              {filtered.map((lp: any) => (
                <ProceedingCard key={lp.id} lp={lp} showOfficer={!scopedToSelf}
                  onClick={() => router.push(`/cases/${lp.case?.id}?tab=Juridike`)} onEdit={() => openEdit(lp)} />
              ))}
              {meta && <MPager page={meta.page} pages={meta.pages} onPage={setPage} />}
            </>
          )}
          {can("legal:create") && <MFab icon={Plus} label="Procedim i Ri" onClick={() => setShowNew(true)} />}
        </MScreen>
      ) : (<>
      <div className="sticky top-14 z-10 bg-[#F4F5F7] px-4 md:px-6 pt-4 pb-3">
        {/* Filter bar */}
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <div className="relative flex-1 max-w-xs">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                <input value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Kërko emër, mbiemër, nr. kredie ose gjykatë…"
                  className="w-full pl-9 pr-3 py-1.5 text-[13px] border border-gray-200 rounded-lg bg-white focus:outline-none focus:border-brand-400" />
              </div>
              <DatePresetPicker label="Periudha" value={datePreset} onChange={(p, r) => { setDatePreset(p); setDateFrom(r.from); setDateTo(r.to); }} />
              {can("legal:create") && (
                <button onClick={() => setShowNew(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-brand-600 text-white rounded-lg text-[13px] font-medium hover:bg-brand-700 transition-colors ml-auto shrink-0">
                  <Plus size={14} /> Procedim i Ri
                </button>
              )}
            </div>
            <div className="flex border-b border-gray-200">
              {filterOptions.map(({ key, label }) => (
                <button key={key}
                  onClick={() => { setStatusFilter(key); }}
                  className={`px-3 py-2 text-[12px] font-medium whitespace-nowrap border-b-2 -mb-px transition-colors ${
                    statusFilter === key
                      ? "border-brand-600 text-brand-700"
                      : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                  }`}>
                  {label}
                </button>
              ))}
            </div>
          </div>
      </div>
      <div className="px-4 md:px-6 pb-6 space-y-5">

        <Card padding="none">
          <div className="px-5 pt-4 pb-3 border-b border-gray-100 flex items-center justify-between">
            <div>
              <h3 className="text-[13px] font-semibold text-gray-900">Regjistri i Çështjeve Gjyqësore</h3>
              {meta && <p className="text-[12px] text-gray-400">{meta.total} procedime</p>}
            </div>
            <button onClick={() => triggerRefresh(() => { mutate(); })} className="p-1.5 text-gray-400 hover:text-gray-600 transition-colors">
              <RefreshCw size={14} className={refreshing ? "animate-spin" : ""} />
            </button>
          </div>

          {error && (
            <div className="m-4 p-3 bg-red-50 border border-red-200 rounded-lg text-[13px] text-red-700">
              {error?.message ?? String(error)} — <button onClick={() => mutate()} className="underline">Riprovo</button>
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center h-48 gap-2 text-[13px] text-gray-400">
              <RefreshCw size={16} className="animate-spin" /> Duke ngarkuar…
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 px-6 text-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-gray-100 flex items-center justify-center">
                <Scale size={22} className="text-gray-400" />
              </div>
              <div>
                <div className="text-[13px] font-semibold text-gray-700 mb-1">Nuk ka procedime gjyqësore</div>
                {search && <ClientSearchFallback query={search} what="procedime" />}
                <div className="text-[12px] text-gray-400 max-w-xs">Klientët e eskaluara në veprim gjyqësor do të shfaqen këtu.</div>
              </div>
            </div>
          ) : (
            <>
              <Table>
                <Thead>
                  <tr>
                    <Th>Nr. Kredisë</Th>
                    <Th>Debitor</Th>
                    <Th>Institucioni</Th>
                    <Th>Gjykata/Përmbaruesi</Th>
                    <Th>Data e Inicimit</Th>
                    <Th>Data e Seancës</Th>
                    <Th>Seanca Tjetër</Th>
                    <Th>Vendimi</Th>
                    <Th>Statusi</Th>
                    {!scopedToSelf && <Th>Oficer</Th>}
                  </tr>
                </Thead>
                <Tbody>
                  {filtered.map((lp) => {
                    const statusLabel = STATUS_LABELS[lp.status] ?? formatEnum(lp.status);
                    const dotCls = STATUS_DOT[lp.status] ?? "bg-gray-300";
                    return (
                      <Tr key={lp.id} className="group" onClick={() => window.location.href = `/cases/${lp.case?.id}?tab=Juridike`}>
                        <Td className="whitespace-nowrap">
                          <span className="font-mono text-[12px] text-brand-600">{lp.case?.loan?.loanNumber ?? "—"}</span>
                          {lp.legalCaseNumber && <div className="text-[11px] text-gray-400 mt-0.5 font-mono">C.nr. {lp.legalCaseNumber.replace(/^c\.?\s*nr\.?\s*/i, "")}</div>}
                          {lp.legalCaseNumberP && <div className="text-[11px] text-gray-400 mt-0.5 font-mono">P.nr. {lp.legalCaseNumberP.replace(/^p\.?\s*nr\.?\s*/i, "")}</div>}
                        </Td>
                        <Td className="max-w-[200px]">
                          <div className="font-medium text-gray-900 truncate" title={lp.case?.loan?.borrower?.fullName ?? ""}>
                            {lp.case?.loan?.borrower?.fullName ?? "—"}
                          </div>
                          {lp.case?.loan?.borrower?.personalId && !lp.case.loan.borrower.personalId.startsWith("NOID-") && (
                            <div className="text-[11px] text-gray-400 tabular mt-0.5">{lp.case.loan.borrower.personalId}</div>
                          )}
                        </Td>
                        <Td className="whitespace-nowrap"><span className="text-gray-500">{lp.case?.loan?.institution?.shortName ?? "—"}</span></Td>
                        <Td className="max-w-[160px]">
                          <span className="text-gray-500 text-[12px] truncate block" title={lp.court ?? ""}>{lp.court ?? "—"}</span>
                        </Td>
                        <Td className="whitespace-nowrap">
                          <span className="tabular text-gray-500 text-[12px]">
                            {lp.initiationDate ? fmtDate(new Date(lp.initiationDate), "short") : "—"}
                          </span>
                        </Td>
                        <Td className="whitespace-nowrap">
                          <span className="tabular text-gray-500 text-[12px]">
                            {lp.hearingDate ? fmtDate(new Date(lp.hearingDate), "short") : "—"}
                          </span>
                        </Td>
                        <Td className="whitespace-nowrap">
                          <span className="tabular text-gray-500 text-[12px]">
                            {lp.nextHearingDate ? fmtDate(new Date(lp.nextHearingDate), "short") : "—"}
                          </span>
                        </Td>
                        <Td className="whitespace-nowrap">
                          {lp.judgmentAmount != null
                            ? <span className="font-semibold text-gray-800 tabular">{formatCurrency(Number(lp.judgmentAmount))}</span>
                            : <span className="text-gray-300">—</span>}
                        </Td>
                        <Td className="whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-gray-600">
                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotCls}`} />
                            {statusLabel}
                          </span>
                        </Td>
                        {!scopedToSelf && <Td className="whitespace-nowrap"><span className="text-gray-500 text-[12px]">{lp.case?.assignedOfficer?.fullName ?? "—"}</span></Td>}
                        <Td className="pr-6">
                          <button onClick={(e) => { e.stopPropagation(); openEdit(lp); }}
                            className="opacity-0 group-hover:opacity-100 transition-opacity p-1.5 text-gray-400 hover:text-gray-600 rounded-md hover:bg-gray-100">
                            <Pencil size={13} />
                          </button>
                        </Td>
                      </Tr>
                    );
                  })}
                </Tbody>
              </Table>

              {meta && meta.pages > 1 && (
                <div className="sticky bottom-0 bg-white px-5 py-3 border-t border-gray-100 rounded-b-xl">
                  <Pagination page={meta.page} pages={meta.pages} total={meta.total} perPage={25} scrollId="main-scroll" onPage={setPage} />
                </div>
              )}
            </>
          )}
        </Card>

      </div>
      </>)}

      {/* ── Edit Legal Proceeding modal ── */}
      {editLp && (
        <Modal onClose={() => setEditLp(null)} maxWidth="max-w-md">
          <ModalHeader title="Ndrysho Procedimin" subtitle={`${editLp.case?.loan?.loanNumber ?? ""} · ${editLp.case?.loan?.borrower ? `${editLp.case.loan.borrower.fullName}` : ""}`} onClose={() => setEditLp(null)} />
          <ModalBody className="space-y-4">
            {editError && <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-[13px] text-red-700">{editError}</div>}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-medium text-gray-400 uppercase tracking-wide mb-1.5 block">C.nr.</label>
                <input value={editCnr} onChange={(e) => setEditCnr(e.target.value)} placeholder="p.sh. C.nr.123/2026"
                  className="w-full px-3 py-2 text-[13px] border border-gray-200 rounded-lg focus:outline-none focus:border-brand-400" />
              </div>
              <div>
                <label className="text-[11px] font-medium text-gray-400 uppercase tracking-wide mb-1.5 block">P.nr.</label>
                <input value={editPnr} onChange={(e) => setEditPnr(e.target.value)} placeholder="p.sh. P.nr.456/2026"
                  className="w-full px-3 py-2 text-[13px] border border-gray-200 rounded-lg focus:outline-none focus:border-brand-400" />
              </div>
            </div>
            <div>
              <label className="text-[11px] font-medium text-gray-400 uppercase tracking-wide mb-1.5 block">Statusi</label>
              <Select value={editStatus} onChange={setEditStatus} placeholder="Pa ndryshim" clearable
                options={Object.entries(STATUS_LABELS).map(([value, label]) => ({ value, label }))} />
            </div>
            <div className="grid grid-cols-2 gap-3 items-end">
              <div>
                <label className="text-[11px] font-medium text-gray-400 uppercase tracking-wide mb-1.5 block">Data e Seancës Tjetër</label>
                <DatePicker value={editNextHearing} onChange={setEditNextHearing} placeholder="Zgjidhni datën" />
              </div>
              <div>
                <label className="text-[11px] font-medium text-gray-400 uppercase tracking-wide mb-1.5 block">Data e Vendimit</label>
                <DatePicker value={editJudgmentDate} onChange={setEditJudgmentDate} placeholder="Zgjidhni datën" />
              </div>
            </div>
            <div>
              <label className="text-[11px] font-medium text-gray-400 uppercase tracking-wide mb-1.5 block">Shuma e Vendimit (EUR)</label>
              <input type="number" min="0" step="0.01" value={editJudgmentAmount}
                onChange={(e) => setEditJudgmentAmount(e.target.value)}
                placeholder="0.00"
                className="w-full px-3 py-2 text-[13px] border border-gray-200 rounded-lg focus:outline-none focus:border-brand-400" />
            </div>
            <div>
              <label className="text-[11px] font-medium text-gray-400 uppercase tracking-wide mb-1.5 block">Shënime</label>
              <textarea value={editNotes} onChange={(e) => setEditNotes(e.target.value)} rows={3}
                placeholder="Shënime shtesë…"
                className="w-full px-3 py-2 text-[13px] border border-gray-200 rounded-lg focus:outline-none focus:border-brand-400 resize-none" />
            </div>
          </ModalBody>
          <ModalFooter onClose={() => setEditLp(null)} onConfirm={saveEdit} confirmLabel={editSaving ? "Duke ruajtur…" : "Ruaj Ndryshimet"} loading={editSaving} variant="brand" />
        </Modal>
      )}
    </div>
  );
}
