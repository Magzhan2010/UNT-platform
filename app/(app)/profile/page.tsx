import type { Metadata } from "next";
import { Database, GraduationCap, KeyRound, Target, User } from "lucide-react";
import { FadeIn, ScoreRing } from "@/components/charts";
import { PageHeader } from "@/components/ui";
import { requireSession } from "@/lib/auth";
import { getResults, getStudent, storageMode } from "@/lib/db";
import { studentStats } from "@/lib/stats";
import { subjectName } from "@/lib/subjects";

export const metadata: Metadata = { title: "Профиль" };
export const dynamic = "force-dynamic";

export default async function Profile() {
  const s = await requireSession();
  const [student, results] = await Promise.all([getStudent(s.sid), getResults(true)]);
  const st = studentStats(results.filter((r) => r.studentId === s.sid));
  const bestEnt = st.ent.reduce((b, r) => Math.max(b, r.score), 0);
  const target = student?.targetScore ?? null;
  const entMax = st.ent.at(-1)?.maxScore ?? 120;

  const rows = [
    { icon: User, label: "Аты-жөні", value: student?.fullName ?? s.name },
    { icon: GraduationCap, label: s.role === "teacher" ? "Рөлі" : "Сынып", value: s.role === "teacher" ? "Мұғалім" : student?.className || "—" },
    { icon: KeyRound, label: "Логин", value: student?.login ?? "—" },
    { icon: Target, label: "Бейіндік пәндер", value: student?.profileSubjects.length ? student.profileSubjects.map(subjectName).join(" + ") : "—" },
  ];

  return (
    <>
      <PageHeader eyebrow="Профиль" title={student?.fullName ?? s.name} desc="Деректерді мұғалім Google Sheets кестесінде (Students) өзгертеді." />
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <FadeIn className="card divide-y divide-line">
          {rows.map(({ icon: Icon, label, value }) => (
            <div key={label} className="flex items-center gap-4 px-6 py-4">
              <span className="grid size-9 place-items-center rounded-xl bg-brand-50 text-brand"><Icon className="size-4" /></span>
              <span className="w-40 text-sm text-ink-soft">{label}</span>
              <span className="font-medium">{value}</span>
            </div>
          ))}
          {s.role === "teacher" && (
            <div className="flex items-center gap-4 px-6 py-4">
              <span className="grid size-9 place-items-center rounded-xl bg-brand-50 text-brand"><Database className="size-4" /></span>
              <span className="w-40 text-sm text-ink-soft">Дерекқор</span>
              <span className="font-medium">{storageMode() === "google-sheets" ? "Google Sheets қосылған" : "Локалды режим (Google Sheets қосылмаған)"}</span>
            </div>
          )}
        </FadeIn>
        {s.role === "student" && (
          <FadeIn className="card flex flex-col items-center p-6 text-center" delay={0.08}>
            <h2 className="self-start font-semibold text-navy">Мақсатқа дейін</h2>
            <div className="mt-5"><ScoreRing value={bestEnt} max={target ?? entMax} label={target ? `мақсат ${target}` : `/ ${entMax}`} /></div>
            <p className="mt-4 text-sm text-ink-soft">
              {target ? (bestEnt >= target ? "Мақсатқа жеттіңіз — енді тұрақтылық маңызды." : `Үздік нәтижеңізден мақсатқа дейін ${target - bestEnt} балл.`) : "Мақсат балын мұғаліміңізге айтыңыз — кестеге енгізеді."}
            </p>
          </FadeIn>
        )}
      </div>
    </>
  );
}
