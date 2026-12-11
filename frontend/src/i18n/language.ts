export const supportedLanguages = ["en", "he"] as const;
export type Language = (typeof supportedLanguages)[number];
export type TextDirection = "ltr" | "rtl";

export const DEFAULT_LANGUAGE: Language = "en";
export const LANGUAGE_STORAGE_KEY = "second-brain:language";

export function isLanguage(value: unknown): value is Language {
  return typeof value === "string" && supportedLanguages.includes(value as Language);
}

export function directionFor(language: Language): TextDirection {
  return language === "he" ? "rtl" : "ltr";
}

export function readLanguagePreference(storage: Pick<Storage, "getItem" | "removeItem"> = window.localStorage): Language {
  try {
    const stored = storage.getItem(LANGUAGE_STORAGE_KEY);
    if (isLanguage(stored)) return stored;
    if (stored !== null) storage.removeItem(LANGUAGE_STORAGE_KEY);
  } catch {
    // Storage may be unavailable. English remains the deterministic fallback.
  }
  return DEFAULT_LANGUAGE;
}

export function persistLanguagePreference(
  value: unknown,
  storage: Pick<Storage, "setItem"> = window.localStorage,
): value is Language {
  if (!isLanguage(value)) return false;
  try {
    storage.setItem(LANGUAGE_STORAGE_KEY, value);
    return true;
  } catch {
    return false;
  }
}

export function synchronizeDocumentLanguage(language: Language, root: HTMLElement = document.documentElement): void {
  const direction = directionFor(language);
  root.lang = language;
  root.dir = direction;
}
