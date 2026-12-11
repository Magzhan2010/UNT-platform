"use server";
import { redirect } from "next/navigation";
import { login } from "@/lib/auth";

export async function loginAction(_: { error: string } | null, form: FormData): Promise<{ error: string } | null> {
  const user = await login(String(form.get("login") ?? ""), String(form.get("password") ?? ""));
  if (!user) return { error: "Логин немесе құпиясөз сәйкес келмеді. Мұғаліміңізден тексеріп алыңыз." };
  redirect(user.role === "teacher" ? "/teacher" : "/dashboard");
}
