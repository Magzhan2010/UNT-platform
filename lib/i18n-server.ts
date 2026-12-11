import "server-only";
import { cookies } from "next/headers";
import { EXAM_LANG_COOKIE, LANG_COOKIE, makeT, parseLang, type Lang, type TFn } from "./i18n";

export async function getLang(): Promise<Lang> {
  return parseLang((await cookies()).get(LANG_COOKIE)?.value);
}

export async function getT(): Promise<TFn> {
  return makeT(await getLang());
}

/** Language of test content the student picked (defaults to the interface language). */
export async function getExamLang(): Promise<Lang> {
  const c = await cookies();
  return parseLang(c.get(EXAM_LANG_COOKIE)?.value ?? c.get(LANG_COOKIE)?.value);
}
