import { useMemo } from "react";
import { createFormatters } from "./index";
import { useI18n } from "./LanguageProvider";
import { useWorkspace } from "@/lib/WorkspaceContext";

/**
 * Locale-aware formatters bound to the workspace timezone.
 * Inside the authenticated app, prefer this over useI18n().format: the language
 * decides the labels, the workspace timezone decides the clock, and the stored
 * timestamps themselves never change.
 */
export function useFormat() {
  const { language } = useI18n();
  const { workspace } = useWorkspace();
  return useMemo(() => createFormatters(language, workspace?.timezone), [language, workspace?.timezone]);
}