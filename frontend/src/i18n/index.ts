import i18next from "i18next";
import { initReactI18next } from "react-i18next";

import { en } from "./catalogs/en";
import { he } from "./catalogs/he";
import {
  DEFAULT_LANGUAGE,
  isLanguage,
  persistLanguagePreference,
  readLanguagePreference,
  synchronizeDocumentLanguage,
  type Language,
} from "./language";

declare module "i18next" {
  interface CustomTypeOptions {
    defaultNS: "translation";
    resources: {
      translation: typeof en;
    };
  }
}

export const resources = {
  en: { translation: en },
  he: { translation: he },
} as const;

const initialLanguage = readLanguagePreference();
synchronizeDocumentLanguage(initialLanguage);

void i18next.use(initReactI18next).init({
  resources,
  lng: initialLanguage,
  fallbackLng: DEFAULT_LANGUAGE,
  supportedLngs: ["en", "he"],
  nonExplicitSupportedLngs: false,
  load: "currentOnly",
  defaultNS: "translation",
  // React renders interpolation as text; keeping bytes unchanged avoids entity rewriting.
  interpolation: { escapeValue: false },
  initAsync: false,
  returnNull: false,
});

export async function setLanguage(value: unknown): Promise<boolean> {
  if (!isLanguage(value)) return false;
  synchronizeDocumentLanguage(value);
  await i18next.changeLanguage(value);
  persistLanguagePreference(value);
  return true;
}

export function activeLanguage(): Language {
  return isLanguage(i18next.resolvedLanguage) ? i18next.resolvedLanguage : DEFAULT_LANGUAGE;
}

export { i18next };
export { en, he };
export * from "./language";
