import { getT } from "@/lib/i18n-server";
export default async function Loading() {
  const tt = await getT();
  const bar = "rounded-xl bg-[linear-gradient(90deg,#EEF2FA_0%,#F7F9FD_50%,#EEF2FA_100%)] bg-[length:200%_100%] animate-shimmer";
  return (
    <div aria-busy="true" aria-label={tt("Жүктелуде")}>
      <div className={`h-4 w-28 ${bar}`} />
      <div className={`mt-3 h-8 w-72 ${bar}`} />
      <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => <div key={i} className={`h-28 ${bar}`} />)}
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className={`h-72 ${bar}`} />
        <div className={`h-72 ${bar}`} />
      </div>
    </div>
  );
}
