"use client";
import { useT } from "@/components/Lang";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { BarChart3, ClipboardCheck, ClipboardList, FilePlus2, KeyRound, LayoutDashboard, LogOut, Menu, ShieldCheck, User, Users, X } from "lucide-react";
import { useState } from "react";
import { LangSwitch } from "./Lang";
import { Logo } from "./Logo";

const STUDENT_NAV = [
  { href: "/dashboard", label: "Басты бет", icon: LayoutDashboard },
  { href: "/tests", label: "Тесттер", icon: ClipboardList },
  { href: "/analytics", label: "Аналитика", icon: BarChart3 },
  { href: "/profile", label: "Профиль", icon: User },
];
const TEACHER_NAV = [
  { href: "/teacher", label: "Басты бет", icon: LayoutDashboard },
  { href: "/teacher/class", label: "Сынып шолуы", icon: Users },
  { href: "/teacher/review", label: "Сұрақтарды тексеру", icon: ClipboardCheck },
  { href: "/teacher/my-tests", label: "Менің тесттерім", icon: FilePlus2 },
  { href: "/tests", label: "Тесттер", icon: ClipboardList },
  { href: "/teacher/accounts", label: "Оқушы аккаунттары", icon: KeyRound },
  { href: "/profile", label: "Профиль", icon: User },
];
const ADMIN_NAV = [{ href: "/teacher/team", label: "Мұғалімдер", icon: ShieldCheck }];

export function Sidebar({ name, cls, role, admin = false }: { name: string; cls: string; role: "student" | "teacher"; admin?: boolean }) {
  const tt = useT();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const nav = role === "teacher" ? (admin ? [...TEACHER_NAV.slice(0, -1), ...ADMIN_NAV, TEACHER_NAV[TEACHER_NAV.length - 1]] : TEACHER_NAV) : STUDENT_NAV;
  const initials = name.split(" ").map((p) => p[0]).slice(0, 2).join("");

  const body = (
    <div className="flex h-full flex-col">
      <div className="px-5 pt-6"><Logo /></div>
      <nav className="mt-8 flex-1 space-y-1 px-3" aria-label={tt("Негізгі мәзір")}>
        {nav.map(({ href, label, icon: Icon }) => {
          const active = path === href || (href !== "/dashboard" && href !== "/teacher" && path.startsWith(href + "/") && !nav.some((n) => n.href !== href && n.href.startsWith(href) && path.startsWith(n.href)));
          return (
            <Link key={href} href={href} onClick={() => setOpen(false)}
              className={`relative flex h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors ${active ? "text-brand-700" : "text-ink-soft hover:bg-brand-50/60 hover:text-ink"}`}>
              {active && (
                <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-xl bg-brand-50"
                  transition={{ type: "spring", stiffness: 500, damping: 40 }} />
              )}
              <Icon className="relative size-[18px]" />
              <span className="relative">{tt(label)}</span>
            </Link>
          );
        })}
      </nav>
      <div className="px-3 pb-1"><LangSwitch className="w-full [&>button]:flex-1" /></div>
      <div className="m-3 flex items-center gap-3 rounded-2xl border border-line bg-canvas p-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-navy text-xs font-semibold text-white">{initials}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{name}</p>
          <p className="text-xs text-ink-faint">{role === "teacher" ? (admin ? tt("Әкімші") : tt("Мұғалім")) : tt("{cls} сынып", { cls })}</p>
        </div>
        <form action="/api/auth/logout" method="post">
          <button className="grid size-8 place-items-center rounded-lg text-ink-faint hover:bg-white hover:text-red-600" aria-label={tt("Шығу")} title={tt("Шығу")}>
            <LogOut className="size-4" />
          </button>
        </form>
      </div>
    </div>
  );

  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-line bg-white lg:block">{body}</aside>
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-white/85 px-4 backdrop-blur lg:hidden">
        <Logo compact />
        <button onClick={() => setOpen(true)} className="grid size-10 place-items-center rounded-xl hover:bg-brand-50" aria-label={tt("Мәзірді ашу")}><Menu className="size-5" /></button>
      </header>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-navy-900/30" onClick={() => setOpen(false)} />
          <motion.aside initial={{ x: -280 }} animate={{ x: 0 }} transition={{ type: "spring", stiffness: 420, damping: 40 }}
            className="absolute inset-y-0 left-0 w-72 bg-white shadow-lift">
            <button onClick={() => setOpen(false)} className="absolute right-3 top-5 grid size-9 place-items-center rounded-lg hover:bg-brand-50" aria-label={tt("Жабу")}><X className="size-4" /></button>
            {body}
          </motion.aside>
        </div>
      )}
    </>
  );
}
