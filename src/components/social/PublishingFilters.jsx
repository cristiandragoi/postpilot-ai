import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { JOB_STATUSES } from "@/lib/social/lifecycle";
import { useTranslation } from "@/i18n/LanguageProvider";

const RANGES = [
  { id: "all", labelKey: "publishing.anyDate" },
  { id: "24h", labelKey: "publishing.next24h" },
  { id: "7d", labelKey: "publishing.next7d" },
  { id: "past", labelKey: "publishing.past7d" },
];

export default function PublishingFilters({ filters, onChange, brands = [], platforms = [] }) {
  const t = useTranslation();
  const set = (patch) => onChange({ ...filters, ...patch });

  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <div className="relative min-w-[180px] flex-1">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={filters.search}
          onChange={(event) => set({ search: event.target.value })}
          placeholder={t("publishing.search")}
          aria-label={t("publishing.search")}
          className="h-8 pl-8 text-[12px]"
        />
      </div>

      <Select value={filters.status} onValueChange={(value) => set({ status: value })}>
        <SelectTrigger className="h-8 w-[168px] text-[12px]" aria-label={t("publishing.allStatuses")}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">{t("publishing.allStatuses")}</SelectItem>
          {JOB_STATUSES.map((status) => (
            <SelectItem key={status.id} value={status.id}>
              {t(`publishing.jobStatus.${status.id}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select value={filters.platform} onValueChange={(value) => set({ platform: value })}>
        <SelectTrigger className="h-8 w-[150px] text-[12px]" aria-label={t("publishing.allPlatforms")}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">{t("publishing.allPlatforms")}</SelectItem>
          {platforms.map((platform) => (
            <SelectItem key={platform.id} value={platform.id}>
              {platform.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select value={filters.brand} onValueChange={(value) => set({ brand: value })}>
        <SelectTrigger className="h-8 w-[150px] text-[12px]" aria-label={t("publishing.allBrands")}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">{t("publishing.allBrands")}</SelectItem>
          {brands.map((brand) => (
            <SelectItem key={brand.id} value={brand.id}>
              {brand.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select value={filters.range} onValueChange={(value) => set({ range: value })}>
        <SelectTrigger className="h-8 w-[150px] text-[12px]" aria-label={t("publishing.anyDate")}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {RANGES.map((range) => (
            <SelectItem key={range.id} value={range.id}>
              {t(range.labelKey)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}