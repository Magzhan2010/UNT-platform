import type { Metadata } from "next";
import { Download, KeyRound } from "lucide-react";
import { PageHeader } from "@/components/ui";
import { changedSet, initialPassword } from "@/lib/accounts";
import { requireSession } from "@/lib/auth";
import { getStudents } from "@/lib/db";
import { dssEnabled } from "@/lib/dss";
import { getT } from "@/lib/i18n-server";

export const metadata: Metadata = { title: "Аккаунттар" };
export const dynamic = "force-dynamic";

export default async function AccountsPage() {
  const tt = await getT();
  await requireSession("teacher");
  const pupils = (await getStudents()).filter((s) => s.source === "dss").sort((a, b) => a.fullName.localeCompare(b.fullName));
  const changed = await changedSet(pupils.map((p) => p.id));
  return (
    <>
      <PageHeader eyebrow={tt("Мұғалім")} title={tt("Оқушы аккаунттары")}
        desc={tt("11-сынып оқушылары DLS жүйесінен автоматты түрде тіркеледі. Логин — мектеп email-ы. Бастапқы құпиясөзді оқушыға жеке беріңіз; оқушы оны профильде өзгерте алады.")}
        action={<a href="/api/teacher/accounts.csv" className="btn-primary"><Download className="size-4" />{tt(" CSV жүктеу")}</a>} />
      {!dssEnabled() && <p className="card mb-6 p-5 text-sm text-red-700">{tt("DLS_API_KEY орнатылмаған — оқушылар тізімі бос.")}</p>}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-ink-faint">
              <tr><th className="px-6 py-3 font-medium">{tt("Оқушы")}</th><th className="px-3 py-3 font-medium">{tt("Логин (email)")}</th><th className="px-3 py-3 font-medium">{tt("Бастапқы құпиясөз")}</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {pupils.map((p) => (
                <tr key={p.id}>
                  <td className="px-6 py-3 font-medium">{p.fullName}</td>
                  <td className="px-3 py-3 font-mono text-[13px]">{p.email || p.id}</td>
                  <td className="px-3 py-3">
                    {changed.has(p.id)
                      ? <span className="chip bg-emerald-50 text-emerald-700"><KeyRound className="size-3" />{tt(" оқушы өзгерткен")}</span>
                      : <code className="rounded-lg bg-canvas px-2 py-1 font-mono text-[13px]">{initialPassword(p.id)}</code>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
