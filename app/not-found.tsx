import Link from "next/link";
import { getT } from "@/lib/i18n-server";

export default async function NotFound() {
  const tt = await getT();
  return (
    <main className="grid min-h-dvh place-items-center p-6 text-center">
      <div>
        <p className="eyebrow">404</p>
        <h1 className="mt-2 text-2xl font-bold text-navy">{tt("Бет табылмады")}</h1>
        <p className="mt-2 text-sm text-ink-soft">{tt("Сілтеме ескірген немесе бұл бетке рұқсатыңыз жоқ.")}</p>
        <Link href="/" className="btn-primary mt-6">{tt("Басты бетке")}</Link>
      </div>
    </main>
  );
}
