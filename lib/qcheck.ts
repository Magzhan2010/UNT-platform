// Pure question checks — shared by the server (saving) and the editor in the browser (live hints).
import { parseMatch } from "./scoring";
import type { QType, Question } from "./types";

export interface CQ { type: QType; text: string; image: string; options: Record<string, string>; items: string[]; answer: string }

/* ---------------- validation ---------------- */

const LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"];

/** Structural problems that would make a question unscorable. Empty array = fine. */
export function problemsOf(q: Pick<Question, "type" | "options" | "answer" | "items" | "text" | "image">): string[] {
  const p: string[] = [];
  const opts = Object.entries(q.options).filter(([, v]) => v.trim() !== "");
  const keys = opts.map(([k]) => k);
  if (!q.text.trim() && !q.image) p.push("Сұрақ мәтіні де, суреті де жоқ");
  if (!q.answer.trim()) { p.push("Дұрыс жауап көрсетілмеген"); return p; }
  if (q.type === "single") {
    if (opts.length < 2) p.push("Жауап нұсқалары 2-ден аз");
    if (!keys.includes(q.answer)) p.push(`Жауап «${q.answer}» нұсқалар ішінде жоқ`);
  } else if (q.type === "multi") {
    const ans = q.answer.split(",").filter(Boolean);
    if (opts.length < 3) p.push("Көп жауапты сұраққа кемінде 3 нұсқа керек");
    const bad = ans.filter((a) => !keys.includes(a));
    if (bad.length) p.push(`Жауап ${bad.join(", ")} нұсқалар ішінде жоқ`);
    if (new Set(ans).size !== ans.length) p.push("Жауапта әріп қайталанады");
  } else {
    const m = parseMatch(q.answer);
    if (!q.items.length) p.push("Сәйкестендіру элементтері жоқ");
    q.items.forEach((_, i) => {
      const v = m[String(i + 1)];
      if (!v) p.push(`${i + 1}-элементке жауап жоқ`);
      else if (!keys.includes(v)) p.push(`${i + 1}-элемент жауабы «${v}» нұсқалар ішінде жоқ`);
    });
  }
  const texts = opts.map(([, v]) => v.trim().toLowerCase()).filter((t) => t.length > 2);
  if (new Set(texts).size !== texts.length) p.push("Бірдей нұсқалар бар");
  return p;
}

/** Normalise teacher input into a clean question. */
export function cleanQ(input: CQ): CQ {
  const type: QType = input.type === "multi" || input.type === "match" ? input.type : "single";
  const options: Record<string, string> = {};
  for (const l of LETTERS) {
    const v = (input.options?.[l] ?? "").toString().trim().slice(0, 2000);
    if (v) options[l] = v;
  }
  const items = type === "match" ? (input.items ?? []).map((s) => String(s).trim().slice(0, 1000)).filter(Boolean).slice(0, 6) : [];
  let answer = String(input.answer ?? "").toUpperCase().replace(/\s+/g, "");
  if (type === "multi") answer = Array.from(new Set(answer.split(",").filter(Boolean))).sort().join(",");
  if (type === "match") answer = Object.entries(parseMatch(answer)).sort(([a], [b]) => Number(a) - Number(b)).map(([k, v]) => `${k}-${v}`).join(",");
  const image = String(input.image ?? "").trim();
  return {
    type,
    text: String(input.text ?? "").replace(/\r/g, "").trim().slice(0, 8000),
    image: /^(\/api\/media\/[\w.-]+|\/q\/[\w/.-]+|https:\/\/[^\s"'<>]+)$/.test(image) ? image : "",
    options, items, answer,
  };
}

