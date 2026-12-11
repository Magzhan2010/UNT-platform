"use client";
import { useT } from "@/components/Lang";
import { motion } from "framer-motion";
import { GripHorizontal, Minus, Plus, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

interface Box { x: number; y: number; w: number; h: number }
const KEY = "dls-tool-window";
const MIN_W = 360;
const MIN_H = 220;

function clamp(b: Box): Box {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const w = Math.min(Math.max(b.w, MIN_W), vw - 16);
  const h = Math.min(Math.max(b.h, MIN_H), vh - 16);
  return { w, h, x: Math.min(Math.max(b.x, 8), vw - w - 8), y: Math.min(Math.max(b.y, 8), vh - 56) };
}

function initial(): Box {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved) return clamp(JSON.parse(saved) as Box);
  } catch { /* ignore */ }
  const w = Math.min(960, window.innerWidth - 48);
  const h = Math.min(520, window.innerHeight - 160);
  return clamp({ x: window.innerWidth - w - 24, y: window.innerHeight - h - 90, w, h });
}

/**
 * Non-modal window that the student can drag by its header and resize from the corner,
 * so the question stays visible while the reference table is open.
 */
export function FloatingPanel({ title, header, onClose, children }: {
  title: string;
  header?: React.ReactNode;
  onClose: () => void;
  children: (width: number) => React.ReactNode;
}) {
  const tt = useT();
  const [box, setBox] = useState<Box | null>(null);
  const [min, setMin] = useState(false);
  const drag = useRef<{ mode: "move" | "resize"; sx: number; sy: number; start: Box } | null>(null);

  useEffect(() => { setBox(initial()); }, []);
  useEffect(() => {
    if (box) try { localStorage.setItem(KEY, JSON.stringify(box)); } catch { /* ignore */ }
  }, [box]);
  useEffect(() => {
    const onResize = () => setBox((b) => (b ? clamp(b) : b));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const down = useCallback((mode: "move" | "resize") => (e: React.PointerEvent) => {
    if (!box || (e.target as HTMLElement).closest("button")) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { mode, sx: e.clientX, sy: e.clientY, start: box };
  }, [box]);

  const move = useCallback((e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.sx;
    const dy = e.clientY - d.sy;
    setBox(clamp(d.mode === "move"
      ? { ...d.start, x: d.start.x + dx, y: d.start.y + dy }
      : { ...d.start, w: d.start.w + dx, h: d.start.h + dy }));
  }, []);

  const up = useCallback(() => { drag.current = null; }, []);

  if (!box) return null;
  return (
    <motion.div
      role="dialog" aria-label={title}
      initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.97 }}
      transition={{ duration: 0.18 }}
      className="fixed z-40 flex flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-[0_24px_60px_-20px_rgba(15,27,51,.45)]"
      style={{ left: box.x, top: box.y, width: box.w, height: min ? 48 : box.h }}
    >
      <div onPointerDown={down("move")} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        className="flex h-12 shrink-0 cursor-grab touch-none select-none items-center gap-2 border-b border-line bg-canvas px-3 active:cursor-grabbing">
        <GripHorizontal className="size-4 shrink-0 text-ink-faint" />
        <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto">{header ?? <span className="text-sm font-semibold text-navy">{title}</span>}</div>
        <button onClick={() => setMin((m) => !m)} className="grid size-8 place-items-center rounded-lg text-ink-soft hover:bg-white" aria-label={min ? tt("Ашу") : tt("Кішірейту")} title={min ? tt("Ашу") : tt("Кішірейту")}>
          {min ? <Plus className="size-4" /> : <Minus className="size-4" />}
        </button>
        <button onClick={onClose} className="grid size-8 place-items-center rounded-lg text-ink-soft hover:bg-white" aria-label={tt("Жабу")} title={tt("Жабу")}><X className="size-4" /></button>
      </div>
      {!min && (
        <>
          <div className="min-h-0 flex-1 overflow-auto p-3">{children(box.w - 24)}</div>
          <div onPointerDown={down("resize")} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
            className="absolute bottom-0 right-0 size-5 cursor-nwse-resize touch-none"
            aria-hidden title={tt("Өлшемін өзгерту")}>
            <svg viewBox="0 0 20 20" className="size-5 text-ink-faint"><path d="M19 9L9 19M19 14l-5 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
          </div>
        </>
      )}
    </motion.div>
  );
}
