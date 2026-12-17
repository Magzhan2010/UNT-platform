// Progress of the teachers' check of the imported content, per subject / variant / language.
import "server-only";
import { getAllEdits, getAllReviews, reviewKey, type QEdit, type QReview } from "./content";
import { getQuestions } from "./db";
import { problemsOf } from "./qcheck";
import type { Question } from "./types";

export interface Bucket {
  subject: string;
  variant: number;
  lang: "kk" | "ru";
  total: number;
  ok: number;
  issues: number;
  edited: number;
  auto: number;
}

export interface ReviewData {
  questions: Question[];
  buckets: Bucket[];
  reviews: Map<string, Record<string, QReview>>;
  edits: Map<string, QEdit>;
}

/** Automatic warnings: broken answer keys + notes left at import (until someone has reviewed the question). */
export function warningsOf(q: Question, reviewed: boolean): string[] {
  const w = problemsOf(q);
  if (q.importNote && !reviewed) w.push(`Импорттағы ескерту: ${q.importNote}`);
  return w;
}

/** Base content only — teachers' own tests (variant ≥ 901) are checked by their authors. */
export const isBaseVariant = (v: number) => v < 900;

export async function reviewData(): Promise<ReviewData> {
  const [all, reviews, edits] = await Promise.all([getQuestions(), getAllReviews(), getAllEdits()]);
  const questions = all.filter((q) => isBaseVariant(q.variant));
  const map = new Map<string, Bucket>();
  for (const q of questions) {
    const k = reviewKey(q.subject, q.variant, q.lang);
    let b = map.get(k);
    if (!b) { b = { subject: q.subject, variant: q.variant, lang: q.lang, total: 0, ok: 0, issues: 0, edited: 0, auto: 0 }; map.set(k, b); }
    b.total++;
    const r = reviews.get(k)?.[q.id];
    if (r?.status === "ok") b.ok++;
    if (r?.status === "issue") b.issues++;
    if (edits.has(q.id)) b.edited++;
    if (warningsOf(q, Boolean(r)).length) b.auto++;
  }
  const buckets = Array.from(map.values()).sort((a, b) => a.subject.localeCompare(b.subject) || a.lang.localeCompare(b.lang) || a.variant - b.variant);
  return { questions, buckets, reviews, edits };
}

export function sumBuckets(bs: Bucket[]) {
  const total = bs.reduce((a, b) => a + b.total, 0);
  const ok = bs.reduce((a, b) => a + b.ok, 0);
  const issues = bs.reduce((a, b) => a + b.issues, 0);
  const auto = bs.reduce((a, b) => a + b.auto, 0);
  const edited = bs.reduce((a, b) => a + b.edited, 0);
  return { total, ok, issues, auto, edited, pct: total ? Math.round(((ok + issues) / total) * 100) : 0 };
}
