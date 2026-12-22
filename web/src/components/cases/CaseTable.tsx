"use client";

// The client table of the Klientët page — also used by Monitorimi → officer, so the columns never differ.
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { fmtDate } from "@/lib/date";
import { formatCurrency } from "@/lib/utils";
import { PROMISE_TAB_VIEWS } from "@/lib/case-views";

export function CaseTable({ rows: data, view, onDelete }: { rows: any[]; view: string; onDelete?: (caseId: string) => void }) {
  const router = useRouter();
  return (
    <table className="w-full min-w-[1540px] table-fixed">
      <thead>
        <tr className="border-b border-gray-100">
          {/* Fixed column widths — table-fixed layout enforces these */}
          <th className="w-[160px] px-3 py-2 text-left text-[10px] font-semibold text-gray-400 uppercase tracking-wide bg-gray-50/50">Emri / ID</th>
          <th className="w-[105px] px-3 py-2 text-left text-[10px] font-semibold text-gray-400 uppercase tracking-wide bg-gray-50/50 whitespace-nowrap">Telefon</th>
          <th className="w-[110px] px-3 py-2 text-left text-[10px] font-semibold text-gray-400 uppercase tracking-wide bg-gray-50/50">Adresa</th>
          <th className="w-[115px] px-3 py-2 text-left text-[10px] font-semibold text-gray-400 uppercase tracking-wide bg-gray-50/50">Banka</th>
          <th className="w-[110px] px-3 py-2 text-left text-[10px] font-semibold text-gray-400 uppercase tracking-wide bg-gray-50/50 whitespace-nowrap">Borxhi Aktual</th>
          <th className="w-[115px] px-3 py-2 text-left text-[10px] font-semibold text-gray-400 uppercase tracking-wide bg-gray-50/50">Zyrtari 1</th>
          <th className="w-[105px] px-3 py-2 text-left text-[10px] font-semibold text-gray-400 uppercase tracking-wide bg-gray-50/50">Zyrtari 2</th>
          <th className="w-[80px]  px-3 py-2 text-left text-[10px] font-semibold text-gray-400 uppercase tracking-wide bg-gray-50/50">Qyteti</th>
          <th className="w-[120px] px-3 py-2 text-left text-[10px] font-semibold text-gray-400 uppercase tracking-wide bg-gray-50/50">Garant 1</th>
          <th className="w-[110px] px-3 py-2 text-left text-[10px] font-semibold text-gray-400 uppercase tracking-wide bg-gray-50/50">Garant 2</th>
          <th className="w-[120px] px-3 py-2 text-left text-[10px] font-semibold text-gray-400 uppercase tracking-wide bg-gray-50/50">Bashkëkreditues</th>
          <th className="w-[130px] pl-5 pr-3 py-2 text-left text-[10px] font-semibold text-gray-400 uppercase tracking-wide bg-gray-50/50 whitespace-nowrap">Premtimi</th>
          {!PROMISE_TAB_VIEWS.includes(view) && <th className="w-[130px] px-3 py-2 text-left text-[10px] font-semibold text-gray-400 uppercase tracking-wide bg-gray-50/50 whitespace-nowrap">Ndjekja e Radhës</th>}
          {onDelete && <th className="w-[40px] px-2 py-2 bg-gray-50/50" />}
        </tr>
      </thead>
      <tbody>
        {data.map((c) => {
          const b = c.loan?.borrower;
          const parties = c.loan?.relatedParties ?? [];
          const guarantors = parties.filter((p: any) => p.role === "GUARANTOR");
          const coborrower = parties.find((p: any) => p.role === "CO_BORROWER");
          const phone = b?.phones?.[0]?.phoneNumber;
          const latestPromise = c.latestPromise;
          const showFollowUp = !!c.nextActionDate;
          const promiseDaysOverdue = (() => {
            if (!latestPromise) return 0;
            const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Belgrade' }).format(new Date());
            const promiseStr = new Date(latestPromise.promiseDate).toISOString().slice(0, 10);
            if (promiseStr >= todayStr) return 0;
            return Math.round((new Date(todayStr).getTime() - new Date(promiseStr).getTime()) / 86400000);
          })();
          return (
            <tr key={c.id} onClick={() => router.push(`/cases/${c.id}`)} className="border-b border-gray-50 hover:bg-gray-50/60 cursor-pointer transition-colors group">
              <td className="px-3 py-2 overflow-hidden">
                <div className="text-[12px] font-semibold text-gray-900 truncate" title={b?.fullName ?? undefined}>{b?.fullName ?? "—"}</div>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className="text-[10px] text-gray-400 font-mono">{b?.personalId?.startsWith("NOID-") ? "—" : (b?.personalId ?? "—")}</span>
                  {c.status && c.status !== "ACTIVE" && (() => {
                    const cfg: Record<string, { label: string; color: string }> = {
                      LEGAL:      { label: "Juridike",  color: "bg-red-100 text-red-700" },
                      SUSPENDED:  { label: "Pezulluar", color: "bg-amber-100 text-amber-700" },
                      CLOSED:     { label: "Mbyllur",   color: "bg-gray-100 text-gray-500" },
                      ANKES:      { label: "Ankesë",    color: "bg-purple-100 text-purple-700" },
                      AKTGJYKIM:  { label: "Aktgjykim", color: "bg-blue-100 text-blue-700" },
                    };
                    const s = cfg[c.status];
                    return s ? (
                      <span className={`inline-block px-1.5 py-px rounded text-[9px] font-semibold leading-tight ${s.color}`}>{s.label}</span>
                    ) : null;
                  })()}
                </div>
              </td>
              <td className="px-3 py-2 whitespace-nowrap">
                <span className="text-[11px] text-gray-600 font-mono">{phone ?? "—"}</span>
              </td>
              <td className="px-3 py-2 overflow-hidden">
                <div className="text-[11px] text-gray-500 truncate" title={b?.address ?? undefined}>{b?.address ?? "—"}</div>
              </td>
              <td className="px-3 py-2 overflow-hidden">
                <div className="text-[11px] text-gray-600 truncate" title={c.loan?.institution?.shortName ?? undefined}>{c.loan?.institution?.shortName ?? "—"}</div>
                <div className="text-[10px] text-gray-400 font-mono truncate">{c.loan?.loanNumber ?? ""}</div>
              </td>
              <td className="px-3 py-2 whitespace-nowrap">
                <span className="text-[12px] font-bold text-gray-900 tabular-nums">{formatCurrency(Number(c.loan?.currentOutstandingBalance ?? 0))}</span>
              </td>
              <td className="px-3 py-2 overflow-hidden">
                <div className="text-[11px] text-gray-600 truncate" title={c.assignedOfficer?.fullName ?? undefined}>{c.assignedOfficer?.fullName ?? "—"}</div>
              </td>
              <td className="px-3 py-2 overflow-hidden">
                <div className="text-[11px] text-gray-500 truncate" title={c.secondaryOfficer?.fullName ?? undefined}>{c.secondaryOfficer?.fullName ?? "—"}</div>
              </td>
              <td className="px-3 py-2 overflow-hidden">
                <div className="text-[11px] text-gray-500 truncate" title={b?.city ?? undefined}>{b?.city ?? "—"}</div>
              </td>
              <td className="px-3 py-2 overflow-hidden">
                <div className="text-[11px] text-gray-600 truncate" title={guarantors[0]?.person?.fullName ?? undefined}>{guarantors[0]?.person?.fullName ?? "—"}</div>
              </td>
              <td className="px-3 py-2 overflow-hidden">
                <div className="text-[11px] text-gray-500 truncate" title={guarantors[1]?.person?.fullName ?? undefined}>{guarantors[1]?.person?.fullName ?? "—"}</div>
              </td>
              <td className="px-3 py-2 overflow-hidden">
                <div className="text-[11px] text-gray-500 truncate" title={coborrower?.person?.fullName ?? undefined}>{coborrower?.person?.fullName ?? "—"}</div>
              </td>
              <td className="pl-5 pr-3 py-2 whitespace-nowrap">
                {latestPromise ? (
                  <div>
                    <div className="text-[11px] font-medium text-gray-700">
                      {fmtDate(new Date(latestPromise.promiseDate), "short")}
                    </div>
                    <div className="text-[10px] text-gray-400">{formatCurrency(Number(latestPromise.promisedAmount ?? 0))}</div>
                    {promiseDaysOverdue > 0 && (
                      <div className={`text-[10px] font-semibold ${promiseDaysOverdue > 30 ? "text-red-600" : "text-amber-600"}`}>
                        {promiseDaysOverdue} ditë vonesë
                      </div>
                    )}
                  </div>
                ) : <span className="text-gray-300">—</span>}
              </td>
              {!PROMISE_TAB_VIEWS.includes(view) && (
              <td className="px-3 py-2 overflow-hidden">
                {showFollowUp ? (() => {
                  const overdue = new Date(c.nextActionDate) < new Date();
                  return (
                    <div>
                      <div className={`text-[11px] font-medium ${overdue ? "text-red-500" : "text-gray-700"}`}>
                        {fmtDate(new Date(c.nextActionDate), "short")}
                      </div>
                      {c.nextActionNote && (
                        <div className="text-[10px] text-gray-400 truncate" title={c.nextActionNote}>{c.nextActionNote}</div>
                      )}
                    </div>
                  );
                })() : <span className="text-gray-300">—</span>}
              </td>
              )}
              {onDelete && (
                <td className="px-2 pr-6 py-2">
                  <button
                    onClick={(e) => { e.stopPropagation(); onDelete(c.id); }}
                    className="w-6 h-6 flex items-center justify-center rounded opacity-0 group-hover:opacity-100 text-gray-400 hover:text-red-500 hover:bg-red-50 transition-all"
                    title="Fshi klientin"
                  >
                    <Trash2 size={12} />
                  </button>
                </td>
              )}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
