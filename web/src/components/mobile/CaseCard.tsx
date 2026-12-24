"use client";

// One client as shown on a phone (Klientët and Monitorimi).
import { PROMISE_TAB_VIEWS } from "@/lib/case-views";
import { fmtDate } from "@/lib/date";
import { formatCurrency } from "@/lib/utils";
import { MCall, MCard, StatusBadge } from "./ui";

export function CaseCard({ c, onClick, view }: { c: any; onClick: () => void; view: string }) {
  const b = c.loan?.borrower;
  const promiseTab = PROMISE_TAB_VIEWS.includes(view);
  const lp = c.latestPromise;
  const dateLabel = promiseTab ? "Premtimi" : "Ndjekja";
  const date = promiseTab ? lp?.promiseDate : c.nextActionDate;
  const late = !!date && (promiseTab
    ? new Date(date) < new Date(new Date().toISOString().slice(0, 10))
    : new Date(date) < new Date());

  return (
    <MCard onClick={onClick} className="px-4 py-3.5">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="line-clamp-2 break-words text-[15.5px] font-semibold leading-snug text-gray-900">{b?.fullName ?? "—"}</div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[12.5px] text-gray-500">
            <span>{c.loan?.institution?.shortName ?? "—"}</span>
            <span className="break-all font-mono">{c.loan?.loanNumber ?? "—"}</span>
            {c.status !== "ACTIVE" && <StatusBadge status={c.status} />}
          </div>
        </div>
        <MCall phone={b?.phones?.[0]?.phoneNumber} name={b?.fullName} />
      </div>
      <div className="mt-2.5 flex items-end justify-between gap-3 border-t border-gray-100 pt-2.5">
        <div>
          <div className="text-[12px] text-gray-500">Borxhi</div>
          <div className="text-[17px] font-bold leading-tight tabular text-gray-900">{formatCurrency(Number(c.loan?.currentOutstandingBalance ?? 0))}</div>
        </div>
        <div className="text-right">
          <div className="text-[12px] text-gray-500">{dateLabel}{promiseTab && lp?.promisedAmount ? ` · ${formatCurrency(Number(lp.promisedAmount))}` : ""}</div>
          <div className={`text-[14px] font-semibold leading-tight ${late ? "text-red-600" : date ? "text-gray-800" : "text-gray-300"}`}>
            {date ? fmtDate(new Date(date), "dayMonthLong") : "—"}
          </div>
        </div>
      </div>
    </MCard>
  );
}
