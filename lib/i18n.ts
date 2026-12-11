// Interface language: kk (default) or ru. Keys are the Kazakh strings themselves;
// lib/i18n-ru.ts maps them to Russian. Missing keys fall back to Kazakh.
import { RU } from "./i18n-ru";

export type Lang = "kk" | "ru";
export const LANG_COOKIE = "dls_lang";
export const EXAM_LANG_COOKIE = "dls_exam_lang";

export type TFn = (s: string | null | undefined, vars?: Record<string, string | number>) => string;

// For composite strings (test titles etc.): translate known fragments inside the text.
const FRAGMENTS = Object.entries(RU)
  .filter(([k]) => k.length > 3 && !k.includes("{"))
  .sort((a, b) => b[0].length - a[0].length);

function translateRu(s: string): string {
  const core = s.trim();
  if (!core) return s;
  const lead = s.slice(0, s.length - s.trimStart().length);
  const tail = s.slice(s.trimEnd().length);
  const hit = RU[core];
  if (hit != null) return lead + hit + tail;
  // titles like "Пробный ҰБТ: Химия + Биология — 2-нұсқа"
  if (/нұсқа|ҰБТ|\s\+\s/.test(core)) {
    let out = core;
    for (const [k, v] of FRAGMENTS) if (out.includes(k)) out = out.split(k).join(v);
    out = out.replace(/(\d+)-нұсқа/g, "вариант $1").replace(/ҰБТ/g, "ЕНТ");
    return lead + out + tail;
  }
  return s;
}

export function makeT(lang: Lang): TFn {
  return (s, vars) => {
    if (s == null) return "";
    let out = lang === "ru" ? translateRu(s) : s;
    if (vars) for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(String(v));
    return out;
  };
}

export function parseLang(v: string | undefined | null): Lang {
  return v === "ru" ? "ru" : "kk";
}

export const LOCALE: Record<Lang, string> = { kk: "kk-KZ", ru: "ru-RU" };
