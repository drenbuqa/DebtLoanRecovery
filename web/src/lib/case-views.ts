// Which tabs the client list has and which period each one shows by default.
// Used by the Klientët page and by Monitorimi → officer, so both always show the same clients.
import { DatePreset, presetToRange } from "@/components/ui/DatePresetPicker";

// Sections that do not get the "this month" default (they show clients regardless of month).
// Vonesat / Dështimet are backlogs of unresolved late promises — hiding last month's would hide clients who still owe.
// Premtimet shows every open promise — a month limit would hide next month's ones.
export const NO_MONTH_DEFAULT_VIEWS = ["signal_90", "inactive", "all_promises", "vonesa", "premtime_thyera"];
// Sections that look forward in time: "this week" / "this month" include the days still to come
export const FORWARD_VIEWS = ["ndjekja_radhes", "all_promises"];
// The promise tabs show the promise, not the follow-up date (company request): no "Ndjekja e Radhës" column there
export const PROMISE_TAB_VIEWS = ["all_promises", "vonesa", "premtime_thyera", "promises_today", "promises_soon"];

// The "Statusi" filter options
export const STATUS_OPTIONS = [
  { value: "ACTIVE",    label: "Aktive" },
  { value: "LEGAL",     label: "Juridike" },
  { value: "SUSPENDED", label: "Pezulluar" },
  { value: "CLOSED",    label: "Mbyllur" },
  { value: "ANKES",     label: "Ankesë" },
  { value: "AKTGJYKIM", label: "Aktgjykim" },
];

export const VIEWS = [
  { key: "",                label: "Të gjitha" },
  { key: "ndjekja_radhes",  label: "Ndjekja e Radhës" },
  { key: "all_promises",    label: "Premtimet" },
  { key: "vonesa",          label: "Vonesat" },
  { key: "premtime_thyera", label: "Dështimet" },
  { key: "signal_90",       label: "Sinjal 90+" },
  { key: "inactive",        label: "Joaktive" },
];

/** The date range a tab shows. `picked` = the period the user chose, or null while they haven't chosen one. */
export function casePeriod(view: string, picked: { preset: DatePreset; from: string; to: string } | null) {
  // Sections without a month rule (no month limit by default)
  if (!picked && NO_MONTH_DEFAULT_VIEWS.includes(view)) return { dateFrom: "", dateTo: "", pickerValue: "" as DatePreset };
  const preset: DatePreset = picked ? picked.preset : "month";
  let { from, to } = picked ?? presetToRange("month");
  // Sections that look forward (follow-ups, upcoming promises): "this week/month" runs to its end
  if ((preset === "week" || preset === "month") && FORWARD_VIEWS.includes(view)) {
    const n = new Date();
    const end = preset === "month"
      ? new Date(n.getFullYear(), n.getMonth() + 1, 0)
      : new Date(n.getFullYear(), n.getMonth(), n.getDate() + ((7 - n.getDay()) % 7));
    to = `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, "0")}-${String(end.getDate()).padStart(2, "0")}`;
  }
  return { dateFrom: from, dateTo: to, pickerValue: preset };
}
