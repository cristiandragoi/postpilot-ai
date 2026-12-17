# PostPilot AI — Internationalization Progress

## Latest verified checkpoint — 2026-12-14 — Research Engine + Facebook/Instagram previews
- Authoritative detailed record: `src/I18N_PROGRESS.md`, latest section at the top; module summaries further below are not current acceptance evidence
- Scope: remaining Research page controls, research form controls, filters, project history, statuses, metadata labels, project disclaimer and evidence-limitation wording, date-range and mode options, empty/loading states and accessibility labels; then the Facebook, Instagram and preview dispatcher components. Nothing outside those files was touched.
- Files modified: `src/routes/_authed/research.jsx`, `src/components/research/ResearchForm.jsx`, `src/components/preview/PlatformPreview.jsx`, `src/components/preview/FacebookPreview.jsx`, `src/components/preview/InstagramPreview.jsx`, all eight `src/i18n/locales/ai/*.json`, both checkpoint documents. Added `src/components/research/research-presentation.js`.
- New keys: **63** — 43 under `research.*` (`form.keywordsPlaceholder/run/cancel`, 21 `page.*`, 7 `filters.*`, 4 `status.*`, 4 `range.*`, 4 `mode.*`) and 20 under `preview.*`.
- Existing `/api/i18n-health` validator: HTTP 200, `ok: true`; canonical keys **1083 -> 1146**. en/de/es/it/fr/pt 1083 -> 1146; ro 1084 -> 1147; pl 1085 -> 1148. Every locale: 0 missing, 0 obsolete, 0 empty, 0 placeholder mismatches, 0 plural errors, 100 % coverage.
- Route verification: `/research` HTTP 200; `/media` HTTP 200 (preview consumer). Development transforms HTTP 200 for the Research route entry, its lazy component, `ResearchForm`, `research-presentation` and all three preview components; no console errors returned.
- Preserved: AI-reported source versus hypothesis wording unchanged; stored `date_range` values stay English while only the label translates; no stored findings, generated content, source metadata, authorization, AI quotas or business logic modified.
- Deferred by instruction to Batch 4: document titles, centralized toasts, server errors and fallback error strings.
- Remaining Research English: `research-meta.js` `General web` label and its unused `EVIDENCE_LABEL` map; the generated default project-name suffix; project error text supplied by the server.
- Remaining preview English: `media-meta.js` `postShape` and `mediaCompatibility` messages.
- Exact next incomplete module: Command Center plan/approval/recovery presentation (`src/components/command/PlanCard.jsx` and `MessageList.jsx`).
- No production build, signed-in interaction test or publish performed.

## Previous verified checkpoint — 2026-12-14 — Research finding cards
- Authoritative detailed checkpoint: `src/I18N_PROGRESS.md`, latest section at the top; historical module summaries below are not current acceptance evidence
- Changed only finding-card presentation, eight AI locale dictionaries and checkpoint documents
- Updated `src/components/research/FindingCard.jsx`; added `FindingSourceNotes.jsx`, `FindingActions.jsx`, `finding-presentation.js` in the same directory
- Added 24 `research.finding.*` keys per locale (192 entries across en/de/es/it/ro/fr/pt/pl)
- Existing `/api/i18n-health` validator: HTTP 200, `ok: true` before and after; canonical keys **1059 -> 1083**
- en/de/es/it/fr/pt: 1059 -> 1083; ro: 1060 -> 1084; pl: 1061 -> 1085; all report zero missing/obsolete/empty/placeholder/plural issues and 100% coverage
- `/research`: HTTP 200; development transforms of the route entry, its lazy component and all four finding presentation modules: HTTP 200, no console errors returned
- No production build, signed-in interaction test or publish performed
- Finding cards: no fixed English presentation strings remain for supported states; stored/generated finding text and source metadata remain verbatim
- Remaining Research work: page/form controls, filters, project history/status/metadata, project-level source disclaimer, toasts, fallback errors and document title; exact inventory and all new key names are in the authoritative checkpoint

## Historical baseline (superseded)
- Languages: en, de, es, it, ro, fr, pt, pl (8)
- Keys at historical checkpoint: **971**
- Historical coverage: 100 % in all eight locales

## Completed modules
1. App shell, navigation, dashboard, drafts, content, brands, campaigns, activity, ideas, research, studio, command center shell, media library.
2. **Publishing Queue** — page, job cards, filters, operations summary, scheduler strip, shared publishing vocabulary.
3. **Publishing Queue dialogs** — queue post, reschedule, reconcile, execution history, attempt-status vocabulary.
4. **Social Accounts** — `ConnectionCard` capability names, `ConnectSimulationDialog` connection scenarios and descriptions, `ProviderCard` provider description and blocked reason. Capability vocabulary (13 operations) and provider texts added. Freshness and approval state sets verified to have **no rendered surface** (no JSX consumer), so no keys are required.

5. **Integration Status** — own `integrationStatus` namespace (50 keys): header, readiness card, credential vault, scheduler, publishing flag, provider matrix, workflow consumption table, account totals, checked-at strip and refresh. Document title left for Batch D.

## Remaining modules (in order)
1. Calendar (8 literals + scheduling dialogs).
3. Settings — account, subscription, usage, quotas, account deletion.
4. Remaining Batch A — content preview, research cards, studio vocabularies, command center controls.
5. Batch C — marketing site, auth, registration, onboarding.
6. Batch D — notifications, activity descriptions, toasts, validation errors, server messages, document titles, locale formatting.
7. Final full-application localization audit.

## Current implementation position
Research finding-card localization complete; see the latest verified checkpoint above. Older module lists below do not describe this execution.

## Verification results (last run)
- `/api/i18n-health`: ok, 1146 canonical keys, 8/8 locales 100 %, 0 missing, 0 obsolete, 0 empty, 0 placeholder mismatches.
- `/research`: 200. `/media`: 200. Transforms of the Research route and all preview components: 200.
- Historical run: `/publishing`: 200. `/social`: 200. `/integration-status`: 200.
- No residual library-label reads in the localized social components; remaining `.label` usages are brand/platform names (proper nouns, intentionally untranslated).
- Integration Status page: no residual English presentation literals; only server-supplied notes and the `REAL_PUBLISHING_ENABLED` env name remain verbatim.

## Known defects
- Calendar (8 literals) still English.
- Settings, subscription/usage/quota, account deletion untouched.
- Batch A remainder, Batch C, Batch D outstanding.
- `connection.credential_strategy_label` and `last_error` render server-supplied English (Batch D: user-facing server messages).
- Minor: ro/pl report 1–2 keys above the English baseline while obsolete is 0 (nested-group counting artifact).

## Exact next action
Localize the Command Center plan, approval and recovery presentation in `src/components/command/PlanCard.jsx` and `MessageList.jsx` (plan status labels, step labels, recovery actions, approval copy), then the remaining preview compatibility messages in `src/lib/media-meta.js`. Do not repeat the completed Research or finding-card work.

## Rules honoured
No changes to authentication, visibility, tenant isolation, credential encryption, approval authorization, freshness protection, scheduler execution, storage reservations or publishing idempotency. Machine identifiers, database values and provider capability logic unchanged. No publishing of the app.
