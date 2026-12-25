"use client";

// One client as a row in a list on a phone (Klientët and Monitorimi). Put the rows inside <MList>.
import { PROMISE_TAB_VIEWS } from "@/lib/case-views";
import { fmtDate } from "@/lib/date";
import { formatCurrency } from "@/lib/utils";
import { MCall, StatusBadge } from "./ui";

export function CaseRow({ c, onClick, view }: { c: any; onClick: () => void; view: string }) {
  const b = c.loan?.borrower;
  const phone = b?.phones?.[0]?.phoneNumber;
  const promiseTab = PROMISE_TAB_VIEWS.includes(view);
  const lp = c.latestPromise;
  const date = promiseTab ? lp?.promiseDate : c.nextActionDate;
  const dateLabel = !promiseTab ? "Ndjekja" : lp?.promisedAmount ? formatCurrency(Number(lp.promisedAmount)) + " ·" : "Premtimi";
  const late = !!date && (promiseTab
    ? new Date(date) < new Date(new Date().toISOString().slice(0, 10))
    : new Date(date) < new Date());

  return (
    <div role="button" onClick={onClick} className="flex items-center gap-3 px-4 py-2.5 active:bg-gray-50">
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <span className="line-clamp-2 break-words text-[15px] font-semibold leading-snug text-gray-900">{b?.fullName ?? "—"}</span>
          <span className="shrink-0 text-[15px] font-bold leading-snug tabular text-gray-900">{formatCurrency(Number(c.loan?.currentOutstandingBalance ?? 0))}</span>
        </div>
        <div className="mt-0.5 flex flex-wrap items-center justify-between gap-x-2 text-[12.5px] leading-snug text-gray-500">
          <span className="flex min-w-0 flex-wrap items-center gap-x-1.5">
            <span>{c.loan?.institution?.shortName ?? "—"}</span>
            <span className="break-all font-mono">{c.loan?.loanNumber ?? "—"}</span>
            {c.status !== "ACTIVE" && <StatusBadge status={c.status} />}
          </span>
          {date && (
            <span className={`ml-auto shrink-0 ${late ? "font-semibold text-red-600" : ""}`}>
              {dateLabel} {fmtDate(new Date(date), "dayMonth")}
            </span>
          )}
        </div>
      </div>
      {/* The empty block keeps the amounts in one line when there is no number */}
      {phone ? <MCall phone={phone} name={b?.fullName} /> : <span className="w-10 shrink-0" />}
    </div>
  );
}
