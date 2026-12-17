# PostPilot AI — Internationalization Progress

## Latest verified checkpoint — 2026-12-14 — Research Engine and previews

Scope was the remaining Research Engine presentation and the Facebook/Instagram preview components only. No other module, stored value, server operation, access rule, quota or publishing behavior was changed.

### Files inspected
- `src/routes/_authed/research.jsx`, `src/components/research/FindingCard.jsx`, `src/components/research/ResearchForm.jsx`
- `src/components/preview/PlatformPreview.jsx`, `FacebookPreview.jsx`, `InstagramPreview.jsx`
- `src/lib/research-meta.js`, `src/lib/content-meta.js`, `src/lib/content-text.js`
- `src/i18n/index.js`, `LanguageProvider.jsx`, `useFormat.js`, `src/routes/api/i18n-health.js`
- All eight `src/i18n/locales/ai/*.json`; consumers of the preview components located by search (`src/components/media/MediaAttachmentEditor.jsx`)

### Files modified or created
- Modified `src/routes/_authed/research.jsx` — filter list, project statuses, history, metadata, disclaimer, empty/loading text, project actions and their accessibility labels
- Modified `src/components/research/ResearchForm.jsx` — keyword example, date-range labels, research-mode options, run/cancel actions
- Created `src/components/research/research-presentation.js` — filter ids, status keys and the stored-date-range-to-key map
- Modified `src/components/preview/PlatformPreview.jsx`, `FacebookPreview.jsx`, `InstagramPreview.jsx` — preview label, dispatcher notes, scheduled timestamp, placeholder page/handle, caption placeholders, character counts, Instagram post-type labels, media states and carousel navigation labels
- Added the same 63 leaf keys to all eight `src/i18n/locales/ai/{en,de,es,it,ro,fr,pt,pl}.json` dictionaries
- Updated this checkpoint and the root `I18N_PROGRESS.md`

Stored `date_range` values remain the English identifiers the server already receives; only the rendered label is translated, so no stored research record changed. The distinction between an AI-reported source, an interpretation and a hypothesis is untouched, and the project-level disclaimer still states that a reported link is never proof.

### New translation keys — 63
`research.form.keywordsPlaceholder`, `research.form.run`, `research.form.cancel`;
`research.page.{newResearch, actionsLeft, history, noProjects, selectBody, startResearch, validate, export, delete, exportLabel, deleteLabel, disclaimer, noMatch, generalPlatform, generalWeb, liveWeb, ideation, liveWebSearch, noMarket, recent, findingsCount}`;
`research.filters.{label, all, sourced, checked, interpretation, hypothesis, saved}`;
`research.status.{draft, running, completed, failed}`;
`research.range.{last7, last30, last90, last12}`;
`research.mode.{liveTitle, liveBody, ideationTitle, ideationBody}`;
`preview.{badge, noPreview, otherPlatforms, scheduledFor, samplePage, sampleHandle, fbSponsored, fbEmpty, fbCharacters, fbActions, igReel, igCarousel, igPost, igLoading, igNeeds, igPrevious, igNext, igEmpty, igCharacters, igImages}`.

### Actual validator totals — before and after

| Locale | Previous leaf keys | Current leaf keys |
| --- | ---: | ---: |
| en | 1083 | 1146 |
| de | 1083 | 1146 |
| es | 1083 | 1146 |
| it | 1083 | 1146 |
| ro | 1084 | 1147 |
| fr | 1083 | 1146 |
| pt | 1083 | 1146 |
| pl | 1085 | 1148 |

Canonical English total: **1083 -> 1146 (+63)**; 504 locale entries added across eight languages. Both validator runs returned HTTP 200 with `ok: true`; after the change every locale reports 0 missing, 0 obsolete, 0 empty, 0 placeholder mismatches, 0 plural errors and 100 % coverage.

### Route and module compilation evidence
- `GET /research`: HTTP 200; `GET /media`: HTTP 200 (the page that renders the preview dispatcher)
- Development transforms HTTP 200: Research route entry, Research route lazy component, `ResearchForm.jsx`, `research-presentation.js`, `PlatformPreview.jsx`, `FacebookPreview.jsx`, `InstagramPreview.jsx`
- Residual English literal scan across the Research page, the research form and the three preview components: no fixed presentation literals remain (only key names and the translated defaults)
- One defect was introduced and fixed during this run: a duplicated `format` binding in `PlatformPreview` and an extra closing brace in the eight AI dictionaries; both were corrected before verification, and the validator above reflects the corrected files
- Development compilation only: no production build, no signed-in interaction test, no publish

### Remaining untranslated strings
- Research: `research-meta.js` `General web` label and the unused `EVIDENCE_LABEL` map; the generated default project-name suffix `${niche} research`; server-supplied project error text; toasts, document title and fallback error strings (Batch 4 by instruction)
- Previews: `src/lib/media-meta.js` `postShape` and `mediaCompatibility` error/warning messages remain English; stored captions, hashtags, alt text and file names remain verbatim
- Exact next incomplete module: Command Center plan/approval/recovery presentation — `src/components/command/PlanCard.jsx` (plan status labels, step labels, recovery actions) and `MessageList.jsx`

## Previous verified checkpoint — 2026-12-14 — Research finding cards

This checkpoint supersedes older totals and next-action reports below. Scope was Research finding-card presentation only; no other module, stored value, server operation, access rule or publishing behavior was changed.

### Existing files inspected
- `src/components/research/FindingCard.jsx`
- `src/components/research/ResearchForm.jsx`
- `src/routes/_authed/research.jsx`
- `src/lib/research-meta.js`
- `src/lib/content-text.js`
- `src/i18n/index.js`
- `src/i18n/LanguageProvider.jsx`
- `src/i18n/useFormat.js`
- `src/i18n/locales/ai/en.json`, `de.json`, `es.json`, `it.json`, `ro.json`, `fr.json`, `pt.json`, `pl.json`
- `src/routes/api/i18n-health.js`
- `src/I18N_PROGRESS.md`, `I18N_PROGRESS.md`, `package.json`
- Generated Research route registration in `src/routeTree.gen.ts` inspected via search, not edited

### Files changed in this execution
- Updated `src/components/research/FindingCard.jsx`
- Added `src/components/research/FindingSourceNotes.jsx`
- Added `src/components/research/FindingActions.jsx`
- Added `src/components/research/finding-presentation.js`
- Added the same 24 leaf keys to all eight `src/i18n/locales/ai/{en,de,es,it,ro,fr,pt,pl}.json` dictionaries
- Updated this checkpoint and the root `I18N_PROGRESS.md` pointer

The original 24 hardcoded strings covered seven finding kinds, three evidence labels and their three explanations, relevance, two bookmark accessibility labels, publication/retrieval text, blocked-link and link-check explanations, duplicate references and three actions. All now resolve through the existing translation engine. Retrieval/check timestamps and relevance numbers follow the interface locale; UTC remains explicit. All bookmark, idea, draft and source-link behavior is unchanged.

### New translation keys — 24
Every key below is prefixed with `research.finding.`:
- `kind.trend`, `kind.opportunity`, `kind.format`, `kind.keyword`, `kind.question`, `kind.hook`, `kind.theme`
- `evidence.web_source.label`, `evidence.web_source.hint`
- `evidence.interpretation.label`, `evidence.interpretation.hint`
- `evidence.hypothesis.label`, `evidence.hypothesis.hint`
- `relevance`, `removeBookmark`, `bookmark`
- `published`, `retrieved`, `blockedLink`, `linkChecked`, `duplicate`
- `openIdea`, `saveAsIdea`, `createDraft`

### Actual validator totals — before and after
The existing `validateLocales()` validator was invoked through `/api/i18n-health` before and after these edits, not replaced with a new validator.

| Locale | Previous leaf keys | Current leaf keys |
| --- | ---: | ---: |
| en | 1059 | 1083 |
| de | 1059 | 1083 |
| es | 1059 | 1083 |
| it | 1059 | 1083 |
| ro | 1060 | 1084 |
| fr | 1059 | 1083 |
| pt | 1059 | 1083 |
| pl | 1061 | 1085 |

Canonical English total: **1059 -> 1083 (+24)**. Added **192 locale entries** across eight languages. Both validator runs returned HTTP 200 and `ok: true`. After the change every locale reports 0 missing, 0 obsolete, 0 empty, 0 placeholder mismatches, 0 plural errors and 100% coverage. Romanian and Polish retain their legitimate additional plural forms.

### Research route compilation evidence
- Sandbox `GET /research`: HTTP 200, no console errors returned
- Vite transform of `/src/routes/_authed/research.jsx`: HTTP 200
- Vite transform of the route's lazy component with `tsr-split=component`: HTTP 200
- Vite transforms of `FindingCard.jsx`, `FindingSourceNotes.jsx`, `FindingActions.jsx` and `finding-presentation.js`: HTTP 200, compiled modules returned
- Existing English card literals search: no matches in the finding components or their presentation map
- This is development compilation evidence, not a production build or a signed-in interaction test; no publish performed

### Remaining untranslated Research presentation
- Finding cards: **no remaining fixed English presentation strings** for supported finding kinds/evidence states. Stored finding titles, details, source titles, source dates and URLs are intentionally not translated; unknown future kind values retain their stored fallback.
- `src/routes/_authed/research.jsx`: document title; six finding filters; project statuses; remaining-AI-actions line; new/start research actions; history heading and empty message; project metadata fallbacks/mode/count labels; select-project body; validate/export/delete actions; project-level source disclaimer; empty filtered list; success toasts and fallback errors
- `ResearchForm.jsx`: keyword-example placeholder; date-range choices; default project-name suffix; live/ideation option titles and explanations; Run research and Cancel actions
- `research-meta.js`: General web label; exported evidence labels remain English (not consumed by the localized finding card)
- Research server-supplied errors and generated/stored text were not audited or changed in this card-only pass

## Baseline
- Languages: en, de, es, it, ro, fr, pt, pl (8)
- Current canonical merged total: **1146 keys**, verified above
- Coverage: 100% in all eight locales; all existing validator checks pass
- Diagnostic endpoint `/api/i18n-health` remains admin-only

## Completed modules
1. App shell, navigation, dashboard, drafts, content, brands, campaigns, activity, ideas, research, studio shell, command center shell, media library.
2. **Publishing Queue** — page, job cards, filters, operations summary, scheduler strip, shared publishing vocabulary.
3. **Publishing Queue dialogs** — queue post, reschedule, reconcile, execution history, attempt-status vocabulary.
4. **Social Accounts** — capability names, connection scenarios, provider description and blocked reason. Freshness/approval sets have no rendered surface, so no keys needed.
5. **Integration Status** — `integrationStatus` namespace (50 keys).
6. **Calendar** — `calendar` namespace (22 keys); `CalendarMonth` already locale-aware via `useFormat`.
7. **Settings + Account management + Usage/quota** — `settings.jsx` was already fully localized (verified, no literals left); `AccountDeletionCard` localized with the `deletion` namespace (20 keys: consequences, typed confirmation, tracked-request result, errors, toasts); the missing-key diagnostic uses `i18nHealth.missingKeys` (1 key).
8. **Calendar shared content-meta labels** — `statusLabel` namespace (11 keys) wired into the status filter; platform names are proper nouns and need no translation.
9. **Shared content vocabulary (complete)** — `contentMeta` namespace (31 keys: 12 formats/content types, 8 objectives, 8 tones, 3 lengths) with a `slugify` helper in `content-meta.js` so stored English option values keep their identity while rendering translated labels. Wired into the Studio form (format, objective, tone, length selects), the content preview (`ContentSections`) and the content detail header. `StatusBadge` already resolved all statuses through the shared `status.*` vocabulary with the English meta label as fallback.
10. **Studio form chrome** — `studioForm` namespace (4 keys): review suffix, generating state, generate action, remaining-generations line.

## Remaining backlog (in priority order)
1. Batch 2 — AI Studio remaining controls, remaining Research page/form strings and project-level source explanations (finding cards complete), Facebook/Instagram previews, preview controls, command center plans/approval/recovery, interrupted execution states, remaining AI dialogs.
2. Batch 3 — public marketing site, authentication, registration, onboarding.
3. Batch 4 — notifications, activity descriptions, toasts, validation errors, server-supplied presentation messages, document titles, locale-aware formatting (`toLocaleString("en-US")`, `toLocaleDateString("en-GB")`), per-user language preference isolation.

## Current implementation position
Research Engine presentation and the Facebook/Instagram previews are complete in all eight locales. The latest verified checkpoint and actual before/after totals are at the top of this document.

## Verification results (last run)
Existing i18n validator passes with 1146 canonical keys; `/research` and `/media` returned 200 and all changed modules transformed successfully. See the exact evidence above; no other route was verified in this execution.

## Known defects
- Plan names (`plans.js`) still render English.
- `ideas.jsx` idea-status labels (`IDEA_STATUS[...].label`) and idea dialog platform/objective option labels still render English.
- `ResearchForm`/`BrandDialog`/`settings.jsx` language option labels are English endonyms by design (a language always shows its own name).
- Server-supplied notes (`vault.note`, readiness notes, `credential_strategy_label`, `last_error`, `ownership_action`) still English.
- Document titles are static English in every route `head()`.
- Batch 2, 3 and 4 outstanding.

## Exact next action
Next incomplete module: Command Center plan/approval/recovery presentation (`src/components/command/PlanCard.jsx`, `MessageList.jsx`), followed by the `media-meta.js` preview compatibility messages. Do not repeat the completed Research, finding-card or preview work, and do not repeat historical rollout reports.

## Rules honoured
No changes to authentication, visibility, tenant isolation, credential encryption, approval authorization, freshness protection, scheduler execution, storage reservations or publishing idempotency. Machine identifiers, database values, the server-side confirmation phrase and provider capability logic unchanged. No publishing of the app.
