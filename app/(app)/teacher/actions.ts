"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth";
import {
  cleanQ, customQuestionId, getCustomTest, getEdit, nextCustomVariant, problemsOf, revertEdit, saveCustomTest, saveEdit, setReview,
  type CQ, type CustomTest, type QFields, type ReviewStatus,
} from "@/lib/content";
import { getBaseQuestions, getQuestions, getStudents, invalidateContent } from "@/lib/db";
import {
  genPassword, getTeacher, importTeachers, parseTable, parseTeacherRows, saveTeacher, setTeacherPassword, type NewCredential,
} from "@/lib/teachers";
import { SUBJECTS } from "@/lib/subjects";
import type { Session, ShowAnswers } from "@/lib/types";

type R<T = object> = ({ ok: true } & T) | { ok: false; error: string };

async function teacher(): Promise<Session> {
  return requireSession("teacher");
}
async function admin(): Promise<Session | null> {
  const s = await teacher();
  return s.admin ? s : null;
}
const who = (s: Session) => ({ id: s.sid, name: s.name });

/* ---------------- review & corrections ---------------- */

export async function reviewAction(qid: string, status: ReviewStatus | "clear", note: string): Promise<R> {
  const s = await teacher();
  const q = (await getQuestions()).find((x) => x.id === qid);
  if (!q) return { ok: false, error: "Сұрақ табылмады" };
  const text = note.trim().slice(0, 1000);
  if (status === "issue" && !text) return { ok: false, error: "Қатенің не екенін қысқаша жазыңыз" };
  await setReview(q.subject, q.variant, q.lang, qid, status === "clear" ? null : {
    status, note: text, by: s.sid, byName: s.name, at: new Date().toISOString(),
  });
  revalidatePath("/teacher", "layout");
  return { ok: true };
}

export async function resolveIssueAction(qid: string): Promise<R> {
  const s = await teacher();
  const q = (await getQuestions()).find((x) => x.id === qid);
  if (!q) return { ok: false, error: "Сұрақ табылмады" };
  await setReview(q.subject, q.variant, q.lang, qid, {
    status: "ok", note: "Түзетілді", by: s.sid, byName: s.name, at: new Date().toISOString(), resolvedAt: new Date().toISOString(), resolvedBy: s.name,
  });
  revalidatePath("/teacher", "layout");
  return { ok: true };
}

export async function editQuestionAction(qid: string, input: CQ, note: string): Promise<R<{ problems: string[] }>> {
  const s = await teacher();
  const [base, all] = await Promise.all([getBaseQuestions(), getQuestions()]);
  const orig = base.find((x) => x.id === qid);
  const cur = all.find((x) => x.id === qid);
  if (!orig || !cur) return { ok: false, error: "Сұрақ табылмады (мұғалім тестінің сұрағын тест редакторында түзетіңіз)" };
  const c = cleanQ(input);
  const problems = problemsOf(c);
  if (problems.length) return { ok: false, error: problems.join("; ") };
  const fields: QFields = { text: c.text, options: c.options, answer: c.answer, type: c.type, items: c.items, image: c.image };
  await saveEdit(qid, orig, cur, fields, who(s), note.trim().slice(0, 500) || undefined);
  // a corrected question counts as checked by the person who fixed it
  await setReview(cur.subject, cur.variant, cur.lang, qid, {
    status: "ok", note: note.trim() ? `Түзетілді: ${note.trim().slice(0, 300)}` : "Түзетілді", by: s.sid, byName: s.name,
    at: new Date().toISOString(), resolvedAt: new Date().toISOString(), resolvedBy: s.name,
  });
  invalidateContent();
  revalidatePath("/teacher", "layout");
  return { ok: true, problems: [] };
}

export async function revertQuestionAction(qid: string): Promise<R> {
  const s = await admin();
  if (!s) return { ok: false, error: "Тек әкімші қайтара алады" };
  const cur = (await getQuestions()).find((x) => x.id === qid);
  if (!cur || !(await getEdit(qid))) return { ok: false, error: "Өзгеріс жоқ" };
  await revertEdit(qid, cur, who(s));
  invalidateContent();
  revalidatePath("/teacher", "layout");
  return { ok: true };
}

/* ---------------- pictures ---------------- */

export async function uploadImageAction(form: FormData): Promise<R<{ url: string }>> {
  await teacher();
  const f = form.get("file");
  if (!(f instanceof File) || f.size === 0) return { ok: false, error: "Файл таңдалмады" };
  if (f.size > 4 * 1024 * 1024) return { ok: false, error: "Сурет 4 МБ-тан аспауы керек" };
  const ext = ({ "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" } as Record<string, string>)[f.type];
  if (!ext) return { ok: false, error: "Тек PNG, JPG, WEBP немесе GIF" };
  if (!process.env.BLOB_READ_WRITE_TOKEN) return { ok: false, error: "Сурет қоймасы қосылмаған" };
  const { put } = await import("@vercel/blob");
  const name = `${randomUUID()}.${ext}`;
  await put(`media/${name}`, Buffer.from(await f.arrayBuffer()), { access: "private", addRandomSuffix: false, contentType: f.type });
  return { ok: true, url: `/api/media/${name}` };
}

/* ---------------- teacher-made tests ---------------- */

export interface TestDraft {
  id?: string;
  title: string;
  subject: string;
  lang: "kk" | "ru";
  durationMin: number;
  showAnswers: ShowAnswers;
  attemptsAllowed: number;
  shuffleOptions: boolean;
  active: boolean;
  openFrom: string;
  closeAt: string;
  questions: CQ[];
}

export async function saveTestAction(d: TestDraft): Promise<R<{ id: string; problems: { n: number; list: string[] }[] }>> {
  const s = await teacher();
  const title = d.title.trim().slice(0, 160);
  if (!title) return { ok: false, error: "Тест атауын жазыңыз" };
  if (!SUBJECTS[d.subject]) return { ok: false, error: "Пәнді таңдаңыз" };
  if (d.questions.length > 120) return { ok: false, error: "Бір тестте 120-дан көп сұрақ болмайды" };
  const questions = d.questions.map(cleanQ);
  const problems = questions.map((q, i) => ({ n: i + 1, list: problemsOf(q) })).filter((p) => p.list.length);
  const prev = d.id ? await getCustomTest(d.id) : null;
  if (d.id && (!prev || prev.deleted)) return { ok: false, error: "Тест табылмады" };
  if (prev && prev.createdBy !== s.sid && !s.admin) return { ok: false, error: "Бұл тестті авторы немесе әкімші ғана өзгерте алады" };
  const now = new Date().toISOString();
  const id = prev?.id ?? `c-${randomUUID().slice(0, 8)}`;
  const subjectChanged = prev && prev.subject !== d.subject;
  const t: CustomTest = {
    id, title, subject: d.subject, lang: d.lang === "ru" ? "ru" : "kk",
    variant: prev && !subjectChanged ? prev.variant : await nextCustomVariant(d.subject),
    durationMin: Math.min(300, Math.max(5, Math.round(d.durationMin) || 40)),
    showAnswers: (["immediately", "after_close", "never"] as const).includes(d.showAnswers) ? d.showAnswers : "after_close",
    attemptsAllowed: Math.min(10, Math.max(1, Math.round(d.attemptsAllowed) || 1)),
    shuffleOptions: Boolean(d.shuffleOptions),
    // a test with broken questions can be saved as a draft, but not opened to students
    active: Boolean(d.active) && problems.length === 0 && questions.length > 0,
    classes: [],
    openFrom: d.openFrom || null,
    closeAt: d.closeAt || null,
    questions,
    createdBy: prev?.createdBy ?? s.sid,
    createdByName: prev?.createdByName ?? s.name,
    createdAt: prev?.createdAt ?? now,
    updatedAt: now,
  };
  await saveCustomTest(t);
  invalidateContent();
  revalidatePath("/teacher", "layout");
  revalidatePath("/tests");
  return { ok: true, id, problems };
}

export async function deleteTestAction(id: string): Promise<R> {
  const s = await teacher();
  const t = await getCustomTest(id);
  if (!t) return { ok: false, error: "Тест табылмады" };
  if (t.createdBy !== s.sid && !s.admin) return { ok: false, error: "Бұл тестті авторы немесе әкімші ғана жоя алады" };
  await saveCustomTest({ ...t, deleted: true, active: false, updatedAt: new Date().toISOString() });
  invalidateContent();
  revalidatePath("/teacher", "layout");
  revalidatePath("/tests");
  return { ok: true };
}

/** Questions from CSV / pasted spreadsheet rows: question;A;B;C;D;E;F;answer[;type] */
export async function parseQuestionsAction(text: string): Promise<R<{ questions: CQ[]; errors: string[] }>> {
  await teacher();
  const table = parseTable(text);
  if (!table.length) return { ok: false, error: "Кесте бос" };
  const norm = (h: string) => h.trim().toLowerCase();
  const head = table[0].map(norm);
  const has = (n: string) => head.indexOf(n);
  const hasHeader = head.some((h) => ["question", "сұрақ", "вопрос", "answer", "жауап", "ответ"].includes(h));
  const col = (names: string[], fallback: number) => { for (const n of names) { const i = has(n); if (i >= 0) return i; } return hasHeader ? -1 : fallback; };
  const iQ = col(["question", "сұрақ", "вопрос", "text"], 0);
  const iOpt = ["a", "b", "c", "d", "e", "f"].map((l, k) => col([l], k + 1));
  const iAns = col(["answer", "жауап", "ответ"], 7);
  const iType = col(["type", "түрі", "тип"], 8);
  const iImg = col(["image", "image_url", "сурет"], -1);
  const errors: string[] = [];
  const questions: CQ[] = [];
  table.slice(hasHeader ? 1 : 0).forEach((r, k) => {
    const line = k + (hasHeader ? 2 : 1);
    const get = (i: number) => (i >= 0 ? (r[i] ?? "").trim() : "");
    const options: Record<string, string> = {};
    ["A", "B", "C", "D", "E", "F"].forEach((l, j) => { const v = get(iOpt[j]); if (v) options[l] = v; });
    const rawType = get(iType).toLowerCase();
    const answer = get(iAns).toUpperCase().replace(/\s+/g, "").replace(/[;/]/g, ",");
    const type = /multi|көп|несколько/.test(rawType) || (answer.includes(",") && !answer.includes("-")) ? "multi" : "single";
    const q = cleanQ({ type, text: get(iQ), image: get(iImg), options, items: [], answer });
    const p = problemsOf(q);
    if (p.length) errors.push(`${line}-жол: ${p.join("; ")}`);
    questions.push(q);
  });
  return { ok: true, questions, errors };
}

/* ---------------- teacher accounts (admin) ---------------- */

async function takenEmails(): Promise<Set<string>> {
  const people = await getStudents();
  return new Set(people.filter((p) => p.source !== "kv").flatMap((p) => [p.email.toLowerCase(), p.login.toLowerCase()]).filter(Boolean));
}

export async function previewTeachersAction(text: string): Promise<R<{ rows: { fullName: string; email: string; subjects: string[]; admin: boolean }[]; errors: string[] }>> {
  if (!(await admin())) return { ok: false, error: "Тек әкімші" };
  const { rows, errors } = parseTeacherRows(text);
  return { ok: true, rows: rows.map(({ fullName, email, subjects, admin: a }) => ({ fullName, email, subjects, admin: a })), errors };
}

export async function importTeachersAction(text: string): Promise<R<{ created: NewCredential[]; skipped: string[]; errors: string[] }>> {
  const s = await admin();
  if (!s) return { ok: false, error: "Тек әкімші" };
  const { rows, errors } = parseTeacherRows(text);
  if (!rows.length) return { ok: false, error: errors[0] ?? "Жарамды жол жоқ" };
  const res = await importTeachers(rows, s.name, await takenEmails());
  revalidatePath("/teacher/team");
  return { ok: true, ...res, errors };
}

export async function resetTeacherPasswordAction(id: string): Promise<R<{ cred: NewCredential }>> {
  if (!(await admin())) return { ok: false, error: "Тек әкімші" };
  const t = await getTeacher(id);
  if (!t) return { ok: false, error: "Аккаунт табылмады" };
  const password = genPassword();
  await setTeacherPassword(t, password, true);
  return { ok: true, cred: { id: t.id, fullName: t.fullName, email: t.email, subjects: t.subjects, password } };
}

export async function updateTeacherAction(id: string, patch: { active?: boolean; admin?: boolean; subjects?: string[]; fullName?: string }): Promise<R> {
  const s = await admin();
  if (!s) return { ok: false, error: "Тек әкімші" };
  const t = await getTeacher(id);
  if (!t) return { ok: false, error: "Аккаунт табылмады" };
  if (id === s.sid && (patch.active === false || patch.admin === false)) return { ok: false, error: "Өз аккаунтыңызды өшіре алмайсыз" };
  await saveTeacher({
    ...t,
    active: patch.active ?? t.active,
    admin: patch.admin ?? t.admin,
    subjects: patch.subjects ? patch.subjects.filter((x) => SUBJECTS[x]) : t.subjects,
    fullName: patch.fullName?.trim() ? patch.fullName.trim().slice(0, 120) : t.fullName,
  });
  revalidatePath("/teacher/team");
  return { ok: true };
}

export async function questionIdsOf(testId: string): Promise<string[]> {
  const t = await getCustomTest(testId);
  return t ? t.questions.map((_, i) => customQuestionId(t.id, i)) : [];
}
