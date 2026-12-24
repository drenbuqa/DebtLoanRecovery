"use client";

/** The "?" button and the help panel for the page you are on. Texts: src/lib/help.ts. */

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { ChevronDown, HelpCircle, LocateFixed, Search, X } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useIsMobile } from "@/lib/useIsMobile";
import { can, type Permission } from "@/lib/permissions";
import { GENERAL_TOPICS, HelpTopic, forRole, helpFor, searchHelp } from "@/lib/help";
import { findControl, spotlight } from "@/lib/helpSpotlight";

/** Which permission a page needs, so the search never shows help for a page the role cannot open. */
const PAGE_PERMISSION: Record<string, Permission> = {
  "/dashboard": "page:dashboard", "/cases": "page:cases", "/cases/[id]": "page:cases",
  "/activities": "page:activities", "/payments": "page:payments", "/agreements": "page:agreements",
  "/legal": "page:legal", "/institutions": "page:institutions", "/reports": "page:reports",
  "/analytics": "page:analytics", "/performance": "page:performance", "/monitoring": "page:monitoring",
  "/monitoring/[id]": "page:monitoring", "/hr": "page:hr", "/leave": "page:leave",
  "/leave/admin": "leave:admin", "/import": "page:import", "/admin/users": "page:admin:users",
  "/admin/reference": "page:admin:offices", "/admin/system": "page:settings",
};

/** Where each person left off on each page, so help reopens there. Forgotten when the website is refreshed. */
const places = new Map<string, { openKey: string | null; query: string; scroll: number }>();

/** **text** → bold (button and field names). */
function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split("**").map((part, i) =>
        i % 2 ? <strong key={i} className="font-semibold text-gray-900">{part}</strong> : part)}
    </>
  );
}

/** A picture of the part of the screen to look at. Phones get the phone picture. */
function Picture({ name, alt, onZoom }: { name: string; alt: string; onZoom: (src: string) => void }) {
  const isMobile = useIsMobile();
  // Some pictures exist only for the computer; a picture that is missing is simply not shown
  const [fallback, setFallback] = useState(false);
  const [broken, setBroken] = useState(false);
  if (broken) return null;
  const src = isMobile && !fallback ? `/help/phone/${name}.jpg` : `/help/${name}.jpg`;
  return (
    <button onClick={() => onZoom(src)} className="block w-full" title="Zmadho foton">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} loading="lazy"
        onError={() => (isMobile && !fallback ? setFallback(true) : setBroken(true))}
        className="mx-auto max-h-[420px] max-w-full rounded-lg border border-gray-200" />
    </button>
  );
}

function Topic({ topic, where, open, onToggle, onZoom, onShow }: {
  topic: HelpTopic; where?: string; open: boolean; onToggle: () => void;
  onZoom: (src: string) => void; onShow?: (el: HTMLElement) => void;
}) {
  const isMobile = useIsMobile();
  const body = isMobile && topic.phone ? { ...topic, ...topic.phone } : topic;
  const images = topic.img ? [topic.img].flat() : [];
  // Offered only when the control is really on the page right now
  const [target, setTarget] = useState<HTMLElement>();
  useEffect(() => {
    if (!open || !onShow || !topic.show) return;
    const frame = requestAnimationFrame(() => setTarget(findControl(topic.show!)));
    return () => cancelAnimationFrame(frame);
  }, [open, onShow, topic]);

  return (
    <div className="border border-gray-200 rounded-xl overflow-hidden">
      <button onClick={onToggle} aria-expanded={open}
        className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-gray-50 transition-colors">
        <span className="min-w-0">
          {where && <span className="block text-[11px] font-medium text-brand-600">{where}</span>}
          <span className="block text-[13px] max-md:text-[14.5px] font-semibold text-gray-800 leading-snug">{topic.q}</span>
        </span>
        <ChevronDown size={15} className={`shrink-0 text-gray-400 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="px-4 pb-4 pt-1 space-y-3 text-[13px] max-md:text-[14.5px] text-gray-600 leading-relaxed">
          {body.steps && (
            <ol className="space-y-2">
              {body.steps.map((step, i) => (
                <li key={i} className="flex gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-brand-50 text-brand-700 text-[11px] font-bold flex items-center justify-center shrink-0 mt-px">{i + 1}</span>
                  <span><Rich text={step} /></span>
                </li>
              ))}
            </ol>
          )}
          {body.list && (
            <ul className="space-y-1.5 list-disc pl-4 marker:text-gray-300">
              {body.list.map((item, i) => <li key={i}><Rich text={item} /></li>)}
            </ul>
          )}
          {body.text && <p><Rich text={body.text} /></p>}
          {target && onShow && (
            <button onClick={() => onShow(target)}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand-600 px-3 py-2 max-md:py-3 text-[13px] max-md:text-[14.5px] font-semibold text-white hover:bg-brand-700 transition-colors">
              <LocateFixed size={15} /> Trego në faqe
            </button>
          )}
          {images.length > 0 && (
            <div className="space-y-2">
              {images.map((name) => <Picture key={name} name={name} alt={topic.q} onZoom={onZoom} />)}
              <p className="text-[11px] text-gray-400">{isMobile ? "Prekni" : "Klikoni"} foton për ta zmadhuar</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function Panel({ onClose }: { onClose: () => void }) {
  const pathname = usePathname();
  const { user } = useAuth();
  const role = user?.role;
  const page = helpFor(pathname, role);
  const general = forRole(GENERAL_TOPICS, role);
  // By title, so every client's page is the same place
  const placeKey = `${user?.id}:${page?.title ?? pathname}`;
  const [saved] = useState(() => places.get(placeKey));
  const [openKey, setOpenKey] = useState<string | null>(saved ? saved.openKey : page ? "page-0" : null);
  const [zoom, setZoom] = useState<string | null>(null);
  const [query, setQuery] = useState(saved?.query ?? "");
  const content = useRef<HTMLDivElement>(null);
  const scroll = useRef(saved?.scroll ?? 0);
  // The position to go back to; 0 once the person scrolls or taps
  const restore = useRef(saved?.scroll ?? 0);
  const stopRestoring = () => { restore.current = 0; };

  const remember = () => { places.set(placeKey, { openKey, query, scroll: scroll.current }); };
  useEffect(remember);

  // Pictures load after the panel opens, so go back again every time the content grows
  useEffect(() => {
    const box = content.current;
    if (!box || !restore.current) return;
    const watch = new ResizeObserver(() => {
      if (restore.current && box.parentElement) box.parentElement.scrollTop = restore.current;
    });
    watch.observe(box);
    return () => watch.disconnect();
  }, []);

  const results = query.trim()
    ? searchHelp(query, role, (path) => (path === "/leave" && role === "ADMIN") ? false : can(role, PAGE_PERMISSION[path]))
    : null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (zoom) setZoom(null);
      else onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [zoom, onClose]);

  // The same function on every render, so a topic looks for its control only once
  const [show] = useState(() => (el: HTMLElement) => { onClose(); window.setTimeout(() => spotlight(el), 50); });

  const topicFor = (key: string, topic: HelpTopic, where?: string, canShow = true) => (
    <Topic key={key} topic={topic} where={where} open={openKey === key} onZoom={setZoom}
      onShow={canShow ? show : undefined}
      onToggle={() => setOpenKey(openKey === key ? null : key)} />
  );

  return createPortal(
    <div data-help-panel className="fixed inset-0 z-[9000]">
      <div className="absolute inset-0 bg-gray-900/30" onClick={onClose} />
      <aside role="dialog" aria-label="Ndihmë"
        className="absolute inset-y-0 right-0 w-full sm:w-[440px] bg-white shadow-2xl flex flex-col">
        <div className="px-5 pt-4 pb-3 max-md:pt-[calc(1rem+env(safe-area-inset-top))] border-b border-gray-100 shrink-0 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold text-brand-600 uppercase tracking-wider">Ndihmë</p>
              <h2 className="text-[17px] font-bold text-gray-900">{page?.title ?? "Si të përdorni DLR"}</h2>
            </div>
            <button onClick={onClose} title="Mbyll" className="p-1.5 max-md:p-2.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100">
              <X size={18} />
            </button>
          </div>
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input value={query} onChange={(e) => { stopRestoring(); setQuery(e.target.value); setOpenKey(null); }}
              placeholder="Çfarë doni të bëni? p.sh. pagesë"
              className="w-full rounded-lg border border-gray-200 bg-gray-50 py-2 pl-9 pr-9 text-[13px] focus:border-brand-400 focus:bg-white focus:outline-none" />
            {query && (
              <button onClick={() => { stopRestoring(); setQuery(""); setOpenKey(null); }} title="Fshi kërkimin" aria-label="Fshi kërkimin"
                className="absolute right-1 top-1/2 -translate-y-1/2 p-2 rounded-md text-gray-400 hover:text-gray-700">
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4 max-md:pb-10"
          onScroll={(e) => { scroll.current = e.currentTarget.scrollTop; remember(); }}
          onWheel={stopRestoring} onTouchStart={stopRestoring} onPointerDown={stopRestoring} onKeyDown={stopRestoring}>
          <div ref={content} className="space-y-5">
          {results ? (
            <div className="space-y-2">
              {results.length === 0 && <p className="text-[13px] text-gray-500">Nuk u gjet asgjë. Provoni një fjalë tjetër, p.sh. “premtim” ose “Excel”.</p>}
              {results.map((r) => topicFor(`find-${r.where}-${r.topic.q}`, r.topic, r.where, r.where === page?.title || r.where === "Për gjithë faqen"))}
            </div>
          ) : (
            <>
              {page && (
                <div className="space-y-2">
                  <p className="text-[13px] text-gray-600 leading-relaxed mb-3">{page.intro}</p>
                  {page.topics.map((t, i) => topicFor(`page-${i}`, t))}
                </div>
              )}
              <div className="space-y-2">
                <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">Për gjithë faqen</p>
                {general.map((t, i) => topicFor(`general-${i}`, t))}
              </div>
            </>
          )}
          </div>
        </div>
      </aside>

      {zoom && (
        <div className="absolute inset-0 z-10 bg-gray-900/85 flex items-center justify-center p-4 cursor-zoom-out" onClick={() => setZoom(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={zoom} alt="" className="max-w-full max-h-full rounded-lg shadow-2xl" />
        </div>
      )}
    </div>,
    document.body,
  );
}

export default function HelpButton({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  return (
    <>
      <button onClick={() => setOpen(true)} title="Ndihmë" aria-label="Ndihmë"
        className={className ?? "w-9 h-9 flex items-center justify-center rounded-xl text-gray-500 hover:text-gray-700 hover:bg-gray-100 transition-colors"}>
        <HelpCircle size={18} />
      </button>
      {open && <Panel key={pathname} onClose={() => setOpen(false)} />}
    </>
  );
}
