"use client";

/** The "?" button and the help panel for the page you are on. Texts: src/lib/help.ts. */

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { ChevronDown, HelpCircle, X } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { GENERAL_TOPICS, HelpTopic, forRole, helpFor } from "@/lib/help";

/** **text** → bold (button and field names). */
function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split("**").map((part, i) =>
        i % 2 ? <strong key={i} className="font-semibold text-gray-900">{part}</strong> : part)}
    </>
  );
}

function Topic({ topic, open, onToggle, onZoom }: {
  topic: HelpTopic; open: boolean; onToggle: () => void; onZoom: (src: string) => void;
}) {
  // A screenshot that is missing is simply not shown
  const [broken, setBroken] = useState(false);
  return (
    <div className="border border-gray-200 rounded-xl overflow-hidden">
      <button onClick={onToggle} aria-expanded={open}
        className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-gray-50 transition-colors">
        <span className="text-[13px] font-semibold text-gray-800 leading-snug">{topic.q}</span>
        <ChevronDown size={15} className={`shrink-0 text-gray-400 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="px-4 pb-4 pt-1 space-y-3 text-[13px] text-gray-600 leading-relaxed">
          {topic.steps && (
            <ol className="space-y-2">
              {topic.steps.map((step, i) => (
                <li key={i} className="flex gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-brand-50 text-brand-700 text-[11px] font-bold flex items-center justify-center shrink-0 mt-px">{i + 1}</span>
                  <span><Rich text={step} /></span>
                </li>
              ))}
            </ol>
          )}
          {topic.list && (
            <ul className="space-y-1.5 list-disc pl-4 marker:text-gray-300">
              {topic.list.map((item, i) => <li key={i}><Rich text={item} /></li>)}
            </ul>
          )}
          {topic.text && <p><Rich text={topic.text} /></p>}
          {topic.img && !broken && (
            <button onClick={() => onZoom(`/help/${topic.img}.jpg`)} className="block w-full" title="Zmadho foton">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/help/${topic.img}.jpg`} alt={topic.q} loading="lazy" onError={() => setBroken(true)}
                className="w-full rounded-lg border border-gray-200" />
              <span className="block text-[11px] text-gray-400 mt-1">Klikoni foton për ta zmadhuar</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function Panel({ onClose }: { onClose: () => void }) {
  const pathname = usePathname();
  const { user } = useAuth();
  const page = helpFor(pathname, user?.role);
  const general = forRole(GENERAL_TOPICS, user?.role);
  const [openKey, setOpenKey] = useState<string | null>(page ? "page-0" : null);
  const [zoom, setZoom] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (zoom) setZoom(null);
      else onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [zoom, onClose]);

  const section = (prefix: string, topics: HelpTopic[]) => topics.map((t, i) => (
    <Topic key={`${prefix}-${i}`} topic={t} open={openKey === `${prefix}-${i}`} onZoom={setZoom}
      onToggle={() => setOpenKey(openKey === `${prefix}-${i}` ? null : `${prefix}-${i}`)} />
  ));

  return createPortal(
    <div className="fixed inset-0 z-[9000]">
      <div className="absolute inset-0 bg-gray-900/30" onClick={onClose} />
      <aside role="dialog" aria-label="Ndihmë"
        className="absolute inset-y-0 right-0 w-full sm:w-[440px] bg-white shadow-2xl flex flex-col">
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-gray-100 shrink-0">
          <div>
            <p className="text-[11px] font-semibold text-brand-600 uppercase tracking-wider">Ndihmë</p>
            <h2 className="text-[17px] font-bold text-gray-900">{page?.title ?? "Si të përdorni DLR"}</h2>
          </div>
          <button onClick={onClose} title="Mbyll" className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100">
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {page && (
            <div className="space-y-2">
              <p className="text-[13px] text-gray-600 leading-relaxed mb-3">{page.intro}</p>
              {section("page", page.topics)}
            </div>
          )}
          <div className="space-y-2">
            <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">Për gjithë faqen</p>
            {section("general", general)}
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
  return (
    <>
      <button onClick={() => setOpen(true)} title="Ndihmë" aria-label="Ndihmë"
        className={className ?? "w-9 h-9 flex items-center justify-center rounded-xl text-gray-500 hover:text-gray-700 hover:bg-gray-100 transition-colors"}>
        <HelpCircle size={18} />
      </button>
      {open && <Panel onClose={() => setOpen(false)} />}
    </>
  );
}
