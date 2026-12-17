"use server";
import { revalidatePath } from "next/cache";
import { checkStudentPassword, setStudentPassword } from "@/lib/accounts";
import { requireSession } from "@/lib/auth";
import { checkTeacherPassword, getTeacher, setTeacherPassword } from "@/lib/teachers";
import { saveDirection } from "@/lib/db";
import { ENT_PAIRS, FIELDS, type Direction } from "@/lib/directions";

export type FormState = { ok?: string; error?: string } | null;

export async function saveDirectionAction(_: FormState, form: FormData): Promise<FormState> {
  const s = await requireSession();
  if (s.role !== "student") return { error: "Бағытты тек оқушы толтырады." };
  const pair = String(form.get("pair") ?? "");
  const field = String(form.get("field") ?? "");
  if (!ENT_PAIRS.some((p) => p.id === pair)) return { error: "Бейіндік пәндер жұбын таңдаңыз." };
  if (!FIELDS.includes(field)) return { error: "Бағыт саласын таңдаңыз." };
  const target = Number(form.get("targetScore"));
  const universities = ["uni1", "uni2", "uni3"].map((k) => String(form.get(k) ?? "").trim().slice(0, 120)).filter(Boolean);
  const country = String(form.get("country"));
  const funding = String(form.get("funding"));
  const d: Direction = {
    pair,
    field,
    specialty: String(form.get("specialty") ?? "").trim().slice(0, 120),
    universities,
    country: country === "abroad" || country === "both" ? country : "kz",
    funding: funding === "paid" || funding === "any" ? funding : "grant",
    targetScore: Number.isFinite(target) && target > 0 ? Math.min(140, Math.round(target)) : null,
    note: String(form.get("note") ?? "").trim().slice(0, 1000),
    updatedAt: new Date().toISOString(),
  };
  await saveDirection(s.sid, d);
  revalidatePath("/profile");
  revalidatePath("/dashboard");
  return { ok: "Бағыт сақталды" };
}

export async function changePasswordAction(_: FormState, form: FormData): Promise<FormState> {
  const s = await requireSession();
  const current = String(form.get("current") ?? "");
  const next = String(form.get("next") ?? "");
  const repeat = String(form.get("repeat") ?? "");
  if (next.length < 8) return { error: "Жаңа құпиясөз кемінде 8 таңба болсын." };
  if (next !== repeat) return { error: "Жаңа құпиясөздер сәйкес келмейді." };
  if (s.role === "teacher") {
    const t = await getTeacher(s.sid);
    if (!t) return { error: "Мұғалім құпиясөзі кестеде өзгертіледі." };
    if (!checkTeacherPassword(t, current)) return { error: "Қазіргі құпиясөз дұрыс емес." };
    await setTeacherPassword(t, next, false);
    revalidatePath("/profile");
    return { ok: "Құпиясөз өзгертілді" };
  }
  if (!(await checkStudentPassword(s.sid, current))) return { error: "Қазіргі құпиясөз дұрыс емес." };
  await setStudentPassword(s.sid, next);
  return { ok: "Құпиясөз өзгертілді" };
}
