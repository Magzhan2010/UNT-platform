import Image from "next/image";

export function Logo({ compact = false, light = false }: { compact?: boolean; light?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className={`grid size-9 place-items-center rounded-xl ${light ? "bg-white" : "bg-brand-50"}`}>
        <Image src="/logo.png" alt="" width={24} height={24} priority />
      </span>
      {!compact && (
        <span className="leading-tight">
          <span className={`block text-[15px] font-bold tracking-tight ${light ? "text-white" : "text-navy"}`}>Divergents</span>
          <span className={`block text-[11px] font-medium ${light ? "text-brand-100" : "text-ink-faint"}`}>Leadership School · ҰБТ</span>
        </span>
      )}
    </div>
  );
}
