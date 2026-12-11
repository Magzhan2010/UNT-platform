// Shapes sent to the browser. Never contains answers.
export interface ClientQuestion {
  id: string;
  num: number;
  type: "single" | "multi" | "match";
  text: string;
  image: string;
  contextId: string;
  /** options in display order: [originalLetter, text] */
  options: [string, string][];
  items: string[];
  points: number;
}

export interface ClientSection {
  subject: string;
  subjectName: string;
  variant: number;
  tools: ("periodic" | "solubility")[];
  questions: ClientQuestion[];
  contexts: Record<string, { title: string; text: string }>;
}

export interface ExamPayload {
  attemptId: string;
  token: string;
  testId: string;
  title: string;
  studentName: string;
  studentId: string;
  className: string;
  deadline: string; // ISO
  serverNow: string; // ISO, for clock skew
  maxViolations: number;
  sections: ClientSection[];
}

export interface AttemptToken {
  aid: string;
  sid: string;
  tid: string;
  dl: number; // deadline ms
  st: number; // started ms
}
