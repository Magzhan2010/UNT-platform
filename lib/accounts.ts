// Student credentials: initial password is derived from the student id (HMAC with ACCOUNT_SECRET),
// so it never has to be stored anywhere. After the student changes it, only a salted hash is kept.
import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { kvGetJson, kvSetJson } from "./kv";

const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

function secret(): string {
  const s = process.env.ACCOUNT_SECRET || process.env.SESSION_SECRET;
  if (!s) {
    if (process.env.NODE_ENV === "production") throw new Error("ACCOUNT_SECRET is not set");
    return "dev-account-secret";
  }
  return s;
}

export function initialPassword(studentId: string): string {
  const mac = createHmac("sha256", secret()).update(`initial:${studentId}`).digest();
  let out = "";
  for (let i = 0; i < 8; i++) out += ALPHABET[mac[i] % ALPHABET.length];
  return out;
}

const hash = (sid: string, pw: string) => createHash("sha256").update(`${sid}:${pw}`).digest("hex");
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

interface PwRecord { hash: string; changedAt: string }

export async function passwordChanged(sid: string): Promise<boolean> {
  return Boolean(await kvGetJson<PwRecord>(`pw:${sid}`));
}

export async function checkStudentPassword(sid: string, given: string): Promise<boolean> {
  const rec = await kvGetJson<PwRecord>(`pw:${sid}`);
  if (rec) return same(rec.hash, hash(sid, given));
  return same(initialPassword(sid), given.trim());
}

export async function setStudentPassword(sid: string, pw: string): Promise<void> {
  await kvSetJson(`pw:${sid}`, { hash: hash(sid, pw), changedAt: new Date().toISOString() } satisfies PwRecord);
}

export async function changedSet(ids: string[]): Promise<Set<string>> {
  const flags = await Promise.all(ids.map(async (id) => [id, await passwordChanged(id)] as const));
  return new Set(flags.filter(([, c]) => c).map(([id]) => id));
}
