import { Archive, FolderInput, LayoutGrid, List, Search, Star, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { formatBytes } from "@/lib/media-meta";
import { useTranslation } from "@/i18n/LanguageProvider";

const SORTS = [
  { id: "-created_date", key: "sortNewest" },
  { id: "created_date", key: "sortOldest" },
  { id: "display_name", key: "sortName" },
  { id: "-size_bytes", key: "sortLargest" },
  { id: "-last_used_at", key: "sortRecent" },
];

/** Search, filters, sort and view controls for the media library. */
export default function MediaToolbar({
  filters,
  onChange,
  view,
  onView,
  brands,
  folders,
  storage,
  selectionCount,
  onUpload,
  onBulk,
}) {
  const t = useTranslation();
  const set = (key) => (value) => onChange({ ...filters, [key]: value });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[180px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={filters.search}
            onChange={(e) => set("search")(e.target.value)}
            placeholder={t("media.searchPlaceholder")}
            className="pl-8"
            aria-label={t("media.searchLabel")}
          />
        </div>
        <Button size="sm" onClick={onUpload}>
          <Upload className="mr-1.5 size-3.5" />
          {t("common.upload")}
        </Button>
        <div className="flex overflow-hidden rounded-md border">
          <button
            type="button"
            onClick={() => onView("grid")}
            aria-label={t("media.gridView")}
            aria-pressed={view === "grid"}
            className={`px-2 py-1.5 ${view === "grid" ? "bg-accent text-accent-foreground" : "text-muted-foreground"}`}
          >
            <LayoutGrid className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onView("list")}
            aria-label={t("media.listView")}
            aria-pressed={view === "list"}
            className={`px-2 py-1.5 ${view === "list" ? "bg-accent text-accent-foreground" : "text-muted-foreground"}`}
          >
            <List className="size-3.5" />
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Select value={filters.folder_id} onValueChange={set("folder_id")}>
          <SelectTrigger className="h-8 w-[150px] text-[12px]" aria-label={t("media.allFolders")}>
            <SelectValue placeholder={t("media.allFolders")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("media.allFolders")}</SelectItem>
            <SelectItem value="root">{t("media.unfiled")}</SelectItem>
            {folders.map((f) => (
              <SelectItem key={f.id} value={f.id}>
                {f.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={filters.brand_id} onValueChange={set("brand_id")}>
          <SelectTrigger className="h-8 w-[150px] text-[12px]" aria-label={t("media.allBrands")}>
            <SelectValue placeholder={t("media.allBrands")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("media.allBrands")}</SelectItem>
            {brands.map((b) => (
              <SelectItem key={b.id} value={b.id}>
                {b.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={filters.file_type} onValueChange={set("file_type")}>
          <SelectTrigger className="h-8 w-[120px] text-[12px]" aria-label={t("media.allTypes")}>
            <SelectValue placeholder={t("media.allTypes")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("media.allTypes")}</SelectItem>
            <SelectItem value="image">{t("media.images")}</SelectItem>
            <SelectItem value="video">{t("media.videos")}</SelectItem>
          </SelectContent>
        </Select>

        <Select value={filters.sort} onValueChange={set("sort")}>
          <SelectTrigger className="h-8 w-[150px] text-[12px]" aria-label={t("media.sortNewest")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {SORTS.map((s) => (
              <SelectItem key={s.id} value={s.id}>
                {t(`media.${s.key}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Button
          size="sm"
          variant={filters.favorite ? "secondary" : "outline"}
          onClick={() => set("favorite")(!filters.favorite)}
          aria-pressed={filters.favorite}
        >
          <Star className={`mr-1.5 size-3.5 ${filters.favorite ? "fill-amber-400 text-amber-500" : ""}`} />
          {t("media.favorites")}
        </Button>

        <Button
          size="sm"
          variant={filters.archived ? "secondary" : "outline"}
          onClick={() => set("archived")(!filters.archived)}
          aria-pressed={filters.archived}
        >
          <Archive className="mr-1.5 size-3.5" />
          {t("media.archived")}
        </Button>

        <span className="ml-auto text-[11px] text-muted-foreground">
          {t("media.storageUsed", { used: formatBytes(storage.used), limit: storage.label })}
        </span>
      </div>

      {selectionCount > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-accent/40 px-3 py-2">
          <Badge variant="secondary">{t("media.selected", { count: selectionCount })}</Badge>
          <Button size="sm" variant="outline" onClick={() => onBulk("folder")}>
            <FolderInput className="mr-1.5 size-3.5" />
            {t("media.moveToFolder")}
          </Button>
          <Button size="sm" variant="outline" onClick={() => onBulk("brand")}>
            {t("media.assignBrand")}
          </Button>
          <Button size="sm" variant="outline" onClick={() => onBulk("favorite")}>
            <Star className="mr-1.5 size-3.5" />
            {t("media.favorite")}
          </Button>
          <Button size="sm" variant="outline" onClick={() => onBulk("archive")}>
            <Archive className="mr-1.5 size-3.5" />
            {t("media.archive")}
          </Button>
          <Button size="sm" variant="outline" onClick={() => onBulk("delete")}>
            <Trash2 className="mr-1.5 size-3.5" />
            {t("common.delete")}
          </Button>
        </div>
      )}
    </div>
  );
}