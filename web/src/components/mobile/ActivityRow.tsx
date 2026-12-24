"use client";

// One logged activity as shown on a phone (Aktivitete and Monitorimi).
import { fmtDate, fmtTime } from "@/lib/date";

export type RowType = { icon: React.ElementType; label: string; color: string; bg: string };
export type RowOutcome = { label: string; color: string; bg: string };

export function ActivityRow({ a, type, outcome, onClick }: { a: any; type: RowType; outcome: RowOutcome | null; onClick: () => void }) {
  const Icon = type.icon;
  // Older days are already named by the header above, so only today's entries show a time
  const time = a.occurredAt && new Date(a.occurredAt).toDateString() === new Date().toDateString() ? fmtTime(a.occurredAt) : null;
  return (
    <div role="button" onClick={onClick} className="flex gap-3 px-4 py-3.5 active:bg-gray-50">
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${type.bg}`}><Icon size={16} className={type.color} /></span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="truncate text-[15px] font-semibold text-gray-900">{a.case?.loan?.borrower?.fullName ?? "—"}</span>
          {time && <span className="shrink-0 text-[12.5px] text-gray-500">{time}</span>}
        </div>
        <div className="truncate text-[12.5px] text-gray-500">{type.label}{a.officer?.fullName ? ` · ${a.officer.fullName}` : ""}</div>
        {a.notes && <p className="mt-1 line-clamp-2 break-words text-[13.5px] leading-snug text-gray-700">{a.notes}</p>}
        {(outcome || a.promiseAmount > 0 || a.nextActionDate) && (
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px]">
            {outcome && <span className={`rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${outcome.bg} ${outcome.color}`}>{outcome.label}</span>}
            {a.promiseAmount > 0 && <span className="font-semibold text-emerald-700">{a.activityType === "PAYMENT_RECEIVED" ? "Pagesë" : "Premtim"} €{Number(a.promiseAmount).toLocaleString()}</span>}
            {a.nextActionDate && <span className="text-gray-500">→ {fmtDate(new Date(a.nextActionDate), "dayMonthLong")}</span>}
          </div>
        )}
      </div>
    </div>
  );
}
