import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";

import { BidiText, TechnicalText } from "./BidiText";
import { formatDateTime, formatList, formatNumber } from "./format";
import { LanguagePreference } from "./LanguagePreference";
import {
  en,
  he,
  i18next,
  LANGUAGE_STORAGE_KEY,
  persistLanguagePreference,
  readLanguagePreference,
  setLanguage,
  synchronizeDocumentLanguage,
} from ".";

function flatten(catalog: object, prefix = ""): Map<string, string> {
  const entries = new Map<string, string>();
  for (const [key, value] of Object.entries(catalog)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === "string") entries.set(path, value);
    else entriesFor(entries, flatten(value, path));
  }
  return entries;
}

function entriesFor(target: Map<string, string>, source: Map<string, string>): void {
  for (const [key, value] of source) target.set(key, value);
}

function interpolationVariables(value: string): string[] {
  return [...value.matchAll(/{{\s*([\w.]+)\s*}}/g)].map((match) => match[1]).sort();
}

afterEach(async () => {
  cleanup();
  localStorage.clear();
  await setLanguage("en");
  localStorage.clear();
});

describe("localization catalogs", () => {
  it("keeps EN and HE keys and interpolation variables identical", () => {
    const english = flatten(en);
    const hebrew = flatten(he);
    expect([...hebrew.keys()].sort()).toEqual([...english.keys()].sort());
    for (const [key, value] of english) {
      expect(interpolationVariables(hebrew.get(key) ?? ""), key).toEqual(interpolationVariables(value));
    }
  });

  it("uses English as the deterministic fallback", async () => {
    await i18next.changeLanguage("fr");
    expect(i18next.t("language.sectionTitle")).toBe(en.language.sectionTitle);
  });

  it("interpolates hostile content as inert text without rewriting its bytes", async () => {
    await setLanguage("en");
    const hostile = '<img src=x onerror="alert(1)">אבג\u202E.exe';
    render(<p>{i18next.t("foundation.interpolatedGreeting", { name: hostile })}</p>);
    expect(screen.getByText(`Hello, ${hostile}.`)).toBeInTheDocument();
    expect(document.querySelector("img")).toBeNull();
    expect(document.body.innerHTML).not.toContain("<img");
    expect(document.body.innerHTML).toContain("&lt;img");
  });
});

describe("closed language preference", () => {
  it("changes the active catalog, root direction, and persisted exact code", async () => {
    render(<LanguagePreference />);
    await userEvent.selectOptions(screen.getByLabelText("Interface language"), "he");
    expect(await screen.findByLabelText("שפת הממשק")).toHaveValue("he");
    expect(document.documentElement).toHaveAttribute("lang", "he");
    expect(document.documentElement).toHaveAttribute("dir", "rtl");
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe("he");
  });

  it("accepts and persists only exact catalog codes", () => {
    expect(persistLanguagePreference("he")).toBe(true);
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe("he");
    expect(persistLanguagePreference("he-IL")).toBe(false);
    expect(persistLanguagePreference("EN")).toBe(false);
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe("he");
  });

  it("removes an invalid stored value and falls back to English", () => {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, "../../he");
    expect(readLanguagePreference()).toBe("en");
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBeNull();
  });

  it("fails safely when storage is inaccessible or a write fails", () => {
    const inaccessible = { getItem: () => { throw new Error("blocked"); }, removeItem: () => { throw new Error("blocked"); } };
    const full = { setItem: () => { throw new Error("quota"); } };
    expect(readLanguagePreference(inaccessible)).toBe("en");
    expect(persistLanguagePreference("he", full)).toBe(false);
  });
});

describe("direction, formatting, and bidi primitives", () => {
  it("synchronizes root language and direction for both supported languages", () => {
    synchronizeDocumentLanguage("he");
    expect(document.documentElement).toHaveAttribute("lang", "he");
    expect(document.documentElement).toHaveAttribute("dir", "rtl");
    synchronizeDocumentLanguage("en");
    expect(document.documentElement).toHaveAttribute("lang", "en");
    expect(document.documentElement).toHaveAttribute("dir", "ltr");
  });

  it("formats through explicit locales without changing source values", () => {
    const timestamp = "2026-12-11T10:15:00.000Z";
    const identifier = "A/אבג/01234567-89ab-cdef-0123-456789abcdef";
    expect(formatDateTime(timestamp, "en", { timeZone: "UTC", dateStyle: "medium" })).toBeTruthy();
    expect(formatDateTime(timestamp, "he", { timeZone: "UTC", dateStyle: "medium" })).toBeTruthy();
    expect(formatNumber(1234.5, "he")).toBeTruthy();
    expect(formatList(["one", "שתיים"], "en")).toContain("one");
    expect(timestamp).toBe("2026-12-11T10:15:00.000Z");
    expect(identifier).toBe("A/אבג/01234567-89ab-cdef-0123-456789abcdef");
  });

  it("isolates mixed content and preserves technical identifier bytes as LTR text", () => {
    const mixed = "עברית English 123";
    const identifier = "C:\\Users\\אבג\\file-123";
    render(<><BidiText>{mixed}</BidiText><TechnicalText>{identifier}</TechnicalText></>);
    expect(screen.getByText(mixed)).toHaveAttribute("dir", "auto");
    const technical = screen.getByText(identifier);
    expect(technical).toHaveAttribute("dir", "ltr");
    expect(technical.textContent).toBe(identifier);
  });
});
