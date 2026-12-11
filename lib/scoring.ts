// Pure scoring logic — same rules as the real ENT.
// single (incl. context): 1 point.
// multi (6 options): 2 points if exact; 1 point if exactly one mistake (one extra OR one missing); else 0.
// match: 1 point per correct pair (2 pairs → max 2).
// Kazakhstan history: every question is single → 1 point.
import type { AnswerValue, Question } from "./types";

export function maxPoints(q: Question): number {
  if (q.type === "single") return 1;
  if (q.type === "match") return Math.max(q.items.length, 1);
  return 2;
}

function letters(v: AnswerValue | null | undefined): string[] {
  if (v == null) return [];
  if (Array.isArray(v)) return v;
  if (typeof v === "string") return v.split(",").map((s) => s.trim()).filter(Boolean);
  return [];
}

export function parseMatch(answer: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of answer.split(",")) {
    const m = part.trim().match(/^(\d+)\s*-\s*([A-F])$/);
    if (m) out[m[1]] = m[2];
  }
  return out;
}

export function scoreQuestion(q: Question, given: AnswerValue | null | undefined): number {
  if (given == null || q.answer === "") return 0;
  if (q.type === "single") {
    return typeof given === "string" && given === q.answer ? 1 : 0;
  }
  if (q.type === "multi") {
    const correct = new Set(letters(q.answer));
    const chosen = new Set(letters(given));
    if (chosen.size === 0) return 0;
    let wrong = 0;
    let missed = 0;
    chosen.forEach((l) => { if (!correct.has(l)) wrong++; });
    correct.forEach((l) => { if (!chosen.has(l)) missed++; });
    const errors = wrong + missed;
    if (errors === 0) return 2;
    if (errors === 1) return 1;
    return 0;
  }
  // match
  if (typeof given !== "object" || Array.isArray(given)) return 0;
  const key = parseMatch(q.answer);
  let pts = 0;
  for (const [item, letter] of Object.entries(key)) {
    if (given[item] === letter) pts++;
  }
  return pts;
}

export function typeKey(q: Question): "single" | "context" | "multi" | "match" {
  if (q.type === "single") return q.contextId ? "context" : "single";
  return q.type;
}

export function isAnswered(v: AnswerValue | null | undefined): boolean {
  if (v == null) return false;
  if (typeof v === "string") return v !== "";
  if (Array.isArray(v)) return v.length > 0;
  return Object.values(v).some(Boolean);
}
