"use client";
import { useState } from "react";
import { useT } from "@/components/Lang";
import { ELEMENTS, type Block, type Element } from "@/lib/elements";

const BLOCK_STYLE: Record<Block, string> = {
  s: "bg-rose-50 border-rose-200 text-rose-900",
  p: "bg-amber-50 border-amber-200 text-amber-900",
  d: "bg-brand-50 border-brand-200 text-navy",
  f: "bg-emerald-50 border-emerald-200 text-emerald-900",
};
const BLOCK_NAME: Record<Block, string> = { s: "s-элементтер", p: "p-элементтер", d: "d-элементтер", f: "f-элементтер" };

export function PeriodicTable() {
  const tt = useT();
  const [sel, setSel] = useState<Element | null>(ELEMENTS[0]);
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-3 text-xs">
        {(Object.keys(BLOCK_STYLE) as Block[]).map((b) => (
          <span key={b} className="flex items-center gap-1.5"><span className={`size-3 rounded border ${BLOCK_STYLE[b]}`} />{tt(BLOCK_NAME[b])}</span>
        ))}
        {sel && (
          <span className="ml-auto rounded-lg bg-navy px-3 py-1.5 text-white">
            <b>{sel.symbol}</b> — {tt(sel.name)} · Z = {sel.z} · Ar = {sel.mass} · {tt("{n}-период", { n: sel.period })}{sel.group ? ` · ${tt("{n}-топ", { n: sel.group })}` : ""}
          </span>
        )}
      </div>
      <div className="overflow-x-auto pb-2">
        <div className="grid min-w-[920px] gap-[3px]" style={{ gridTemplateColumns: "repeat(18, minmax(0, 1fr))", gridTemplateRows: "repeat(11, auto)" }}>
          {Array.from({ length: 18 }, (_, i) => (
            <div key={`g${i}`} className="pb-0.5 text-center text-[10px] font-semibold text-ink-faint" style={{ gridColumn: i + 1, gridRow: 1 }}>{i + 1}</div>
          )) }
          {ELEMENTS.map((e) => (
            <button key={e.z} type="button" onMouseEnter={() => setSel(e)} onFocus={() => setSel(e)} onClick={() => setSel(e)}
              style={{ gridColumn: e.col, gridRow: e.row + 1 }}
              className={`relative rounded-md border px-1 pb-1 pt-0.5 text-left transition-transform duration-100 hover:z-10 hover:scale-110 hover:shadow-lift ${BLOCK_STYLE[e.block]} ${e.row >= 9 ? "mt-2" : ""} ${sel?.z === e.z ? "ring-2 ring-brand" : ""}`}>
              <span className="block text-[9px] leading-none opacity-70">{e.z}</span>
              <span className="block text-center text-[15px] font-bold leading-tight">{e.symbol}</span>
              <span className="block truncate text-center text-[8.5px] leading-tight opacity-80">{e.mass}</span>
            </button>
          ))}
          <div className="grid place-items-center rounded-md border border-dashed border-emerald-300 text-[9px] text-emerald-800" style={{ gridColumn: 3, gridRow: 7 }}>57–71</div>
          <div className="grid place-items-center rounded-md border border-dashed border-emerald-300 text-[9px] text-emerald-800" style={{ gridColumn: 3, gridRow: 8 }}>89–103</div>
        </div>
      </div>
    </div>
  );
}
