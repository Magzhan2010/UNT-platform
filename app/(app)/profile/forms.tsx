"use client";
import { useT } from "@/components/Lang";
import { useActionState } from "react";
import { Check, Loader2 } from "lucide-react";
import { ENT_PAIRS, FIELDS, type Direction } from "@/lib/directions";
import { changePasswordAction, saveDirectionAction } from "./actions";

function Status({ state }: { state: { ok?: string; error?: string } | null }) {
  if (!state) return null;
  return state.ok
    ? <p role="status" className="flex items-center gap-1.5 text-sm font-medium text-emerald-700"><Check className="size-4" />{state.ok}</p>
    : <p role="alert" className="text-sm text-red-700">{state.error}</p>;
}

export function DirectionForm({ value }: { value: Direction | null }) {
  const tt = useT();
  const [state, action, pending] = useActionState(saveDirectionAction, null);
  return (
    <form action={action} className="grid gap-5 sm:grid-cols-2">
      <div className="space-y-1.5 sm:col-span-2">
        <label htmlFor="pair" className="label">{tt("ҰБТ бейіндік пәндері")}</label>
        <select id="pair" name="pair" required defaultValue={value?.pair ?? ""} className="input">
          <option value="" disabled>{tt("Таңдаңыз")}</option>
          {ENT_PAIRS.map((p) => <option key={p.id} value={p.id}>{tt(p.label)}</option>)}
        </select>
      </div>
      <div className="space-y-1.5">
        <label htmlFor="field" className="label">{tt("Бағыт саласы")}</label>
        <select id="field" name="field" required defaultValue={value?.field ?? ""} className="input">
          <option value="" disabled>{tt("Таңдаңыз")}</option>
          {FIELDS.map((f) => <option key={f} value={f}>{tt(f)}</option>)}
        </select>
      </div>
      <div className="space-y-1.5">
        <label htmlFor="specialty" className="label">{tt("Мамандық")}</label>
        <input id="specialty" name="specialty" defaultValue={value?.specialty ?? ""} className="input" placeholder={tt("мысалы, Computer Science")} />
      </div>
      {[0, 1, 2].map((i) => (
        <div key={i} className="space-y-1.5">
          <label htmlFor={`uni${i + 1}`} className="label">{i + 1}{tt("-таңдау университет")}</label>
          <input id={`uni${i + 1}`} name={`uni${i + 1}`} defaultValue={value?.universities[i] ?? ""} className="input" placeholder={i === 0 ? tt("мысалы, Nazarbayev University") : tt("міндетті емес")} />
        </div>
      ))}
      <div className="space-y-1.5">
        <label htmlFor="targetScore" className="label">{tt("ҰБТ мақсат балы")}</label>
        <input id="targetScore" name="targetScore" type="number" min={50} max={140} defaultValue={value?.targetScore ?? ""} className="input" placeholder={tt("мысалы, 115")} />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="country" className="label">{tt("Қай жерде оқисыз")}</label>
        <select id="country" name="country" defaultValue={value?.country ?? "kz"} className="input">
          <option value="kz">{tt("Қазақстан")}</option><option value="abroad">{tt("Шетел")}</option><option value="both">{tt("Екеуі де")}</option>
        </select>
      </div>
      <div className="space-y-1.5">
        <label htmlFor="funding" className="label">{tt("Қаржыландыру")}</label>
        <select id="funding" name="funding" defaultValue={value?.funding ?? "grant"} className="input">
          <option value="grant">{tt("Грант")}</option><option value="paid">{tt("Ақылы")}</option><option value="any">{tt("Маңызды емес")}</option>
        </select>
      </div>
      <div className="space-y-1.5 sm:col-span-2">
        <label htmlFor="note" className="label">{tt("Неге осы бағыт? (міндетті емес)")}</label>
        <textarea id="note" name="note" rows={3} defaultValue={value?.note ?? ""} className="input h-auto py-2.5" />
      </div>
      <div className="flex items-center gap-4 sm:col-span-2">
        <button className="btn-primary" disabled={pending}>{pending ? <Loader2 className="size-4 animate-spin" /> : tt("Бағытты сақтау")}</button>
        <Status state={state} />
      </div>
    </form>
  );
}

export function PasswordForm() {
  const tt = useT();
  const [state, action, pending] = useActionState(changePasswordAction, null);
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-3">
      <div className="space-y-1.5">
        <label htmlFor="current" className="label">{tt("Қазіргі құпиясөз")}</label>
        <input id="current" name="current" type="password" required autoComplete="current-password" className="input" />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="next" className="label">{tt("Жаңа құпиясөз")}</label>
        <input id="next" name="next" type="password" required minLength={8} autoComplete="new-password" className="input" />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="repeat" className="label">{tt("Қайталаңыз")}</label>
        <input id="repeat" name="repeat" type="password" required minLength={8} autoComplete="new-password" className="input" />
      </div>
      <div className="flex items-center gap-4 sm:col-span-3">
        <button className="btn-outline" disabled={pending}>{pending ? <Loader2 className="size-4 animate-spin" /> : tt("Құпиясөзді өзгерту")}</button>
        <Status state={state} />
      </div>
    </form>
  );
}
