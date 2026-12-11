"use client";
import { useT } from "@/components/Lang";
import { ANIONS, SOLUBILITY } from "@/lib/solubility";

const TONE: Record<string, string> = { "Р": "text-brand-700", "М": "text-amber-700 bg-amber-50/60", "Н": "text-red-700 bg-red-50/60", "—": "text-ink-faint" };

export function SolubilityTable() {
  const tt = useT();
  return (
    <div>
      <p className="mb-3 text-xs text-ink-soft"><b>{tt("Р")}</b>{tt(" — ериді · ")}<b>{tt("М")}</b>{tt(" — аз ериді · ")}<b>{tt("Н")}</b>{tt(" — ерімейді · ")}<b>—</b>{tt(" — сулы ортада болмайды немесе ыдырайды")}</p>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-center text-xs">
          <thead>
            <tr>
              <th className="sticky left-0 border border-line bg-navy px-2 py-1.5 text-white">{tt("Ион")}</th>
              {ANIONS.map((a) => <th key={a} className="border border-line bg-brand-50 px-2 py-1.5 font-semibold text-navy">{a}</th>)}
            </tr>
          </thead>
          <tbody>
            {SOLUBILITY.map(([cation, row]) => (
              <tr key={cation} className="hover:bg-brand-50/40">
                <th className="sticky left-0 border border-line bg-brand-50 px-2 py-1 font-semibold text-navy">{cation}</th>
                {row.split(" ").map((v, i) => <td key={i} className={`border border-line px-2 py-1 font-semibold ${TONE[v] ?? ""}`}>{v}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
