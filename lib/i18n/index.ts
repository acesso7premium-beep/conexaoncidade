/** I18N — helpers SERVER (cookies) compartilhados. */
import { cookies } from "next/headers";
import { DICTIONARIES, DEFAULT_LANG, LANG_COOKIE, LANGS, type Lang } from "@/lib/i18n/dictionaries";

export { DICTIONARIES, DEFAULT_LANG, LANG_COOKIE, LANGS };
export type { Lang };

export function normalizeLang(value: string | undefined | null): Lang {
  if (value === "en" || value === "es") return value;
  return DEFAULT_LANG;
}

/** Idioma atual da requisição (cookie) — padrão pt-BR. */
export async function getLang(): Promise<Lang> {
  const store = await cookies();
  return normalizeLang(store.get(LANG_COOKIE)?.value);
}

/** Tradução server-side de uma chave de UI. */
export async function t(key: string): Promise<string> {
  const lang = await getLang();
  return DICTIONARIES[lang][key] ?? DICTIONARIES[DEFAULT_LANG][key] ?? key;
}
