import type { Language } from "./language";

export type DateTimeValue = Date | number | string;

function asDate(value: DateTimeValue): Date {
  return value instanceof Date ? value : new Date(value);
}

export function formatDateTime(
  value: DateTimeValue,
  language: Language,
  options: Intl.DateTimeFormatOptions = { dateStyle: "medium", timeStyle: "short" },
): string {
  return new Intl.DateTimeFormat(language, options).format(asDate(value));
}

export function formatNumber(
  value: number,
  language: Language,
  options?: Intl.NumberFormatOptions,
): string {
  return new Intl.NumberFormat(language, options).format(value);
}

export function formatList(
  values: readonly string[],
  language: Language,
  options?: Intl.ListFormatOptions,
): string {
  return new Intl.ListFormat(language, options).format(values);
}
