import { useI18n } from "@/i18n/LanguageProvider";

export default function FindingSourceNotes({ finding, evidence, blockedLink }) {
  const { t, format } = useI18n();
  const timestamp = (value) => format.dateTime(value, { timeZone: "UTC" }) || "—";
  return (
    <>
      <p className="mt-1.5 text-[10.5px] text-muted-foreground">
        {t(evidence.hintKey)}{" "}
        {finding.source_date ? `${t("research.finding.published", { date: finding.source_date })} ` : ""}
        {t("research.finding.retrieved", { date: timestamp(finding.retrieved_at) })}
      </p>
      {blockedLink && (
        <p className="mt-1 text-[10.5px] font-medium text-destructive">
          {t("research.finding.blockedLink")}
        </p>
      )}
      {finding.source_status === "valid" && finding.source_checked_at && (
        <p className="mt-1 text-[10.5px] text-muted-foreground">
          {t("research.finding.linkChecked", { date: timestamp(finding.source_checked_at) })}
        </p>
      )}
      {finding.duplicate_of ? (
        <p className="mt-1 text-[10.5px] text-muted-foreground">
          {t("research.finding.duplicate")}
        </p>
      ) : null}
    </>
  );
}