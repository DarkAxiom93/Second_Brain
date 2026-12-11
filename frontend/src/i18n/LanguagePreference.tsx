import { useState } from "react";
import { useTranslation } from "react-i18next";

import { activeLanguage, setLanguage, supportedLanguages, type Language } from ".";

export function LanguagePreference() {
  const { t } = useTranslation();
  const [announcement, setAnnouncement] = useState("");

  async function change(language: Language) {
    if (!(await setLanguage(language))) return;
    setAnnouncement(t("language.changedAnnouncement", { language: t(`language.${language === "en" ? "english" : "hebrew"}`) }));
  }

  return <section className="panel language-preference" aria-labelledby="language-heading">
    <h2 id="language-heading">{t("language.sectionTitle")}</h2>
    <p>{t("language.sectionDescription")}</p>
    <label htmlFor="interface-language">{t("language.fieldLabel")}</label>
    <select id="interface-language" value={activeLanguage()} onChange={(event) => void change(event.target.value as Language)}>
      {supportedLanguages.map((language) => <option key={language} value={language}>{t(language === "en" ? "language.english" : "language.hebrew")}</option>)}
    </select>
    <p className="sr-only" aria-live="polite">{announcement}</p>
  </section>;
}
