import { createFileRoute } from "@tanstack/react-router";
import { translationCoverage, validateLocales } from "@/i18n";
import { requireUserRoute } from "@/lib/auth-middleware";

/**
 * Repeatable localization health check.
 *
 * Read-only and safe to call at any time: it reports dictionary structure only
 * (missing keys, obsolete keys, empty values, placeholder mismatches, plural forms)
 * and the per-language coverage against the English source. It contains no user data,
 * no secrets and no workspace information.
 */
export const Route = createFileRoute("/api/i18n-health")({
  server: {
    middleware: [requireUserRoute],
    handlers: {
      GET: async ({ context }) => {
        if (context.user?.role !== "admin") {
          return Response.json({ error: "forbidden" }, { status: 403 });
        }
        const report = validateLocales();
        return Response.json(
          {
            ok: report.ok,
            englishKeys: report.englishKeys,
            pluralGroups: report.pluralGroups,
            languages: report.languages,
            coverage: translationCoverage(),
            issues: report.issues.slice(0, 200),
            issueCount: report.issues.length,
          },
          { headers: { "cache-control": "no-store" } },
        );
      },
    },
  },
});