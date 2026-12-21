"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { FolderOpen } from "lucide-react";
import { cases as casesApi } from "@/lib/api";

/**
 * Shown when a search on a record list (payments, activities, agreements, legal) finds nothing among the
 * user's own records. Finding a CLIENT is company-wide, so the client is still looked up in all of DLR and
 * shown here with the officer who handles it — without exposing other officers' payments/activities.
 */
export function ClientSearchFallback({ query, what }: { query: string; what: string }) {
  const router = useRouter();
  const q = query.trim();
  const [rows, setRows] = useState<any[] | null>(null);

  useEffect(() => {
    if (q.length < 2) { setRows(null); return; }
    let stale = false;
    setRows(null);
    casesApi.list({ search: q, limit: 5 })
      .then((r) => { if (!stale) setRows(r.data ?? []); })
      .catch(() => { if (!stale) setRows([]); });
    return () => { stale = true; };
  }, [q]);

  if (q.length < 2 || rows === null) return null;

  return (
    <div className="mt-3 w-full max-w-md text-left">
      <div className="text-[11px] text-gray-400 mb-1.5 text-center">
        {rows.length > 0
          ? <>Nuk ka {what} tuaja për "<strong>{q}</strong>", por këta klientë ekzistojnë në DLR:</>
          : <>Asnjë klient për "<strong>{q}</strong>" nuk u gjet në DLR.</>}
      </div>
      {rows.map((c) => (
        <button key={c.id} onClick={() => router.push(`/cases/${c.id}`)}
          className="w-full flex items-start gap-3 px-3 py-2 rounded-lg border border-gray-100 bg-gray-50/60 hover:bg-brand-50/60 transition-colors text-left mb-1.5">
          <div className="w-7 h-7 rounded-lg bg-brand-50 flex items-center justify-center shrink-0 mt-0.5">
            <FolderOpen size={12} className="text-brand-600" />
          </div>
          <div className="min-w-0">
            <div className="text-[13px] font-medium text-gray-900 leading-snug break-words">{c.loan?.borrower?.fullName ?? "—"}</div>
            <div className="text-[11px] text-gray-400 break-all">
              <span className="font-mono">{c.loan?.loanNumber ?? "—"}</span>
              {c.loan?.institution?.shortName && <> · {c.loan.institution.shortName}</>}
              {c.assignedOfficer?.fullName && <> · Zyrtari: {c.assignedOfficer.fullName}</>}
            </div>
          </div>
        </button>
      ))}
    </div>
  );
}
