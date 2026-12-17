// Teacher-made changes on top of the base content (seed / Google Sheets):
//  • qedit:<qid>                     — corrections to an existing question, with full history (who/when/before/after)
//  • qreview:<subject>:<variant>:<lang> — review marks per question ("ok" / "issue")
//  • ctest:<id>                      — tests written by teachers on the site
import "server-only";
import { kv, kvGetJson, kvMgetJson, kvSetJson } from "./kv";
import { cleanQ, problemsOf, type CQ } from "./qcheck";
import type { Question, ShowAnswers } from "./types";

export { cleanQ, problemsOf, type CQ };

export type QFields = Partial<Pick<Question, "text" | "options" | "answer" | "type" | "items" | "image">>;

export interface QEditEntry { at: string; by: string; byName: string; before: QFields; after: QFields; note?: string }
export interface QEdit { qid: string; fields: QFields; by: string; byName: string; at: string; history: QEditEntry[]; reverted?: boolean }

export type ReviewStatus = "ok" | "issue";
export interface QReview { status: ReviewStatus; note: string; by: string; byName: string; at: string; resolvedAt?: string; resolvedBy?: string }

export interface CustomTest {
  id: string;
  title: string;
  subject: string;
  lang: "kk" | "ru";
  variant: number;
  durationMin: number;
  showAnswers: ShowAnswers;
  attemptsAllowed: number;
  shuffleOptions: boolean;
  active: boolean;
  classes: string[];
  openFrom: string | null;
  closeAt: string | null;
  questions: CQ[];
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
  deleted?: boolean;
}

export const reviewKey = (subject: string, variant: number, lang: string) => `qreview:${subject}:${variant}:${lang}`;

/* ---------------- edits ---------------- */

export async function getAllEdits(): Promise<Map<string, QEdit>> {
  const keys = await kv().keys("qedit");
  const vals = await kvMgetJson<QEdit>(keys);
  return new Map(vals.filter((v): v is QEdit => v != null && !v.reverted).map((v) => [v.qid, v]));
}

export async function getEdit(qid: string): Promise<QEdit | null> {
  return kvGetJson<QEdit>(`qedit:${qid}`);
}

export async function saveEdit(qid: string, base: Question, current: Question, next: QFields, who: { id: string; name: string }, note?: string): Promise<void> {
  const prev = await getEdit(qid);
  const before: QFields = {};
  const after: QFields = {};
  for (const k of Object.keys(next) as (keyof QFields)[]) {
    if (JSON.stringify(current[k]) !== JSON.stringify(next[k])) {
      (before as Record<string, unknown>)[k] = current[k];
      (after as Record<string, unknown>)[k] = next[k];
    }
  }
  if (!Object.keys(after).length) return;
  // keep only the fields that differ from the original
  const merged: QFields = { ...(prev && !prev.reverted ? prev.fields : {}), ...after };
  for (const k of Object.keys(merged) as (keyof QFields)[]) {
    if (JSON.stringify(base[k]) === JSON.stringify(merged[k])) delete merged[k];
  }
  const now = new Date().toISOString();
  const rec: QEdit = {
    qid, fields: merged, by: who.id, byName: who.name, at: now,
    history: [...(prev?.history ?? []), { at: now, by: who.id, byName: who.name, before, after, note }].slice(-50),
    reverted: Object.keys(merged).length === 0,
  };
  await kvSetJson(`qedit:${qid}`, rec);
}

export async function revertEdit(qid: string, current: Question, who: { id: string; name: string }): Promise<void> {
  const prev = await getEdit(qid);
  if (!prev || prev.reverted) return;
  const now = new Date().toISOString();
  const before: QFields = {};
  for (const k of Object.keys(prev.fields) as (keyof QFields)[]) (before as Record<string, unknown>)[k] = current[k];
  await kvSetJson(`qedit:${qid}`, {
    ...prev, fields: {}, reverted: true, at: now, by: who.id, byName: who.name,
    history: [...prev.history, { at: now, by: who.id, byName: who.name, before, after: {}, note: "Түпнұсқаға қайтарылды" }].slice(-50),
  } satisfies QEdit);
}

/* ---------------- reviews ---------------- */

export async function getReviewBucket(subject: string, variant: number, lang: string): Promise<Record<string, QReview>> {
  return (await kvGetJson<Record<string, QReview>>(reviewKey(subject, variant, lang))) ?? {};
}

export async function getAllReviews(): Promise<Map<string, Record<string, QReview>>> {
  const keys = await kv().keys("qreview");
  const vals = await kvMgetJson<Record<string, QReview>>(keys);
  return new Map(keys.map((k, i) => [k, vals[i] ?? {}]));
}

export async function setReview(subject: string, variant: number, lang: string, qid: string, r: QReview | null): Promise<void> {
  const b = await getReviewBucket(subject, variant, lang);
  if (r) b[qid] = r; else delete b[qid];
  await kvSetJson(reviewKey(subject, variant, lang), b);
}

/* ---------------- teacher tests ---------------- */

export async function getCustomTests(includeDeleted = false): Promise<CustomTest[]> {
  const keys = await kv().keys("ctest");
  const vals = (await kvMgetJson<CustomTest>(keys)).filter((t): t is CustomTest => t != null);
  return vals.filter((t) => includeDeleted || !t.deleted).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getCustomTest(id: string): Promise<CustomTest | null> {
  return kvGetJson<CustomTest>(`ctest:${id}`);
}

export async function saveCustomTest(t: CustomTest): Promise<void> {
  await kvSetJson(`ctest:${t.id}`, t);
}

/** Teacher tests use variant numbers from 901 up so they never collide with the base content. */
export async function nextCustomVariant(subject: string): Promise<number> {
  const all = await getCustomTests(true);
  return Math.max(900, ...all.filter((t) => t.subject === subject).map((t) => t.variant)) + 1;
}

export function customQuestionId(testId: string, i: number): string {
  return `${testId}-q${i + 1}`;
}
