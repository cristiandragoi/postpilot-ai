import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import {
  DEFAULT_LANGUAGE,
  STORAGE_KEYS,
  SUPPORTED_LANGUAGES,
  createFormatters,
  detectBrowserLanguage,
  isSupportedLanguage,
  missingTranslations,
  normaliseLanguage,
  translate,
} from "./index";

/**
 * Language preferences, three of them, deliberately independent:
 *
 *   interface  – the language of this UI, personal to the signed-in user
 *   ai         – the language the assistant answers in
 *   content    – the language marketing content is generated in
 *
 * The interface language never touches the workspace record, so one member switching
 * to German cannot change anyone else's screen. The stored order is: the user's own
 * saved preference, then this browser's last choice, then the browser's preferred
 * language, then English. Nothing here is read by the server for authorisation.
 */
const LanguageContext = createContext(null);

const readStored = (key) => {
  if (typeof localStorage === "undefined") return null;
  try {
    return normaliseLanguage(localStorage.getItem(key));
  } catch {
    return null;
  }
};

const writeStored = (key, value) => {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage can be blocked; the preference then simply does not persist */
  }
};

export function LanguageProvider({ children }) {
  const { user, isAuthenticated } = useAuth();
  const [language, setLanguageState] = useState(DEFAULT_LANGUAGE);
  const [aiLanguage, setAiLanguageState] = useState(DEFAULT_LANGUAGE);
  const [contentLanguage, setContentLanguageState] = useState(DEFAULT_LANGUAGE);
  const [resolved, setResolved] = useState(false);
  const touched = useRef({ interface: false, ai: false, content: false });

  // Detection runs after mount only, so the server and the first client render agree.
  useEffect(() => {
    const browser = detectBrowserLanguage();
    const nextInterface = readStored(STORAGE_KEYS.interface) ?? browser ?? DEFAULT_LANGUAGE;
    setLanguageState(nextInterface);
    setAiLanguageState(readStored(STORAGE_KEYS.ai) ?? nextInterface);
    setContentLanguageState(readStored(STORAGE_KEYS.content) ?? browser ?? DEFAULT_LANGUAGE);
    setResolved(true);
  }, []);

  // A signed-in user's own saved preferences win over browser storage, but never
  // over a choice made in this session.
  useEffect(() => {
    if (!isAuthenticated || !user) return;
    const saved = normaliseLanguage(user.ui_language);
    if (saved && !touched.current.interface) setLanguageState(saved);
    const savedAi = normaliseLanguage(user.ai_language);
    if (savedAi && !touched.current.ai) setAiLanguageState(savedAi);
    const savedContent = normaliseLanguage(user.content_language);
    if (savedContent && !touched.current.content) setContentLanguageState(savedContent);
  }, [isAuthenticated, user?.id, user?.ui_language, user?.ai_language, user?.content_language]);

  useEffect(() => {
    if (typeof document !== "undefined") document.documentElement.lang = language;
  }, [language]);

  const persist = useCallback(
    (field, value) => {
      if (!isAuthenticated) return;
      base44.auth.updateMe({ [field]: value }).catch(() => {
        /* the local choice stays; the account copy is retried on the next change */
      });
    },
    [isAuthenticated],
  );

  const setLanguage = useCallback(
    (code) => {
      const next = normaliseLanguage(code);
      if (!next) return;
      touched.current.interface = true;
      setLanguageState(next);
      writeStored(STORAGE_KEYS.interface, next);
      persist("ui_language", next);
    },
    [persist],
  );

  const setAiLanguage = useCallback(
    (code) => {
      const next = normaliseLanguage(code);
      if (!next) return;
      touched.current.ai = true;
      setAiLanguageState(next);
      writeStored(STORAGE_KEYS.ai, next);
      persist("ai_language", next);
    },
    [persist],
  );

  const setContentLanguage = useCallback(
    (code) => {
      const next = normaliseLanguage(code);
      if (!next) return;
      touched.current.content = true;
      setContentLanguageState(next);
      writeStored(STORAGE_KEYS.content, next);
      persist("content_language", next);
    },
    [persist],
  );

  const t = useCallback((key, params) => translate(language, key, params), [language]);

  // Dates and numbers follow the interface language. A page that knows the workspace
  // timezone uses useFormat() instead, so language and clock stay independent.
  const format = useMemo(() => createFormatters(language), [language]);

  const value = useMemo(
    () => ({
      language,
      setLanguage,
      aiLanguage,
      setAiLanguage,
      contentLanguage,
      setContentLanguage,
      t,
      format,
      languages: SUPPORTED_LANGUAGES,
      ready: resolved,
      missing: missingTranslations(),
    }),
    [language, setLanguage, aiLanguage, setAiLanguage, contentLanguage, setContentLanguage, t, format, resolved],
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

/**
 * A missing provider must never take the whole app down. That situation only occurs
 * when this module is re-evaluated (dev hot reload) and a mounted component still
 * holds the previous context object; the fallback then renders English until the
 * next full load, instead of throwing.
 */
const FALLBACK = {
  language: DEFAULT_LANGUAGE,
  aiLanguage: DEFAULT_LANGUAGE,
  contentLanguage: DEFAULT_LANGUAGE,
  setLanguage: () => {},
  setAiLanguage: () => {},
  setContentLanguage: () => {},
  t: (key, params) => translate(DEFAULT_LANGUAGE, key, params),
  format: createFormatters(DEFAULT_LANGUAGE),
  languages: SUPPORTED_LANGUAGES,
  ready: false,
  missing: [],
};

export function useI18n() {
  return useContext(LanguageContext) ?? FALLBACK;
}

/** Convenience for components that only need the translator. */
export function useTranslation() {
  return useI18n().t;
}

export { isSupportedLanguage };