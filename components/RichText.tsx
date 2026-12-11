// Renders question/context text: paragraphs, markdown tables, code (informatics).
export function RichText({ text, code = false, className = "" }: { text: string; code?: boolean; className?: string }) {
  const lines = text.replace(/\r/g, "").split("\n");
  const blocks: { kind: "p" | "table" | "code"; lines: string[] }[] = [];
  lines.forEach((ln, idx) => {
    const isTable = /^\s*\|.*\|\s*$/.test(ln);
    const isCode = code && idx > 0 && ln.trim() !== "" && !isTable;
    const kind = isTable ? "table" : isCode ? "code" : "p";
    const last = blocks[blocks.length - 1];
    if (last && last.kind === kind && kind !== "p") last.lines.push(ln);
    else blocks.push({ kind, lines: [ln] });
  });
  return (
    <div className={`rich ${className}`}>
      {blocks.map((b, i) => {
        if (b.kind === "table") {
          const rows = b.lines.filter((l) => !/^\s*\|[\s:|-]+\|\s*$/.test(l)).map((l) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim()));
          const [head, ...body] = rows;
          return (
            <table key={i}>
              <thead><tr>{head.map((c, j) => <th key={j}>{c}</th>)}</tr></thead>
              <tbody>{body.map((r, j) => <tr key={j}>{r.map((c, k) => <td key={k}>{c}</td>)}</tr>)}</tbody>
            </table>
          );
        }
        if (b.kind === "code") {
          return <pre key={i} className="my-3 overflow-x-auto rounded-xl bg-navy-900 px-4 py-3 font-mono text-[13px] leading-relaxed text-brand-50">{b.lines.join("\n")}</pre>;
        }
        const t = b.lines.join("\n");
        if (!t.trim()) return null;
        const img = t.trim().match(/^!\[[^\]]*\]\(([^)\s]+)\)$/);
        if (img) return <img key={i} src={img[1]} alt="" draggable={false} className="w-full rounded-xl border border-line bg-white" />;
        return <p key={i} className="whitespace-pre-line">{t.replace(/\[сурет\]/g, "")}</p>;
      })}
    </div>
  );
}
