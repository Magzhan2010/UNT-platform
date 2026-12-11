"use client";
import { useRouter } from "next/navigation";
import { createContext, useContext, useMemo, useTransition } from "react";
import { LANG_COOKIE, makeT, type Lang, type TFn } from "@/lib/i18n";

const Ctx = createContext<Lang>("kk");

export function LangProvider({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  return <Ctx.Provider value={lang}>{children}</Ctx.Provider>;
}

export function useLang(): Lang {
  return useContext(Ctx);
}

export function useT(): TFn {
  const lang = useContext(Ctx);
  return useMemo(() => makeT(lang), [lang]);
}

export function setCookie(name: string, value: string) {
  document.cookie = `${name}=${value}; path=/; max-age=31536000; samesite=lax`;
}

/** Two buttons: ҚАЗ / РУС */
export function LangSwitch({ className = "", cookie = LANG_COOKIE, value }: { className?: string; cookie?: string; value?: Lang }) {
  const current = useContext(Ctx);
  const active = value ?? current;
  const router = useRouter();
  const [pending, start] = useTransition();
  const pick = (l: Lang) => {
    if (l === active) return;
    setCookie(cookie, l);
    start(() => router.refresh());
  };
  return (
    <div className={`inline-flex rounded-xl border border-line bg-white p-0.5 ${pending ? "opacity-60" : ""} ${className}`} role="group" aria-label="Тіл / Язык">
      {(["kk", "ru"] as const).map((l) => (
        <button key={l} type="button" onClick={() => pick(l)} aria-pressed={active === l}
          className={`h-8 rounded-[10px] px-3 text-xs font-bold tracking-wide transition-colors ${active === l ? "bg-navy text-white" : "text-ink-soft hover:text-ink"}`}>
          {l === "kk" ? "ҚАЗ" : "РУС"}
        </button>
      ))}
    </div>
  );
}
