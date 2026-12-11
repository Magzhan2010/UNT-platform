import { parseMatch } from "./scoring";
import type { AnswerValue, Question } from "./types";

/** Human-readable answer: option text, or the letter for picture questions. */
export function showAnswer(q: Question, v: AnswerValue | null | undefined): string {
  if (v == null) return "—";
  if (q.type === "match" && typeof v === "object" && !Array.isArray(v)) {
    return q.items.map((it, i) => `${i + 1}) ${it.slice(0, 40)} → ${q.options[v[String(i + 1)]] ?? "—"}`).join("\n");
  }
  const ls = Array.isArray(v) ? v : String(v).split(",");
  return ls.map((l) => q.options[l] ?? l).join("; ");
}

export function correctAnswer(q: Question): string {
  if (q.type === "match") {
    const m = parseMatch(q.answer);
    return q.items.map((it, i) => `${i + 1}) ${it.slice(0, 40)} → ${q.options[m[String(i + 1)]] ?? "?"}`).join("\n");
  }
  return q.answer.split(",").map((l) => q.options[l] ?? l).join("; ");
}

export function questionTitle(q: Question): string {
  return q.text.split("\n")[0] || "Суреттегі тапсырма";
}
