"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Topbar from "@/components/layout/Topbar";
import { importApi } from "@/lib/api";
import {
  Upload, Download, CheckCircle, XCircle, AlertTriangle,
  FileSpreadsheet, Clock, RotateCcw, ChevronDown, ChevronUp,
  Copy, Check, X, RefreshCw, Info, ChevronRight, History,
  Pencil, ArrowRightLeft, Activity, CreditCard, Users,
} from "lucide-react";
import { Modal, ModalHeader, ModalBody, ModalFooter } from "@/components/ui/Modal";
import { downloadExcel } from "@/lib/exportExcel";

// ── Helpers ────────────────────────────────────────────────────────────────────

function fmt(n: number) { return n.toLocaleString("sq-AL"); }
function fmtDate(d: string | Date) {
  return new Date(d).toLocaleString("sq-AL", {
    day: "2-digit", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

const IMPORT_TYPE_LABELS: Record<string, string> = {
  PORTFOLIO:   "Import Klientësh",
  ACTIVITIES:  "Import Aktivitetesh",
  PAYMENTS:    "Import Pagesash",
  BALANCES:    "Import Bilancesh",
  BULK_UPDATE: "Ndryshime të Pjesshme",
};

const IMPORT_TYPE_COLORS: Record<string, string> = {
  PORTFOLIO:   "bg-brand-50 text-brand-700 border-brand-200",
  ACTIVITIES:  "bg-blue-50 text-blue-700 border-blue-200",
  PAYMENTS:    "bg-emerald-50 text-emerald-700 border-emerald-200",
  BALANCES:    "bg-amber-50 text-amber-700 border-amber-200",
  BULK_UPDATE: "bg-purple-50 text-purple-700 border-purple-200",
};

// ── Copy button ────────────────────────────────────────────────────────────────

function CopyBtn({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  function copy() {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }
  return (
    <button onClick={copy} title="Kopjo"
      className="ml-1 p-0.5 rounded text-gray-300 hover:text-brand-500 transition-colors shrink-0">
      {copied ? <Check size={11} className="text-emerald-500" /> : <Copy size={11} />}
    </button>
  );
}

// ── Field guide ────────────────────────────────────────────────────────────────

type FieldDef = { name: string; required: boolean; desc: string };

function FieldGuide({ fields, color = "gray" }: { fields: FieldDef[]; color?: "blue" | "emerald" | "brand" | "gray" }) {
  const [open, setOpen] = useState(false);
  const accent = {
    blue:    { btn: "text-blue-600 hover:bg-blue-50",    badge: "bg-blue-50 text-blue-700 border-blue-200",    opt: "bg-gray-100 text-gray-500" },
    emerald: { btn: "text-emerald-600 hover:bg-emerald-50", badge: "bg-emerald-50 text-emerald-700 border-emerald-200", opt: "bg-gray-100 text-gray-500" },
    brand:   { btn: "text-brand-600 hover:bg-brand-50",  badge: "bg-brand-50 text-brand-700 border-brand-200", opt: "bg-gray-100 text-gray-500" },
    gray:    { btn: "text-gray-600 hover:bg-gray-50",    badge: "bg-gray-100 text-gray-600 border-gray-200",   opt: "bg-gray-100 text-gray-500" },
  }[color];

  return (
    <div className="border border-gray-200 rounded-xl overflow-hidden">
      <button onClick={() => setOpen(v => !v)}
        className={`w-full flex items-center justify-between px-4 py-2.5 text-left bg-white transition-colors ${accent.btn}`}>
        <div className="flex items-center gap-2">
          <Info size={13} className="shrink-0" />
          <span className="text-[12px] font-semibold">Udhëzues i fushave</span>
          <span className="text-[11px] text-gray-400 hidden sm:inline">— çfarë shkruhet në secilën kolonë</span>
        </div>
        {open ? <ChevronUp size={13} className="text-gray-400 shrink-0" /> : <ChevronDown size={13} className="text-gray-400 shrink-0" />}
      </button>
      {open && (
        <div className="border-t border-gray-100">
          <div className="grid grid-cols-1 divide-y divide-gray-50">
            {fields.map(f => (
              <div key={f.name} className="flex items-start gap-3 px-4 py-2.5 bg-white hover:bg-gray-50/60 transition-colors">
                <code className="text-[11px] font-mono font-semibold text-gray-700 mt-0.5 shrink-0 min-w-[140px]">{f.name}</code>
                <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border mt-0.5 shrink-0 ${f.required ? accent.badge : accent.opt}`}>
                  {f.required ? "E detyrueshme" : "Opsionale"}
                </span>
                <span className="text-[12px] text-gray-500 leading-snug">{f.desc}</span>
              </div>
            ))}
          </div>
          <div className="px-4 py-2.5 bg-gray-50 border-t border-gray-100 flex items-center gap-1.5">
            <span className="text-[11px] text-gray-400">Formati i datave:</span>
            <code className="text-[11px] font-mono text-gray-600">YYYY-MM-DD</code>
            <span className="text-[11px] text-gray-400">ose</span>
            <code className="text-[11px] font-mono text-gray-600">DD/MM/YYYY</code>
            <span className="text-[11px] text-gray-400">· p.sh.</span>
            <code className="text-[11px] font-mono text-gray-600">2024-03-15</code>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Upload zone ────────────────────────────────────────────────────────────────

function UploadZone({ onFile }: { onFile: (f: File) => void }) {
  const [drag, setDrag] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const handle = useCallback((f: File | null | undefined) => { if (f) onFile(f); }, [onFile]);

  return (
    <div
      onClick={() => inputRef.current?.click()}
      onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => { e.preventDefault(); setDrag(false); handle(e.dataTransfer.files[0]); }}
      className={`flex flex-col items-center justify-center gap-3 border-2 border-dashed rounded-xl px-6 py-10 cursor-pointer transition-all select-none flex-1
        ${drag ? "border-brand-400 bg-brand-50" : "border-gray-200 bg-gray-50 hover:border-brand-300 hover:bg-brand-50/50"}`}
    >
      <input ref={inputRef} type="file" accept=".csv,.xls,.xlsx" className="hidden"
        onChange={(e) => handle(e.target.files?.[0])} />
      <div className={`w-11 h-11 rounded-xl flex items-center justify-center transition-colors ${drag ? "bg-brand-100" : "bg-white border border-gray-200"}`}>
        <Upload size={18} className={drag ? "text-brand-600" : "text-gray-400"} />
      </div>
      <div className="text-center">
        <p className="text-[13px] font-semibold text-gray-700">Tërhiq skedarin këtu ose kliko për ta zgjedhur</p>
        <p className="text-[12px] text-gray-400 mt-0.5">Excel ose CSV · maks. 50 MB</p>
      </div>
    </div>
  );
}

// ── Result panel ───────────────────────────────────────────────────────────────

function ResultPanel({ result, onReset, successLabel = "klient" }: { result: any; onReset: () => void; successLabel?: string }) {
  const [showErrors, setShowErrors] = useState(false);
  const hasErrors = result.errors?.length > 0;
  const allFailed = result.succeeded === 0 && result.failed > 0;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: "Gjithsej",    val: result.total,     color: "text-gray-900",    bg: "bg-white" },
          { label: "Importuar",   val: result.succeeded, color: "text-emerald-700", bg: "bg-emerald-50" },
          { label: "Anashkaluar", val: result.skipped,   color: "text-amber-700",   bg: "bg-amber-50" },
          { label: "Gabime",      val: result.failed,    color: "text-red-700",     bg: "bg-red-50" },
        ].map(({ label, val, color, bg }) => (
          <div key={label} className={`${bg} rounded-xl border border-gray-200 px-4 py-3`}
            style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
            <div className="text-[10px] font-semibold uppercase tracking-wide text-gray-400 mb-1">{label}</div>
            <div className={`text-[24px] font-bold tabular ${color}`}>{fmt(val ?? 0)}</div>
          </div>
        ))}
      </div>

      {allFailed ? (
        <div className="flex items-start gap-3 p-4 bg-red-50 border border-red-200 rounded-xl">
          <XCircle size={15} className="text-red-500 shrink-0 mt-0.5" />
          <div>
            <p className="text-[13px] font-semibold text-red-800">Importi dështoi</p>
            <p className="text-[12px] text-red-600 mt-0.5">Të gjitha rreshtat kishin gabime. Kontrolloni se po përdorni modelin e saktë.</p>
          </div>
        </div>
      ) : (
        <div className="flex items-start gap-3 p-4 bg-emerald-50 border border-emerald-200 rounded-xl">
          <CheckCircle size={15} className="text-emerald-500 shrink-0 mt-0.5" />
          <div>
            <p className="text-[13px] font-semibold text-emerald-800">
              {fmt(result.succeeded)} {successLabel}{result.succeeded !== 1 ? "ë" : ""} u shtuan me sukses
            </p>
            {(result.skipped ?? 0) > 0 && (
              <p className="text-[12px] text-emerald-600 mt-0.5">{fmt(result.skipped)} anashkaluar — ekzistonin tashmë.</p>
            )}
          </div>
        </div>
      )}

      {hasErrors && (
        <div className="border border-red-200 rounded-xl overflow-hidden">
          <button onClick={() => setShowErrors(v => !v)}
            className="w-full flex items-center justify-between px-4 py-3 bg-red-50 hover:bg-red-100 transition-colors text-left">
            <div className="flex items-center gap-2">
              <XCircle size={14} className="text-red-500" />
              <span className="text-[13px] font-semibold text-red-800">{fmt(result.errors.length)} rresht me gabime</span>
            </div>
            {showErrors ? <ChevronUp size={14} className="text-red-400" /> : <ChevronDown size={14} className="text-red-400" />}
          </button>
          {showErrors && (
            <div className="divide-y divide-red-100 max-h-72 overflow-y-auto">
              {result.errors.map((e: any, i: number) => (
                <div key={i} className="px-4 py-2.5 bg-white">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="text-[11px] font-mono bg-red-50 text-red-600 px-1.5 py-0.5 rounded">Rreshti {e.row ?? e.rowNumber}</span>
                    {(e.ref || e.loan_number) && !String(e.ref ?? e.loan_number).startsWith("row-") && (
                      <span className="text-[11px] text-gray-400 font-mono">{e.ref ?? e.loan_number}</span>
                    )}
                  </div>
                  <p className="text-[12px] text-gray-700">{e.error ?? e.errorMessage}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <button onClick={onReset}
        className="flex items-center gap-2 px-4 py-2.5 bg-brand-600 text-white rounded-lg text-[13px] font-medium hover:bg-brand-700 transition-colors">
        <RotateCcw size={13} /> Import tjetër
      </button>
    </div>
  );
}

// ── Status badge ───────────────────────────────────────────────────────────────

function StatusBadge({ status, allSkipped }: { status: string; allSkipped?: boolean }) {
  if (allSkipped && status === "COMPLETED") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-700">
        <span className="w-1.5 h-1.5 rounded-full bg-amber-400" /> Anashkaluar
      </span>
    );
  }
  const map: Record<string, { label: string; color: string; dot: string }> = {
    COMPLETED:    { label: "Përfunduar",    color: "bg-emerald-50 text-emerald-700", dot: "bg-emerald-500" },
    FAILED:       { label: "Dështuar",      color: "bg-red-50 text-red-600",         dot: "bg-red-400" },
    PROCESSING:   { label: "Duke procesuar",color: "bg-amber-50 text-amber-700",     dot: "bg-amber-500 animate-pulse" },
    PENDING:      { label: "Në pritje",     color: "bg-gray-100 text-gray-600",      dot: "bg-gray-400" },
    ROLLED_BACK:  { label: "I anuluar",     color: "bg-gray-100 text-gray-500",      dot: "bg-gray-400" },
  };
  const m = map[status] ?? map.PENDING;
  return (
    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium ${m.color}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${m.dot}`} /> {m.label}
    </span>
  );
}

// ── Type badge ─────────────────────────────────────────────────────────────────

function TypeBadge({ importType }: { importType: string }) {
  const label = IMPORT_TYPE_LABELS[importType] ?? importType;
  const color = IMPORT_TYPE_COLORS[importType] ?? "bg-gray-100 text-gray-600 border-gray-200";
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${color}`}>
      {label}
    </span>
  );
}

// ── Rollback modal ─────────────────────────────────────────────────────────────

type RollbackCheckResult = {
  canRollback: boolean;
  importType?: string;
  reason?: string | null;
  deletableCount?: number;
  skippedCount?: number;
  totalCases?: number;
  cases?: string[];
};

type RollbackState =
  | { phase: "checking" }
  | { phase: "blocked"; reason: string }
  | { phase: "confirm"; check: RollbackCheckResult }
  | { phase: "deleting" }
  | { phase: "done"; deleted: number; skipped: number; importType: string }
  | { phase: "error"; message: string };

function rollbackConfirmText(check: RollbackCheckResult): { title: string; body: string; buttonLabel: string } {
  if (check.importType === "ACTIVITIES") {
    return {
      title: `Do të fshihen ${check.deletableCount} aktivitete`,
      body: "Aktivitetet e importuara do të shënohen si të fshira. Premtimet e lidhura me to do të anulohen.",
      buttonLabel: "Po, fshi aktivitetet",
    };
  }
  if (check.importType === "PAYMENTS") {
    return {
      title: `Do të fshihen ${check.deletableCount} pagesa`,
      body: "Pagesat e importuara do të shënohen si të fshira. Ky veprim nuk i fshin fizikisht nga baza e të dhënave.",
      buttonLabel: "Po, fshi pagesat",
    };
  }
  // PORTFOLIO
  const skipped = check.skippedCount ?? 0;
  const skippedNote = skipped > 0
    ? ` ${skipped} rast${skipped !== 1 ? "e" : ""} me ndryshime manuale pas importit do të ruhen.`
    : "";
  return {
    title: `Do të fshihen ${check.deletableCount} klientë dhe kreditë e tyre`,
    body: `Ky veprim është i pakthyeshëm. Klientët e importuara nga ky skedar do të fshihen përgjithmonë.${skippedNote}`,
    buttonLabel: "Po, fshi klientët",
  };
}

function rollbackDoneText(importType: string, deleted: number, skipped: number): string {
  if (importType === "ACTIVITIES") return `${deleted} aktivitete u fshinë me sukses.`;
  if (importType === "PAYMENTS")   return `${deleted} pagesa u anuluan me sukses.`;
  const s = skipped > 0 ? ` ${skipped} raste u ruajtën sepse kishin ndryshime manuale.` : "";
  return `${deleted} klientë u fshinë me sukses.${s}`;
}

function RollbackModal({ job, onClose, onSuccess }: { job: any; onClose: () => void; onSuccess: () => void }) {
  const [state, setState] = useState<RollbackState>({ phase: "checking" });

  useEffect(() => {
    importApi.rollbackCheck(job.id)
      .then((r: RollbackCheckResult) => {
        if (r.canRollback) {
          setState({ phase: "confirm", check: r });
        } else {
          setState({ phase: "blocked", reason: r.reason ?? "Rollback i bllokuar" });
        }
      })
      .catch((e: any) => setState({ phase: "error", message: e.message ?? "Gabim gjatë kontrollit" }));
  }, [job.id]);

  async function confirm() {
    setState({ phase: "deleting" });
    try {
      const r = await importApi.rollback(job.id);
      setState({ phase: "done", deleted: r.deleted ?? 0, skipped: r.skipped ?? 0, importType: r.importType ?? job.importType });
      setTimeout(() => { onSuccess(); onClose(); }, 2200);
    } catch (e: any) {
      setState({ phase: "error", message: e.message ?? "Gabim gjatë anulimit" });
    }
  }

  const confirmTexts = state.phase === "confirm" ? rollbackConfirmText(state.check) : null;

  return (
    <Modal onClose={onClose} maxWidth="max-w-md">
      <ModalHeader title="Anulo Importin" subtitle={job.fileName} onClose={onClose} icon={<div className="w-8 h-8 rounded-lg bg-red-50 flex items-center justify-center shrink-0"><RotateCcw size={15} className="text-red-500" /></div>} />
      <ModalBody>
        {state.phase === "checking" && (
          <div className="flex items-center gap-3 py-4">
            <RefreshCw size={16} className="animate-spin text-brand-500 shrink-0" />
            <span className="text-[13px] text-gray-600">Duke kontrolluar nëse anulimi është i mundshëm…</span>
          </div>
        )}
        {state.phase === "blocked" && (
          <div className="space-y-3">
            <div className="flex items-start gap-3 p-3.5 bg-amber-50 border border-amber-200 rounded-xl">
              <AlertTriangle size={15} className="text-amber-500 shrink-0 mt-0.5" />
              <div>
                <p className="text-[13px] font-semibold text-amber-800 mb-1">Anulimi nuk është i mundshëm</p>
                <p className="text-[12px] text-amber-700 leading-relaxed">{state.reason}</p>
              </div>
            </div>
          </div>
        )}
        {state.phase === "confirm" && confirmTexts && (
          <div className="space-y-3">
            <div className="flex items-start gap-3 p-3.5 bg-red-50 border border-red-200 rounded-xl">
              <AlertTriangle size={15} className="text-red-500 shrink-0 mt-0.5" />
              <div>
                <p className="text-[13px] font-semibold text-red-800 mb-1">{confirmTexts.title}</p>
                <p className="text-[12px] text-red-700 leading-relaxed">{confirmTexts.body}</p>
              </div>
            </div>
            {(state.check.skippedCount ?? 0) > 0 && (
              <div className="flex items-start gap-2.5 p-3 bg-amber-50 border border-amber-200 rounded-xl">
                <AlertTriangle size={13} className="text-amber-500 shrink-0 mt-0.5" />
                <p className="text-[12px] text-amber-700">
                  <strong>{state.check.skippedCount} raste</strong> nuk do të fshihen sepse kanë aktivitete ose pagesa të shtuara manualisht pas importit.
                </p>
              </div>
            )}
            {state.check.importType === "PORTFOLIO" && (state.check.cases?.length ?? 0) > 0 && (
              <div className="border border-gray-100 rounded-xl overflow-hidden">
                <div className="px-3 py-2 bg-gray-50 border-b border-gray-100">
                  <span className="text-[11px] font-semibold text-gray-500 uppercase tracking-wide">Klientët që do të fshihen</span>
                </div>
                <div className="divide-y divide-gray-50 max-h-32 overflow-y-auto">
                  {state.check.cases!.map((ref) => (
                    <div key={ref} className="px-3 py-1.5 text-[12px] font-mono text-gray-700">{ref}</div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
        {state.phase === "deleting" && (
          <div className="flex items-center gap-3 py-4">
            <RefreshCw size={16} className="animate-spin text-red-500 shrink-0" />
            <span className="text-[13px] text-gray-600">Duke procesuar anulimin…</span>
          </div>
        )}
        {state.phase === "done" && (
          <div className="flex items-center gap-3 p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl">
            <CheckCircle size={15} className="text-emerald-500 shrink-0" />
            <p className="text-[13px] font-semibold text-emerald-800">
              {rollbackDoneText(state.importType, state.deleted, state.skipped)}
            </p>
          </div>
        )}
        {state.phase === "error" && (
          <div className="flex items-start gap-3 p-3.5 bg-red-50 border border-red-200 rounded-xl">
            <XCircle size={15} className="text-red-500 shrink-0 mt-0.5" />
            <p className="text-[13px] text-red-700">{state.message}</p>
          </div>
        )}
      </ModalBody>
      {(state.phase === "blocked" || state.phase === "error") && (
        <ModalFooter onClose={onClose} cancelLabel="Mbyll" variant="none" />
      )}
      {state.phase === "confirm" && confirmTexts && (
        <ModalFooter onClose={onClose} onConfirm={confirm} confirmLabel={confirmTexts.buttonLabel} variant="danger" />
      )}
    </Modal>
  );
}

// ── History row ────────────────────────────────────────────────────────────────

function HistoryRow({ job, onRollback, showType }: { job: any; onRollback: () => void; showType?: boolean }) {
  const [open, setOpen] = useState(false);
  const [showRollback, setShowRollback] = useState(false);
  const hasErrors = job.errors?.length > 0;
  const skippedRows = job.skippedRows ?? (job.totalRows - job.successfulRows - job.failedRows);
  const allSkipped = job.status === "COMPLETED" && (job.successfulRows ?? 0) === 0 && skippedRows > 0 && (job.failedRows ?? 0) === 0;
  const allFailed  = job.status === "COMPLETED" && (job.successfulRows ?? 0) === 0 && (job.failedRows ?? 0) > 0;
  const rollbackableTypes = ["PORTFOLIO", "ACTIVITIES", "PAYMENTS"];
  const canShowRollback = job.status === "COMPLETED" && (job.successfulRows ?? 0) > 0 && rollbackableTypes.includes(job.importType);
  const canExpand = hasErrors || allSkipped || allFailed;

  return (
    <>
      {showRollback && (
        <RollbackModal job={job} onClose={() => setShowRollback(false)} onSuccess={onRollback} />
      )}
      <div className="border border-gray-200 rounded-xl overflow-hidden bg-white" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}>
        <div className="flex items-center gap-3 px-4 py-3">
          <FileSpreadsheet size={15} className="text-gray-400 shrink-0" />
          <div className="flex-1 min-w-0 cursor-pointer" onClick={() => canExpand && setOpen(v => !v)}>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[13px] font-medium text-gray-900 truncate">{job.fileName}</span>
              {showType && job.importType && <TypeBadge importType={job.importType} />}
            </div>
            <div className="text-[11px] text-gray-400 mt-0.5">
              {fmtDate(job.createdAt)} · {job.uploadedBy?.fullName ?? "—"}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden md:flex items-center gap-3 text-[12px]">
              <span className="text-emerald-600 font-semibold">{fmt(job.successfulRows)} ✓</span>
              {(job.failedRows ?? 0) > 0 && <span className="text-red-500 font-semibold">{fmt(job.failedRows)} gabime</span>}
              {skippedRows > 0 && <span className="text-amber-600">{fmt(skippedRows)} anashkaluar</span>}
            </div>
            <StatusBadge status={job.status} allSkipped={allSkipped} />
            {canShowRollback && (
              <button onClick={() => setShowRollback(true)} title="Anulo importin"
                className="flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-gray-500 bg-gray-50 hover:bg-red-50 hover:text-red-600 border border-gray-200 hover:border-red-200 rounded-lg transition-all">
                <RotateCcw size={11} /> Anulo
              </button>
            )}
            {canExpand && (
              <button onClick={() => setOpen(v => !v)} className="text-gray-400 hover:text-gray-600 p-0.5">
                {open ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              </button>
            )}
          </div>
        </div>
        {open && (
          <>
            {allSkipped && (
              <div className="border-t border-amber-100 px-4 py-3 bg-amber-50/40 flex items-start gap-2">
                <AlertTriangle size={13} className="text-amber-500 shrink-0 mt-0.5" />
                <p className="text-[12px] text-amber-800">
                  Asnjë rekord i ri nuk u shtua — të gjitha <strong>{fmt(skippedRows)}</strong> rreshtat ekzistonin tashmë.
                </p>
              </div>
            )}
            {allFailed && (
              <div className="border-t border-red-100 px-4 py-3 bg-red-50/40 flex items-start gap-2">
                <XCircle size={13} className="text-red-500 shrink-0 mt-0.5" />
                <p className="text-[12px] text-red-800">
                  Të gjitha <strong>{fmt(job.failedRows)}</strong> rreshtat dështuan. Sigurohuni që po përdorni modelin e saktë.
                </p>
              </div>
            )}
            {hasErrors && (
              <div className="border-t border-red-100 divide-y divide-red-50 max-h-48 overflow-y-auto bg-red-50/30">
                {job.errors.map((e: any, i: number) => (
                  <div key={i} className="px-4 py-2 flex items-start gap-2">
                    <span className="text-[11px] font-mono bg-red-100 text-red-600 px-1.5 py-0.5 rounded shrink-0 mt-0.5">
                      Rreshti {e.rowNumber}
                    </span>
                    <p className="text-[12px] text-gray-700">{e.errorMessage}</p>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}

// ── Mini history list (used at bottom of each section tab) ────────────────────

function MiniHistory({ jobs, loading, onRollback, emptyLabel }: {
  jobs: any[]; loading: boolean; onRollback: () => void; emptyLabel?: string;
}) {
  const [showAll, setShowAll] = useState(false);
  const LIMIT = 5;
  const visible = showAll ? jobs : jobs.slice(0, LIMIT);

  return (
    <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
      <div className="flex items-center gap-2.5 px-5 py-3.5 border-b border-gray-100">
        <History size={14} className="text-gray-400" />
        <span className="text-[13px] font-semibold text-gray-700">Historiku i Importeve</span>
        {!loading && jobs.length > 0 && (
          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-gray-100 text-gray-500">{jobs.length}</span>
        )}
      </div>
      <div className="p-4 space-y-2">
        {loading ? (
          [0, 1, 2].map(i => <div key={i} className="h-12 bg-gray-100 rounded-xl animate-pulse" />)
        ) : jobs.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <FileSpreadsheet size={24} className="text-gray-200 mb-2" />
            <p className="text-[12px] text-gray-400">{emptyLabel ?? "Asnjë import i regjistruar"}</p>
          </div>
        ) : (
          <>
            {visible.map(j => <HistoryRow key={j.id} job={j} onRollback={onRollback} />)}
            {jobs.length > LIMIT && (
              <button onClick={() => setShowAll(v => !v)}
                className="flex items-center gap-1.5 text-[12px] text-gray-500 hover:text-gray-700 transition-colors px-1 mt-1">
                {showAll
                  ? <><ChevronUp size={13} /> Shfaq më pak</>
                  : <><ChevronDown size={13} /> Shfaq të gjitha ({jobs.length})</>}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// ── Reference codes panel (inline) ────────────────────────────────────────────

function ReferenceCodes({ data }: { data: { officers: any[]; institutions: any[]; cities: any[] } | null }) {
  const [tab, setTab] = useState<"officers" | "institutions" | "cities">("officers");
  if (!data) return <div className="px-5 py-4 text-[12px] text-gray-400">Duke ngarkuar…</div>;

  return (
    <div className="border-t border-gray-100">
      <div className="flex border-b border-gray-100 px-5">
        {([
          { key: "officers",      label: `Zyrtarët (${data.officers.length})` },
          { key: "institutions",  label: `Bankat (${data.institutions.length})` },
          { key: "cities",        label: `Qytetet (${data.cities.length})` },
        ] as const).map(({ key, label }) => (
          <button key={key} onClick={() => setTab(key)}
            className={`px-3 py-2.5 text-[12px] font-medium whitespace-nowrap border-b-2 -mb-px transition-colors ${
              tab === key ? "border-brand-600 text-brand-700" : "border-transparent text-gray-500 hover:text-gray-700"
            }`}>
            {label}
          </button>
        ))}
      </div>
      <div className="p-5 max-h-72 overflow-y-auto">
        {tab === "officers" && (
          <>
            <p className="text-[11px] text-gray-400 mb-3">
              Vendosni <strong className="text-gray-600">kodin numerik</strong> në kolonën{" "}
              <span className="font-mono bg-gray-100 px-1 rounded text-[10px]">collection_officer</span> të templateit.
            </p>
            <div className="divide-y divide-gray-50 border border-gray-100 rounded-xl overflow-hidden">
              {data.officers.map((o, idx) => (
                <div key={o.id} className="flex items-center px-3 py-2 hover:bg-gray-50 gap-3">
                  <div className="w-7 h-7 rounded-lg bg-brand-50 border border-brand-100 flex items-center justify-center shrink-0">
                    <span className="text-brand-700 text-[11px] font-bold tabular">{o.userCode ?? idx + 1}</span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[13px] font-medium text-gray-800">{o.fullName}</div>
                    <div className="text-[11px] text-gray-400">{o.office?.name ?? ""} · {o.role}</div>
                  </div>
                  <CopyBtn text={String(o.userCode ?? idx + 1)} />
                </div>
              ))}
            </div>
          </>
        )}
        {tab === "institutions" && (
          <>
            <p className="text-[11px] text-gray-400 mb-3">
              Vendosni <strong className="text-gray-600">kodin numerik</strong> në kolonën{" "}
              <span className="font-mono bg-gray-100 px-1 rounded text-[10px]">institution_name</span> të templateit.
            </p>
            <div className="divide-y divide-gray-50 border border-gray-100 rounded-xl overflow-hidden">
              {data.institutions.map((inst: any) => (
                <div key={inst.id} className="flex items-center px-3 py-2 hover:bg-gray-50 gap-3">
                  <div className="w-8 h-8 rounded-lg bg-brand-50 border border-brand-100 flex items-center justify-center shrink-0">
                    <span className="text-brand-700 text-[11px] font-bold tabular">{inst.code}</span>
                  </div>
                  <span className="flex-1 text-[13px] text-gray-800">{inst.name}</span>
                  <span className="text-[11px] text-gray-400 font-mono">{inst.shortName}</span>
                  <CopyBtn text={String(inst.code)} />
                </div>
              ))}
            </div>
          </>
        )}
        {tab === "cities" && (
          <>
            <p className="text-[11px] text-gray-400 mb-3">
              Vendosni <strong className="text-gray-600">kodin numerik</strong> në kolonën{" "}
              <span className="font-mono bg-gray-100 px-1 rounded text-[10px]">city</span> të templateit.
            </p>
            <div className="divide-y divide-gray-50 border border-gray-100 rounded-xl overflow-hidden">
              {data.cities.map((city: any) => (
                <div key={city.id} className="flex items-center px-3 py-2 hover:bg-gray-50 gap-3">
                  <div className="w-8 h-8 rounded-lg bg-brand-50 border border-brand-100 flex items-center justify-center shrink-0">
                    <span className="text-brand-700 text-[11px] font-bold tabular">{city.code}</span>
                  </div>
                  <span className="flex-1 text-[13px] text-gray-800">{city.name}</span>
                  <CopyBtn text={String(city.code)} />
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ── Small upload card ──────────────────────────────────────────────────────────

function UploadCard({
  onUpload, onDone, successLabel,
}: {
  onUpload: (file: File) => Promise<{ total: number; succeeded: number; failed: number; errors: { row: number; ref: string; error: string }[] }>;
  onDone?: () => void;
  successLabel?: string;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState<{ total: number; succeeded: number; failed: number; errors: { row: number; ref: string; error: string }[] } | null>(null);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  function reset() { setFile(null); setResult(null); setError(""); }

  async function submit() {
    if (!file) return;
    setUploading(true); setResult(null); setError("");
    try {
      const r = await onUpload(file);
      setResult(r);
      setFile(null);
      onDone?.();
    } catch (e: any) {
      setError(e.message ?? "Ndodhi një gabim.");
    } finally { setUploading(false); }
  }

  if (result) {
    return (
      <div className="space-y-3">
        <div className={`flex items-start gap-2.5 p-3.5 rounded-xl border ${result.failed === 0 ? "bg-emerald-50 border-emerald-200" : "bg-amber-50 border-amber-200"}`}>
          {result.failed === 0
            ? <CheckCircle size={15} className="text-emerald-500 mt-0.5 shrink-0" />
            : <AlertTriangle size={15} className="text-amber-500 mt-0.5 shrink-0" />}
          <div className="text-[12px] text-gray-700 space-y-0.5">
            <div><span className="font-semibold text-emerald-700">{result.succeeded}</span> {successLabel ?? "rreshta"} u regjistruan me sukses</div>
            {result.failed > 0 && <div><span className="font-semibold text-amber-700">{result.failed}</span> rreshta dështuan</div>}
            <div className="text-gray-400">Gjithsej: {result.total}</div>
          </div>
        </div>
        {result.errors.length > 0 && (
          <div className="max-h-40 overflow-y-auto border border-red-100 rounded-xl bg-red-50 p-3 space-y-1">
            {result.errors.slice(0, 50).map((e, i) => (
              <div key={i} className="text-[11px] text-red-700">
                <span className="font-mono font-semibold">Rreshti {e.row} ({e.ref}):</span> {e.error}
              </div>
            ))}
            {result.errors.length > 50 && <div className="text-[11px] text-red-400">... dhe {result.errors.length - 50} gabime të tjera</div>}
          </div>
        )}
        <button onClick={reset} className="w-full py-2 text-[12px] text-gray-500 hover:text-gray-700 border border-gray-200 rounded-lg transition-colors">
          Importo skedar tjetër
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col flex-1 space-y-3">
      {!file ? (
        <div
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) setFile(f); }}
          className="flex flex-col flex-1 items-center justify-center gap-2 border-2 border-dashed border-gray-200 bg-gray-50 rounded-xl px-4 py-10 cursor-pointer hover:border-brand-300 hover:bg-brand-50/40 transition-all">
          <input ref={inputRef} type="file" accept=".xlsx,.xls,.csv" className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) setFile(f); }} />
          <Upload size={18} className="text-gray-300" />
          <p className="text-[12px] text-gray-500">Tërhiq ose kliko për të zgjedhur</p>
          <p className="text-[11px] text-gray-400">Excel ose CSV</p>
        </div>
      ) : (
        <div className="flex items-center gap-3 p-3 border border-brand-200 bg-brand-50 rounded-xl">
          <FileSpreadsheet size={15} className="text-brand-600 shrink-0" />
          <span className="flex-1 text-[12px] font-medium text-gray-800 truncate">{file.name}</span>
          <button onClick={() => setFile(null)} className="text-[11px] text-gray-400 hover:text-gray-600 shrink-0">Ndrysho</button>
        </div>
      )}
      {error && (
        <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-xl">
          <XCircle size={13} className="text-red-500 shrink-0 mt-0.5" />
          <p className="text-[12px] text-red-700">{error}</p>
        </div>
      )}
      {file && (
        <button onClick={submit} disabled={uploading}
          className="w-full flex items-center justify-center gap-2 py-2.5 bg-brand-600 hover:bg-brand-700 disabled:opacity-60 text-white rounded-xl text-[13px] font-semibold transition-colors">
          {uploading
            ? <><RefreshCw size={14} className="animate-spin" /> Duke importuar…</>
            : <><Upload size={14} /> Importo</>}
        </button>
      )}
    </div>
  );
}

// ── Section card wrapper ───────────────────────────────────────────────────────

type SectionAccent = {
  iconBg: string;
  iconBorder: string;
  iconText: string;
  btn: string;
  btnHover: string;
  btnBorder: string;
  btnBorderHover: string;
  btnText: string;
  btnTextHover: string;
  uploadBorder: string;
  uploadBg: string;
  uploadIcon: string;
};

const ACCENTS: Record<"brand" | "blue" | "emerald" | "violet", SectionAccent> = {
  brand: {
    iconBg: "bg-brand-50", iconBorder: "border-brand-100", iconText: "text-brand-600",
    btn: "bg-gray-50", btnHover: "hover:bg-brand-50", btnBorder: "border-gray-200", btnBorderHover: "hover:border-brand-300",
    btnText: "text-gray-700", btnTextHover: "group-hover:text-brand-700",
    uploadBorder: "hover:border-brand-300", uploadBg: "hover:bg-brand-50/50", uploadIcon: "text-brand-400",
  },
  blue: {
    iconBg: "bg-blue-50", iconBorder: "border-blue-100", iconText: "text-blue-600",
    btn: "bg-gray-50", btnHover: "hover:bg-blue-50", btnBorder: "border-gray-200", btnBorderHover: "hover:border-blue-300",
    btnText: "text-gray-700", btnTextHover: "group-hover:text-blue-700",
    uploadBorder: "hover:border-blue-300", uploadBg: "hover:bg-blue-50/50", uploadIcon: "text-blue-400",
  },
  emerald: {
    iconBg: "bg-emerald-50", iconBorder: "border-emerald-100", iconText: "text-emerald-600",
    btn: "bg-gray-50", btnHover: "hover:bg-emerald-50", btnBorder: "border-gray-200", btnBorderHover: "hover:border-emerald-300",
    btnText: "text-gray-700", btnTextHover: "group-hover:text-emerald-700",
    uploadBorder: "hover:border-emerald-300", uploadBg: "hover:bg-emerald-50/50", uploadIcon: "text-emerald-400",
  },
  violet: {
    iconBg: "bg-violet-50", iconBorder: "border-violet-100", iconText: "text-violet-600",
    btn: "bg-gray-50", btnHover: "hover:bg-violet-50", btnBorder: "border-gray-200", btnBorderHover: "hover:border-violet-300",
    btnText: "text-gray-700", btnTextHover: "group-hover:text-violet-700",
    uploadBorder: "hover:border-violet-300", uploadBg: "hover:bg-violet-50/50", uploadIcon: "text-violet-400",
  },
};

// ── Clients import card ────────────────────────────────────────────────────────


// ── Shared: officer / institution / city reference rows ───────────────────────

function OfficerList({ officers }: { officers: any[] }) {
  if (officers.length === 0) return <p className="text-[12px] text-gray-400 py-2">Nuk ka zyrtarë të regjistruar.</p>;
  return (
    <div className="divide-y divide-gray-50 border border-gray-100 rounded-xl overflow-hidden max-h-56 overflow-y-auto">
      {officers.map((o, idx) => (
        <div key={o.id} className="flex items-center px-3 py-2 hover:bg-gray-50 gap-2.5">
          <span className="w-7 text-center font-mono font-bold text-[12px] text-brand-700 shrink-0">{o.userCode ?? idx + 1}</span>
          <div className="flex-1 min-w-0">
            <div className="text-[12px] font-medium text-gray-800 truncate">{o.fullName}</div>
            <div className="text-[11px] text-gray-400">{o.office?.name ?? ""}</div>
          </div>
          <CopyBtn text={String(o.userCode ?? idx + 1)} />
        </div>
      ))}
    </div>
  );
}

function InstitutionList({ institutions }: { institutions: any[] }) {
  if (institutions.length === 0) return <p className="text-[12px] text-gray-400 py-2">Nuk ka institucione.</p>;
  return (
    <div className="divide-y divide-gray-50 border border-gray-100 rounded-xl overflow-hidden max-h-56 overflow-y-auto">
      {institutions.map((inst: any) => (
        <div key={inst.id} className="flex items-center px-3 py-2 hover:bg-gray-50 gap-2.5">
          <span className="w-7 text-center font-mono font-bold text-[12px] text-brand-700 shrink-0">{inst.code}</span>
          <span className="flex-1 text-[12px] text-gray-800 min-w-0 truncate">{inst.name}</span>
          <CopyBtn text={String(inst.code)} />
        </div>
      ))}
    </div>
  );
}

function CityList({ cities }: { cities: any[] }) {
  if (cities.length === 0) return <p className="text-[12px] text-gray-400 py-2">Nuk ka qytete.</p>;
  return (
    <div className="divide-y divide-gray-50 border border-gray-100 rounded-xl overflow-hidden max-h-56 overflow-y-auto">
      {cities.map((city: any) => (
        <div key={city.id} className="flex items-center px-3 py-2 hover:bg-gray-50 gap-2.5">
          <span className="w-7 text-center font-mono font-bold text-[12px] text-brand-700 shrink-0">{city.code}</span>
          <span className="flex-1 text-[12px] text-gray-800">{city.name}</span>
          <CopyBtn text={String(city.code)} />
        </div>
      ))}
    </div>
  );
}

// ── Shared: collapsible info block ─────────────────────────────────────────────

function InfoBlock({ label, children }: { label: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border border-gray-200 rounded-xl overflow-hidden">
      <button onClick={() => setOpen(v => !v)}
        className="w-full flex items-center justify-between px-4 py-2.5 bg-white hover:bg-gray-50 transition-colors text-left">
        <div className="flex items-center gap-2">
          <Info size={13} className="text-gray-400 shrink-0" />
          <span className="text-[12px] font-semibold text-gray-700">{label}</span>
        </div>
        {open ? <ChevronUp size={13} className="text-gray-400 shrink-0" /> : <ChevronDown size={13} className="text-gray-400 shrink-0" />}
      </button>
      {open && <div className="border-t border-gray-100 p-4">{children}</div>}
    </div>
  );
}

// ── Tab 1: Klientë ─────────────────────────────────────────────────────────────

function ClientsTab({
  file, setFile, uploading, result, error, onSubmit, onReset, jobs, loadingJobs, onRollback, refData,
}: {
  file: File | null; setFile: (f: File | null) => void; uploading: boolean;
  result: any; error: string; onSubmit: () => void; onReset: () => void;
  jobs: any[]; loadingJobs: boolean; onRollback: () => void;
  refData: { officers: any[]; institutions: any[]; cities: any[]; offices: any[] } | null;
}) {
  const leftRef = useRef<HTMLDivElement>(null);
  const rightRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (leftRef.current && rightRef.current)
      rightRef.current.style.minHeight = leftRef.current.offsetHeight + 'px';
  }, []);
  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row gap-5 md:items-start">

        {/* Left: info panel */}
        <div className="md:flex-1" ref={leftRef}>
          <div className="bg-white rounded-2xl border border-gray-200 p-5 h-full" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
            <div className="flex items-center gap-2.5 mb-4">
              <div className="w-9 h-9 rounded-xl bg-brand-50 border border-brand-100 flex items-center justify-center shrink-0">
                <Users size={16} className="text-brand-600" />
              </div>
              <div>
                <div className="text-[15px] font-semibold text-gray-900">Import Klientësh</div>
                <div className="text-[12px] text-gray-400 mt-0.5">Shto klientë dhe kredi nga portofoli i bankës</div>
              </div>
            </div>

            <p className="text-[13px] text-gray-500 mb-4 leading-relaxed">
              Plotësoni templatein me klientët e rinj, pastaj ngarkojeni. Kreditë ekzistuese anashkalohen automatikisht.
            </p>

            {/* Template download */}
            <div className="mb-4">
              <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wide mb-2">Shkarkoni Templatein</p>
              <a href={importApi.templateUrl()} target="_blank" rel="noreferrer"
                className="flex items-center gap-3 px-4 py-3 bg-gray-50 hover:bg-brand-50 border border-gray-200 hover:border-brand-300 rounded-xl transition-all group">
                <div className="w-8 h-8 rounded-lg bg-white border border-gray-200 flex items-center justify-center shrink-0">
                  <FileSpreadsheet size={15} className="text-emerald-600" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-[13px] font-semibold text-gray-700 group-hover:text-brand-700 truncate">dlr-import-template.xlsx</div>
                  <div className="text-[11px] text-gray-400">Modeli zyrtar i importit</div>
                </div>
                <Download size={13} className="text-gray-400 group-hover:text-brand-500 shrink-0" />
              </a>
            </div>

            {/* Collapsible field guide */}
            <div className="space-y-2">
              <InfoBlock label="Fushat e kolonave">
                <div className="divide-y divide-gray-50 -mx-1">
                  {[
                    { col: "full_name",                   req: true,  desc: "Emri i plotë" },
                    { col: "loan_number",                 req: true,  desc: "Numri unik i kredisë" },
                    { col: "institution_name",            req: true,  desc: "Kodi numerik i bankës" },
                    { col: "current_outstanding_balance", req: true,  desc: "Borxhi aktual (p.sh. 4500.00)" },
                    { col: "personal_id",                 req: false, desc: "Numri personal" },
                    { col: "phone1",                      req: false, desc: "Numri kryesor i telefonit" },
                    { col: "phone2",                      req: false, desc: "Numri alternativ" },
                    { col: "address",                     req: false, desc: "Adresa e banimit" },
                    { col: "city",                        req: false, desc: "Kodi numerik i qytetit" },
                    { col: "original_loan_amount",        req: false, desc: "Shuma origjinale e kredisë" },
                    { col: "disbursement_date",           req: false, desc: "Data e disbursimit" },
                    { col: "last_payment_date",           req: false, desc: "Data e pagesës së fundit" },
                    { col: "collection_officer",          req: false, desc: "Kodi i zyratarit primar" },
                    { col: "second_collection_officer",   req: false, desc: "Kodi i zyratarit sekondar" },
                    { col: "guarantor_personal_id",       req: false, desc: "Numri personal i garantorit" },
                    { col: "guarantor_phone",             req: false, desc: "Telefoni i garantorit" },
                  ].map(({ col, req, desc }) => (
                    <div key={col} className="flex items-start gap-2 py-1.5 px-1">
                      <code className="text-[10px] font-mono text-gray-600 bg-gray-100 px-1.5 py-0.5 rounded shrink-0 mt-0.5">{col}</code>
                      {req && <span className="text-[9px] font-bold text-red-500 uppercase shrink-0 mt-1.5">REQ</span>}
                      <span className="text-[11px] text-gray-500">{desc}</span>
                    </div>
                  ))}
                </div>
                <p className="text-[11px] text-gray-400 mt-2 pt-2 border-t border-gray-100">Format datash: <code className="font-mono">YYYY-MM-DD</code> ose <code className="font-mono">DD/MM/YYYY</code></p>
              </InfoBlock>

              <InfoBlock label="Kodet e zyrtarëve — kolona collection_officer">
                {refData ? <OfficerList officers={refData.officers} /> : <p className="text-[12px] text-gray-400">Duke ngarkuar…</p>}
              </InfoBlock>

              <InfoBlock label="Kodet e bankave — kolona institution_name">
                {refData ? <InstitutionList institutions={refData.institutions} /> : <p className="text-[12px] text-gray-400">Duke ngarkuar…</p>}
              </InfoBlock>

              <InfoBlock label="Kodet e qyteteve — kolona city">
                {refData ? <CityList cities={refData.cities} /> : <p className="text-[12px] text-gray-400">Duke ngarkuar…</p>}
              </InfoBlock>
            </div>
          </div>
        </div>

        {/* Right: upload panel */}
        <div ref={rightRef} className="md:flex-1 self-start bg-white rounded-2xl border border-gray-200 p-5 flex flex-col" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
          <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wide mb-4">Ngarkoni Skedarin</p>
          {result ? (
            <ResultPanel result={result} onReset={onReset} successLabel="klient" />
          ) : (
            <div className="flex flex-col flex-1 gap-3">
              {!file ? (
                <UploadZone onFile={(f) => setFile(f)} />
              ) : (
                <div className="flex items-center gap-3 p-3.5 border border-brand-200 bg-brand-50 rounded-xl">
                  <FileSpreadsheet size={15} className="text-brand-600 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="text-[13px] font-semibold text-gray-900 truncate">{file.name}</div>
                    <div className="text-[11px] text-gray-400">{(file.size / 1024).toFixed(1)} KB</div>
                  </div>
                  <button onClick={onReset} className="text-[12px] text-gray-400 hover:text-gray-600 shrink-0">Ndrysho</button>
                </div>
              )}
              {error && (
                <div className="flex items-start gap-2.5 p-3 bg-red-50 border border-red-200 rounded-xl">
                  <XCircle size={13} className="text-red-500 shrink-0 mt-0.5" />
                  <p className="text-[12px] text-red-700">{error}</p>
                </div>
              )}
              {file && (
                <button onClick={onSubmit} disabled={uploading}
                  className="w-full flex items-center justify-center gap-2 py-2.5 bg-brand-600 hover:bg-brand-700 disabled:opacity-60 text-white rounded-xl text-[13px] font-semibold transition-colors">
                  {uploading
                    ? <><RefreshCw size={14} className="animate-spin" /> Duke importuar…</>
                    : <><Upload size={14} /> Fillo Importin</>}
                </button>
              )}
              {!file && (
                <p className="text-[12px] text-gray-400 text-center mt-auto pt-4">
                  Shkarkoni templatein, plotësoni me të dhënat e bankës, pastaj ngarkojeni këtu.
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      <MiniHistory jobs={jobs} loading={loadingJobs} onRollback={onRollback} emptyLabel="Asnjë import klientësh i regjistruar" />
    </div>
  );
}

// ── Tab 2: Aktivitete ──────────────────────────────────────────────────────────

function ActivitiesTab({ jobs, loadingJobs, onRollback, onRefresh, refData }: {
  jobs: any[]; loadingJobs: boolean; onRollback: () => void; onRefresh: () => void;
  refData: { officers: any[]; institutions: any[]; cities: any[]; offices: any[] } | null;
}) {
  const leftRef = useRef<HTMLDivElement>(null);
  const rightRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (leftRef.current && rightRef.current)
      rightRef.current.style.minHeight = leftRef.current.offsetHeight + 'px';
  }, []);
  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row gap-5 md:items-start">

        {/* Left */}
        <div className="md:flex-1" ref={leftRef}>
          <div className="bg-white rounded-2xl border border-gray-200 p-5 h-full" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
            <div className="flex items-center gap-2.5 mb-4">
              <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center shrink-0">
                <Activity size={16} className="text-blue-600" />
              </div>
              <div>
                <div className="text-[15px] font-semibold text-gray-900">Import Aktivitetesh</div>
                <div className="text-[12px] text-gray-400 mt-0.5">Thirrje, vizita, premtime dhe aktivitete historike</div>
              </div>
            </div>

            <p className="text-[13px] text-gray-500 mb-4 leading-relaxed">
              Importoni aktivitete historike për klientët që ekzistojnë tashmë në sistem.
            </p>

            <div className="mb-4">
              <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wide mb-2">Shkarkoni Templatein</p>
              <a href={importApi.templateActivitiesUrl()} download="dlr-template-aktivitetet.xlsx"
                className="flex items-center gap-3 px-4 py-3 bg-gray-50 hover:bg-blue-50 border border-gray-200 hover:border-blue-300 rounded-xl transition-all group">
                <div className="w-8 h-8 rounded-lg bg-white border border-gray-200 flex items-center justify-center shrink-0">
                  <FileSpreadsheet size={15} className="text-blue-500" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-[13px] font-semibold text-gray-700 group-hover:text-blue-700 truncate">dlr-template-aktivitetet.xlsx</div>
                  <div className="text-[11px] text-gray-400">case_reference · activity_type · date</div>
                </div>
                <Download size={13} className="text-gray-400 group-hover:text-blue-500 shrink-0" />
              </a>
            </div>

            <div className="space-y-2">
              <InfoBlock label="Fushat e kolonave">
                <div className="divide-y divide-gray-50 -mx-1">
                  {[
                    { col: "case_reference",   req: true,  desc: "Numri i klientit — p.sh. DLR-2024-ABCDEF" },
                    { col: "activity_type",    req: true,  desc: "Lloji: CALL, VISIT, SMS, EMAIL, PROMISE_TO_PAY, PAYMENT_RECEIVED, LEGAL_ACTION, NOTE, FIELD_VISIT, etj." },
                    { col: "date",             req: true,  desc: "Data e aktivitetit — p.sh. 2024-03-15" },
                    { col: "officer_code",     req: false, desc: "Kodi numerik i zyrtarit (shih listën)" },
                    { col: "outcome",          req: false, desc: "CONTACTED, NO_ANSWER, PROMISE_RECEIVED, REFUSED, PARTIAL_PAYMENT, FULL_PAYMENT, etj." },
                    { col: "notes",            req: false, desc: "Shënime të lira" },
                    { col: "promise_amount",   req: false, desc: "Shuma e premtimit (vetëm për PROMISE_TO_PAY)" },
                    { col: "promise_date",     req: false, desc: "Data e premtimit — p.sh. 2024-03-30" },
                    { col: "next_action_date", req: false, desc: "Data kur duhet bërë ndjekja tjetër" },
                  ].map(({ col, req, desc }) => (
                    <div key={col} className="flex items-start gap-2 py-1.5 px-1">
                      <code className="text-[10px] font-mono text-gray-600 bg-gray-100 px-1.5 py-0.5 rounded shrink-0 mt-0.5">{col}</code>
                      {req && <span className="text-[9px] font-bold text-red-500 uppercase shrink-0 mt-1.5">REQ</span>}
                      <span className="text-[11px] text-gray-500">{desc}</span>
                    </div>
                  ))}
                </div>
              </InfoBlock>

              <InfoBlock label="Kodet e zyrtarëve — kolona officer_code">
                {refData ? <OfficerList officers={refData.officers} /> : <p className="text-[12px] text-gray-400">Duke ngarkuar…</p>}
              </InfoBlock>
            </div>
          </div>
        </div>

        {/* Right */}
        <div ref={rightRef} className="md:flex-1 self-start bg-white rounded-2xl border border-gray-200 p-5 flex flex-col" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
          <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wide mb-4">Ngarkoni Skedarin</p>
          <div className="flex flex-col flex-1">
            <UploadCard
              onUpload={(file) => importApi.importActivities(file)}
              onDone={onRefresh}
              successLabel="aktivitete"
            />
          </div>
        </div>
      </div>

      <MiniHistory jobs={jobs} loading={loadingJobs} onRollback={onRollback} emptyLabel="Asnjë import aktivitetesh i regjistruar" />
    </div>
  );
}

// ── Tab 3: Pagesa ──────────────────────────────────────────────────────────────

function PaymentsTab({ jobs, loadingJobs, onRollback, onRefresh, refData }: {
  jobs: any[]; loadingJobs: boolean; onRollback: () => void; onRefresh: () => void;
  refData: { officers: any[]; institutions: any[]; cities: any[]; offices: any[] } | null;
}) {
  const leftRef = useRef<HTMLDivElement>(null);
  const rightRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (leftRef.current && rightRef.current)
      rightRef.current.style.minHeight = leftRef.current.offsetHeight + 'px';
  }, []);
  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row gap-5 md:items-start">

        {/* Left */}
        <div className="md:flex-1" ref={leftRef}>
          <div className="bg-white rounded-2xl border border-gray-200 p-5 h-full" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
            <div className="flex items-center gap-2.5 mb-4">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center shrink-0">
                <CreditCard size={16} className="text-emerald-600" />
              </div>
              <div>
                <div className="text-[15px] font-semibold text-gray-900">Import Pagesash</div>
                <div className="text-[12px] text-gray-400 mt-0.5">Pagesa historike për klientët ekzistues</div>
              </div>
            </div>

            <p className="text-[13px] text-gray-500 mb-4 leading-relaxed">
              Importoni pagesa historike. Çdo pagesë lidhet me klientin nëpërmjet numrit të referencës.
            </p>

            <div className="mb-4">
              <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wide mb-2">Shkarkoni Templatein</p>
              <a href={importApi.templatePaymentsUrl()} download="dlr-template-pagesat.xlsx"
                className="flex items-center gap-3 px-4 py-3 bg-gray-50 hover:bg-emerald-50 border border-gray-200 hover:border-emerald-300 rounded-xl transition-all group">
                <div className="w-8 h-8 rounded-lg bg-white border border-gray-200 flex items-center justify-center shrink-0">
                  <FileSpreadsheet size={15} className="text-emerald-500" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-[13px] font-semibold text-gray-700 group-hover:text-emerald-700 truncate">dlr-template-pagesat.xlsx</div>
                  <div className="text-[11px] text-gray-400">case_reference · amount · date · reference · officer_code</div>
                </div>
                <Download size={13} className="text-gray-400 group-hover:text-emerald-500 shrink-0" />
              </a>
            </div>

            <div className="space-y-2">
              <InfoBlock label="Fushat e kolonave">
                <div className="divide-y divide-gray-50 -mx-1">
                  {[
                    { col: "case_reference", req: true,  desc: "Numri i klientit — p.sh. DLR-2024-ABCDEF" },
                    { col: "amount",         req: true,  desc: "Shuma si numër — p.sh. 500.00" },
                    { col: "date",           req: true,  desc: "Data e pagesës — p.sh. 2024-03-15" },
                    { col: "reference",      req: false, desc: "Referenca e pagesës — gjenerohet automatikisht nëse lihet bosh" },
                    { col: "officer_code",   req: false, desc: "Kodi numerik i zyrtarit (shih listën)" },
                    { col: "notes",          req: false, desc: "Shënime të lira rreth pagesës" },
                  ].map(({ col, req, desc }) => (
                    <div key={col} className="flex items-start gap-2 py-1.5 px-1">
                      <code className="text-[10px] font-mono text-gray-600 bg-gray-100 px-1.5 py-0.5 rounded shrink-0 mt-0.5">{col}</code>
                      {req && <span className="text-[9px] font-bold text-red-500 uppercase shrink-0 mt-1.5">REQ</span>}
                      <span className="text-[11px] text-gray-500">{desc}</span>
                    </div>
                  ))}
                </div>
              </InfoBlock>

              <InfoBlock label="Kodet e zyrtarëve — kolona officer_code">
                {refData ? <OfficerList officers={refData.officers} /> : <p className="text-[12px] text-gray-400">Duke ngarkuar…</p>}
              </InfoBlock>
            </div>
          </div>
        </div>

        {/* Right */}
        <div ref={rightRef} className="md:flex-1 self-start bg-white rounded-2xl border border-gray-200 p-5 flex flex-col" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
          <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wide mb-4">Ngarkoni Skedarin</p>
          <div className="flex flex-col flex-1">
            <UploadCard
              onUpload={(file) => importApi.importPayments(file)}
              onDone={onRefresh}
              successLabel="pagesa"
            />
          </div>
        </div>
      </div>

      <MiniHistory jobs={jobs} loading={loadingJobs} onRollback={onRollback} emptyLabel="Asnjë import pagesash i regjistruar" />
    </div>
  );
}

// ── Tab 4: Ndryshime ───────────────────────────────────────────────────────────

type BulkType = "officer" | "secondary_officer" | "institution" | "city" | "category" | "balance" | "phone2" | "office" | "guarantor1" | "guarantor2" | "inactive" | "edit_payment";

const BULK_OPTIONS: { key: BulkType; label: string; desc: string }[] = [
  { key: "officer",           label: "Zyrtar kryesor",    desc: "Ndrysho zyrtar kryesor të rastit" },
  { key: "secondary_officer", label: "Zyrtar dytësor",    desc: "Ndrysho zyrtar dytësor" },
  { key: "office",            label: "Zyra",               desc: "Ndrysho zyrën e caktuar" },
  { key: "institution",       label: "Institucioni",       desc: "Ndrysho bankën/institucionin" },
  { key: "city",              label: "Qyteti",             desc: "Ndrysho qytetin e huamarrësit" },
  { key: "category",          label: "Kategoria",          desc: "Ndrysho kategorinë (D1–D4, LEGAL)" },
  { key: "balance",           label: "Borgji aktual",      desc: "Ndrysho borgjin e mbetur" },
  { key: "phone2",            label: "Telefon alternativ", desc: "Shto/ndrysho numrin e dytë" },
  { key: "guarantor1",        label: "Garanti 1",          desc: "Shto/ndrysho garantorin e parë" },
  { key: "guarantor2",        label: "Garanti 2",          desc: "Shto/ndrysho garantorin e dytë" },
  { key: "inactive",          label: "Klientët joaktiv",  desc: "Shëno klientët si joaktiv" },
  { key: "edit_payment",      label: "Ndrysho Pagesa",     desc: "Ndrysho shumën, datën ose shënimin e pagesave" },
];

function UpdatesTab({ officers, institutions, cities, offices, jobs, loadingJobs, onRollback }: {
  officers: any[]; institutions: any[]; cities: any[]; offices: any[];
  jobs: any[]; loadingJobs: boolean; onRollback: () => void;
}) {
  const [type, setType] = useState<BulkType>("officer");
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState<{ updated: number; skipped: number; errors: string[]; total: number } | null>(null);
  const [error, setError] = useState("");
  const [refOpen, setRefOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const leftRef = useRef<HTMLDivElement>(null);
  const rightRef = useRef<HTMLDivElement>(null);
  const selected = BULK_OPTIONS.find(o => o.key === type)!;
  useEffect(() => {
    if (leftRef.current && rightRef.current)
      rightRef.current.style.minHeight = leftRef.current.offsetHeight + 'px';
  }, []);;

  function reset() { setFile(null); setResult(null); setError(""); }
  function switchType(t: BulkType) { setType(t); reset(); setRefOpen(false); }

  async function submit() {
    if (!file) return;
    setUploading(true); setResult(null); setError("");
    try {
      const r = await importApi.bulkUpdate(file, type);
      setResult(r);
      setFile(null);
    } catch (e: any) {
      setError(e.message ?? "Ndodhi një gabim.");
    } finally { setUploading(false); }
  }

  function downloadTemplate() {
    if (type === "edit_payment") {
      downloadExcel([
        { "Referenca e Pagesës (payment_reference)": "IMP-7R-1-abc123", "Shuma e Re EUR (opsional)": 300.00, "Data e Re (opsional, YYYY-MM-DD)": "2026-11-15", "Shënimi i Ri (opsional)": "Korrigjim pagese" },
        { "Referenca e Pagesës (payment_reference)": "IMP-7N-2-def456", "Shuma e Re EUR (opsional)": "",      "Data e Re (opsional, YYYY-MM-DD)": "",             "Shënimi i Ri (opsional)": "Pagese e rregulluar" },
        { "Referenca e Pagesës (payment_reference)": "",                  "Shuma e Re EUR (opsional)": "",      "Data e Re (opsional, YYYY-MM-DD)": "",             "Shënimi i Ri (opsional)": "" },
      ], `template-${type}`);
      return;
    }
    if (type === "inactive") {
      downloadExcel([
        { "Numri i Klientit (case_reference)": "Q71234567R", "Statusi i Ri (opsional)": "CLOSED" },
        { "Numri i Klientit (case_reference)": "M31234567N", "Statusi i Ri (opsional)": "SUSPENDED" },
        { "Numri i Klientit (case_reference)": "K91234567P", "Statusi i Ri (opsional)": "" },
      ], `template-${type}`);
      return;
    }
    if (type === "guarantor1" || type === "guarantor2") {
      downloadExcel([
        { "Numri i Klientit (case_reference)": "Q71234567R", "Emri Mbiemri": "Arben Gashi", "Telefoni (opsional)": "+38344123456" },
        { "Numri i Klientit (case_reference)": "M31234567N", "Emri Mbiemri": "Vjosa Berisha", "Telefoni (opsional)": "+38344654321" },
        { "Numri i Klientit (case_reference)": "", "Emri Mbiemri": "", "Telefoni (opsional)": "" },
      ], `template-${type}`);
      return;
    }
    const colB = type === "officer" ? "Kodi i Zyratarit" : type === "secondary_officer" ? "Kodi i Zyratarit Dytësor" : type === "institution" ? "Kodi i Institucionit" : type === "city" ? "Kodi i Qytetit" : type === "office" ? "Kodi i Zyrës" : type === "category" ? "Kategoria (D1/D2/D3/D4/LEGAL)" : type === "balance" ? "Borgji Aktual" : "Numri i Telefonit të Dytë";
    const ex1 = type === "officer" || type === "secondary_officer" ? 3 : type === "institution" ? 4 : type === "city" ? 19 : type === "office" ? "PRK" : type === "category" ? "D2" : type === "balance" ? 4500.00 : "044123456";
    const ex2 = type === "officer" || type === "secondary_officer" ? 7 : type === "institution" ? 9 : type === "city" ? 5 : type === "office" ? "GJK" : type === "category" ? "D3" : type === "balance" ? 1200.50 : "045654321";
    downloadExcel([
      { "Numri i Klientit (case_reference)": "Q71234567R", [colB]: ex1 },
      { "Numri i Klientit (case_reference)": "M31234567N", [colB]: ex2 },
      { "Numri i Klientit (case_reference)": "", [colB]: "" },
    ], `template-${type}`);
  }

  function RefContent() {
    if (type === "officer" || type === "secondary_officer") return <OfficerList officers={officers} />;
    if (type === "institution") return <InstitutionList institutions={institutions} />;
    if (type === "city") return <CityList cities={cities} />;
    if (type === "office") return (
      <div className="divide-y divide-gray-50 border border-gray-100 rounded-xl overflow-hidden max-h-52 overflow-y-auto">
        {offices.map((o: any) => (
          <div key={o.id} className="flex items-center px-3 py-2 hover:bg-gray-50 gap-2.5 text-[12px]">
            <span className="w-10 font-mono font-bold text-brand-700 shrink-0">{o.code}</span>
            <span className="flex-1 text-gray-800">{o.name}</span>
            <CopyBtn text={o.code} />
          </div>
        ))}
      </div>
    );
    if (type === "category") return (
      <div className="divide-y divide-gray-50 border border-gray-100 rounded-xl overflow-hidden">
        {[["D1","Faza 1 — Standarde"],["D2","Faza 2 — Me vëmendje"],["D3","Faza 3 — Nën standarde"],["D4","Faza 4 — Të dyshimta"],["LEGAL","Procedurë ligjore"]].map(([code, label]) => (
          <div key={code} className="flex items-center px-3 py-2 hover:bg-gray-50 gap-2.5 text-[12px]">
            <span className="w-12 font-mono font-bold text-brand-700 shrink-0">{code}</span>
            <span className="flex-1 text-gray-700">{label}</span>
            <CopyBtn text={code} />
          </div>
        ))}
      </div>
    );
    if (type === "inactive") return (
      <div className="divide-y divide-gray-50 border border-gray-100 rounded-xl overflow-hidden">
        {[["CLOSED","Mbyllur — shlyer ose mbyllur"],["SUSPENDED","Pezulluar — ngrirë përkohësisht"],["LEGAL","Procedurë ligjore"],["ANKES","Ankim"],["AKTGJYKIM","Aktgjykim gjyqësor"]].map(([code, label]) => (
          <div key={code} className="flex items-center px-3 py-2 hover:bg-gray-50 gap-2.5 text-[12px]">
            <span className="w-20 font-mono font-bold text-brand-700 shrink-0">{code}</span>
            <span className="flex-1 text-gray-700">{label}</span>
            <CopyBtn text={code} />
          </div>
        ))}
      </div>
    );
    if (type === "balance") return <p className="text-[12px] text-gray-500">Kolona B: borxhi aktual si numër decimal — p.sh. <code className="font-mono bg-gray-100 px-1 rounded">4500.00</code></p>;
    if (type === "phone2") return <p className="text-[12px] text-gray-500">Kolona B: numri i telefonit — p.sh. <code className="font-mono bg-gray-100 px-1 rounded">044123456</code></p>;
    if (type === "guarantor1" || type === "guarantor2") return <p className="text-[12px] text-gray-500">Kolona B: emri i plotë · Kolona C (opsionale): numri i telefonit</p>;
    if (type === "edit_payment") return <p className="text-[12px] text-gray-500">Kolona A: referenca e pagesës ekzistuese · Kolona B–D: shuma/data/shënimi i ri (opsionale)</p>;
    return null;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row gap-5 md:items-start">

        {/* Left */}
        <div className="md:flex-1" ref={leftRef}>
          <div className="bg-white rounded-2xl border border-gray-200 p-5 h-full" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
            <div className="flex items-center gap-2.5 mb-4">
              <div className="w-9 h-9 rounded-xl bg-brand-50 border border-brand-100 flex items-center justify-center shrink-0">
                <Pencil size={16} className="text-brand-600" />
              </div>
              <div>
                <div className="text-[15px] font-semibold text-gray-900">Ndryshime të Pjesshme</div>
                <div className="text-[12px] text-gray-400 mt-0.5">Ndrysho një fushë për shumë klientë njëherësh</div>
              </div>
            </div>

            <p className="text-[13px] text-gray-500 mb-4 leading-relaxed">
              Zgjidhni çfarë doni të ndryshoni, shkarkoni templatein me shembull, plotësoni dhe ngarkoni.
            </p>

            {/* Type selector */}
            <div className="mb-5">
              <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wide mb-2">Çfarë dëshironi të ndryshoni?</p>
              <div className="grid grid-cols-3 gap-1.5">
                {BULK_OPTIONS.map(({ key, label, desc }) => (
                  <button key={key} onClick={() => switchType(key)}
                    className={`px-3 py-2 rounded-xl border text-left transition-all ${
                      type === key
                        ? "border-brand-300 bg-brand-50 shadow-sm"
                        : "border-gray-200 hover:border-gray-300 hover:bg-gray-50"
                    }`}>
                    <div className={`text-[12px] font-semibold leading-tight ${type === key ? "text-brand-700" : "text-gray-700"}`}>{label}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Reference values — collapsible */}
            <div className="mb-5">
              <button
                onClick={() => setRefOpen(o => !o)}
                className="w-full flex items-center justify-between px-3 py-2.5 bg-gray-50 hover:bg-gray-100 border border-gray-200 rounded-xl text-left transition-colors group">
                <div className="flex items-center gap-2">
                  <p className="text-[12px] font-semibold text-gray-600">Vlerat e referencës</p>
                  <span className="text-[10px] text-gray-400">— kliko për të parë kodet</span>
                </div>
                <ChevronDown size={13} className={`text-gray-400 transition-transform shrink-0 ${refOpen ? "rotate-180" : ""}`} />
              </button>
              {refOpen && (
                <div className="mt-2">
                  <RefContent />
                </div>
              )}
            </div>

            {/* Template download */}
            <div>
              <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wide mb-2">Shkarkoni Templatein</p>
              <button onClick={downloadTemplate}
                className="w-full flex items-center gap-3 px-4 py-3 bg-gray-50 hover:bg-brand-50 border border-gray-200 hover:border-brand-300 rounded-xl transition-all group">
                <div className="w-8 h-8 rounded-lg bg-white border border-gray-200 flex items-center justify-center shrink-0">
                  <FileSpreadsheet size={15} className="text-brand-500" />
                </div>
                <div className="flex-1 text-left min-w-0">
                  <div className="text-[13px] font-semibold text-gray-700 group-hover:text-brand-700 truncate">template-{type}.xlsx</div>
                  <div className="text-[11px] text-gray-400">{selected.desc}</div>
                </div>
                <Download size={13} className="text-gray-400 group-hover:text-brand-500 shrink-0" />
              </button>
            </div>
          </div>
        </div>

        {/* Right: upload */}
        <div ref={rightRef} className="md:flex-1 self-start bg-white rounded-2xl border border-gray-200 p-5 flex flex-col" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
          <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wide mb-4">Ngarkoni & Aplikoni</p>
          <div className="flex flex-col flex-1">
          {result ? (
            <div className="space-y-3">
              <div className={`flex items-start gap-2.5 p-3.5 rounded-xl border ${result.errors.length === 0 ? "bg-emerald-50 border-emerald-200" : "bg-amber-50 border-amber-200"}`}>
                <CheckCircle size={14} className={`shrink-0 mt-0.5 ${result.errors.length === 0 ? "text-emerald-600" : "text-amber-600"}`} />
                <div className="text-[12px]">
                  <span className={`font-semibold ${result.errors.length === 0 ? "text-emerald-800" : "text-amber-800"}`}>
                    {result.updated} klientë u përditësuan
                  </span>
                  {result.skipped > 0 && <span className="text-gray-500 ml-2">· {result.skipped} anashkaluar</span>}
                </div>
              </div>
              {result.errors.length > 0 && (
                <div className="bg-red-50 border border-red-200 rounded-xl p-3 max-h-36 overflow-y-auto space-y-1">
                  {result.errors.map((e: string, i: number) => (
                    <p key={i} className="text-[11px] text-red-700">{e}</p>
                  ))}
                </div>
              )}
              <button onClick={reset} className="text-[12px] text-brand-600 hover:underline">Ngarko dokument tjetër</button>
            </div>
          ) : (
            <div className="flex flex-col flex-1 gap-3">
              {!file ? (
                <div
                  onClick={() => inputRef.current?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) setFile(f); }}
                  className="flex-1 flex flex-col items-center justify-center gap-3 border-2 border-dashed border-gray-200 bg-gray-50 rounded-xl px-6 py-10 cursor-pointer hover:border-brand-300 hover:bg-brand-50/40 transition-all">
                  <input ref={inputRef} type="file" accept=".xlsx,.xls,.csv" className="hidden"
                    onChange={(e) => { const f = e.target.files?.[0]; if (f) setFile(f); }} />
                  <div className="w-10 h-10 rounded-xl bg-white border border-gray-200 flex items-center justify-center">
                    <Upload size={18} className="text-gray-400" />
                  </div>
                  <div className="text-center">
                    <p className="text-[13px] font-semibold text-gray-700">Tërhiq skedarin këtu ose kliko</p>
                    <p className="text-[12px] text-gray-400 mt-0.5">Excel ose CSV</p>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-3 p-3 border border-brand-200 bg-brand-50 rounded-xl">
                  <FileSpreadsheet size={15} className="text-brand-600 shrink-0" />
                  <span className="flex-1 text-[12px] font-medium text-gray-800 truncate">{file.name}</span>
                  <button onClick={() => setFile(null)} className="text-[11px] text-gray-400 hover:text-gray-600 shrink-0">Ndrysho</button>
                </div>
              )}
              {error && (
                <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-xl">
                  <XCircle size={13} className="text-red-500 shrink-0 mt-0.5" />
                  <p className="text-[12px] text-red-700">{error}</p>
                </div>
              )}
              {file && (
                <button onClick={submit} disabled={uploading}
                  className="w-full flex items-center justify-center gap-2 py-2.5 bg-brand-600 hover:bg-brand-700 disabled:opacity-60 text-white rounded-xl text-[13px] font-semibold transition-colors">
                  {uploading
                    ? <><RefreshCw size={14} className="animate-spin" /> Duke aplikuar…</>
                    : <><Upload size={14} /> Apliko Ndryshimet</>}
                </button>
              )}
            </div>
          )}
          </div>
        </div>
      </div>

      <MiniHistory jobs={jobs} loading={loadingJobs} onRollback={onRollback} emptyLabel="Asnjë ndryshim i pjesshëm i regjistruar" />
    </div>
  );
}

// ── Tab 5: Historiku ───────────────────────────────────────────────────────────

function HistoryTab({ jobs, loadingJobs, onRollback }: { jobs: any[]; loadingJobs: boolean; onRollback: () => void }) {
  return (
    <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
      <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gray-100 border border-gray-200 flex items-center justify-center shrink-0">
            <History size={14} className="text-gray-500" />
          </div>
          <div>
            <div className="text-[14px] font-semibold text-gray-900">Historiku i të gjitha importeve</div>
            <div className="text-[12px] text-gray-400">Të gjitha importet e kryera — klientë, aktivitete, pagesa, ndryshime</div>
          </div>
        </div>
        {!loadingJobs && jobs.length > 0 && (
          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">{jobs.length}</span>
        )}
      </div>
      <div className="p-4 space-y-2">
        {loadingJobs ? (
          [0,1,2,3].map(i => <div key={i} className="h-14 bg-gray-50 rounded-xl animate-pulse" />)
        ) : jobs.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <FileSpreadsheet size={28} className="text-gray-200 mb-3" />
            <p className="text-[13px] font-medium text-gray-400">Ende nuk ka importe të kryera</p>
          </div>
        ) : (
          jobs.slice(0, 50).map(job => (
            <HistoryRow key={job.id} job={job} onRollback={onRollback} showType />
          ))
        )}
        {!loadingJobs && jobs.length > 50 && (
          <p className="text-center text-[12px] text-gray-400 pt-1">Duke shfaqur 50 nga {jobs.length} importe</p>
        )}
      </div>
    </div>
  );
}

// ── Page ───────────────────────────────────────────────────────────────────────

type Tab = "clients" | "activities" | "payments" | "updates" | "history";

const TABS: { key: Tab; label: string; icon: React.ElementType; color: string }[] = [
  { key: "clients",    label: "Import Klientësh",        icon: Users,      color: "brand" },
  { key: "activities", label: "Import Aktivitetesh",     icon: Activity,   color: "brand" },
  { key: "payments",   label: "Import Pagesash",         icon: CreditCard, color: "brand" },
  { key: "updates",    label: "Ndryshime të Pjesshme",   icon: Pencil,     color: "brand" },
  { key: "history",    label: "Historiku",               icon: History,    color: "brand" },
];

const TAB_ACTIVE: Record<string, string> = {
  brand:   "border-brand-600 text-brand-700",
  blue:    "border-blue-600 text-blue-700",
  emerald: "border-emerald-600 text-emerald-700",
  violet:  "border-violet-600 text-violet-700",
  gray:    "border-gray-600 text-gray-700",
};

export default function ImportPage() {
  const [tab, setTab] = useState<Tab>("clients");

  const [file, setFile]           = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [result, setResult]       = useState<any>(null);
  const [error, setError]         = useState("");

  const [jobs, setJobs]               = useState<any[]>([]);
  const [loadingJobs, setLoadingJobs] = useState(true);
  const [refData, setRefData]         = useState<{ officers: any[]; institutions: any[]; cities: any[]; offices: any[] } | null>(null);

  function refreshJobs() {
    importApi.jobs().then(setJobs).catch(() => {});
  }

  useEffect(() => {
    importApi.jobs().then(setJobs).catch(() => {}).finally(() => setLoadingJobs(false));
    importApi.referenceData().then(setRefData).catch(() => {});
  }, []);

  const clientJobs   = jobs.filter(j => j.importType === "PORTFOLIO");
  const activityJobs = jobs.filter(j => j.importType === "ACTIVITIES");
  const paymentJobs  = jobs.filter(j => j.importType === "PAYMENTS");
  const bulkJobs     = jobs.filter(j => j.importType === "BULK_UPDATE");

  async function submit() {
    if (!file) return;
    setUploading(true); setError("");
    try {
      const res = await importApi.upload(file);
      if (res?.status === "PROCESSING" && res?.jobId) {
        const poll = async () => {
          const allJobs = await importApi.jobs();
          setJobs(allJobs);
          const job = allJobs.find((j: any) => j.id === res.jobId);
          if (!job || job.status === "PROCESSING") {
            setTimeout(poll, 2000);
          } else {
            setResult({
              jobId: job.id, fileName: job.fileName,
              total: job.totalRows, succeeded: job.successfulRows,
              failed: job.failedRows,
              skipped: job.totalRows - job.successfulRows - job.failedRows,
              errors: job.errors?.map((e: any) => ({ row: e.rowNumber, loan_number: "", error: e.errorMessage })) ?? [],
            });
            setUploading(false);
          }
        };
        poll();
      } else {
        setResult(res);
        importApi.jobs().then(setJobs).catch(() => {});
        setUploading(false);
      }
    } catch (e: any) {
      setError(e.message ?? "Ndodhi një gabim gjatë importit.");
      setUploading(false);
    }
  }

  function reset() { setFile(null); setResult(null); setError(""); setUploading(false); }

  const activeTab = TABS.find(t => t.key === tab)!;

  return (
    <div className="min-h-screen bg-gray-50">
      <Topbar title="Import Portofoli" subtitle="Menaxhoni importin e klientëve dhe ndryshimet në portofol" help={[
        { title: "Si funksionon importi?", body: "Importi ju lejon të ngarkoni dhjetëra ose qindra klientë, aktivitete ose pagesa njëherësh nga një skedar Excel. Shkarkoni shabllonin e gatshëm, plotësoni të dhënat në Excel, pastaj ngarkoni skedarin duke e tërhequr në zonën e ngarkimit ose duke klikuar 'Zgjidhni Skedarin'." },
        { title: "Si të shkarkoni shabllonet", body: "Çdo seksion (Klientë, Aktivitete, Pagesa) ka butonin e vet 'Shkarko Shabllon'. Hapeni në Excel — rreshti i parë është titulli i kolonave dhe nuk duhet ndryshuar. Rreshti i dytë është shembull — fshijeni përpara ngarkimit. Plotësoni të dhënat nga rreshti 2 e tutje." },
        { title: "Gabime gjatë importit — çfarë bëj?", body: "Pasi të ngarkoni skedarin, sistemi kontrollon çdo rresht. Nëse ka gabime, shfaqet lista e gabimeve me numrin e rreshtit dhe problemin. Hapeni skedarin tuaj Excel, korrigjoni ato rreshta dhe ringarkoini skedarin." },
        { title: "Si të anuloni një import të bërë gabimisht", body: "Importet e klientëve mund të anulohen nëse janë bërë gabimisht — klikoni ikonën e anulimit (⟲) pranë importit në historik." },
        { title: "Sa rreshta mund të importoj njëherësh?", body: "Rekomandojmë maksimum 5,000 rreshta për skedar. Për portofole të mëdha, ndajeni skedarin në disa pjesë." },
      ]} />

      {/* Tab bar */}
      <div className="bg-white border-b border-gray-200 px-4 md:px-6">
        <nav className="flex gap-0 overflow-x-auto" style={{ scrollbarWidth: "none" }}>
          {TABS.map(({ key, label, icon: Icon, color }) => (
            <button key={key} onClick={() => setTab(key)}
              className={`flex items-center gap-2 px-5 py-4 text-[13px] font-medium border-b-2 -mb-px transition-all whitespace-nowrap ${
                tab === key
                  ? TAB_ACTIVE[color]
                  : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
              }`}>
              <Icon size={14} />
              {label}
              {key === "clients" && clientJobs.length > 0 && (
                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${tab === key ? "bg-brand-100 text-brand-700" : "bg-gray-100 text-gray-500"}`}>{clientJobs.length}</span>
              )}
              {key === "activities" && activityJobs.length > 0 && (
                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${tab === key ? "bg-brand-100 text-brand-700" : "bg-gray-100 text-gray-500"}`}>{activityJobs.length}</span>
              )}
              {key === "payments" && paymentJobs.length > 0 && (
                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${tab === key ? "bg-brand-100 text-brand-700" : "bg-gray-100 text-gray-500"}`}>{paymentJobs.length}</span>
              )}
              {key === "updates" && bulkJobs.length > 0 && (
                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${tab === key ? "bg-brand-100 text-brand-700" : "bg-gray-100 text-gray-500"}`}>{bulkJobs.length}</span>
              )}
              {key === "history" && jobs.length > 0 && (
                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${tab === key ? "bg-brand-100 text-brand-700" : "bg-gray-100 text-gray-500"}`}>{jobs.length}</span>
              )}
            </button>
          ))}
        </nav>
      </div>

      <div className="p-4 md:p-6 space-y-5">
        {tab === "clients" && (
          <ClientsTab
            file={file} setFile={setFile} uploading={uploading}
            result={result} error={error} onSubmit={submit} onReset={reset}
            jobs={clientJobs} loadingJobs={loadingJobs} onRollback={refreshJobs}
            refData={refData}
          />
        )}
        {tab === "activities" && (
          <ActivitiesTab
            jobs={activityJobs} loadingJobs={loadingJobs}
            onRollback={refreshJobs} onRefresh={refreshJobs}
            refData={refData}
          />
        )}
        {tab === "payments" && (
          <PaymentsTab
            jobs={paymentJobs} loadingJobs={loadingJobs}
            onRollback={refreshJobs} onRefresh={refreshJobs}
            refData={refData}
          />
        )}
        {tab === "updates" && (
          <UpdatesTab
            officers={refData?.officers ?? []}
            institutions={refData?.institutions ?? []}
            cities={refData?.cities ?? []}
            offices={refData?.offices ?? []}
            jobs={bulkJobs} loadingJobs={loadingJobs} onRollback={refreshJobs}
          />
        )}
        {tab === "history" && (
          <HistoryTab jobs={jobs} loadingJobs={loadingJobs} onRollback={refreshJobs} />
        )}
      </div>
    </div>
  );
}
