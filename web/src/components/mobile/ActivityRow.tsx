"use client";

// One logged activity as shown on a phone (Aktivitete and Monitorimi).
import { fmtDate, fmtTime } from "@/lib/date";

export type RowType = { icon: React.ElementType; label: string; color: string; bg: string };
export type RowOutcome = { label: string; color: string; bg: string };

export function ActivityRow({ a, type, outcome, onClick }: { a: any; type: RowType; outcome: RowOutcome | null; onClick: () => void }) {
  const Icon = type.icon;
  // Older days are already named by the header above, so only today's entries show a time
  const time = a.occurredAt && new Date(a.occurredAt).toDateString() === new Date().toDateString() ? fmtTime(a.occurredAt) : null;
  const promise = a.promiseAmount > 0 ? `${a.activityType === "PAYMENT_RECEIVED" ? "Pagesë" : "Premtim"} €${Number(a.promiseAmount).toLocaleString()}` : "";
  const next = a.nextActionDate ? `→ ${fmtDate(new Date(a.nextActionDate), "dayMonth")}` : "";
  return (
    <div role="button" onClick={onClick} className="flex gap-3 px-4 py-2.5 active:bg-gray-50">
      <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${type.bg}`}><Icon size={15} className={type.color} /></span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-[15px] font-semibold leading-snug text-gray-900">{a.case?.loan?.borrower?.fullName ?? "—"}</span>
          {outcome && <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold leading-tight ${outcome.bg} ${outcome.color}`}>{outcome.label}</span>}
        </div>
        <div className="truncate text-[12.5px] leading-snug text-gray-500">{type.label}{a.officer?.fullName ? ` · ${a.officer.fullName}` : ""}{time ? ` · ${time}` : ""}</div>
        {/* One line only: the whole note is on the client's page */}
        {(promise || next || a.notes) && (
          <div className="truncate text-[12.5px] leading-snug text-gray-700">
            {promise && <span className="mr-1.5 font-semibold text-emerald-700">{promise}</span>}
            {next && <span className="mr-1.5 text-gray-500">{next}</span>}
            {a.notes}
          </div>
        )}
      </div>
    </div>
  );
}
