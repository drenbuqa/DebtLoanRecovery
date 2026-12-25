"use client";

import { MONTHS_SHORT } from "@/lib/date";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

function useMounted() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted;
}
import { ChevronDown, Check, Calendar, ChevronLeft } from "lucide-react";
import { DatePicker } from "./DatePicker";
import { useIsMobile } from "@/lib/useIsMobile";
import { Sheet } from "@/components/mobile/Sheet";
import { MOptions } from "@/components/mobile/ui";

export type DatePreset = "" | "today" | "yesterday" | "week" | "last_week" | "month" | "last_month" | "3months" | "6months" | "12months" | "24months" | "year" | "last_year" | "custom";

interface DateRange { from: string; to: string; }

export function presetToRange(preset: DatePreset): DateRange {
  const now = new Date();
  // Format as local date (not UTC) to avoid timezone day-shift
  const fmt = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const today = fmt(now);

  if (preset === "today")      return { from: today, to: today };
  if (preset === "yesterday") {
    const y = new Date(now); y.setDate(now.getDate() - 1); return { from: fmt(y), to: fmt(y) };
  }
  if (preset === "week") {
    const start = new Date(now);
    start.setDate(now.getDate() - now.getDay() + (now.getDay() === 0 ? -6 : 1));
    return { from: fmt(start), to: today };
  }
  if (preset === "last_week") {
    const end = new Date(now);
    end.setDate(now.getDate() - now.getDay() + (now.getDay() === 0 ? -6 : 1) - 1);
    const start = new Date(end); start.setDate(end.getDate() - 6);
    return { from: fmt(start), to: fmt(end) };
  }
  if (preset === "month")      return { from: fmt(new Date(now.getFullYear(), now.getMonth(), 1)), to: today };
  if (preset === "last_month") {
    return { from: fmt(new Date(now.getFullYear(), now.getMonth() - 1, 1)), to: fmt(new Date(now.getFullYear(), now.getMonth(), 0)) };
  }
  if (preset === "3months") {
    const s = new Date(now); s.setMonth(now.getMonth() - 3); return { from: fmt(s), to: today };
  }
  if (preset === "6months") {
    const s = new Date(now); s.setMonth(now.getMonth() - 6); return { from: fmt(s), to: today };
  }
  if (preset === "12months") {
    const s = new Date(now); s.setMonth(now.getMonth() - 12); return { from: fmt(s), to: today };
  }
  if (preset === "24months") {
    const s = new Date(now); s.setMonth(now.getMonth() - 24); return { from: fmt(s), to: today };
  }
  if (preset === "year")       return { from: fmt(new Date(now.getFullYear(), 0, 1)), to: today };
  if (preset === "last_year")  return { from: fmt(new Date(now.getFullYear() - 1, 0, 1)), to: fmt(new Date(now.getFullYear() - 1, 11, 31)) };
  return { from: "", to: "" };
}

// Operational pages: activities, payments — daily/weekly view
const DEFAULT_PRESETS: { key: DatePreset; label: string }[] = [
  { key: "",           label: "Të gjitha" },
  { key: "today",      label: "Sot" },
  { key: "yesterday",  label: "Dje" },
  { key: "week",       label: "Kjo javë" },
  { key: "last_week",  label: "Java e kaluar" },
  { key: "month",      label: "Ky muaj" },
  { key: "last_month", label: "Muaji i kaluar" },
];

// Trend pages: agreements — monthly/quarterly view
export const TREND_PRESETS: { key: DatePreset; label: string }[] = [
  { key: "",           label: "Të gjitha" },
  { key: "month",      label: "Ky muaj" },
  { key: "last_month", label: "Muaji i kaluar" },
  { key: "3months",    label: "3 muajt e fundit" },
  { key: "6months",    label: "6 muajt e fundit" },
  { key: "year",       label: "Ky vit" },
];

// Performance pages: officers/offices KPI
export const PERFORMANCE_PRESETS: { key: DatePreset; label: string }[] = [
  { key: "month",      label: "Ky muaj" },
  { key: "last_month", label: "Muaji i kaluar" },
  { key: "3months",    label: "3 muajt e fundit" },
  { key: "6months",    label: "6 muajt e fundit" },
  { key: "year",       label: "Ky vit" },
  { key: "12months",   label: "12 muajt e fundit" },
];

// Analytics page: monthly collection trends
export const ANALYTICS_PRESETS: { key: DatePreset; label: string }[] = [
  { key: "month",      label: "Ky muaj" },
  { key: "last_month", label: "Muaji i kaluar" },
  { key: "3months",    label: "3 muajt e fundit" },
  { key: "6months",    label: "6 muajt e fundit" },
  { key: "year",       label: "Ky vit" },
  { key: "12months",   label: "12 muajt e fundit" },
  { key: "24months",   label: "24 muajt e fundit" },
];

// Report preset buttons (used inline in reports modal)
export const REPORT_PRESETS: { key: DatePreset; label: string }[] = [
  { key: "month",      label: "Ky muaj" },
  { key: "last_month", label: "Muaji i kaluar" },
  { key: "3months",    label: "3 muajt e fundit" },
  { key: "6months",    label: "6 muajt e fundit" },
  { key: "year",       label: "Ky vit" },
  { key: "last_year",  label: "Viti i kaluar" },
];


function fmtCustomDate(d: string) {
  if (!d) return "";
  const [y, m, day] = d.split("-");
  const yr = y;
  const thisYear = new Date().getFullYear().toString();
  return `${parseInt(day)} ${MONTHS_SHORT[parseInt(m) - 1]}${yr !== thisYear ? ` '${yr.slice(2)}` : ""}`;
}

interface Props {
  value: DatePreset;
  onChange: (preset: DatePreset, range: DateRange) => void;
  presets?: { key: DatePreset; label: string }[];
  label?: string;
  className?: string;
  customRange?: DateRange;
}

export function DatePresetPicker({ value, onChange, presets = DEFAULT_PRESETS, label, className = "", customRange }: Props) {
  const mounted = useMounted();
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"list" | "custom">("list");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [dropdownStyle, setDropdownStyle] = useState<React.CSSProperties>({});
  const ref = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // The dates chosen with "Zgjidhni datën" — kept here too, so every page shows them on the button
  const [applied, setApplied] = useState<DateRange>();
  const chosen = customRange?.from && customRange?.to ? customRange : applied;

  const selected = presets.find((p) => p.key === value) ?? presets[0];
  const buttonLabel = value === "custom" && chosen
    ? `${fmtCustomDate(chosen.from)} – ${fmtCustomDate(chosen.to)}`
    : selected?.label ?? "";

  // "Deri" can never be before "Nga"
  function pickFrom(from: string) {
    setCustomFrom(from);
    if (customTo && from > customTo) setCustomTo("");
  }

  function computePosition() {
    if (ref.current) {
      const rect = ref.current.getBoundingClientRect();
      const navH = window.innerWidth < 768 ? 90 : 0;
      const spaceBelow = window.innerHeight - rect.bottom - navH - 8;
      setDropdownStyle({
        position: "fixed",
        left: rect.left,
        top: rect.bottom + 4,
        minWidth: rect.width,
        zIndex: 9999,
        maxHeight: Math.min(spaceBelow, 360),
        overflowY: "auto",
      });
    }
  }

  function handleOpen() {
    if (!open) {
      computePosition();
      setMode("list");
    }
    setOpen((o) => !o);
  }

  function enterCustomMode() {
    setCustomFrom(value === "custom" ? chosen?.from ?? "" : "");
    setCustomTo(value === "custom" ? chosen?.to ?? "" : "");
    setMode("custom");
  }

  function applyCustom() {
    if (!customFrom || !customTo) return;
    setApplied({ from: customFrom, to: customTo });
    onChange("custom", { from: customFrom, to: customTo });
    setOpen(false);
    setMode("list");
  }

  useEffect(() => {
    function handler(e: MouseEvent) {
      const target = e.target as Node;
      // Also ignore clicks inside DatePicker calendar portals
      const isInDatePickerPanel = !!(target as Element).closest?.('[data-date-picker-panel]');
      if (!ref.current?.contains(target) && !dropdownRef.current?.contains(target) && !isInDatePickerPanel) {
        setOpen(false);
        setMode("list");
      }
    }
    if (open && !isMobile) {
      document.addEventListener("mousedown", handler);
      document.body.style.overflow = "hidden";
    }
    return () => {
      document.removeEventListener("mousedown", handler);
      document.body.style.overflow = "";
    };
  }, [open, isMobile]);

  const dropdown = open ? (
    <div ref={dropdownRef} style={dropdownStyle}
      className="bg-white border border-gray-200 rounded-xl shadow-xl overflow-hidden">
      {mode === "list" ? (
        <div className="py-1">
          {presets.map(({ key, label: optLabel }) => (
            <button key={key} type="button"
              onClick={() => { onChange(key, presetToRange(key)); setOpen(false); }}
              className={`w-full flex items-center justify-between gap-2 px-3.5 py-2 text-[13px] text-left transition-colors cursor-pointer
                ${key === value ? "bg-brand-50 text-brand-700 font-medium" : "text-gray-700 hover:bg-gray-50"}`}>
              <span>{optLabel}</span>
              {key === value && <Check size={13} className="text-brand-600 shrink-0" />}
            </button>
          ))}
          <div className="border-t border-gray-100 mt-1 pt-1">
            <button type="button"
              onClick={enterCustomMode}
              className={`w-full flex items-center justify-between gap-2 px-3.5 py-2 text-[13px] text-left transition-colors cursor-pointer
                ${value === "custom" ? "bg-brand-50 text-brand-700 font-medium" : "text-gray-500 hover:bg-gray-50"}`}>
              <span>Zgjidhni datën</span>
              {value === "custom" && <Check size={13} className="text-brand-600 shrink-0" />}
            </button>
          </div>
        </div>
      ) : (
        <div className="p-3 w-64">
          <button type="button" onClick={() => setMode("list")}
            className="flex items-center gap-1 text-[12px] text-gray-400 hover:text-gray-600 mb-3 transition-colors">
            <ChevronLeft size={12} /> Mbrapa
          </button>
          <div className="space-y-2.5">
            <div>
              <label className="text-[11px] font-medium text-gray-400 uppercase tracking-wide block mb-1">Nga</label>
              <DatePicker
                value={customFrom}
                onChange={pickFrom}
                placeholder="Zgjidhni datën"
              />
            </div>
            <div>
              <label className="text-[11px] font-medium text-gray-400 uppercase tracking-wide block mb-1">Deri</label>
              <DatePicker
                value={customTo}
                onChange={setCustomTo}
                placeholder="Zgjidhni datën"
                minDate={customFrom || undefined}
              />
            </div>
            <button
              type="button"
              onClick={applyCustom}
              disabled={!customFrom || !customTo || customFrom > customTo}
              className="w-full h-8 rounded-lg bg-brand-600 text-white text-[13px] font-semibold disabled:opacity-40 hover:bg-brand-700 disabled:cursor-not-allowed transition-colors mt-1">
              Apliko
            </button>
          </div>
        </div>
      )}
    </div>
  ) : null;

  return (
    <div ref={ref} className={`relative ${className}`}>
      <button
        type="button"
        onClick={handleOpen}
        style={{ fontFamily: "inherit", fontSize: isMobile ? 13.5 : 13, fontWeight: isMobile ? 500 : 400 }}
        className={`max-md:h-9 max-md:gap-1.5 max-md:rounded-full max-md:px-3.5 max-md:whitespace-nowrap flex items-center gap-2 px-3 py-1.5 rounded-lg border transition-all bg-white text-left cursor-pointer
          ${open
            ? "border-brand-400 shadow-[0_0_0_3px_rgba(167,139,250,0.15)]"
            : "border-gray-200 hover:border-gray-300"
          }${value ? " max-md:border-brand-200 max-md:bg-brand-50" : ""}`}
      >
        <Calendar size={13} className="text-gray-400 shrink-0" />
        <span className="flex items-center gap-1">
          {label && !isMobile && <span style={{ color: "#9ca3af" }}>{label} ·</span>}
          <span style={{ color: isMobile ? (value ? "#6d28d9" : "#374151") : "#6b7280" }}>{isMobile && !value && label ? label : buttonLabel}</span>
        </span>
        <ChevronDown size={13} className={`text-gray-400 shrink-0 transition-transform duration-150 ${open ? "rotate-180" : ""}`} />
      </button>

      {!isMobile && mounted && createPortal(dropdown, document.body)}

      {isMobile && (
        <Sheet open={open} onClose={() => { setOpen(false); setMode("list"); }} title={mode === "custom" ? "Zgjidhni datën" : label ?? "Periudha"}>
          {mode === "list" ? (
            <MOptions value={value}
              options={[...presets.map((p) => ({ value: p.key as string, label: p.label })), { value: "custom", label: "Zgjidhni datën" }]}
              onPick={(key) => {
                if (key === "custom") { enterCustomMode(); return; }
                onChange(key as DatePreset, presetToRange(key as DatePreset));
                setOpen(false);
              }} />
          ) : (
            <div className="space-y-3 px-5 py-4">
              <button type="button" onClick={() => setMode("list")} className="flex h-9 items-center gap-1 text-[14px] text-gray-500">
                <ChevronLeft size={15} /> Mbrapa
              </button>
              <div>
                <label className="mb-1.5 block text-[13px] font-medium text-gray-600">Nga</label>
                <DatePicker value={customFrom} onChange={pickFrom} placeholder="Zgjidhni datën" />
              </div>
              <div>
                <label className="mb-1.5 block text-[13px] font-medium text-gray-600">Deri</label>
                <DatePicker value={customTo} onChange={setCustomTo} placeholder="Zgjidhni datën" minDate={customFrom || undefined} />
              </div>
              <button type="button" onClick={applyCustom} disabled={!customFrom || !customTo || customFrom > customTo}
                className="h-12 w-full rounded-xl bg-brand-600 text-[15px] font-semibold text-white disabled:opacity-40">
                Apliko
              </button>
            </div>
          )}
        </Sheet>
      )}
    </div>
  );
}
