"use client";
import { LangSwitch, useT } from "@/components/Lang";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle, BookOpen, ChevronLeft, ChevronRight, Clock, Flag, FlaskConical, Grid3x3, Loader2, Maximize, Send, ShieldAlert, X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RichText } from "@/components/RichText";
import type { ClientQuestion, ExamPayload } from "@/lib/exam-types";
import { isAnswered } from "@/lib/scoring";
import type { AnswerValue, Answers } from "@/lib/types";
import { PeriodicTable } from "./PeriodicTable";
import { SolubilityTable } from "./SolubilityTable";
import { FloatingPanel } from "./FloatingPanel";

const EASE = [0.22, 1, 0.36, 1] as const;
const LETTERS = ["A", "B", "C", "D", "E", "F"];
const FLUSH_MS = 10_000;

type Pos = { s: number; q: number };
interface Saved { answers: Answers; flagged: string[]; violations: number; pos: Pos; log?: { ts: string; type: string; detail: string }[] }
type Violation = "tab_hidden" | "window_blur" | "fullscreen_exit" | "copy" | "paste" | "context_menu" | "devtools_key" | "print_key";

const VIOLATION_TEXT: Record<Violation, string> = {
  tab_hidden: "Сіз тест бетінен шықтыңыз",
  window_blur: "Басқа терезеге ауыстыңыз",
  fullscreen_exit: "Толық экран режимінен шықтыңыз",
  copy: "Мәтінді көшіруге тыйым салынған",
  paste: "Мәтін қоюға тыйым салынған",
  context_menu: "Тінтуірдің оң жақ мәзіріне тыйым салынған",
  devtools_key: "Әзірлеуші құралдарына тыйым салынған",
  print_key: "Скриншот пен басып шығаруға тыйым салынған",
};

export function ExamClient({ payload }: { payload: ExamPayload }) {
  const tt = useT();
  const router = useRouter();
  const storeKey = `dls-exam-${payload.attemptId}`;
  const total = payload.sections.reduce((a, s) => a + s.questions.length, 0);

  // ---------- state (restored from localStorage on resume) ----------
  const initial = useMemo<Saved>(() => {
    if (typeof window === "undefined") return { answers: {}, flagged: [], violations: 0, pos: { s: 0, q: 0 } };
    try {
      const raw = localStorage.getItem(storeKey);
      if (raw) return JSON.parse(raw) as Saved;
    } catch { /* ignore */ }
    return { answers: {}, flagged: [], violations: 0, pos: { s: 0, q: 0 } };
  }, [storeKey]);
  const [answers, setAnswers] = useState<Answers>(initial.answers);
  const [flagged, setFlagged] = useState<Set<string>>(new Set(initial.flagged));
  const [violations, setViolations] = useState(initial.violations);
  const [pos, setPos] = useState<Pos>(initial.pos);
  const [dir, setDir] = useState(1);
  const [started, setStarted] = useState(false);
  const [isFull, setIsFull] = useState(true);
  const [warning, setWarning] = useState<Violation | null>(null);
  const [tool, setTool] = useState<"periodic" | "solubility" | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Full step log of this attempt; the whole state is sent to the server as a snapshot.
  const logRef = useRef<{ ts: string; type: string; detail: string }[]>(initial.log ?? []);
  const dirty = useRef(true);
  const intervalMs = useRef(FLUSH_MS);
  const submittedRef = useRef(false);
  const violationsRef = useRef(violations);
  const answersRef = useRef(answers);
  const lastViolation = useRef(0);
  answersRef.current = answers;
  violationsRef.current = violations;

  const fullscreenSupported = typeof document !== "undefined" && Boolean(document.documentElement.requestFullscreen);

  // ---------- persistence ----------
  useEffect(() => {
    try {
      localStorage.setItem(storeKey, JSON.stringify({ answers, flagged: Array.from(flagged), violations, pos, log: logRef.current.slice(-1500) } satisfies Saved));
    } catch { /* storage full / disabled */ }
  }, [answers, flagged, violations, pos, storeKey]);

  const log = useCallback((type: string, detail = "") => {
    logRef.current.push({ ts: new Date().toISOString(), type, detail });
    dirty.current = true;
  }, []);

  const snapshot = useCallback(() => JSON.stringify({
    token: payload.token, answers: answersRef.current, violations: violationsRef.current, log: logRef.current.slice(-1500),
  }), [payload.token]);

  const flush = useCallback(async (beacon = false) => {
    if (!dirty.current || submittedRef.current) return;
    dirty.current = false;
    if (beacon && navigator.sendBeacon) {
      const ok = navigator.sendBeacon("/api/exam/events", new Blob([snapshot()], { type: "text/plain" }));
      if (!ok) dirty.current = true;
      return;
    }
    try {
      const res = await fetch("/api/exam/events", { method: "POST", body: snapshot(), headers: { "Content-Type": "application/json" } });
      if (!res.ok) throw new Error(String(res.status));
      const j = (await res.json()) as { interval?: number };
      if (j.interval) intervalMs.current = j.interval;
    } catch {
      dirty.current = true; // retry next tick
    }
  }, [snapshot]);

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      await flush();
      if (alive) timer = setTimeout(tick, intervalMs.current);
    };
    timer = setTimeout(tick, 3000);
    const onHide = () => void flush(true);
    window.addEventListener("pagehide", onHide);
    return () => { alive = false; clearTimeout(timer); window.removeEventListener("pagehide", onHide); };
  }, [flush]);

  // ---------- timer (server clock) ----------
  const skew = useMemo(() => new Date(payload.serverNow).getTime() - Date.now(), [payload.serverNow]);
  const deadline = new Date(payload.deadline).getTime();
  const [now, setNow] = useState(() => Date.now() + skew);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now() + skew), 1000);
    return () => clearInterval(id);
  }, [skew]);
  const left = Math.max(0, deadline - now);

  // ---------- submit ----------
  const submit = useCallback(async (reason: "manual" | "violations" | "timeout") => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    setSubmitting(true);
    log("submit", reason);
    try {
      const res = await fetch("/api/exam/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: payload.token, answers: answersRef.current, violations: violationsRef.current, reason, log: logRef.current.slice(-1500) }),
      });
      if (!res.ok) throw new Error(await res.text());
      try { localStorage.removeItem(storeKey); } catch { /* ignore */ }
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined);
      router.replace(`/results/${encodeURIComponent(payload.attemptId)}?fresh=1`);
    } catch {
      submittedRef.current = false;
      setSubmitting(false);
      setError(tt("Жауаптарды жіберу мүмкін болмады. Интернетті тексеріп, қайта басыңыз — жауаптарыңыз сақталған."));
    }
  }, [log, payload.attemptId, payload.token, router, storeKey]);

  useEffect(() => {
    if (started && left <= 0) void submit("timeout");
  }, [left, started, submit]);

  // ---------- anti-cheat ----------
  const violate = useCallback((v: Violation) => {
    if (submittedRef.current) return;
    const t = Date.now();
    // blur + visibilitychange fire together — count once
    if (t - lastViolation.current < 1200) return;
    lastViolation.current = t;
    const next = violationsRef.current + 1;
    violationsRef.current = next;
    setViolations(next);
    log(v, `count=${next}`);
    if (next >= payload.maxViolations) {
      void submit("violations");
    } else {
      setWarning(v);
    }
  }, [log, payload.maxViolations, submit]);

  useEffect(() => {
    if (!started) return;
    const onVis = () => { if (document.hidden) { violate("tab_hidden"); void flush(true); } };
    const onBlur = () => { if (!document.hidden) violate("window_blur"); };
    const onFs = () => {
      const full = Boolean(document.fullscreenElement);
      setIsFull(full);
      if (!full && fullscreenSupported) violate("fullscreen_exit");
    };
    const block = (v: Violation) => (e: Event) => { e.preventDefault(); violate(v); };
    const onCopy = block("copy");
    const onCut = block("copy");
    const onPaste = block("paste");
    const onCtx = block("context_menu");
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;
      if (e.key === "F12" || (mod && e.shiftKey && ["i", "j", "c"].includes(k)) || (mod && k === "u")) { e.preventDefault(); violate("devtools_key"); return; }
      if (e.key === "PrintScreen" || (mod && k === "p") || (e.metaKey && e.shiftKey && ["3", "4", "5", "s"].includes(k))) { e.preventDefault(); violate("print_key"); return; }
      if (mod && ["c", "x", "v", "s", "a", "f"].includes(k)) { e.preventDefault(); return; }
    };
    const onUnload = (e: BeforeUnloadEvent) => { if (!submittedRef.current) { e.preventDefault(); } };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("blur", onBlur);
    document.addEventListener("fullscreenchange", onFs);
    document.addEventListener("copy", onCopy);
    document.addEventListener("cut", onCut);
    document.addEventListener("paste", onPaste);
    document.addEventListener("contextmenu", onCtx);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("beforeunload", onUnload);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("fullscreenchange", onFs);
      document.removeEventListener("copy", onCopy);
      document.removeEventListener("cut", onCut);
      document.removeEventListener("paste", onPaste);
      document.removeEventListener("contextmenu", onCtx);
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("beforeunload", onUnload);
    };
  }, [started, violate, flush, fullscreenSupported]);

  const enterFullscreen = async () => {
    if (fullscreenSupported) {
      try { await document.documentElement.requestFullscreen({ navigationUI: "hide" }); } catch { /* user denied */ }
      setIsFull(Boolean(document.fullscreenElement));
    }
    if (!started) {
      log(Object.keys(initial.answers).length ? "resume" : "start", navigator.userAgent.slice(0, 160));
      setStarted(true);
    } else {
      log("fullscreen_enter");
    }
  };

  // ---------- answering ----------
  const section = payload.sections[pos.s];
  const question = section.questions[pos.q];

  const setAnswer = (q: ClientQuestion, v: AnswerValue | null) => {
    setAnswers((prev) => {
      const next = { ...prev };
      if (v == null || !isAnswered(v)) delete next[q.id];
      else next[q.id] = v;
      return next;
    });
    log("answer", JSON.stringify({ q: q.id, v: v != null && isAnswered(v) ? v : null }));
  };

  const go = useCallback((p: Pos) => {
    setDir(p.s > pos.s || (p.s === pos.s && p.q > pos.q) ? 1 : -1);
    if (p.s !== pos.s) log("section", payload.sections[p.s].subject);
    setPos(p);
    setNavOpen(false);
  }, [pos, log, payload.sections]);

  const next = () => {
    if (pos.q < section.questions.length - 1) go({ s: pos.s, q: pos.q + 1 });
    else if (pos.s < payload.sections.length - 1) go({ s: pos.s + 1, q: 0 });
  };
  const prev = () => {
    if (pos.q > 0) go({ s: pos.s, q: pos.q - 1 });
    else if (pos.s > 0) go({ s: pos.s - 1, q: payload.sections[pos.s - 1].questions.length - 1 });
  };

  useEffect(() => {
    if (!started) return;
    const onKey = (e: KeyboardEvent) => {
      if (confirm || warning) return;
      if (e.key === "ArrowRight") next();
      if (e.key === "ArrowLeft") prev();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const answeredCount = payload.sections.map((s) => s.questions.filter((q) => isAnswered(answers[q.id])).length);
  const answeredTotal = answeredCount.reduce((a, b) => a + b, 0);

  const watermark = useMemo(() => {
    const txt = `${payload.studentName} · ${payload.className} · ${payload.studentId}`;
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='360' height='220'><text x='10' y='120' transform='rotate(-22 180 110)' font-family='Inter,sans-serif' font-size='14' fill='%23213A7A' fill-opacity='0.055'>${txt.replace(/[<>&'"]/g, "")}</text></svg>`;
    return `url("data:image/svg+xml;utf8,${svg}")`;
  }, [payload.studentName, payload.className, payload.studentId]);

  // ---------- render ----------
  if (!started) {
    return <StartScreen payload={payload} total={total} resume={Object.keys(initial.answers).length > 0} onStart={enterFullscreen} fullscreenSupported={fullscreenSupported} />;
  }

  const ctx = question.contextId ? section.contexts[question.contextId] : undefined;
  const mm = Math.floor(left / 60000);
  const hh = Math.floor(mm / 60);
  const ss = Math.floor((left % 60000) / 1000);
  const timeTone = left < 5 * 60_000 ? "bg-red-50 text-red-700 animate-pulse" : left < 15 * 60_000 ? "bg-amber-50 text-amber-800" : "bg-brand-50 text-navy";
  const isLast = pos.s === payload.sections.length - 1 && pos.q === section.questions.length - 1;

  return (
    <div className="exam-locked flex h-dvh flex-col bg-canvas">
      {/* top bar */}
      <header className="z-20 flex h-16 shrink-0 items-center gap-3 border-b border-line bg-white px-3 sm:px-5">
        <img src="/logo.png" alt="DLS" className="size-8" />
        <div className="hidden min-w-0 md:block">
          <p className="truncate text-sm font-semibold text-navy">{tt(payload.title)}</p>
          <p className="text-xs text-ink-faint">{payload.studentName} · {payload.className}</p>
        </div>
        <nav className="mx-auto flex gap-1 overflow-x-auto" aria-label={tt("Пәндер")}>
          {payload.sections.map((s, i) => (
            <button key={s.subject} onClick={() => go({ s: i, q: 0 })}
              className={`relative flex h-9 shrink-0 items-center gap-2 rounded-xl px-3 text-sm font-medium transition-colors ${i === pos.s ? "text-white" : "text-ink-soft hover:bg-brand-50"}`}>
              {i === pos.s && <motion.span layoutId="sec-pill" className="absolute inset-0 rounded-xl bg-navy" transition={{ type: "spring", stiffness: 500, damping: 40 }} />}
              <span className="relative">{tt(s.subjectName)}</span>
              <span className={`relative rounded-md px-1.5 text-[11px] tabular-nums ${i === pos.s ? "bg-white/15" : "bg-brand-50 text-brand-700"}`}>{answeredCount[i]}/{s.questions.length}</span>
            </button>
          ))}
        </nav>
        <div className={`flex h-9 items-center gap-1.5 rounded-xl px-3 font-mono text-sm font-semibold tabular-nums ${timeTone}`} aria-live="off" title={tt("Қалған уақыт")}>
          <Clock className="size-4" />{hh > 0 ? `${hh}:` : ""}{String(mm % 60).padStart(2, "0")}:{String(ss).padStart(2, "0")}
        </div>
        {violations > 0 && (
          <span className="hidden h-9 items-center gap-1 rounded-xl bg-red-50 px-2.5 text-xs font-semibold text-red-700 sm:flex" title={tt("Бұзушылықтар")}>
            <ShieldAlert className="size-4" />{violations}/{payload.maxViolations}
          </span>
        )}
        <button onClick={() => setConfirm(true)} className="btn-primary h-9 px-3.5"><Send className="size-4" /><span className="hidden sm:inline">{tt("Аяқтау")}</span></button>
      </header>

      <div className="relative flex min-h-0 flex-1">
        <div aria-hidden className="watermark pointer-events-none absolute inset-0 z-10" style={{ "--wm": watermark } as React.CSSProperties} />
        {/* main */}
        <main className="flex min-w-0 flex-1 flex-col overflow-y-auto">
          <div className="flex flex-1 flex-col justify-center">
          <div className={`mx-auto grid w-full gap-5 p-4 sm:p-6 lg:py-10 ${ctx ? "max-w-6xl xl:grid-cols-2" : "max-w-4xl"}`}>
            {ctx && (
              <section className="card h-fit p-5 xl:sticky xl:top-6 xl:max-h-[calc(100dvh-180px)] xl:overflow-y-auto">
                <p className="eyebrow flex items-center gap-1.5"><BookOpen className="size-3.5" />{tt(" Мәтін")}</p>
                <h3 className="mt-2 font-semibold text-navy">{ctx.title}</h3>
                <RichText text={ctx.text} className="mt-3 space-y-3 text-[15px] leading-relaxed text-ink" />
              </section>
            )}
            <AnimatePresence mode="wait" custom={dir} initial={false}>
              <motion.section key={question.id} custom={dir}
                initial={{ opacity: 0, x: dir * 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: dir * -24 }}
                transition={{ duration: 0.22, ease: EASE }} className="card relative overflow-hidden p-5 sm:p-8">
                <div className="absolute inset-x-0 top-0 h-1 bg-brand-50" aria-hidden>
                  <div className="h-full bg-brand transition-[width] duration-300" style={{ width: `${((pos.q + 1) / section.questions.length) * 100}%` }} />
                </div>
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-semibold text-brand-700">{tt(section.subjectName)} · {question.num}{tt("-сұрақ ")}<span className="font-normal text-ink-faint">/ {section.questions.length}</span></p>
                  <div className="flex items-center gap-2">
                    <span className="chip bg-canvas text-ink-soft">{question.points}{tt(" балл")}</span>
                    {section.tools.length > 0 && (
                      <button onClick={() => setTool((t) => (t ? null : section.tools[0]))} aria-pressed={Boolean(tool)} className={`btn-outline h-8 px-2.5 text-xs ${tool ? "border-brand bg-brand-50 text-brand-700" : ""}`}><FlaskConical className="size-3.5" />{tt(" Кестелер")}</button>
                    )}
                    <button onClick={() => setFlagged((f) => { const n = new Set(f); if (n.has(question.id)) n.delete(question.id); else n.add(question.id); return n; })}
                      className={`grid size-8 place-items-center rounded-lg border transition ${flagged.has(question.id) ? "border-amber-300 bg-amber-50 text-amber-600" : "border-line text-ink-faint hover:text-ink"}`}
                      aria-pressed={flagged.has(question.id)} title={tt("Кейінірек қарау үшін белгілеу")}>
                      <Flag className="size-4" />
                    </button>
                  </div>
                </div>
                {question.text.trim() && (
                  <RichText text={question.text} code={section.subject === "informatics"} className="mt-4 space-y-2 text-[17px] font-medium leading-relaxed text-ink" />
                )}
                {question.image && (
                  <img src={question.image} alt={tt("{num}-сұрақ", { num: question.num })} draggable={false}
                    className={`mt-4 rounded-xl border border-line bg-white ${question.text.trim() ? "max-h-80" : "w-full"}`} />
                )}
                <QuestionInput q={question} value={answers[question.id] ?? null} onChange={(v) => setAnswer(question, v)} />
              </motion.section>
            </AnimatePresence>
          </div>
          </div>
          <div className="sticky bottom-0 z-10 border-t border-line bg-white/90 backdrop-blur">
            <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3">
              <button onClick={prev} disabled={pos.s === 0 && pos.q === 0} className="btn-outline"><ChevronLeft className="size-4" />{tt(" Алдыңғы")}</button>
              <span className="hidden text-xs text-ink-faint md:block">{tt(section.subjectName)}: {pos.q + 1} / {section.questions.length}{tt(" · ← → пернелерімен ауысуға болады")}</span>
              <button onClick={() => setNavOpen(true)} className="btn-ghost lg:hidden"><Grid3x3 className="size-4" /> {answeredTotal}/{total}</button>
              {isLast ? (
                <button onClick={() => setConfirm(true)} className="btn-primary">{tt("Тестті аяқтау ")}<Send className="size-4" /></button>
              ) : (
                <button onClick={next} className="btn-primary">
                  {pos.q === section.questions.length - 1 ? tt("Келесі пән") : tt("Келесі")} <ChevronRight className="size-4" />
                </button>
              )}
            </div>
          </div>
        </main>

        {/* navigator */}
        <aside className={`${navOpen ? "fixed inset-0 z-30 bg-navy-900/30 lg:static lg:bg-transparent" : "hidden"} lg:block`} onClick={() => setNavOpen(false)}>
          <div onClick={(e) => e.stopPropagation()} className="absolute inset-y-0 right-0 w-[300px] overflow-y-auto border-l border-line bg-white p-5 lg:static lg:h-full">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-navy">{tt("Сұрақтар")}</p>
              <p className="text-xs tabular-nums text-ink-faint">{answeredTotal} / {total}{tt(" жауап")}</p>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-brand-50">
              <motion.div className="h-full rounded-full bg-brand" animate={{ width: `${(answeredTotal / total) * 100}%` }} transition={{ duration: 0.4, ease: EASE }} />
            </div>
            {payload.sections.map((s, si) => (
              <div key={s.subject} className="mt-5">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-faint">{tt(s.subjectName)}</p>
                <div className="grid grid-cols-6 gap-1.5">
                  {s.questions.map((q, qi) => {
                    const cur = si === pos.s && qi === pos.q;
                    const done = isAnswered(answers[q.id]);
                    return (
                      <button key={q.id} onClick={() => go({ s: si, q: qi })} aria-current={cur}
                        className={`relative h-9 rounded-lg text-xs font-semibold tabular-nums transition ${done ? "bg-brand text-white hover:bg-brand-600" : "bg-canvas text-ink-soft hover:bg-brand-50"} ${cur ? "ring-2 ring-navy ring-offset-2" : ""}`}>
                        {q.num}
                        {flagged.has(q.id) && <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full border-2 border-white bg-amber-500" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
            <div className="mt-6 space-y-1.5 border-t border-line pt-4 text-xs text-ink-soft">
              <p className="flex items-center gap-2"><span className="size-3 rounded bg-brand" />{tt(" Жауап берілген")}</p>
              <p className="flex items-center gap-2"><span className="size-3 rounded bg-canvas ring-1 ring-line" />{tt(" Жауап жоқ")}</p>
              <p className="flex items-center gap-2"><span className="size-3 rounded-full bg-amber-500" />{tt(" Белгіленген")}</p>
            </div>
            <p className="mt-6 rounded-xl bg-canvas p-3 text-[11px] leading-relaxed text-ink-faint">
              {tt("Әр жауап сақталып, мұғалімге жіберіледі. Беттен шығу, басқа терезеге ауысу және толық экраннан шығу тіркеледі.")}
            </p>
          </div>
        </aside>
      </div>

      {/* fullscreen lost */}
      <AnimatePresence>
        {fullscreenSupported && !isFull && !submitting && (
          <Overlay>
            <ShieldAlert className="mx-auto size-10 text-red-600" />
            <h2 className="mt-4 text-xl font-bold text-navy">{tt("Толық экран режиміне оралыңыз")}</h2>
            <p className="mt-2 text-sm text-ink-soft">{tt("Тест тек толық экранда жалғасады. Бұзушылықтар: ")}<b>{violations}/{payload.maxViolations}</b>.</p>
            <button onClick={enterFullscreen} className="btn-primary mt-6 w-full"><Maximize className="size-4" />{tt(" Толық экранға қайту")}</button>
          </Overlay>
        )}
      </AnimatePresence>

      {/* violation warning */}
      <AnimatePresence>
        {warning && isFull && (
          <Overlay>
            <AlertTriangle className="mx-auto size-10 text-amber-500" />
            <h2 className="mt-4 text-xl font-bold text-navy">{tt("Ескерту ")}{violations}/{payload.maxViolations}</h2>
            <p className="mt-2 text-sm text-ink-soft">{VIOLATION_TEXT[warning]}{tt(". Бұл әрекет мұғалімге тіркелді.")}</p>
            <p className="mt-1 text-sm font-medium text-red-700">{tt("Тағы ")}{payload.maxViolations - violations}{tt(" бұзушылық болса, тест автоматты түрде аяқталады.")}</p>
            <button onClick={() => setWarning(null)} className="btn-navy mt-6 w-full">{tt("Түсіндім, жалғастыру")}</button>
          </Overlay>
        )}
      </AnimatePresence>

      {/* confirm submit */}
      <AnimatePresence>
        {confirm && (
          <Overlay onClose={() => !submitting && setConfirm(false)}>
            <h2 className="text-xl font-bold text-navy">{tt("Тестті аяқтайсыз ба?")}</h2>
            <p className="mt-1 text-sm text-ink-soft">{tt("Аяқтағаннан кейін жауаптарды өзгерту мүмкін емес.")}</p>
            <ul className="mt-5 space-y-2 text-left">
              {payload.sections.map((s, i) => {
                const miss = s.questions.length - answeredCount[i];
                return (
                  <li key={s.subject} className="flex items-center justify-between rounded-xl bg-canvas px-3.5 py-2.5 text-sm">
                    <span className="font-medium">{tt(s.subjectName)}</span>
                    <span className={miss ? "text-amber-700" : "text-emerald-700"}>{miss ? tt("{miss} сұрақ жауапсыз", { miss }) : tt("Барлығы жауап берілді")}</span>
                  </li>
                );
              })}
            </ul>
            {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}
            <div className="mt-6 grid grid-cols-2 gap-3">
              <button onClick={() => setConfirm(false)} disabled={submitting} className="btn-outline">{tt("Тестке оралу")}</button>
              <button onClick={() => void submit("manual")} disabled={submitting} className="btn-primary">
                {submitting ? <Loader2 className="size-4 animate-spin" /> : <>{tt("Аяқтау ")}<Send className="size-4" /></>}
              </button>
            </div>
          </Overlay>
        )}
      </AnimatePresence>

      {/* auto-submit in progress */}
      {submitting && !confirm && (
        <Overlay>
          <Loader2 className="mx-auto size-8 animate-spin text-brand" />
          <p className="mt-4 font-semibold text-navy">{tt("Жауаптар жіберілуде…")}</p>
          {error && <><p role="alert" className="mt-3 text-sm text-red-700">{error}</p><button className="btn-primary mt-4" onClick={() => void submit("manual")}>{tt("Қайта жіберу")}</button></>}
        </Overlay>
      )}

      {/* tools: periodic / solubility — floating, draggable, resizable; the question stays visible */}
      <AnimatePresence>
        {tool && section.tools.includes(tool) && (
          <FloatingPanel
            title={tt("Анықтамалық кестелер")}
            onClose={() => setTool(null)}
            header={section.tools.map((t) => (
              <button key={t} onClick={() => setTool(t)} className={`chip h-8 shrink-0 px-3 text-[13px] ${tool === t ? "bg-navy text-white" : "bg-white text-ink-soft hover:bg-brand-50"}`}>
                {t === "periodic" ? tt("Менделеев кестесі") : tt("Ерігіштік кестесі")}
              </button>
            ))}
          >
            {(width) => tool === "periodic"
              ? <div style={{ zoom: Math.min(1, Math.max(0.45, width / 940)) }}><PeriodicTable /></div>
              : <SolubilityTable />}
          </FloatingPanel>
        )}
      </AnimatePresence>
    </div>
  );
}

function Overlay({ children, onClose }: { children: React.ReactNode; onClose?: () => void }) {
  return (
    <motion.div className="fixed inset-0 z-50 grid place-items-center bg-navy-900/40 p-4 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div onClick={(e) => e.stopPropagation()} initial={{ scale: 0.96, y: 8 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.96, y: 8 }}
        transition={{ duration: 0.22, ease: EASE }} role="dialog" aria-modal="true" className="w-full max-w-md rounded-3xl bg-white p-7 text-center shadow-lift">
        {children}
      </motion.div>
    </motion.div>
  );
}

function QuestionInput({ q, value, onChange }: { q: ClientQuestion; value: AnswerValue | null; onChange: (v: AnswerValue | null) => void }) {
  const tt = useT();
  // Picture question: options are printed in the image, we only show answer buttons
  const pictureOnly = Boolean(q.image) && q.options.every(([, t]) => t.trim().length <= 2);
  if (pictureOnly) return <PictureInput q={q} value={value} onChange={onChange} />;
  if (q.type === "match") {
    const v = (value && typeof value === "object" && !Array.isArray(value) ? value : {}) as Record<string, string>;
    return (
      <div className="mt-6 space-y-5">
        <ul className="grid gap-2 sm:grid-cols-2">
          {q.options.map(([orig, text], i) => (
            <li key={orig} className="flex gap-2.5 rounded-xl bg-canvas px-3.5 py-2.5 text-[15px]">
              <span className="font-bold text-brand-700">{LETTERS[i]})</span><span>{text}</span>
            </li>
          ))}
        </ul>
        <div className="space-y-3">
          {q.items.map((item, idx) => {
            const key = String(idx + 1);
            return (
              <div key={key} className="rounded-2xl border border-line p-4">
                <p className="text-[15px] font-medium"><span className="mr-1.5 text-brand-700">{idx + 1}.</span>{item}</p>
                <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label={item}>
                  {q.options.map(([orig], i) => {
                    const on = v[key] === orig;
                    return (
                      <button key={orig} role="radio" aria-checked={on}
                        onClick={() => onChange({ ...v, [key]: on ? "" : orig })}
                        className={`h-10 min-w-12 rounded-xl border px-4 text-sm font-bold transition ${on ? "border-brand bg-brand text-white shadow-[0_6px_16px_-8px_rgba(47,98,217,.8)]" : "border-line bg-white text-ink-soft hover:border-brand-300"}`}>
                        {LETTERS[i]}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }
  const multi = q.type === "multi";
  const chosen = multi ? (Array.isArray(value) ? value : []) : typeof value === "string" ? [value] : [];
  return (
    <div className="mt-6">
      {multi && <p className="mb-3 text-xs font-medium text-brand-700">{tt("Бір немесе бірнеше дұрыс жауапты таңдаңыз")}</p>}
      <div className="space-y-2.5" role={multi ? "group" : "radiogroup"}>
        {q.options.map(([orig, text], i) => {
          const on = chosen.includes(orig);
          return (
            <motion.button key={orig} whileTap={{ scale: 0.99 }} role={multi ? "checkbox" : "radio"} aria-checked={on}
              onClick={() => {
                if (multi) onChange(on ? chosen.filter((x) => x !== orig) : [...chosen, orig].sort());
                else onChange(on ? null : orig);
              }}
              className={`flex w-full items-center gap-3.5 rounded-2xl border p-3.5 text-left text-[15px] transition-colors ${on ? "border-brand bg-brand-50/70" : "border-line bg-white hover:border-brand-200 hover:bg-canvas"}`}>
              <span className={`grid size-8 shrink-0 place-items-center text-sm font-bold transition-colors ${multi ? "rounded-lg" : "rounded-full"} ${on ? "bg-brand text-white" : "bg-canvas text-ink-soft"}`}>{LETTERS[i]}</span>
              <span className={on ? "font-medium text-navy" : ""}>{text}</span>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}

function PictureInput({ q, value, onChange }: { q: ClientQuestion; value: AnswerValue | null; onChange: (v: AnswerValue | null) => void }) {
  const tt = useT();
  const btn = (on: boolean) =>
    `grid h-12 min-w-12 place-items-center rounded-xl border px-4 text-base font-bold transition ${on ? "border-brand bg-brand text-white shadow-[0_6px_16px_-8px_rgba(47,98,217,.8)]" : "border-line bg-white text-ink-soft hover:border-brand-300 hover:text-brand-700"}`;
  if (q.type === "match") {
    const v = (value && typeof value === "object" && !Array.isArray(value) ? value : {}) as Record<string, string>;
    return (
      <div className="mt-6 space-y-3">
        <p className="text-xs font-medium text-brand-700">{tt("Әр жолға суреттегі сәйкес жауапты таңдаңыз")}</p>
        {q.items.map((item, idx) => {
          const key = String(idx + 1);
          return (
            <div key={key} className="flex flex-wrap items-center gap-3 rounded-2xl border border-line p-3">
              <span className="grid size-10 place-items-center rounded-xl bg-navy text-sm font-bold text-white">{item}</span>
              <span className="text-ink-faint">→</span>
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={tt("{item} үшін жауап", { item })}>
                {q.options.map(([orig, label]) => {
                  const on = v[key] === orig;
                  return (
                    <button key={orig} role="radio" aria-checked={on} className={btn(on)}
                      onClick={() => onChange({ ...v, [key]: on ? "" : orig })}>{label}</button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    );
  }
  const multi = q.type === "multi";
  const chosen = multi ? (Array.isArray(value) ? value : []) : typeof value === "string" ? [value] : [];
  return (
    <div className="mt-6">
      <p className="mb-3 text-xs font-medium text-brand-700">{multi ? tt("Бір немесе бірнеше дұрыс жауапты таңдаңыз") : tt("Дұрыс жауапты таңдаңыз")}</p>
      <div className="flex flex-wrap gap-2.5" role={multi ? "group" : "radiogroup"}>
        {q.options.map(([orig, label]) => {
          const on = chosen.includes(orig);
          return (
            <motion.button key={orig} whileTap={{ scale: 0.95 }} role={multi ? "checkbox" : "radio"} aria-checked={on} className={btn(on)}
              onClick={() => {
                if (multi) onChange(on ? chosen.filter((x) => x !== orig) : [...chosen, orig].sort());
                else onChange(on ? null : orig);
              }}>{label}</motion.button>
          );
        })}
      </div>
    </div>
  );
}

function StartScreen({ payload, total, resume, onStart, fullscreenSupported }: { payload: ExamPayload; total: number; resume: boolean; onStart: () => void; fullscreenSupported: boolean }) {
  const tt = useT();
  const mins = Math.round((new Date(payload.deadline).getTime() - new Date(payload.serverNow).getTime()) / 60000);
  return (
    <div className="grid min-h-dvh place-items-center bg-canvas p-4">
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: EASE }} className="card w-full max-w-xl p-7 sm:p-9">
        <div className="flex items-center justify-between"><img src="/logo.png" alt="" className="size-10" /><LangSwitch /></div>
        <p className="eyebrow mt-6">{resume ? tt("Тестті жалғастыру") : tt("Тест басталуға дайын")}</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-navy">{tt(payload.title)}</h1>
        <div className="mt-5 grid grid-cols-3 gap-3 text-center">
          <div className="rounded-2xl bg-canvas p-3"><p className="text-xl font-bold tabular-nums text-navy">{total}</p><p className="text-xs text-ink-faint">{tt("сұрақ")}</p></div>
          <div className="rounded-2xl bg-canvas p-3"><p className="text-xl font-bold tabular-nums text-navy">{mins}</p><p className="text-xs text-ink-faint">{tt("минут қалды")}</p></div>
          <div className="rounded-2xl bg-canvas p-3"><p className="text-xl font-bold tabular-nums text-navy">{payload.sections.length}</p><p className="text-xs text-ink-faint">{tt("пән")}</p></div>
        </div>
        <ul className="mt-6 space-y-2.5 text-sm text-ink-soft">
          {[
            fullscreenSupported ? tt("Тест толық экран режимінде өтеді.") : tt("Тест бетінен шықпаңыз — әр шығу тіркеледі."),
            tt("Басқа бетке/терезеге ауысу, көшіру, скриншот — бұзушылық. {maxViolation} бұзушылықтан кейін тест автоматты түрде аяқталады.", { maxViolation: payload.maxViolations }),
            tt("Әр жауап автоматты түрде сақталады. Интернет үзілсе — жауаптар жоғалмайды."),
            tt("Уақыт серверде есептеледі: беттің жабылуы таймерді тоқтатпайды."),
            tt("Пәндер арасында еркін ауыса аласыз. Химияда Менделеев пен ерігіштік кестелері бар."),
          ].map((t) => (
            <li key={t} className="flex gap-2.5"><span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-brand" />{t}</li>
          ))}
        </ul>
        <button onClick={onStart} className="btn-primary mt-8 h-12 w-full text-[15px]">
          <Maximize className="size-4" /> {resume ? tt("Жалғастыру") : tt("Тестті бастау")}
        </button>
      </motion.div>
    </div>
  );
}
