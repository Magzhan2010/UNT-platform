import type { Metadata } from "next";
import { Logo } from "@/components/Logo";
import { LoginForm } from "./LoginForm";
import { LangSwitch } from "@/components/Lang";
import { getT } from "@/lib/i18n-server";

export const metadata: Metadata = { title: "Кіру" };

export default async function LoginPage() {
  const tt = await getT();
  return (
    <main className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <section className="relative hidden overflow-hidden bg-navy p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <Logo light />
        <div className="relative z-10 max-w-md animate-fade-up">
          <p className="eyebrow !text-brand-200">{tt("Пробный ҰБТ платформасы")}</p>
          <h1 className="mt-4 text-4xl font-bold leading-[1.1] tracking-tight">{tt("Нақты ҰБТ сияқты.")}<br />{tt("Тек дайындық үшін.")}</h1>
          <p className="mt-4 text-brand-100/90">{tt("Таймер, пәндер арасында ауысу, Менделеев кестесі және әр нәтиженің толық талдауы — бәрі бір жерде.")}</p>
        </div>
        <p className="relative z-10 text-sm text-brand-200/80">© Divergents Leadership School · Developed by <span className="font-semibold text-white">Zhenis Magzhan</span></p>
        {/* decorative logo geometry */}
        <svg aria-hidden className="absolute -right-24 bottom-[-60px] h-[520px] w-[520px] opacity-[.12]" viewBox="0 0 1000 1000">
          <circle cx="380" cy="253" r="97" fill="#fff" className="origin-center animate-[fade-up_1.2s_ease-out_both]" />
          <path d="M160 485 L740 293 Q760 290 760 312 L760 918 Q760 945 735 932 L610 845 Q603 838 603 828 L604 494 L290 600 Q280 603 270 597 L160 515 Q145 500 160 485Z" fill="#fff" />
        </svg>
        <div aria-hidden className="absolute -left-32 -top-32 size-96 rounded-full bg-brand/40 blur-3xl" />
      </section>
      <section className="relative flex items-center justify-center p-6">
        <LangSwitch className="absolute right-6 top-6" />
        <div className="w-full max-w-sm animate-fade-up">
          <div className="lg:hidden"><Logo /></div>
          <h2 className="mt-8 text-2xl font-bold tracking-tight text-navy lg:mt-0">{tt("Қош келдіңіз")}</h2>
          <p className="mt-1.5 text-sm text-ink-soft">{tt("Мектеп email-ы және мұғалім берген құпиясөз.")}</p>
          <div className="mt-8"><LoginForm /></div>
        </div>
        <p className="absolute bottom-5 left-0 right-0 text-center text-xs text-ink-faint lg:hidden">Developed by <span className="font-semibold text-navy">Zhenis Magzhan</span></p>
      </section>
    </main>
  );
}
