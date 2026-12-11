import type { Metadata } from "next";
import { Compass, KeyRound } from "lucide-react";
import { FadeIn } from "@/components/charts";
import { IdentityCard, SchoolStats, TargetRing } from "@/components/StudentPanels";
import { PageHeader, StatCard } from "@/components/ui";
import { requireSession } from "@/lib/auth";
import { getDirection, getResultsOf, storageMode } from "@/lib/db";
import { dssStudent } from "@/lib/dss";
import { studentStats } from "@/lib/stats";
import { Award, ClipboardList, TrendingUp } from "lucide-react";
import { DirectionForm, PasswordForm } from "./forms";
import { getT } from "@/lib/i18n-server";

export const metadata: Metadata = { title: "Профиль" };
export const dynamic = "force-dynamic";

export default async function Profile() {
  const tt = await getT();
  const s = await requireSession();
  if (s.role === "teacher") {
    return (
      <>
        <PageHeader eyebrow={tt("Профиль")} title={s.name} desc={tt("Мұғалім аккаунты.")} />
        <div className="card p-6 text-sm text-ink-soft">{tt("Дерекқор: ")}<b className="text-navy">{storageMode()}</b>{tt(". Мұғалім құпиясөзі Students кестесінде өзгертіледі.")}</div>
      </>
    );
  }
  const [dss, results, direction] = await Promise.all([dssStudent(s.sid), getResultsOf(s.sid), getDirection(s.sid)]);
  const st = studentStats(results);
  const bestEnt = st.ent.reduce((b, r) => Math.max(b, r.score), 0);
  const entMax = st.ent.at(-1)?.maxScore ?? 130;

  return (
    <>
      <PageHeader eyebrow={tt("Профиль")} title={tt("Менің профилім")} desc={tt("Мектеп деректері DLS жүйесінен автоматты түрде алынады. Бағытыңызды өзіңіз толтырасыз.")} />
      <IdentityCard name={dss?.name ?? s.name} cls={s.cls} dss={dss} />

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <StatCard icon={ClipboardList} label={tt("Тапсырылған тест")} value={st.total} />
        <StatCard icon={TrendingUp} label={tt("Орташа нәтиже")} value={`${st.avg}%`} delay={60} />
        <StatCard icon={Award} label={tt("Үздік пробный ҰБТ")} value={st.ent.length ? `${bestEnt}/${entMax}` : "—"} delay={120} />
      </div>

      <div className="mt-6"><SchoolStats dss={dss} /></div>

      <div id="direction" className="mt-6 grid scroll-mt-6 gap-6 lg:grid-cols-[1fr_320px]">
        <FadeIn className="card p-6">
          <h2 className="flex items-center gap-2 font-semibold text-navy"><Compass className="size-4 text-brand" />{tt(" Менің бағытым")}</h2>
          <p className="mb-6 mt-1 text-sm text-ink-soft">{tt("Қай салаға, қай университетке түскіңіз келеді? Мұғалім осыған қарап дайындықты жоспарлайды.")}</p>
          <DirectionForm value={direction} />
        </FadeIn>
        <TargetRing best={bestEnt} target={direction?.targetScore ?? null} max={entMax} />
      </div>

      <FadeIn className="card mt-6 p-6">
        <h2 className="mb-5 flex items-center gap-2 font-semibold text-navy"><KeyRound className="size-4 text-brand" />{tt(" Құпиясөз")}</h2>
        <PasswordForm />
      </FadeIn>
    </>
  );
}
