export type QType = "single" | "multi" | "match";
export type Role = "student" | "teacher";

export interface Question {
  id: string;
  subject: string;
  variant: number;
  num: number;
  type: QType;
  contextId: string;
  text: string;
  options: Record<string, string>; // original letter -> text
  items: string[]; // match: left side
  answer: string; // single: "B" | multi: "A,C" | match: "1-B,2-D"
  image: string;
  lang: "kk" | "ru";
  /** note left at import time for a teacher to verify */
  importNote?: string;
}

export interface Context {
  id: string;
  subject: string;
  variant: number;
  title: string;
  text: string;
}

export type ShowAnswers = "immediately" | "after_close" | "never";

export interface Section {
  subject: string;
  variant: number;
}

export interface Test {
  id: string;
  title: string;
  kind: "ent" | "practice";
  sections: Section[];
  durationMin: number;
  active: boolean;
  shuffleOptions: boolean;
  showAnswers: ShowAnswers;
  maxViolations: number;
  attemptsAllowed: number;
  classes: string[];
  openFrom: Date | null;
  closeAt: Date | null;
  /** language of the questions: kk (default) or ru */
  lang: "kk" | "ru";
  /** set for tests written by a teacher on the site */
  authorName?: string;
}

export interface Student {
  id: string;
  fullName: string;
  className: string;
  login: string;
  email: string;
  /** teachers only (from the Students tab); students log in with an id-derived or self-chosen password */
  password: string;
  role: Role;
  profileSubjects: string[];
  targetScore: number | null;
  photoUrl: string | null;
  mentor: string;
  source: "dss" | "sheet" | "kv";
  /** may manage teacher accounts */
  admin?: boolean;
}

/** Latest answer state of an attempt, sent by the exam page every few seconds. */
export interface Snapshot {
  answers: Answers;
  violations: number;
  log: { ts: string; type: string; detail: string }[];
  receivedAt: string;
}

export interface Attempt {
  startedAt: Date;
  attemptId: string;
  studentId: string;
  testId: string;
  deadline: Date;
  seed: number;
}

/** Answer value as sent by the client (always original letters). */
export type AnswerValue = string | string[] | Record<string, string>;
export type Answers = Record<string, AnswerValue>;

export interface TypeTally { got: number; max: number }
export interface SectionScore {
  subject: string;
  variant: number;
  score: number;
  max: number;
  byType: Record<string, TypeTally>; // single | context | multi | match
}

export interface ResultRow {
  submittedAt: Date;
  attemptId: string;
  studentId: string;
  studentName: string;
  className: string;
  testId: string;
  testTitle: string;
  score: number;
  maxScore: number;
  percent: number;
  sections: SectionScore[];
  durationSec: number;
  violations: number;
  status: "submitted" | "auto_submitted" | "timeout" | "expired_autograded";
  /** qid -> { a: answer, p: points, m: max } */
  answers: Record<string, { a: AnswerValue | null; p: number; m: number }>;
}

export interface ExamEvent {
  ts: string;
  attemptId: string;
  studentId: string;
  type: string;
  detail: string;
}

export interface Session {
  sid: string;
  name: string;
  role: Role;
  cls: string;
  exp: number;
  admin?: boolean;
}
