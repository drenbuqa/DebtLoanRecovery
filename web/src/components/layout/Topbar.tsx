"use client";

import { fmtDate } from "@/lib/date";
import React, { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { Search, Bell, HelpCircle, X, FolderOpen, AlertCircle, CheckSquare, Scale, ChevronRight, CalendarDays } from "lucide-react";
import { cases as casesApi, notifications as notificationsApi } from "@/lib/api";
import { useAuth } from "@/lib/auth";

// ── Types ────────────────────────────────────────────────────
export interface HelpItem {
  title: string;
  body: string;
}

interface TopbarProps {
  title: string;
  subtitle?: string;
  children?: React.ReactNode;
  help?: HelpItem[];
}

// ── Client search (shared by desktop + mobile) ───────────────
const SEARCH_MIN_CHARS = 2;
const SEARCH_LIMIT = 8;

// Same accent folding as the server (api/src/common/case-search.ts): ë→e, ç→c … one character stays one character
const ACCENTED = "ëçéèêàáâíìîóòôúùûüöäñËÇÉÈÊÀÁÂÍÌÎÓÒÔÚÙÛÜÖÄÑ";
const PLAIN    = "eceeeaaaiiioooouuuuoan" + "eceeeaaaiiioooouuuuoan";
function fold(text: string): string {
  let out = "";
  for (const ch of text) {
    const i = ACCENTED.indexOf(ch);
    if (i >= 0) { out += PLAIN[i]; continue; }
    const lower = ch.toLowerCase();
    out += lower.length === 1 ? lower : ch;
  }
  return out;
}

/** Name with the typed words highlighted (ignores case and Albanian letters). */
function HighlightedName({ text, query }: { text: string; query: string }) {
  const folded = fold(text);
  const marks: [number, number][] = [];
  for (const token of query.trim().split(/\s+/).filter(Boolean).map(fold)) {
    let from = 0;
    while (token && from <= folded.length - token.length) {
      const i = folded.indexOf(token, from);
      if (i < 0) break;
      marks.push([i, i + token.length]);
      from = i + token.length;
    }
  }
  if (marks.length === 0) return <>{text}</>;
  marks.sort((x, y) => x[0] - y[0]);
  const merged: [number, number][] = [];
  for (const m of marks) {
    const last = merged[merged.length - 1];
    if (last && m[0] <= last[1]) last[1] = Math.max(last[1], m[1]);
    else merged.push([...m] as [number, number]);
  }
  const parts: React.ReactNode[] = [];
  let pos = 0;
  merged.forEach(([from, to], idx) => {
    if (from > pos) parts.push(text.slice(pos, from));
    parts.push(<span key={idx} className="bg-amber-100 text-gray-900 rounded-[3px]">{text.slice(from, to)}</span>);
    pos = to;
  });
  if (pos < text.length) parts.push(text.slice(pos));
  return <>{parts}</>;
}

/** Search the clients as you type: waits for 2 letters, ignores out-of-date answers. */
function useClientSearch() {
  const [query, setQuery]     = useState("");
  const [results, setResults] = useState<any[]>([]);
  const [total, setTotal]     = useState(0);
  const [loading, setLoading] = useState(false);
  const latest                = useRef(0);

  useEffect(() => {
    const q = query.trim();
    const ticket = ++latest.current;
    if (q.length < SEARCH_MIN_CHARS) { setResults([]); setTotal(0); setLoading(false); return; }
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await casesApi.list({ search: q, limit: SEARCH_LIMIT });
        if (ticket !== latest.current) return; // a newer search has started — drop this answer
        setResults(res.data ?? []);
        setTotal(res.meta?.total ?? (res.data ?? []).length);
      } catch {
        if (ticket === latest.current) { setResults([]); setTotal(0); }
      } finally {
        if (ticket === latest.current) setLoading(false);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  const clear = () => { latest.current++; setQuery(""); setResults([]); setTotal(0); setLoading(false); };
  return { query, setQuery, results, total, loading, clear, ready: query.trim().length >= SEARCH_MIN_CHARS };
}

/** Second line of a result: bank loan number · bank · personal ID (so same-name clients can be told apart). */
function resultMeta(c: any) {
  const pid = c.loan?.borrower?.personalId;
  return {
    loanNumber: c.loan?.loanNumber ?? "—",
    bank: c.loan?.institution?.shortName as string | undefined,
    personalId: pid && !String(pid).startsWith("NOID-") ? String(pid) : undefined,
    officer: c.assignedOfficer?.fullName as string | undefined,
  };
}

const STATUS_BADGE: Record<string, string> = {
  ACTIVE: "bg-emerald-100 text-emerald-700",
  SUSPENDED: "bg-amber-100 text-amber-700",
  LEGAL: "bg-brand-100 text-brand-700",
  CLOSED: "bg-gray-100 text-gray-500",
  ANKES: "bg-purple-100 text-purple-700",
  AKTGJYKIM: "bg-blue-100 text-blue-700",
};
const STATUS_LABEL: Record<string, string> = {
  ACTIVE: "Aktiv", SUSPENDED: "Pezulluar", CLOSED: "Mbyllur",
  LEGAL: "Juridike", ANKES: "Ankesë", AKTGJYKIM: "Aktgjykim",
};

// ── Global search ────────────────────────────────────────────
function GlobalSearch() {
  const { query, setQuery, results, total, loading, clear, ready } = useClientSearch();
  const [open, setOpen]     = useState(false);
  const [active, setActive] = useState(0);
  const ref                 = useRef<HTMLDivElement>(null);
  const router              = useRouter();

  useEffect(() => {
    function handler(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  // The best match (first row) is always the highlighted one, so Enter opens it
  useEffect(() => { setActive(0); }, [results]);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>(`[data-result="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  function go(id: string) {
    router.push(`/cases/${id}`);
    clear(); setOpen(false);
  }
  function seeAll() {
    router.push(`/cases?search=${encodeURIComponent(query.trim())}`);
    setOpen(false);
  }

  function onKey(e: React.KeyboardEvent) {
    if (e.key === "Escape") { clear(); setOpen(false); return; }
    if (!results.length) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive((i) => Math.min(i + 1, results.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
    else if (e.key === "Enter") { e.preventDefault(); go(results[Math.min(active, results.length - 1)].id); }
  }

  return (
    <div ref={ref} className="relative w-64">
      <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
      <input
        type="text"
        value={query}
        onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
        onFocus={() => query.trim() && setOpen(true)}
        onKeyDown={onKey}
        placeholder="Kërko emër, mbiemër ose nr. kredie…"
        data-global-search
        role="combobox"
        aria-expanded={open}
        aria-controls="global-search-results"
        className="w-full h-8 pl-8 pr-8 bg-gray-50 border border-gray-200 rounded-md text-[13px] text-gray-700 placeholder:text-gray-400 focus:outline-none focus:ring-1 focus:ring-brand-400 focus:border-brand-400 transition"
      />
      {query && (
        <button onClick={() => { clear(); setOpen(false); }}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
          <X size={12} />
        </button>
      )}

      {open && query.trim() && (
        <div id="global-search-results" role="listbox"
          className="absolute top-full mt-1.5 right-0 w-[34rem] max-w-[calc(100vw-2rem)] max-h-[70vh] overflow-y-auto bg-white border border-gray-200 rounded-xl shadow-xl z-50">
          {!ready ? (
            <div className="px-4 py-3 text-[12px] text-gray-400">Shkruani të paktën {SEARCH_MIN_CHARS} shkronja…</div>
          ) : loading && results.length === 0 ? (
            <div className="px-4 py-3 text-[12px] text-gray-400">Duke kërkuar…</div>
          ) : results.length === 0 ? (
            <div className="px-4 py-3 text-[12px] text-gray-400">Nuk u gjet asnjë klient për "<strong>{query.trim()}</strong>"</div>
          ) : (
            <>
              <div className="px-3 pt-2.5 pb-1 flex items-center justify-between text-[10px] font-semibold text-gray-400 uppercase tracking-wide">
                <span>Klientët · {total.toLocaleString()}</span>
                <span className="normal-case font-normal text-gray-300">↑↓ për të lëvizur · Enter për të hapur</span>
              </div>
              {results.map((c, i) => {
                const name = c.loan?.borrower?.fullName ?? "—";
                const m = resultMeta(c);
                return (
                  <button key={c.id} data-result={i} role="option" aria-selected={i === active}
                    onClick={() => go(c.id)} onMouseEnter={() => setActive(i)}
                    className={`w-full flex items-start gap-3 px-3 py-2.5 transition-colors text-left border-b border-gray-50 last:border-0 ${i === active ? "bg-brand-50/60" : "hover:bg-gray-50"}`}>
                    <div className="w-7 h-7 rounded-lg bg-brand-50 flex items-center justify-center shrink-0 mt-0.5">
                      <FolderOpen size={12} className="text-brand-600" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-[13px] font-medium text-gray-900 leading-snug break-words"><HighlightedName text={name} query={query} /></div>
                      <div className="text-[11px] text-gray-400 mt-0.5 break-all">
                        <span className="font-mono"><HighlightedName text={m.loanNumber} query={query} /></span>
                        {m.bank && <span> · {m.bank}</span>}
                        {m.personalId && <span> · ID <HighlightedName text={m.personalId} query={query} /></span>}
                        {m.officer && <span> · Zyrtari: {m.officer}</span>}
                      </div>
                    </div>
                    <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded uppercase shrink-0 ${STATUS_BADGE[c.status] ?? "bg-gray-100 text-gray-500"}`}>
                      {STATUS_LABEL[c.status] ?? c.status}
                    </span>
                  </button>
                );
              })}
              {total > results.length && (
                <button onClick={seeAll}
                  className="w-full flex items-center justify-center gap-1 px-3 py-2.5 text-[12px] text-brand-600 hover:bg-brand-50 border-t border-gray-100 font-medium transition-colors">
                  Shiko të gjitha {total.toLocaleString()} rezultatet <ChevronRight size={12} />
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

// ── Notifications ────────────────────────────────────────────
function NotifDot() {
  return <span className="w-2 h-2 rounded-full bg-brand-500 shrink-0 mt-1.5" />;
}

function NotificationsPanel() {
  const [open, setOpen]               = useState(false);
  const [alerts, setAlerts]           = useState<any>(null);
  const [notifs, setNotifs]           = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading]         = useState(false);
  const [alertsNew, setAlertsNew]     = useState(false);
  // True when the panel hasn't been opened today — drives the badge dot for business alerts
  const [hasUnseenAlerts, setHasUnseenAlerts] = useState(false);
  const ref                           = useRef<HTMLDivElement>(null);
  const router                        = useRouter();
  const { user, scopedToSelf }        = useAuth();

  useEffect(() => {
    function handler(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(o => {
          if (o) { notificationsApi.markAllRead().catch(() => {}); setUnreadCount(0); }
          return false;
        });
      }
    }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  // Poll unread count every 60 s so badge stays fresh; also read localStorage for unseen alerts
  useEffect(() => {
    if (!user) return;
    function fetchCount() {
      notificationsApi.unreadCount().then(r => setUnreadCount(r.count ?? 0)).catch(() => {});
    }
    fetchCount();
    // Check if the panel was opened today; if not, show the alert badge dot
    try {
      const today = new Date().toDateString();
      setHasUnseenAlerts(localStorage.getItem("notif_panel_date") !== today);
    } catch {}
    const id = setInterval(fetchCount, 60_000);
    return () => clearInterval(id);
  }, [user]);

  async function loadPanel() {
    if (!user) return;
    const promises: Promise<any>[] = [notificationsApi.list().catch(() => [])];
    if (!scopedToSelf) promises.push(casesApi.dashboardStats().catch(() => null));
    const [ns, stats] = await Promise.all(promises);
    setNotifs(ns ?? []);
    if (stats !== undefined) setAlerts(stats);
  }

  async function toggle() {
    if (open) {
      setOpen(false);
      return;
    }

    // Business alerts are "new" if the panel hasn't been opened today
    try {
      const today = new Date().toDateString();
      const lastSeen = localStorage.getItem("notif_panel_date");
      setAlertsNew(lastSeen !== today);
      setHasUnseenAlerts(false);
      localStorage.setItem("notif_panel_date", today);
    } catch {}

    setOpen(true);
    setLoading(true);
    await loadPanel().catch(() => {});
    setLoading(false);
    // Mark all as read now that the user has seen the panel; reset badge
    notificationsApi.markAllRead().catch(() => {});
    setUnreadCount(0);
  }

  function goAndClose(path: string, notifId?: string) {
    if (notifId) notificationsApi.markRead(notifId).catch(() => {});
    // Clear badge when navigating away from a notification
    setUnreadCount(c => Math.max(0, c - 1));
    router.push(path);
    setOpen(false);
  }

  const hasBusinessAlerts = !scopedToSelf && alerts && (
    alerts.promisesToday > 0 || alerts.overdueInstallments > 0 || alerts.legalCases > 0
  );

  return (
    <div ref={ref} className="relative">
      <button onClick={toggle}
        className="relative w-9 h-9 flex items-center justify-center rounded-xl text-gray-500 hover:text-gray-700 hover:bg-gray-100 transition-colors">
        <Bell size={18} />
        {unreadCount > 0 ? (
          <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] bg-red-500 rounded-full text-[9px] text-white font-bold flex items-center justify-center px-1 ring-2 ring-white">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        ) : hasUnseenAlerts ? (
          <span className="absolute -top-0.5 -right-0.5 w-[10px] h-[10px] bg-red-500 rounded-full ring-2 ring-white" />
        ) : null}
      </button>

      {open && (
        <div className="absolute top-full right-0 mt-1.5 w-80 bg-white border border-gray-200 rounded-xl shadow-xl z-50 overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
            <span className="text-[13px] font-semibold text-gray-900">Njoftimet</span>
          </div>

          {loading ? (
            <div className="px-4 py-6 text-[12px] text-gray-400 text-center">Duke ngarkuar…</div>
          ) : (
            <div className="divide-y divide-gray-50 max-h-96 overflow-y-auto">

              {/* Personal notifications — unread items get a blue dot + subtle bg */}
              {notifs.slice(0, 10).map(n => {
                const unread = !n.readAt;
                const link = n.link ?? "/";
                const Icon = link.startsWith("/cases") ? FolderOpen
                           : link.startsWith("/legal") ? Scale
                           : CalendarDays;
                return (
                  <button key={n.id} onClick={() => goAndClose(link, n.id)}
                    className={`w-full flex items-start gap-3 px-4 py-3 hover:bg-gray-50 transition-colors text-left ${unread ? "bg-blue-50/40" : ""}`}>
                    <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${unread ? "bg-brand-100" : "bg-brand-50"}`}>
                      <Icon size={13} className="text-brand-600" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className={`text-[13px] truncate ${unread ? "font-semibold text-gray-900" : "font-medium text-gray-700"}`}>
                        {n.title}
                      </div>
                      {n.body && <div className="text-[11px] text-gray-400 mt-0.5 truncate">{n.body}</div>}
                      <div className="text-[10px] text-gray-300 mt-0.5">
                        {fmtDate(new Date(n.createdAt), "short")}
                      </div>
                    </div>
                    {unread && <NotifDot />}
                  </button>
                );
              })}

              {/* Business alerts — shown as "new" if first panel open today */}
              {!scopedToSelf && alerts?.overdueInstallments > 0 && (
                <button onClick={() => goAndClose("/agreements")}
                  className={`w-full flex items-start gap-3 px-4 py-3 hover:bg-gray-50 transition-colors text-left ${alertsNew ? "bg-blue-50/40" : ""}`}>
                  <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${alertsNew ? "bg-red-100" : "bg-red-50"}`}>
                    <AlertCircle size={13} className="text-red-500" />
                  </div>
                  <div className="flex-1">
                    <div className={`text-[13px] ${alertsNew ? "font-semibold text-gray-900" : "font-medium text-gray-700"}`}>
                      {alerts.overdueInstallments} këst{alerts.overdueInstallments !== 1 ? "e" : ""} me vonesë
                    </div>
                    <div className="text-[11px] text-gray-400">Kërkon ndjekje të menjëhershme</div>
                  </div>
                  {alertsNew && <NotifDot />}
                </button>
              )}

              {!scopedToSelf && alerts?.promisesToday > 0 && (
                <button onClick={() => goAndClose("/cases?view=promises_today")}
                  className={`w-full flex items-start gap-3 px-4 py-3 hover:bg-gray-50 transition-colors text-left ${alertsNew ? "bg-blue-50/40" : ""}`}>
                  <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${alertsNew ? "bg-amber-100" : "bg-amber-50"}`}>
                    <CheckSquare size={13} className="text-amber-500" />
                  </div>
                  <div className="flex-1">
                    <div className={`text-[13px] ${alertsNew ? "font-semibold text-gray-900" : "font-medium text-gray-700"}`}>
                      {alerts.promisesToday} premtim{alerts.promisesToday !== 1 ? "e" : ""} pagese për sot
                    </div>
                    <div className="text-[11px] text-gray-400">Ndiqni angazhimet e pagesave</div>
                  </div>
                  {alertsNew && <NotifDot />}
                </button>
              )}

              {!scopedToSelf && alerts?.legalCases > 0 && (
                <button onClick={() => goAndClose("/legal")}
                  className={`w-full flex items-start gap-3 px-4 py-3 hover:bg-gray-50 transition-colors text-left ${alertsNew ? "bg-blue-50/40" : ""}`}>
                  <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${alertsNew ? "bg-brand-100" : "bg-brand-50"}`}>
                    <Scale size={13} className="text-brand-600" />
                  </div>
                  <div className="flex-1">
                    <div className={`text-[13px] ${alertsNew ? "font-semibold text-gray-900" : "font-medium text-gray-700"}`}>
                      {alerts.legalCases} klient juridike aktive
                    </div>
                    <div className="text-[11px] text-gray-400">Procedime që kërkojnë vëmendje</div>
                  </div>
                  {alertsNew && <NotifDot />}
                </button>
              )}

              {notifs.length === 0 && !hasBusinessAlerts && (
                <div className="px-4 py-8 text-center">
                  <div className="text-[13px] font-medium text-gray-700 mb-1">Gjithçka në rregull</div>
                  <div className="text-[12px] text-gray-400">Nuk ka njoftime të reja.</div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Help panel ───────────────────────────────────────────────
const DEFAULT_HELP: HelpItem[] = [
  { title: "Si të gjeni një klient shpejt", body: "Klikoni shiritin e kërkimit në krye (ose shtypni / në tastierë) dhe filloni të shkruani emrin e debitorit, numrin personal ose referencën. Rezultatet shfaqen menjëherë — klikoni mbi klientin për të hapur faqen e plotë." },
  { title: "Si të lëvizni midis seksioneve", body: "Përdorni menunë anësore në të majtë (ose menunë e poshtme nëse jeni në celular). Çdo seksion ka funksionin e vet: Klientë për portofolinë, Aktivitete për regjistrimin e kontakteve, Pagesa për arkëtimet, Marrëveshje për planet e ripagimit." },
  { title: "Si të regjistroni punën tuaj ditore", body: "Pas çdo kontakti me debitorin, shkoni te klienti dhe klikoni 'Regjistro Aktivitet' — zgjidhni llojin (telefonatë, vizitë), rezultatin dhe nëse klienti dha premtim pagese. Kjo mban gjurmë të punës suaj dhe njofton ekipin." },
  { title: "Njoftimet — çfarë do të thotë?", body: "Ikona e ziles në krye tregon njoftimet tuaja. Njoftoheni kur: caktohet një klient i ri tek ju, një premtim pagese kalon datën pa pagesë, ose një marrëveshje thyhet. Klikoni njoftimin për të shkuar direkt te klienti." },
];

function HelpPanel({ items }: { items: HelpItem[] }) {
  const [open, setOpen] = useState(false);
  const ref             = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handler(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((o) => !o)}
        className="w-9 h-9 flex items-center justify-center rounded-xl text-gray-500 hover:text-gray-700 hover:bg-gray-100 transition-colors">
        <HelpCircle size={18} />
      </button>

      {open && (
        <div className="absolute top-full right-0 mt-1.5 w-80 bg-white border border-gray-200 rounded-xl shadow-xl z-50 overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
            <span className="text-[13px] font-semibold text-gray-900">Ndihmë — Si të përdorni këtë faqe</span>
            <button onClick={() => setOpen(false)} className="modal-close-btn"><X size={14} /></button>
          </div>
          <div className="p-4 space-y-4 max-h-[480px] overflow-y-auto">
            {items.map((item, i) => (
              <div key={i}>
                <div className="text-[12px] font-semibold text-gray-800 mb-1">{item.title}</div>
                <div className="text-[12px] text-gray-500 leading-relaxed">{item.body}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Mobile search overlay ────────────────────────────────────
function MobileSearchOverlay({ onClose }: { onClose: () => void }) {
  const { query, results, total, loading, setQuery, ready } = useClientSearch();
  const inputRef = useRef<HTMLInputElement>(null);
  const router   = useRouter();

  useEffect(() => { inputRef.current?.focus(); }, []);

  function go(id: string) { router.push(`/cases/${id}`); onClose(); }

  return (
    <div className="fixed inset-0 z-[60] flex flex-col" style={{ background: "rgba(0,0,0,0.45)", backdropFilter: "blur(4px)" }}>
      <div className="bg-white flex flex-col" style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}>
        <div className="flex items-center gap-3 px-4 h-14 shrink-0">
          <div className="flex-1 flex items-center gap-2.5 bg-gray-100 rounded-xl px-3 py-2.5">
            <Search size={15} className="text-gray-400 shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && results.length) go(results[0].id); }}
              placeholder="Kërko emër, mbiemër ose nr. kredie…"
              className="flex-1 text-[15px] text-gray-900 placeholder:text-gray-400 bg-transparent outline-none"
            />
            {query && (
              <button onClick={() => setQuery("")} className="text-gray-400 active:text-gray-600 shrink-0">
                <X size={14} />
              </button>
            )}
          </div>
          <button onClick={onClose} className="text-brand-600 font-semibold text-[14px] shrink-0 px-1">
            Anulo
          </button>
        </div>
        <div className="h-px bg-gray-100" />
        <div className="max-h-[70vh] overflow-y-auto">
          {query.trim() && !ready ? (
            <div className="px-4 py-6 text-[13px] text-gray-400 text-center">Shkruani të paktën {SEARCH_MIN_CHARS} shkronja…</div>
          ) : loading && results.length === 0 ? (
            <div className="px-4 py-5 space-y-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="flex items-center gap-3 animate-pulse">
                  <div className="w-10 h-10 rounded-2xl bg-gray-100 shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3.5 w-32 bg-gray-100 rounded" />
                    <div className="h-2.5 w-20 bg-gray-100 rounded" />
                  </div>
                </div>
              ))}
            </div>
          ) : ready && results.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <div className="w-12 h-12 rounded-2xl bg-gray-100 flex items-center justify-center mx-auto mb-3">
                <Search size={18} className="text-gray-400" />
              </div>
              <div className="text-[14px] font-medium text-gray-600">Nuk u gjet asnjë klient</div>
              <div className="text-[12px] text-gray-400 mt-1">Provoni me fjalë të tjera</div>
            </div>
          ) : results.length > 0 ? (
            <>
              <div className="px-4 pt-4 pb-1.5 text-[10px] font-bold text-gray-400 uppercase tracking-widest">Klientët · {total.toLocaleString()}</div>
              {results.map((c) => {
                const name = c.loan?.borrower?.fullName ?? "—";
                const initials = name !== "—"
                  ? name.split(" ").map((n: string) => n[0]).join("").slice(0, 2).toUpperCase()
                  : "?";
                const m = resultMeta(c);
                return (
                  <button key={c.id} onClick={() => go(c.id)}
                    className="w-full flex items-start gap-3 px-4 py-3 border-b border-gray-50 text-left active:bg-brand-50 transition-colors">
                    <div className="w-10 h-10 rounded-2xl bg-brand-50 flex items-center justify-center shrink-0">
                      <span className="text-brand-600 text-[12px] font-bold">{initials}</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-[14px] font-semibold text-gray-900 leading-snug break-words"><HighlightedName text={name} query={query} /></div>
                      <div className="text-[12px] text-gray-400 mt-0.5 break-all">
                        <span className="font-mono"><HighlightedName text={m.loanNumber} query={query} /></span>
                        {m.bank && <span> · {m.bank}</span>}
                        {m.personalId && <span> · ID <HighlightedName text={m.personalId} query={query} /></span>}
                        {m.officer && <span> · Zyrtari: {m.officer}</span>}
                      </div>
                    </div>
                    <span className={`text-[10px] font-bold px-2 py-1 rounded-lg uppercase shrink-0 ${STATUS_BADGE[c.status] ?? "bg-gray-100 text-gray-500"}`}>
                      {STATUS_LABEL[c.status] ?? c.status}
                    </span>
                  </button>
                );
              })}
              {total > results.length && (
                <button onClick={() => { router.push(`/cases?search=${encodeURIComponent(query.trim())}`); onClose(); }}
                  className="w-full flex items-center justify-center gap-1.5 px-4 py-4 text-[13px] text-brand-600 font-semibold active:bg-brand-50">
                  Shiko të gjitha {total.toLocaleString()} rezultatet <ChevronRight size={14} />
                </button>
              )}
            </>
          ) : (
            <div className="px-4 py-10 text-center">
              <div className="w-12 h-12 rounded-2xl bg-gray-100 flex items-center justify-center mx-auto mb-3">
                <Search size={18} className="text-gray-400" />
              </div>
              <div className="text-[14px] font-medium text-gray-600">Kërko klient</div>
              <div className="text-[12px] text-gray-400 mt-1 leading-relaxed">
                Shkruani emrin dhe mbiemrin<br />ose numrin e kredisë së bankës
              </div>
            </div>
          )}
        </div>
      </div>
      <div className="flex-1" onClick={onClose} />
    </div>
  );
}

// ── Topbar ───────────────────────────────────────────────────
export default function Topbar({ title, subtitle, children, help }: TopbarProps) {
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  return (
    <>
      {mobileSearchOpen && <MobileSearchOverlay onClose={() => setMobileSearchOpen(false)} />}

      {/* ── Desktop topbar ── */}
      <header className="hidden md:flex h-14 bg-white border-b border-gray-200 items-center px-6 gap-4 sticky top-0 z-20">
        <div className="flex-1 min-w-0">
          <h1 className="text-[15px] font-semibold text-gray-900 leading-none truncate">{title}</h1>
          {subtitle && <p className="text-[12px] text-gray-400 mt-0.5 truncate">{subtitle}</p>}
        </div>
        {children && <div className="flex items-center gap-2 shrink-0">{children}</div>}
        <GlobalSearch />
        <div className="flex items-center gap-1 shrink-0">
          <NotificationsPanel />
          <HelpPanel items={help ?? DEFAULT_HELP} />
        </div>
      </header>

      {/* ── Mobile topbar ── */}
      <header className="md:hidden flex h-14 bg-white border-b border-gray-200 items-center px-4 gap-2 sticky top-0 z-30">
        <div className="flex-1 min-w-0">
          <h1 className="text-[15px] font-semibold text-gray-900 leading-none truncate">{title}</h1>
          {subtitle && <p className="text-[11px] text-gray-400 mt-0.5 truncate">{subtitle}</p>}
        </div>
        {children && <div className="flex items-center gap-1.5 shrink-0">{children}</div>}
        <button onClick={() => setMobileSearchOpen(true)}
          className="w-9 h-9 flex items-center justify-center rounded-xl text-gray-500 hover:bg-gray-100 active:bg-gray-100 transition-colors shrink-0">
          <Search size={18} />
        </button>
        <NotificationsPanel />
        <HelpPanel items={help ?? DEFAULT_HELP} />
      </header>
    </>
  );
}
