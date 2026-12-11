import Link from "next/link";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center p-6 text-center">
      <div>
        <p className="eyebrow">404</p>
        <h1 className="mt-2 text-2xl font-bold text-navy">Бет табылмады</h1>
        <p className="mt-2 text-sm text-ink-soft">Сілтеме ескірген немесе бұл бетке рұқсатыңыз жоқ.</p>
        <Link href="/" className="btn-primary mt-6">Басты бетке</Link>
      </div>
    </main>
  );
}
