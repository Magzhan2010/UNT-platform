import { Sidebar } from "@/components/Sidebar";
import { requireSession } from "@/lib/auth";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const s = await requireSession();
  return (
    <div className="min-h-dvh">
      <Sidebar name={s.name} cls={s.cls} role={s.role} admin={Boolean(s.admin)} />
      <main className="lg:pl-64">
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-10 lg:py-10">{children}</div>
        <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-5 text-xs text-ink-faint sm:px-6 lg:px-10">
          <span>© {new Date().getFullYear()} Divergents Leadership School</span>
          <span>Developed by <span className="font-semibold text-navy">Zhenis Magzhan</span></span>
        </footer>
      </main>
    </div>
  );
}
