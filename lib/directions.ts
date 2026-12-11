// ENT profile-subject pairs and study directions students choose in their profile.
export const ENT_PAIRS: { id: string; subjects: [string, string]; label: string }[] = [
  { id: "math-physics", subjects: ["math", "physics"], label: "Математика + Физика" },
  { id: "math-informatics", subjects: ["math", "informatics"], label: "Математика + Информатика" },
  { id: "math-geography", subjects: ["math", "geography"], label: "Математика + География" },
  { id: "chemistry-biology", subjects: ["chemistry", "biology"], label: "Химия + Биология" },
  { id: "biology-geography", subjects: ["biology", "geography"], label: "Биология + География" },
  { id: "english-world_history", subjects: ["english", "world_history"], label: "Ағылшын тілі + Дүниежүзі тарихы" },
  { id: "geography-english", subjects: ["geography", "english"], label: "География + Ағылшын тілі" },
  { id: "world_history-law", subjects: ["world_history", "law"], label: "Дүниежүзі тарихы + Құқық негіздері" },
  { id: "world_history-geography", subjects: ["world_history", "geography"], label: "Дүниежүзі тарихы + География" },
];

export const FIELDS = [
  "IT және бағдарламалау", "Инженерия және техника", "Медицина және денсаулық", "Экономика, бизнес, қаржы",
  "Құқық", "Педагогика", "Халықаралық қатынастар", "Журналистика және медиа", "Өнер және дизайн",
  "Жаратылыстану ғылымдары", "Архитектура және құрылыс", "Ауыл шаруашылығы және экология", "Басқа",
];

export interface Direction {
  pair: string; // ENT_PAIRS id
  field: string;
  specialty: string;
  universities: string[];
  country: "kz" | "abroad" | "both";
  funding: "grant" | "paid" | "any";
  targetScore: number | null;
  note: string;
  updatedAt: string;
}

export function pairOf(id: string | undefined) {
  return ENT_PAIRS.find((p) => p.id === id);
}

export function testMatchesPair(sections: { subject: string }[], pairId: string | undefined): boolean {
  const p = pairOf(pairId);
  if (!p) return false;
  const subs = new Set(sections.map((s) => s.subject));
  return p.subjects.every((s) => subs.has(s));
}

export const COUNTRY_LABEL = { kz: "Қазақстан", abroad: "Шетел", both: "Қазақстан немесе шетел" } as const;
export const FUNDING_LABEL = { grant: "Грант", paid: "Ақылы", any: "Маңызды емес" } as const;
