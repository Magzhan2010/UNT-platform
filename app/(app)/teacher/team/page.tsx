import type { Metadata } from "next";
import { headers } from "next/headers";
import { PageHeader } from "@/components/ui";
import { TeamManager } from "@/components/teacher/TeamManager";
import { requireAdmin } from "@/lib/auth";
import { listTeachers } from "@/lib/teachers";
import { getT } from "@/lib/i18n-server";

export const metadata: Metadata = { title: "Мұғалімдер" };
export const dynamic = "force-dynamic";

export default async function TeamPage() {
  const tt = await getT();
  await requireAdmin();
  const h = await headers();
  const site = `https://${h.get("x-forwarded-host") ?? h.get("host") ?? "unt-platform.vercel.app"}`;
  const teachers = (await listTeachers()).map((t) => ({
    id: t.id, fullName: t.fullName, email: t.email, subjects: t.subjects, admin: t.admin, active: t.active,
    initialPw: t.initialPw, lastLoginAt: t.lastLoginAt, createdAt: t.createdAt,
  }));
  return (
    <>
      <PageHeader eyebrow={tt("Әкімші")} title={tt("Мұғалім аккаунттары")}
        desc={tt("Мұғалімдер email және осында жасалған құпиясөз арқылы кіреді. Құпиясөз тек бір рет көрсетіледі; ұмытса — «Құпиясөз» батырмасымен жаңасын беріңіз.")} />
      <TeamManager teachers={teachers} site={site} />
    </>
  );
}
