// Teacher accounts created by the admin (CSV / pasted Google Sheets rows). Stored in kv as `teacher:<id>`.
// Only a salted hash of the password is kept; the plain password is shown once, right after creation or reset.
import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { kv, kvGetJson, kvMgetJson, kvSetJson } from "./kv";
import { SUBJECTS } from "./subjects";

export interface TeacherAccount {
  id: string;
  fullName: string;
  email: string;
  subjects: string[];
  admin: boolean;
  active: boolean;
  pwHash: string;
  pwSetAt: string;
  /** true until the teacher sets a password of their own */
  initialPw: boolean;
  createdAt: string;
  createdBy: string;
  lastLoginAt?: string;
}

export interface NewCredential { id: string; fullName: string; email: string; subjects: string[]; password: string }

const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
export function genPassword(n = 10): string {
  let s = "";
  for (const b of randomBytes(n)) s += ALPHABET[b % ALPHABET.length];
  return s;
}
const hash = (id: string, pw: string) => createHash("sha256").update(`teacher:${id}:${pw}`).digest("hex");
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
export const teacherIdFor = (email: string) => "t-" + createHash("sha1").update(email.trim().toLowerCase()).digest("hex").slice(0, 10);

/**
 * data/seed/Teachers.json — accounts prepared from the school's Teachers sheet (only password hashes).
 * Each one is written to kv the first time it is missing; after that kv is the source of truth,
 * so password changes, deactivation and admin rights made on the site are never overwritten.
 */
let seeded = false;
async function ensureSeedTeachers(existing: Set<string>): Promise<boolean> {
  if (seeded) return false;
  seeded = true;
  let list: TeacherAccount[] = [];
  try {
    list = JSON.parse(await fs.readFile(path.join(process.cwd(), "data", "seed", "Teachers.json"), "utf8")) as TeacherAccount[];
  } catch { return false; }
  const missing = list.filter((t) => !existing.has(`teacher:${t.id}`));
  for (const t of missing) await kvSetJson(`teacher:${t.id}`, t);
  return missing.length > 0;
}

let memo: { at: number; list: TeacherAccount[] } | null = null;
export async function listTeachers(): Promise<TeacherAccount[]> {
  if (memo && Date.now() - memo.at < 5000) return memo.list;
  let keys = await kv().keys("teacher");
  if (await ensureSeedTeachers(new Set(keys))) keys = await kv().keys("teacher");
  const list = (await kvMgetJson<TeacherAccount>(keys)).filter((t): t is TeacherAccount => t != null);
  list.sort((a, b) => a.fullName.localeCompare(b.fullName, "kk"));
  memo = { at: Date.now(), list };
  return list;
}

export async function getTeacher(id: string): Promise<TeacherAccount | null> {
  if (!seeded) await listTeachers();
  return kvGetJson<TeacherAccount>(`teacher:${id}`);
}

export async function saveTeacher(t: TeacherAccount): Promise<void> {
  await kvSetJson(`teacher:${t.id}`, t);
  memo = null;
}

export function checkTeacherPassword(t: TeacherAccount, given: string): boolean {
  return t.active && same(t.pwHash, hash(t.id, given.trim()));
}

export async function setTeacherPassword(t: TeacherAccount, pw: string, initial: boolean): Promise<void> {
  await saveTeacher({ ...t, pwHash: hash(t.id, pw), pwSetAt: new Date().toISOString(), initialPw: initial });
}

/* ---------- import ---------- */

const norm = (s: string) => s.toLowerCase().replace(/ё/g, "е").replace(/[^a-zа-яәғқңөұүһі0-9]+/gi, " ").trim();
const SUBJECT_ALIASES: Record<string, string> = {};
const RU: Record<string, string[]> = {
  kaz_history: ["история казахстана", "история рк", "қазақстан тарихы", "тарих"],
  math_literacy: ["математическая грамотность", "мат грамотность", "математикалық сауаттылық"],
  reading_literacy: ["грамотность чтения", "читательская грамотность", "оқу сауаттылығы"],
  math: ["математика", "алгебра", "геометрия"],
  physics: ["физика"],
  chemistry: ["химия"],
  biology: ["биология"],
  geography: ["география"],
  world_history: ["всемирная история", "дүниежүзі тарихы", "всемирка"],
  law: ["основы права", "право", "құқық негіздері", "құқық"],
  informatics: ["информатика"],
  english: ["английский язык", "английский", "ағылшын тілі", "ағылшын", "english"],
};
for (const [id, meta] of Object.entries(SUBJECTS)) {
  SUBJECT_ALIASES[norm(id)] = id;
  SUBJECT_ALIASES[norm(meta.name)] = id;
  SUBJECT_ALIASES[norm(meta.short)] = id;
  for (const a of RU[id] ?? []) SUBJECT_ALIASES[norm(a)] = id;
}
export function parseSubjects(cell: string): { ids: string[]; unknown: string[] } {
  const ids: string[] = [];
  const unknown: string[] = [];
  for (const part of cell.split(/[;,/|+]/).map((p) => p.trim()).filter(Boolean)) {
    const id = SUBJECT_ALIASES[norm(part)];
    if (id) { if (!ids.includes(id)) ids.push(id); } else unknown.push(part);
  }
  return { ids, unknown };
}

/** CSV (`,` or `;`) or tab-separated text pasted from Google Sheets / Excel. */
export function parseTable(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").trim();
  if (!src) return [];
  const first = src.split("\n")[0];
  const delim = first.includes("\t") ? "\t" : (first.split(";").length > first.split(",").length ? ";" : ",");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell === "") quoted = true;
    else if (c === delim) { row.push(cell.trim()); cell = ""; }
    else if (c === "\n") { row.push(cell.trim()); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  row.push(cell.trim());
  rows.push(row);
  return rows.filter((r) => r.some((c) => c !== ""));
}

export interface ImportRow { line: number; fullName: string; email: string; subjects: string[]; admin: boolean }
export function parseTeacherRows(text: string): { rows: ImportRow[]; errors: string[] } {
  const table = parseTable(text);
  const errors: string[] = [];
  if (!table.length) return { rows: [], errors: ["Кесте бос."] };
  const head = table[0].map(norm);
  const find = (...names: string[]) => head.findIndex((h) => names.some((n) => h === n || h.includes(n)));
  let iName = find("full name", "name", "фио", "аты жөні", "аты", "имя", "мұғалім", "учитель");
  let iEmail = find("email", "e mail", "почта", "пошта", "логин");
  let iSubj = find("subject", "пән", "предмет");
  let iAdmin = find("admin", "админ");
  const hasHeader = iEmail >= 0 || iName >= 0;
  if (!hasHeader) { iName = 0; iEmail = 1; iSubj = 2; iAdmin = -1; }
  if (iEmail < 0) return { rows: [], errors: ["«email» бағаны табылмады."] };
  const rows: ImportRow[] = [];
  const seen = new Set<string>();
  table.slice(hasHeader ? 1 : 0).forEach((r, k) => {
    const line = k + (hasHeader ? 2 : 1);
    const email = (r[iEmail] ?? "").trim().toLowerCase();
    const fullName = (iName >= 0 ? r[iName] ?? "" : "").trim();
    if (!email && !fullName) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { errors.push(`${line}-жол: email қате — «${email || "бос"}»`); return; }
    if (!fullName) { errors.push(`${line}-жол: аты-жөні жоқ`); return; }
    if (seen.has(email)) { errors.push(`${line}-жол: ${email} қайталанды`); return; }
    seen.add(email);
    const { ids, unknown } = parseSubjects(iSubj >= 0 ? r[iSubj] ?? "" : "");
    if (unknown.length) errors.push(`${line}-жол: белгісіз пән — ${unknown.join(", ")} (өткізілді)`);
    rows.push({ line, fullName: fullName.slice(0, 120), email, subjects: ids, admin: iAdmin >= 0 && /^(1|true|yes|да|иә|admin)$/i.test((r[iAdmin] ?? "").trim()) });
  });
  return { rows, errors };
}

export async function importTeachers(rows: ImportRow[], by: string, takenEmails: Set<string>): Promise<{ created: NewCredential[]; skipped: string[] }> {
  const created: NewCredential[] = [];
  const skipped: string[] = [];
  const existing = new Map((await listTeachers()).map((t) => [t.email, t]));
  for (const r of rows) {
    if (existing.has(r.email)) { skipped.push(`${r.email} — аккаунт бар (құпиясөзді «Қайта беру» арқылы жаңартыңыз)`); continue; }
    if (takenEmails.has(r.email)) { skipped.push(`${r.email} — бұл email оқушыда немесе басқа аккаунтта қолданылады`); continue; }
    const id = teacherIdFor(r.email);
    const password = genPassword();
    const now = new Date().toISOString();
    await saveTeacher({
      id, fullName: r.fullName, email: r.email, subjects: r.subjects, admin: r.admin, active: true,
      pwHash: hash(id, password), pwSetAt: now, initialPw: true, createdAt: now, createdBy: by,
    });
    created.push({ id, fullName: r.fullName, email: r.email, subjects: r.subjects, password });
  }
  return { created, skipped };
}
