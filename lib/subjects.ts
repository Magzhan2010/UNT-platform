export interface SubjectMeta {
  id: string;
  name: string;
  short: string;
  /** tools available in the exam for this subject (like the real ENT) */
  tools: ("periodic" | "solubility")[];
  color: string;
}

export const SUBJECTS: Record<string, SubjectMeta> = {
  kaz_history: { id: "kaz_history", name: "Қазақстан тарихы", short: "ҚТ", tools: [], color: "#213A7A" },
  math_literacy: { id: "math_literacy", name: "Математикалық сауаттылық", short: "МС", tools: [], color: "#1F4296" },
  reading_literacy: { id: "reading_literacy", name: "Оқу сауаттылығы", short: "ОС", tools: [], color: "#2550BB" },
  math: { id: "math", name: "Математика", short: "Мат", tools: [], color: "#2F62D9" },
  physics: { id: "physics", name: "Физика", short: "Физ", tools: [], color: "#5F8BEB" },
  chemistry: { id: "chemistry", name: "Химия", short: "Хим", tools: ["periodic", "solubility"], color: "#2F62D9" },
  biology: { id: "biology", name: "Биология", short: "Био", tools: [], color: "#1D3A7A" },
  geography: { id: "geography", name: "География", short: "Гео", tools: [], color: "#5F8BEB" },
  world_history: { id: "world_history", name: "Дүниежүзі тарихы", short: "ДТ", tools: [], color: "#1F4296" },
  law: { id: "law", name: "Құқық негіздері", short: "Құқ", tools: [], color: "#93B3F6" },
  informatics: { id: "informatics", name: "Информатика", short: "Инф", tools: [], color: "#2550BB" },
  english: { id: "english", name: "Ағылшын тілі", short: "Ағыл", tools: [], color: "#5F8BEB" },
};

export function subjectName(id: string): string {
  return SUBJECTS[id]?.name ?? id;
}
