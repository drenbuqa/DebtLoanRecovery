"use client";

// Building blocks of the phone screens. None of these are used on desktop.
import { ReactNode, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Check, ChevronDown, ChevronLeft, ChevronRight, Loader2, Phone, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Sheet } from "./Sheet";

// ── Status of a client ──────────────────────────────────────
export const CASE_STATUS: Record<string, { label: string; color: string }> = {
  ACTIVE:    { label: "Aktiv",     color: "bg-emerald-50 text-emerald-700" },
  LEGAL:     { label: "Juridike",  color: "bg-red-50 text-red-700" },
  SUSPENDED: { label: "Pezulluar", color: "bg-amber-50 text-amber-700" },
  CLOSED:    { label: "Mbyllur",   color: "bg-gray-100 text-gray-600" },
  ANKES:     { label: "Ankesë",    color: "bg-purple-50 text-purple-700" },
  AKTGJYKIM: { label: "Aktgjykim", color: "bg-blue-50 text-blue-700" },
};

const TONES = {
  gray:  "bg-gray-100 text-gray-600",
  brand: "bg-brand-50 text-brand-700",
  green: "bg-emerald-50 text-emerald-700",
  red:   "bg-red-50 text-red-700",
  amber: "bg-amber-50 text-amber-700",
  blue:  "bg-blue-50 text-blue-700",
};
export type Tone = keyof typeof TONES;

export function MBadge({ children, tone = "gray", className }: { children: ReactNode; tone?: Tone; className?: string }) {
  return <span className={cn("inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] font-semibold leading-tight", TONES[tone], className)}>{children}</span>;
}

export function StatusBadge({ status }: { status: string }) {
  const s = CASE_STATUS[status];
  if (!s) return null;
  return <span className={cn("inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11.5px] font-semibold leading-tight", s.color)}>{s.label}</span>;
}

export function initials(name?: string | null) {
  return (name ?? "").split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase() || "—";
}

export function MAvatar({ name, icon: Icon, tone = "gray" }: { name?: string | null; icon?: React.ElementType; tone?: Tone }) {
  return (
    <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[12px] font-bold", TONES[tone])}>
      {Icon ? <Icon size={18} /> : initials(name)}
    </span>
  );
}

// ── Page body ───────────────────────────────────────────────
export function MScreen({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("flex flex-col gap-3 px-4 pb-6 pt-3", className)}>{children}</div>;
}

export function MCard({ children, className, onClick }: { children: ReactNode; className?: string; onClick?: () => void }) {
  return (
    <div onClick={onClick}
      className={cn("rounded-2xl border border-gray-200/80 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]", onClick && "cursor-pointer transition-transform active:scale-[0.99] active:bg-gray-50", className)}>
      {children}
    </div>
  );
}

/** A card holding a list of rows separated by hairlines. */
export function MList({ children, className }: { children: ReactNode; className?: string }) {
  return <MCard className={cn("divide-y divide-gray-100 overflow-hidden", className)}>{children}</MCard>;
}

export function MRow({ leading, title, subtitle, extra, trailing, trailingSub, onClick, href, chevron }: {
  leading?: ReactNode; title: ReactNode; subtitle?: ReactNode; extra?: ReactNode;
  trailing?: ReactNode; trailingSub?: ReactNode; onClick?: () => void; href?: string; chevron?: boolean;
}) {
  const pressable = !!(onClick || href);
  const body = (
    <>
      {leading}
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px] font-semibold leading-snug text-gray-900">{title}</div>
        {subtitle && <div className="mt-0.5 truncate text-[13px] leading-snug text-gray-500">{subtitle}</div>}
        {extra && <div className="mt-1">{extra}</div>}
      </div>
      {(trailing || trailingSub) && (
        <div className="shrink-0 text-right">
          {trailing && <div className="text-[15px] font-semibold tabular text-gray-900">{trailing}</div>}
          {trailingSub && <div className="mt-0.5 text-[12px] text-gray-500">{trailingSub}</div>}
        </div>
      )}
      {(chevron ?? pressable) && <ChevronRight size={16} className="-mr-1 shrink-0 text-gray-300" />}
    </>
  );
  const cls = cn("flex w-full items-center gap-3 px-4 py-3 text-left", pressable && "cursor-pointer active:bg-gray-50");
  if (href) return <Link href={href} className={cls}>{body}</Link>;
  return <div role={onClick ? "button" : undefined} onClick={onClick} className={cls}>{body}</div>;
}

/** Label on the left, value on the right. */
export function MFields({ rows, className }: { rows: { label: ReactNode; value: ReactNode; tone?: "red" | "green" }[]; className?: string }) {
  return (
    <dl className={cn("divide-y divide-gray-100", className)}>
      {rows.map((r, i) => (
        <div key={i} className="flex items-start justify-between gap-4 py-2.5">
          <dt className="shrink-0 text-[13.5px] text-gray-500">{r.label}</dt>
          <dd className={cn("min-w-0 break-words text-right text-[14px] font-medium tabular", r.tone === "red" ? "text-red-600" : r.tone === "green" ? "text-emerald-600" : "text-gray-900")}>{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function MSectionTitle({ title, hint, action, onAction }: { title: ReactNode; hint?: ReactNode; action?: string; onAction?: () => void }) {
  return (
    <div className="flex items-end justify-between gap-3 px-1 pt-2">
      <div className="min-w-0">
        <h2 className="text-[16px] font-semibold leading-snug text-gray-900">{title}</h2>
        {hint && <p className="text-[12.5px] leading-snug text-gray-500">{hint}</p>}
      </div>
      {action && onAction && (
        <button type="button" onClick={onAction} className="-my-2 h-10 shrink-0 text-[13.5px] font-semibold text-brand-600">
          {action}
        </button>
      )}
    </div>
  );
}

export function MStat({ label, value, sub, tone, onClick }: { label: ReactNode; value: ReactNode; sub?: ReactNode; tone?: "red" | "green" | "brand"; onClick?: () => void }) {
  const color = tone === "red" ? "text-red-600" : tone === "green" ? "text-emerald-600" : tone === "brand" ? "text-brand-700" : "text-gray-900";
  return (
    <MCard onClick={onClick} className="flex min-w-0 flex-col px-3.5 py-3">
      <span className="flex items-center justify-between gap-1 text-[12.5px] leading-tight text-gray-500">
        {label}
        {onClick && <ChevronRight size={13} className="shrink-0 text-gray-300" />}
      </span>
      <span className={cn("mt-1 truncate text-[22px] font-bold leading-tight tabular", color)}>{value}</span>
      {sub && <span className="mt-0.5 text-[12px] leading-tight text-gray-500">{sub}</span>}
    </MCard>
  );
}

export function MStats({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-2.5">{children}</div>;
}

// ── Search, chips, tabs ─────────────────────────────────────
export function MSearch({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="relative">
      <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
      <input type="search" enterKeyHint="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder}
        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
        className="h-11 w-full rounded-xl border border-gray-200 bg-white pl-10 pr-10 text-[16px] text-gray-900 placeholder:text-gray-400 focus:border-brand-400 focus:outline-none [&::-webkit-search-cancel-button]:hidden" />
      {value && (
        <button type="button" onClick={() => onChange("")} aria-label="Pastro kërkimin"
          className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center text-gray-400">
          <X size={16} />
        </button>
      )}
    </div>
  );
}

/** One line of chips that scrolls sideways. */
export function MChips({ children }: { children: ReactNode }) {
  return <div className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 scrollbar-hide">{children}</div>;
}

export function MChip({ children, active, onClick, icon: Icon, caret, disabled }: {
  children: ReactNode; active?: boolean; onClick?: () => void; icon?: React.ElementType; caret?: boolean; disabled?: boolean;
}) {
  return (
    <button type="button" onClick={onClick} disabled={disabled}
      className={cn("flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-[13.5px] font-medium disabled:opacity-50",
        active ? "border-brand-200 bg-brand-50 text-brand-700" : "border-gray-200 bg-white text-gray-700 active:bg-gray-50")}>
      {Icon && <Icon size={14} />}
      {children}
      {caret && <ChevronDown size={14} className={active ? "text-brand-500" : "text-gray-400"} />}
    </button>
  );
}

/** Sections of a page as a sideways-scrolling strip, underlined like the desktop tabs; the chosen one is kept in view. */
export function MTabs<T extends string>({ options, value, onChange, className }: {
  options: { value: T; label: ReactNode; count?: number }[]; value: T; onChange: (v: T) => void; className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = ref.current;
    const active = box?.querySelector<HTMLElement>("[data-active='true']");
    if (box && active) box.scrollLeft = active.offsetLeft - (box.clientWidth - active.offsetWidth) / 2;
  }, [value]);
  return (
    <div ref={ref} role="tablist" className={cn("relative -mx-4 flex shrink-0 overflow-x-auto px-4 shadow-[inset_0_-1px_0_var(--color-gray-200)] scrollbar-hide", className)}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button key={o.value} type="button" role="tab" aria-selected={active} data-active={active} onClick={() => onChange(o.value)}
            className={cn("flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-3 text-[14px] font-semibold",
              active ? "border-brand-600 text-brand-700" : "border-transparent text-gray-500 active:text-gray-800")}>
            {o.label}
            {o.count != null && o.count > 0 && <span className={cn("rounded-full px-1.5 text-[11px]", active ? "bg-brand-50 text-brand-700" : "bg-gray-100 text-gray-500")}>{o.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

// ── Choosing from a list ────────────────────────────────────
export interface MOption { value: string; label: ReactNode; hint?: ReactNode; }

export function MOptions({ options, value, onPick }: { options: MOption[]; value: string; onPick: (v: string) => void }) {
  return (
    <div className="py-1">
      {options.map((o) => (
        <button key={o.value} type="button" onClick={() => onPick(o.value)}
          className="flex min-h-[52px] w-full items-center justify-between gap-3 px-5 py-2.5 text-left active:bg-gray-50">
          <span className="min-w-0">
            <span className={cn("block text-[15.5px]", o.value === value ? "font-semibold text-brand-700" : "text-gray-800")}>{o.label}</span>
            {o.hint && <span className="block text-[12.5px] text-gray-500">{o.hint}</span>}
          </span>
          {o.value === value && <Check size={19} className="shrink-0 text-brand-600" />}
        </button>
      ))}
    </div>
  );
}

/** A filter chip that opens its choices in a sheet. An empty value means "all". */
export function MFilter({ label, value, options, onChange, allLabel = "Të gjitha", icon }: {
  label: string; value: string; options: { value: string; label: string }[]; onChange: (v: string) => void;
  /** Set to null when one of the options must always be chosen. */
  allLabel?: string | null; icon?: React.ElementType;
}) {
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.value === value);
  const all = allLabel === null ? options : [{ value: "", label: allLabel }, ...options];
  return (
    <>
      <MChip onClick={() => setOpen(true)} active={!!value && allLabel !== null} caret icon={icon}>
        {selected && (value || allLabel === null) ? selected.label : label}
      </MChip>
      <Sheet open={open} onClose={() => setOpen(false)} title={label}>
        <MOptions options={all} value={value} onPick={(v) => { onChange(v); setOpen(false); }} />
      </Sheet>
    </>
  );
}

// ── Actions ─────────────────────────────────────────────────
export interface MAction { label: string; icon?: React.ElementType; onClick: () => void; danger?: boolean; hint?: string; }

export function MActionSheet({ open, onClose, title, subtitle, actions }: {
  open: boolean; onClose: () => void; title?: string; subtitle?: string; actions: MAction[];
}) {
  return (
    <Sheet open={open} onClose={onClose} title={title ?? "Veprime"} subtitle={subtitle}>
      <div className="py-1">
        {actions.map((a) => (
          <button key={a.label} type="button" onClick={() => { onClose(); a.onClick(); }}
            className={cn("flex min-h-[54px] w-full items-center gap-3.5 px-5 text-left active:bg-gray-50", a.danger ? "text-red-600" : "text-gray-800")}>
            {a.icon && <a.icon size={19} className={a.danger ? "text-red-500" : "text-gray-500"} />}
            <span className="min-w-0 flex-1">
              <span className="block text-[15.5px] font-medium">{a.label}</span>
              {a.hint && <span className="block text-[12.5px] text-gray-500">{a.hint}</span>}
            </span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}

/** The page's main action, floating above the bottom bar. */
export function MFab({ label, icon: Icon, onClick }: { label: string; icon: React.ElementType; onClick: () => void }) {
  // Fixed, so it stays in the bottom right even when the page is short or empty.
  // The empty block keeps the last row from hiding behind it.
  return (
    <div className="-mt-1 h-12 shrink-0">
      <button type="button" onClick={onClick}
        className="fixed bottom-[calc(4rem+env(safe-area-inset-bottom,0px)+0.75rem)] right-4 z-20 flex h-12 items-center gap-2 rounded-full bg-brand-600 pl-4 pr-5 text-[14.5px] font-semibold text-white shadow-[0_6px_20px_rgba(109,40,217,0.35)] active:scale-95 active:bg-brand-700">
        <Icon size={18} /> {label}
      </button>
    </div>
  );
}

export function MButton({ children, onClick, variant = "secondary", icon: Icon, disabled, loading, className }: {
  children: ReactNode; onClick?: () => void; variant?: "primary" | "secondary" | "danger"; icon?: React.ElementType;
  disabled?: boolean; loading?: boolean; className?: string;
}) {
  return (
    <button type="button" onClick={onClick} disabled={disabled || loading}
      className={cn("flex h-11 items-center justify-center gap-2 rounded-xl px-4 text-[14.5px] font-semibold active:scale-[0.98] disabled:opacity-50",
        variant === "primary" ? "bg-brand-600 text-white active:bg-brand-700"
        : variant === "danger" ? "bg-red-50 text-red-700 active:bg-red-100"
        : "border border-gray-200 bg-white text-gray-800 active:bg-gray-50", className)}>
      {loading ? <Loader2 size={17} className="animate-spin" /> : Icon && <Icon size={17} />}
      {children}
    </button>
  );
}

// ── States ──────────────────────────────────────────────────
export function MEmpty({ icon: Icon, title, text, action }: {
  icon: React.ElementType; title: string; text?: string; action?: { label: string; onClick: () => void };
}) {
  return (
    <div className="flex flex-col items-center gap-3 px-8 py-12 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gray-100 text-gray-400"><Icon size={24} /></span>
      <div>
        <p className="text-[15px] font-semibold text-gray-800">{title}</p>
        {text && <p className="mt-1 text-[13.5px] leading-relaxed text-gray-500">{text}</p>}
      </div>
      {action && <MButton onClick={action.onClick}>{action.label}</MButton>}
    </div>
  );
}

export function MSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <MList>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex animate-pulse items-center gap-3 px-4 py-3.5">
          <div className="h-10 w-10 shrink-0 rounded-full bg-gray-100" />
          <div className="flex-1 space-y-2">
            <div className="h-3 rounded bg-gray-100" style={{ width: `${45 + (i % 3) * 16}%` }} />
            <div className="h-2.5 w-24 rounded bg-gray-100" />
          </div>
          <div className="h-3 w-14 rounded bg-gray-100" />
        </div>
      ))}
    </MList>
  );
}

export function MError({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-[14px] text-red-700">
      <AlertTriangle size={18} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="break-words">{message}</p>
        {onRetry && <button type="button" onClick={onRetry} className="mt-2 h-9 font-semibold underline">Riprovo</button>}
      </div>
    </div>
  );
}

export function MPager({ page, pages, onPage, busy }: { page: number; pages: number; onPage: (p: number) => void; busy?: boolean }) {
  if (pages <= 1) return null;
  const go = (p: number) => { onPage(p); document.getElementById("main-scroll")?.scrollTo({ top: 0 }); };
  const btn = "flex h-11 flex-1 items-center justify-center gap-1 rounded-xl border border-gray-200 bg-white text-[14px] font-semibold text-gray-700 active:bg-gray-50 disabled:opacity-35";
  return (
    <div className="flex items-center gap-3 pt-1">
      <button type="button" className={btn} disabled={page <= 1 || busy} onClick={() => go(page - 1)}><ChevronLeft size={16} /> Mbrapa</button>
      <span className="min-w-[64px] text-center text-[13px] tabular text-gray-500">{page} / {pages}</span>
      <button type="button" className={btn} disabled={page >= pages || busy} onClick={() => go(page + 1)}>Para <ChevronRight size={16} /></button>
    </div>
  );
}

/** Long lists: show the first ones and reveal more on demand. */
export function useShowMore<T>(items: T[], step = 20) {
  const [count, setCount] = useState(step);
  const more = items.length > count
    ? <MButton onClick={() => setCount((c) => c + step)} className="w-full">Shfaq më shumë ({items.length - count})</MButton>
    : null;
  return [items.slice(0, count), more] as const;
}

/** One-tap phone call. */
export function MCall({ phone, name, className }: { phone?: string | null; name?: string | null; className?: string }) {
  if (!phone) return null;
  return (
    <a href={`tel:${phone.replace(/[^\d+]/g, "")}`} onClick={(e) => e.stopPropagation()} aria-label={`Telefono ${name ?? phone}`}
      className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 active:bg-emerald-100", className)}>
      <Phone size={17} />
    </a>
  );
}
