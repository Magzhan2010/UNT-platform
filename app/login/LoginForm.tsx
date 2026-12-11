"use client";
import { useT } from "@/components/Lang";
import { useActionState } from "react";
import { ArrowRight, Loader2 } from "lucide-react";
import { loginAction } from "./actions";

export function LoginForm() {
  const tt = useT();
  const [state, action, pending] = useActionState(loginAction, null);
  return (
    <form action={action} className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor="login" className="label">{tt("Email немесе логин")}</label>
        <input id="login" name="login" required autoComplete="username" className="input" placeholder={tt("аты.жөні@dls.edu.kz")} type="text" inputMode="email" />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="password" className="label">{tt("Құпиясөз")}</label>
        <input id="password" name="password" type="password" required autoComplete="current-password" className="input" />
      </div>
      {state?.error && (
        <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{state.error}</p>
      )}
      <button className="btn-primary h-11 w-full" disabled={pending}>
        {pending ? <Loader2 className="size-4 animate-spin" /> : <>{tt("Кіру ")}<ArrowRight className="size-4" /></>}
      </button>
    </form>
  );
}
