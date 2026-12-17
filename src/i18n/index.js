import en from "./locales/en.json";
import de from "./locales/de.json";
import es from "./locales/es.json";
import it from "./locales/it.json";
import ro from "./locales/ro.json";
import fr from "./locales/fr.json";
import pt from "./locales/pt.json";
import pl from "./locales/pl.json";
// Module dictionaries: one file per locale for the authenticated app modules.
// Kept apart from the base dictionary so each module can grow without touching it.
import enPages from "./locales/pages/en.json";
import dePages from "./locales/pages/de.json";
import esPages from "./locales/pages/es.json";
import itPages from "./locales/pages/it.json";
import roPages from "./locales/pages/ro.json";
import frPages from "./locales/pages/fr.json";
import ptPages from "./locales/pages/pt.json";
import plPages from "./locales/pages/pl.json";
// AI module dictionaries (Command Center, Studio, Research).
import aiEn from "./locales/ai/en.json";
import aiDe from "./locales/ai/de.json";
import aiEs from "./locales/ai/es.json";
import aiIt from "./locales/ai/it.json";
import aiRo from "./locales/ai/ro.json";
import aiFr from "./locales/ai/fr.json";
import aiPt from "./locales/ai/pt.json";
import aiPl from "./locales/ai/pl.json";
// Ideas module dictionaries.
import ideasEn from "./locales/ideas/en.json";
import ideasDe from "./locales/ideas/de.json";
import ideasEs from "./locales/ideas/es.json";
import ideasIt from "./locales/ideas/it.json";
import ideasRo from "./locales/ideas/ro.json";
import ideasFr from "./locales/ideas/fr.json";
import ideasPt from "./locales/ideas/pt.json";
import ideasPl from "./locales/ideas/pl.json";

/**
 * Interface internationalisation core — no React, no side effects.
 *
 * English is the canonical source: every key exists there, every other locale may
 * be partial, and a missing entry falls back to English instead of rendering a key.
 * Missing entries are recorded so coverage can be reported and gaps found.
 *
 * Only presentation is translated. Keys never travel to the server, and no value
 * here is ever used for authorisation, status values, provider ids or audit actions.
 */

export const DEFAULT_LANGUAGE = "en";

export const SUPPORTED_LANGUAGES = [
  { code: "en", native: "English", english: "English" },
  { code: "de", native: "Deutsch", english: "German" },
  { code: "es", native: "Español", english: "Spanish" },
  { code: "it", native: "Italiano", english: "Italian" },
  { code: "ro", native: "Română", english: "Romanian" },
  { code: "fr", native: "Français", english: "French" },
  { code: "pt", native: "Português", english: "Portuguese" },
  { code: "pl", native: "Polski", english: "Polish" },
];

export const LANGUAGE_CODES = SUPPORTED_LANGUAGES.map((l) => l.code);

/** BCP-47 tags used for Intl formatting. Kept apart from the UI language id. */
export const LOCALE_TAGS = {
  en: "en-GB",
  de: "de-DE",
  es: "es-ES",
  it: "it-IT",
  ro: "ro-RO",
  fr: "fr-FR",
  pt: "pt-PT",
  pl: "pl-PL",
};

/** Base dictionary + module dictionaries, merged once at module load. */
const RESOURCES = {
  en: { ...en, ...enPages, ...aiEn, ...ideasEn },
  de: { ...de, ...dePages, ...aiDe, ...ideasDe },
  es: { ...es, ...esPages, ...aiEs, ...ideasEs },
  it: { ...it, ...itPages, ...aiIt, ...ideasIt },
  ro: { ...ro, ...roPages, ...aiRo, ...ideasRo },
  fr: { ...fr, ...frPages, ...aiFr, ...ideasFr },
  pt: { ...pt, ...ptPages, ...aiPt, ...ideasPt },
  pl: { ...pl, ...plPages, ...aiPl, ...ideasPl },
};

export const STORAGE_KEYS = {
  interface: "postpilot-language",
  ai: "postpilot-ai-language",
  content: "postpilot-content-language",
};

export const isSupportedLanguage = (code) => LANGUAGE_CODES.includes(code);

/** Normalises "de-AT" / "DE" to a supported code, or null. */
export function normaliseLanguage(value) {
  if (!value || typeof value !== "string") return null;
  const base = value.toLowerCase().split(/[-_]/)[0];
  return isSupportedLanguage(base) ? base : null;
}

/** First supported language among the browser's preferences, or null. */
export function detectBrowserLanguage() {
  if (typeof navigator === "undefined") return null;
  const list = Array.isArray(navigator.languages) && navigator.languages.length
    ? navigator.languages
    : [navigator.language];
  for (const candidate of list) {
    const match = normaliseLanguage(candidate);
    if (match) return match;
  }
  return null;
}

function resolvePath(source, key) {
  if (!source || !key) return undefined;
  let node = source;
  for (const part of key.split(".")) {
    if (node === null || typeof node !== "object" || !(part in node)) return undefined;
    node = node[part];
  }
  return node;
}

function interpolate(template, params) {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name) =>
    params[name] === undefined || params[name] === null ? match : String(params[name]),
  );
}

function pluralForm(language, count) {
  try {
    return new Intl.PluralRules(LOCALE_TAGS[language] ?? "en-GB").select(Number(count));
  } catch {
    return Number(count) === 1 ? "one" : "other";
  }
}

/* ------------------------------------------------------- missing detection */

const missing = new Map();

function recordMissing(language, key) {
  const id = `${language}:${key}`;
  const entry = missing.get(id) ?? { language, key, count: 0 };
  entry.count += 1;
  missing.set(id, entry);
}

/** Every key that fell back to English (or to the raw key) since page load. */
export function missingTranslations() {
  return [...missing.values()].sort((a, b) => a.language.localeCompare(b.language) || a.key.localeCompare(b.key));
}

export function resetMissingTranslations() {
  missing.clear();
}

function flattenKeys(source, prefix = "") {
  if (!source || typeof source !== "object") return [];
  return Object.entries(source).flatMap(([key, value]) =>
    value && typeof value === "object" ? flattenKeys(value, `${prefix}${key}.`) : [`${prefix}${key}`],
  );
}

/** Per-language key coverage against the English source. */
export function translationCoverage() {
  const base = flattenKeys(RESOURCES.en);
  return SUPPORTED_LANGUAGES.map(({ code, native }) => {
    const present = new Set(flattenKeys(RESOURCES[code]));
    const translated = base.filter((key) => present.has(key)).length;
    return {
      code,
      native,
      total: base.length,
      translated,
      missing: base.length - translated,
      percent: base.length ? Math.round((translated / base.length) * 100) : 0,
    };
  });
}

/* ------------------------------------------------------------- validation */

const PLACEHOLDER = /\{(\w+)\}/g;

function placeholdersIn(value) {
  if (typeof value !== "string") return "";
  return [...value.matchAll(PLACEHOLDER)].map((match) => match[1]).sort().join("|");
}

/** The plural categories a language actually needs, sampled across its ranges. */
function pluralFormsFor(code) {
  const forms = new Set();
  try {
    const rules = new Intl.PluralRules(LOCALE_TAGS[code] ?? "en-GB");
    [0, 1, 2, 5, 22].forEach((n) => forms.add(rules.select(n)));
  } catch {
    forms.add("one");
    forms.add("other");
  }
  return [...forms];
}

/**
 * Structural validation of every dictionary against the English source.
 *
 * Reports missing keys, obsolete keys, empty values, placeholder mismatches and
 * missing plural forms. Product names, provider ids, status values and URLs are not
 * translation keys, so they never appear here; customer-generated content is never
 * part of a dictionary at all.
 */
export function validateLocales() {
  const baseKeys = flattenKeys(RESOURCES.en);
  const pluralGroups = baseKeys.filter((key) => key.endsWith(".one")).map((key) => key.slice(0, -4));
  const issues = [];

  const languages = SUPPORTED_LANGUAGES.map(({ code }) => {
    const dict = RESOURCES[code];
    const keys = flattenKeys(dict);
    const present = new Set(keys);

    const missing = baseKeys.filter((key) => !present.has(key));
    // A language may need plural categories English does not have (few/many); those
    // extra forms are legitimate, never obsolete.
    const extraPluralForm = (key) => {
      const cut = key.lastIndexOf(".");
      if (cut < 0) return false;
      if (!["zero", "one", "two", "few", "many", "other"].includes(key.slice(cut + 1))) return false;
      const group = resolvePath(RESOURCES.en, key.slice(0, cut));
      return !!group && typeof group === "object";
    };
    const obsolete = keys.filter((key) => !baseKeys.includes(key) && !extraPluralForm(key));
    const empty = keys.filter((key) => {
      const value = resolvePath(dict, key);
      return typeof value === "string" && value.trim() === "";
    });
    const placeholders = baseKeys.filter((key) => {
      if (!present.has(key)) return false;
      const expected = placeholdersIn(resolvePath(RESOURCES.en, key));
      return expected !== "" && expected !== placeholdersIn(resolvePath(dict, key));
    });
    const required = pluralFormsFor(code);
    const plurals = [];
    for (const group of pluralGroups) {
      const node = resolvePath(dict, group);
      for (const form of required) {
        if (!node || typeof node[form] !== "string" || node[form].trim() === "") {
          plurals.push(`${group}.${form}`);
        }
      }
    }

    for (const key of missing) issues.push({ language: code, type: "missing", key });
    for (const key of obsolete) issues.push({ language: code, type: "obsolete", key });
    for (const key of empty) issues.push({ language: code, type: "empty", key });
    for (const key of placeholders) issues.push({ language: code, type: "placeholder", key });
    for (const key of plurals) issues.push({ language: code, type: "plural", key });

    return {
      code,
      keys: keys.length,
      missing: missing.length,
      obsolete: obsolete.length,
      empty: empty.length,
      placeholders: placeholders.length,
      plurals: plurals.length,
    };
  });

  return {
    ok: issues.length === 0,
    englishKeys: baseKeys.length,
    pluralGroups: pluralGroups.length,
    languages,
    issues,
  };
}

/* ------------------------------------------------------------ translation */

/**
 * t("nav.overview") → localised string.
 * t("common.countItems", { count: 3 }) → pluralised, using the locale's own rules.
 * An unknown key is recorded and rendered as the key itself, so it is visible.
 */
export function translate(language, key, params) {
  const lang = isSupportedLanguage(language) ? language : DEFAULT_LANGUAGE;

  let value = resolvePath(RESOURCES[lang], key);
  if (value === undefined) {
    recordMissing(lang, key);
    value = resolvePath(RESOURCES[DEFAULT_LANGUAGE], key);
    if (value === undefined) return key;
  }

  if (value && typeof value === "object") {
    const form = pluralForm(lang, params?.count ?? 0);
    const chosen = value[form] ?? value.other ?? value.one;
    if (chosen === undefined) {
      recordMissing(lang, `${key}.${form}`);
      return key;
    }
    value = chosen;
  }

  return typeof value === "string" ? interpolate(value, params) : String(value);
}

/* ------------------------------------------------------------ formatting */

/**
 * Locale-aware formatters. Timestamps stay canonical (UTC) in storage; the display
 * timezone is passed in separately, so language and timezone remain independent.
 */
export function createFormatters(language, timeZone) {
  const tag = LOCALE_TAGS[language] ?? LOCALE_TAGS[DEFAULT_LANGUAGE];
  const zone = timeZone || undefined;

  const asDate = (value) => {
    if (value === null || value === undefined || value === "") return null;
    const date = value instanceof Date ? value : new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  };

  const formatter = (options) => {
    try {
      return new Intl.DateTimeFormat(tag, { ...options, timeZone: zone });
    } catch {
      return new Intl.DateTimeFormat(tag, options);
    }
  };

  return {
    date: (value, options) => {
      const date = asDate(value);
      return date ? formatter({ dateStyle: "medium", ...options }).format(date) : "";
    },
    dateTime: (value, options) => {
      const date = asDate(value);
      return date ? formatter({ dateStyle: "medium", timeStyle: "short", ...options }).format(date) : "";
    },
    time: (value, options) => {
      const date = asDate(value);
      return date ? formatter({ timeStyle: "short", ...options }).format(date) : "";
    },
    monthYear: (value, options) => {
      const date = asDate(value);
      return date ? formatter({ month: "long", year: "numeric", ...options }).format(date) : "";
    },
    weekday: (value, options) => {
      const date = asDate(value);
      return date ? formatter({ weekday: "short", ...options }).format(date) : "";
    },
    number: (value, options) => {
      try {
        return new Intl.NumberFormat(tag, options).format(Number(value) || 0);
      } catch {
        return String(Number(value) || 0);
      }
    },
    percent: (value, digits = 0) => {
      try {
        return new Intl.NumberFormat(tag, { style: "percent", maximumFractionDigits: digits }).format(
          Number(value) || 0,
        );
      } catch {
        return `${Math.round((Number(value) || 0) * 100)}%`;
      }
    },
    /** Storage sizes: locale-aware units instead of hardcoded MB/GB strings. */
    bytes: (value) => {
      const bytes = Number(value) || 0;
      const units = ["byte", "kilobyte", "megabyte", "gigabyte", "terabyte"];
      let index = 0;
      let size = bytes;
      while (size >= 1024 && index < units.length - 1) {
        size /= 1024;
        index += 1;
      }
      try {
        return new Intl.NumberFormat(tag, {
          style: "unit",
          unit: units[index],
          unitDisplay: "short",
          maximumFractionDigits: size >= 10 || index === 0 ? 0 : 1,
        }).format(size);
      } catch {
        return `${Math.round(size)} ${units[index]}`;
      }
    },
  };
}