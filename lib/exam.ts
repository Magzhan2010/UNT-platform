import "server-only";
import { getAllAttempts, getAttemptsOf, getContexts, getQuestions, getResultsOf, getSnapshot, getStudent, getTests, saveResult } from "./db";
import type { ClientSection, ExamPayload } from "./exam-types";
import { hashString, mulberry32, shuffled } from "./rng";
import { maxPoints, scoreQuestion, typeKey } from "./scoring";
import { signPayload } from "./session-token";
import { SUBJECTS, subjectName } from "./subjects";
import type { Answers, Attempt, Question, ResultRow, SectionScore, Session, Test } from "./types";

export const GRACE_MS = 90_000;

/** Question whose text and options live in the picture (math, physics, english, math literacy). */
export function isImageOnly(q: Question): boolean {
  return Boolean(q.image) && Object.values(q.options).every((t) => t.trim().length <= 2);
}

export function sectionQuestions(all: Question[], subject: string, variant: number, lang: "kk" | "ru" = "kk"): Question[] {
  return all.filter((q) => q.subject === subject && q.variant === variant && q.lang === lang).sort((a, b) => a.num - b.num);
}

export type Availability =
  | { ok: true; resume?: Attempt; attemptsUsed: number }
  | { ok: false; reason: string; reasonVars?: Record<string, string>; attemptsUsed: number };

export async function availability(
  test: Test, s: Session, pre?: { results: ResultRow[]; attempts: Attempt[] },
): Promise<Availability> {
  const [results, attempts] = pre ? [pre.results, pre.attempts] : await Promise.all([getResultsOf(s.sid), getAttemptsOf(s.sid)]);
  const mine = results.filter((r) => r.studentId === s.sid && r.testId === test.id);
  const used = mine.length;
  const finished = new Set(results.map((r) => r.attemptId));
  const now = Date.now();
  const open = attempts.find(
    (a) => a.studentId === s.sid && a.testId === test.id && !finished.has(a.attemptId) && a.deadline.getTime() + GRACE_MS > now,
  );
  if (open) return { ok: true, resume: open, attemptsUsed: used };
  if (!test.active) return { ok: false, reason: "Тест әзірге жабық", attemptsUsed: used };
  if (test.openFrom && test.openFrom.getTime() > now) return { ok: false, reason: "Тест {date} ашылады", reasonVars: { date: fmt(test.openFrom) }, attemptsUsed: used };
  if (test.closeAt && test.closeAt.getTime() < now) return { ok: false, reason: "Тест мерзімі аяқталды", attemptsUsed: used };
  if (test.classes.length && !test.classes.includes(s.cls) && s.role !== "teacher") return { ok: false, reason: "Бұл тест сіздің сыныпқа арналмаған", attemptsUsed: used };
  if (used >= test.attemptsAllowed) return { ok: false, reason: "Әрекеттер саны таусылды", attemptsUsed: used };
  return { ok: true, attemptsUsed: used };
}

function fmt(d: Date) {
  return d.toLocaleString("kk-KZ", { timeZone: "Asia/Qyzylorda", day: "2-digit", month: "long", hour: "2-digit", minute: "2-digit" });
}

export async function buildPayload(test: Test, attempt: Attempt, s: Session): Promise<ExamPayload> {
  const [all, contexts, student] = await Promise.all([getQuestions(), getContexts(), getStudent(s.sid)]);
  const rand = mulberry32(attempt.seed);
  const sections: ClientSection[] = test.sections.map((sec) => {
    const qs = sectionQuestions(all, sec.subject, sec.variant, test.lang);
    const ctxIds = new Set(qs.map((q) => q.contextId).filter(Boolean));
    return {
      subject: sec.subject,
      subjectName: subjectName(sec.subject),
      variant: sec.variant,
      tools: SUBJECTS[sec.subject]?.tools ?? [],
      contexts: Object.fromEntries(
        Array.from(ctxIds).map((id) => [id, { title: contexts.get(id)?.title ?? "Мәтін", text: contexts.get(id)?.text ?? "" }]),
      ),
      questions: qs.map((q) => {
        const entries = Object.entries(q.options);
        return {
          id: q.id, num: q.num, type: q.type, text: q.text, image: q.image, contextId: q.contextId,
          // picture questions: letters are printed inside the image, so their order must stay
          options: test.shuffleOptions && !isImageOnly(q) ? shuffled(entries, rand) : entries,
          items: q.items,
          points: maxPoints(q),
        };
      }),
    };
  });
  const token = await signPayload({
    aid: attempt.attemptId, sid: s.sid, tid: test.id, dl: attempt.deadline.getTime(), st: attempt.startedAt.getTime(),
  });
  return {
    attemptId: attempt.attemptId,
    token,
    testId: test.id,
    title: test.title,
    studentName: student?.fullName ?? s.name,
    studentId: s.sid,
    className: student?.className ?? s.cls,
    deadline: attempt.deadline.toISOString(),
    serverNow: new Date().toISOString(),
    maxViolations: test.maxViolations,
    sections,
  };
}

export function newAttempt(test: Test, s: Session): Attempt {
  const startedAt = new Date();
  const attemptId = `${test.id}-${s.sid}-${startedAt.getTime().toString(36)}`;
  return {
    startedAt,
    attemptId,
    studentId: s.sid,
    testId: test.id,
    deadline: new Date(startedAt.getTime() + test.durationMin * 60_000),
    seed: hashString(attemptId),
  };
}

export async function grade(test: Test, answers: Answers) {
  const all = await getQuestions();
  const sections: SectionScore[] = [];
  const detail: ResultRow["answers"] = {};
  for (const sec of test.sections) {
    const qs = sectionQuestions(all, sec.subject, sec.variant, test.lang);
    const ss: SectionScore = { subject: sec.subject, variant: sec.variant, score: 0, max: 0, byType: {} };
    for (const q of qs) {
      const given = answers[q.id] ?? null;
      const p = scoreQuestion(q, given);
      const m = maxPoints(q);
      ss.score += p;
      ss.max += m;
      const k = typeKey(q);
      ss.byType[k] = { got: (ss.byType[k]?.got ?? 0) + p, max: (ss.byType[k]?.max ?? 0) + m };
      detail[q.id] = { a: given, p, m };
    }
    sections.push(ss);
  }
  const score = sections.reduce((a, s) => a + s.score, 0);
  const maxScore = sections.reduce((a, s) => a + s.max, 0);
  return { sections, detail, score, maxScore, percent: maxScore ? Math.round((score / maxScore) * 1000) / 10 : 0 };
}

export async function finalize(opts: {
  test: Test; attemptId: string; studentId: string; startedAt: number; answers: Answers;
  violations: number; status: ResultRow["status"]; submittedAt?: Date;
}): Promise<ResultRow> {
  const student = await getStudent(opts.studentId);
  const g = await grade(opts.test, opts.answers);
  const submittedAt = opts.submittedAt ?? new Date();
  const row: ResultRow = {
    submittedAt,
    attemptId: opts.attemptId,
    studentId: opts.studentId,
    studentName: student?.fullName ?? opts.studentId,
    className: student?.className ?? "",
    testId: opts.test.id,
    testTitle: opts.test.title,
    score: g.score,
    maxScore: g.maxScore,
    percent: g.percent,
    sections: g.sections,
    durationSec: Math.max(0, Math.round((submittedAt.getTime() - opts.startedAt) / 1000)),
    violations: opts.violations,
    status: opts.status,
    answers: g.detail,
  };
  await saveResult(row);
  return row;
}

export const VIOLATION_TYPES = new Set(["tab_hidden", "window_blur", "fullscreen_exit", "copy", "paste", "context_menu", "devtools_key", "print_key"]);

/**
 * Attempts whose time ran out without a submission (closed tab, lost power…) are graded
 * from the last answer snapshot the exam page sent, so no work is lost and closing the page gives no retry.
 */
export async function finalizeExpired(studentId?: string): Promise<number> {
  const attempts = studentId ? await getAttemptsOf(studentId) : await getAllAttempts();
  const now = Date.now();
  const expired = attempts.filter((a) => a.deadline.getTime() + GRACE_MS < now);
  if (expired.length === 0) return 0;
  const students = Array.from(new Set(expired.map((a) => a.studentId)));
  const done = new Set((await Promise.all(students.map(getResultsOf))).flat().map((r) => r.attemptId));
  const todo = expired.filter((a) => !done.has(a.attemptId));
  if (todo.length === 0) return 0;
  const tests = await getTests();
  let n = 0;
  for (const a of todo) {
    const test = tests.find((t) => t.id === a.testId);
    if (!test) continue;
    const snap = await getSnapshot(a.attemptId);
    await finalize({
      test, attemptId: a.attemptId, studentId: a.studentId, startedAt: a.startedAt.getTime(),
      answers: snap?.answers ?? {}, violations: snap?.violations ?? 0, status: "expired_autograded", submittedAt: a.deadline,
    });
    n++;
  }
  return n;
}

export function answersVisible(test: Test | undefined): boolean {
  if (!test) return false;
  if (test.showAnswers === "immediately") return true;
  if (test.showAnswers === "after_close") return Boolean(test.closeAt && test.closeAt.getTime() < Date.now());
  return false;
}
