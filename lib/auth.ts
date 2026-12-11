import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { checkStudentPassword } from "./accounts";
import { getStudents } from "./db";
import { readSessionToken, SESSION_COOKIE, sha256Hex, signPayload } from "./session-token";
import type { Session, Student } from "./types";

const SESSION_HOURS = 12;

export async function getSession(): Promise<Session | null> {
  const store = await cookies();
  return readSessionToken(store.get(SESSION_COOKIE)?.value);
}

export async function requireSession(role?: "teacher"): Promise<Session> {
  const s = await getSession();
  if (!s) redirect("/login");
  if (role && s.role !== role) redirect("/dashboard");
  return s;
}

async function passwordMatches(stored: string, given: string): Promise<boolean> {
  if (!stored) return false;
  if (stored.startsWith("sha256:")) return stored.slice(7).toLowerCase() === (await sha256Hex(given));
  return stored === given;
}

export async function login(loginName: string, password: string): Promise<Student | null> {
  const students = await getStudents();
  const name = loginName.trim().toLowerCase();
  const user = students.find((s) => s.login === name || s.email.toLowerCase() === name || s.id === name);
  if (!user) return null;
  const ok = user.source === "dss" ? await checkStudentPassword(user.id, password) : await passwordMatches(user.password, password);
  if (!ok) return null;
  const session: Session = {
    sid: user.id, name: user.fullName, role: user.role, cls: user.className,
    exp: Date.now() + SESSION_HOURS * 3600_000,
  };
  const store = await cookies();
  store.set(SESSION_COOKIE, await signPayload(session), {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production",
    path: "/", maxAge: SESSION_HOURS * 3600,
  });
  return user;
}

export async function logout(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
}
