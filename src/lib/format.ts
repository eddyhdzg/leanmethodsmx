import type { Modality } from "@/content/schema";
import { HTML_LANG } from "@/lib/i18n";
import { m } from "@/paraglide/messages.js";
import type { Locale } from "@/paraglide/runtime.js";
import { getLocale } from "@/paraglide/runtime.js";

/**
 * Text the content components build from data, in the page's language. The
 * Intl formatters are made once per locale.
 */

const DAY = {
  es: new Intl.DateTimeFormat(HTML_LANG.es, {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }),
  en: new Intl.DateTimeFormat(HTML_LANG.en, {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }),
} satisfies Record<Locale, Intl.DateTimeFormat>;

const MONTH = {
  es: new Intl.DateTimeFormat(HTML_LANG.es, { month: "long", timeZone: "UTC" }),
  en: new Intl.DateTimeFormat(HTML_LANG.en, { month: "long", timeZone: "UTC" }),
} satisfies Record<Locale, Intl.DateTimeFormat>;

const OR = {
  es: new Intl.ListFormat(HTML_LANG.es, { type: "disjunction" }),
  en: new Intl.ListFormat(HTML_LANG.en, { type: "disjunction" }),
} satisfies Record<Locale, Intl.ListFormat>;

const MODALITY: Record<Modality, () => string> = {
  online: m.modality_online,
  "in-person": m.modality_in_person,
  hybrid: m.modality_hybrid,
};

const WORD = /\s+/u;

/** `2027-01-15` → "15 de enero de 2027". A calendar day: no time zone. */
export function dayText(date: string): string {
  return DAY[getLocale()].format(new Date(`${date}T12:00:00Z`));
}

/** `2027-01-15` → its day and month, "15" and "enero", a date tile's lines. */
export function dayAndMonth(date: string): { day: string; month: string } {
  return {
    day: String(Number(date.slice(8, 10))),
    month: MONTH[getLocale()].format(new Date(`${date}T12:00:00Z`)),
  };
}

/** "Presencial o en línea": every modality, one sentence. */
export function modalityText(modalities: readonly Modality[]): string {
  const locale = getLocale();
  const labels = modalities.map((modality, index) => {
    const label = MODALITY[modality]();
    return index === 0 ? label : label.toLocaleLowerCase(HTML_LANG[locale]);
  });
  return OR[locale].format(labels);
}

/** "Ana María López" → "AL": the first and last name's initials. */
export function initials(name: string): string {
  const words = name.trim().split(WORD);
  const first = words[0]?.[0] ?? "";
  const last = words.length > 1 ? (words.at(-1)?.[0] ?? "") : "";
  return `${first}${last}`.toLocaleUpperCase();
}
