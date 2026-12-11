// Panels shared by the student profile and the teacher's student page.
import { Brain, GraduationCap, Mail, Target, User } from "lucide-react";
import { BarList, FadeIn, ScoreRing } from "@/components/charts";
import { COUNTRY_LABEL, FUNDING_LABEL, pairOf, type Direction } from "@/lib/directions";
import { OVERALL_LABELS, type DssStudent } from "@/lib/dss";

function toList(x: unknown): { label: string; value?: number }[] {
  if (!x) return [];
  if (Array.isArray(x)) {
    return x.map((v) => (typeof v === "object" && v ? { label: String((v as Record<string, unknown>).name ?? (v as Record<string, unknown>).title ?? JSON.stringify(v)), value: Number((v as Record<string, unknown>).score ?? (v as Record<string, unknown>).value) || undefined } : { label: String(v) }));
  }
  if (typeof x === "object") {
    return Object.entries(x as Record<string, unknown>).map(([k, v]) => ({ label: k, value: typeof v === "number" ? v : Number(v) || undefined }));
  }
  return String(x).split(/[,;\n]/).map((s) => ({ label: s.trim() })).filter((s) => s.label);
}

export function IdentityCard({ name, cls, dss, extra }: { name: string; cls: string; dss: DssStudent | null; extra?: React.ReactNode }) {
  const initials = name.split(" ").map((p) => p[0]).slice(0, 2).join("");
  return (
    <FadeIn className="card flex flex-wrap items-center gap-5 p-6">
      {dss?.photoUrl ? (
        <img src={dss.photoUrl} alt="" className="size-20 rounded-2xl object-cover ring-1 ring-line" />
      ) : (
        <span className="grid size-20 place-items-center rounded-2xl bg-navy text-xl font-bold text-white">{initials}</span>
      )}
      <div className="min-w-0 flex-1">
        <p className="text-xl font-bold tracking-tight text-navy">{name}</p>
        <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-soft">
          <span className="flex items-center gap-1.5"><GraduationCap className="size-4" /> {cls} сынып</span>
          {dss?.email && <span className="flex items-center gap-1.5"><Mail className="size-4" /> {dss.email}</span>}
          {dss?.mentor && <span className="flex items-center gap-1.5"><User className="size-4" /> Ментор: {dss.mentor}</span>}
          {dss?.englishLevel && <span className="chip bg-brand-50 text-brand-700">English {dss.englishLevel}</span>}
        </div>
        {extra}
      </div>
      {dss?.overallScore != null && (
        <div className="text-center"><ScoreRing value={Math.round(dss.overallScore)} max={100} size={104} label="DSS балы" /></div>
      )}
    </FadeIn>
  );
}

export function SchoolStats({ dss }: { dss: DssStudent | null }) {
  if (!dss) return null;
  const overall = Object.entries(dss.overall ?? {}).filter(([, v]) => typeof v === "number");
  const psy = dss.psychometry ?? {};
  const intelligences = toList(psy.intelligences).filter((i) => i.value != null).sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
  const gallup = toList(psy.gallup).slice(0, 5);
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <FadeIn className="card p-6">
        <h2 className="font-semibold text-navy">Мектептегі көрсеткіштер</h2>
        <p className="text-xs text-ink-faint">DLS Student Data (DSS) — апта сайын жаңарады</p>
        <div className="mt-5">
          {overall.length ? <BarList rows={overall.map(([k, v]) => ({ label: OVERALL_LABELS[k] ?? k, value: v, max: 100, sub: `${Math.round(v)}` }))} />
            : <p className="text-sm text-ink-soft">Әзірге толтырылмаған.</p>}
        </div>
        {typeof dss.academic?.average === "number" && dss.academic.average > 0 && (
          <p className="mt-5 text-sm text-ink-soft">Академиялық орташа: <b className="text-navy">{dss.academic.average}</b></p>
        )}
      </FadeIn>
      <FadeIn className="card p-6" delay={0.05}>
        <h2 className="flex items-center gap-2 font-semibold text-navy"><Brain className="size-4 text-brand" /> Психометрия</h2>
        {psy.mbti ? (
          <p className="mt-4"><span className="chip bg-navy px-3 py-1 text-sm text-white">{psy.mbti}</span> <span className="ml-1 text-sm text-ink-soft">{psy.mbtiTitle}</span></p>
        ) : <p className="mt-4 text-sm text-ink-soft">MBTI әлі тапсырылмаған.</p>}
        {gallup.length > 0 && (
          <div className="mt-5">
            <p className="label mb-2">Gallup — басым қабілеттер</p>
            <div className="flex flex-wrap gap-1.5">{gallup.map((g) => <span key={g.label} className="chip bg-brand-50 text-brand-700">{g.label}</span>)}</div>
          </div>
        )}
        {intelligences.length > 0 && (
          <div className="mt-5">
            <p className="label mb-3">Гарднер интеллект түрлері</p>
            <BarList rows={intelligences.slice(0, 5).map((i) => ({ label: i.label, value: i.value ?? 0, max: Math.max(...intelligences.map((x) => x.value ?? 0), 1), sub: String(i.value) }))} />
          </div>
        )}
      </FadeIn>
    </div>
  );
}

export function DirectionSummary({ d }: { d: Direction | null }) {
  if (!d) return <p className="text-sm text-ink-soft">Оқушы бағытын әлі таңдамаған.</p>;
  const rows: [string, string][] = [
    ["Бейіндік пәндер", pairOf(d.pair)?.label ?? "—"],
    ["Сала", d.field],
    ["Мамандық", d.specialty || "—"],
    ["Университеттер", d.universities.join(" · ") || "—"],
    ["Ел", COUNTRY_LABEL[d.country]],
    ["Қаржыландыру", FUNDING_LABEL[d.funding]],
    ["Мақсат балы", d.targetScore ? String(d.targetScore) : "—"],
  ];
  return (
    <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
      {rows.map(([k, v]) => (
        <div key={k}><dt className="text-xs text-ink-faint">{k}</dt><dd className="mt-0.5 font-medium">{v}</dd></div>
      ))}
      {d.note && <div className="sm:col-span-2"><dt className="text-xs text-ink-faint">Неге осы бағыт</dt><dd className="mt-0.5 whitespace-pre-line">{d.note}</dd></div>}
    </dl>
  );
}

export function TargetRing({ best, target, max }: { best: number; target: number | null; max: number }) {
  return (
    <FadeIn className="card flex flex-col items-center p-6 text-center">
      <h2 className="flex items-center gap-2 self-start font-semibold text-navy"><Target className="size-4 text-brand" /> Мақсатқа дейін</h2>
      <div className="mt-5"><ScoreRing value={best} max={target ?? max} label={target ? `мақсат ${target}` : `/ ${max}`} /></div>
      <p className="mt-4 text-sm text-ink-soft">
        {target ? (best >= target ? "Мақсатқа жеттіңіз — енді тұрақтылық маңызды." : `Үздік пробный ҰБТ нәтижесінен мақсатқа дейін ${target - best} балл.`) : "Мақсат балын бағыт формасында көрсетіңіз."}
      </p>
    </FadeIn>
  );
}
