"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/auth";
import { Permission } from "@/lib/permissions";
import { LayoutDashboard, FolderOpen, Activity, CreditCard, Menu } from "lucide-react";

/** The bottom bar of the phone layout: the four daily pages, everything else is under "Më shumë". */
export const PHONE_TABS: { href: string; label: string; icon: any; permission?: Permission }[] = [
  { href: "/dashboard",  label: "Ballina",    icon: LayoutDashboard, permission: "page:dashboard" },
  { href: "/cases",      label: "Klientët",   icon: FolderOpen,      permission: "page:cases" },
  { href: "/activities", label: "Aktivitete", icon: Activity,        permission: "page:activities" },
  { href: "/payments",   label: "Pagesat",    icon: CreditCard,      permission: "page:payments" },
  { href: "/more",       label: "Më shumë",   icon: Menu },
];

export default function MobileNav() {
  const pathname = usePathname();
  const { can } = useAuth();
  const tabs = PHONE_TABS.filter((t) => !t.permission || can(t.permission));
  const inTab = (href: string) => pathname === href || pathname.startsWith(href + "/");
  // A page that has no tab of its own (e.g. Raporte) belongs to "Më shumë"
  const current = tabs.find((t) => inTab(t.href))?.href ?? "/more";

  return (
    <nav
      className="mobile-bottom-nav fixed bottom-0 left-0 right-0 z-[100] bg-white/95 backdrop-blur border-t border-gray-200"
      style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
    >
      {tabs.map((item) => {
        const active = current === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className="flex-1 flex flex-col items-center gap-0.5 pt-1.5 pb-2 active:opacity-60"
          >
            <span className={cn("flex h-7 w-14 items-center justify-center rounded-full", active ? "bg-brand-100 text-brand-700" : "text-gray-500")}>
              <item.icon size={20} strokeWidth={active ? 2.3 : 1.9} />
            </span>
            <span className={cn("text-[11px] leading-tight", active ? "font-semibold text-brand-700" : "font-medium text-gray-500")}>
              {item.label}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
