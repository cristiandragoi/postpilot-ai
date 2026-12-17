import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { FolderPlus, ImageIcon, Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import PageHeader from "@/components/app/PageHeader";
import { useWorkspace } from "@/lib/WorkspaceContext";
import { listBrands } from "@/lib/server-fns";
import { bulkUpdateMedia, createFolder, deleteMediaAsset, listMedia } from "@/lib/media-fns";
import { useSignedMedia } from "@/hooks/useSignedMedia";
import MediaToolbar from "@/components/media/MediaToolbar";
import MediaCard from "@/components/media/MediaCard";
import MediaListRow from "@/components/media/MediaListRow";
import MediaDetailPanel from "@/components/media/MediaDetailPanel";
import MediaUploadDialog from "@/components/media/MediaUploadDialog";
import { useTranslation } from "@/i18n/LanguageProvider";

export const Route = createFileRoute("/_authed/media")({
  head: () => ({ meta: [{ title: "Media Library — PostPilot" }] }),
  component: MediaLibraryPage,
});

const DEFAULT_FILTERS = {
  search: "",
  folder_id: "all",
  brand_id: "all",
  file_type: "all",
  favorite: false,
  archived: false,
  sort: "-created_date",
};

function MediaLibraryPage() {
  const t = useTranslation();
  const { workspace } = useWorkspace();
  const workspaceId = workspace?.id;
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [search, setSearch] = useState("");
  const [view, setView] = useState("grid");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [brands, setBrands] = useState([]);
  const [selected, setSelected] = useState([]);
  const [detail, setDetail] = useState(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [folderOpen, setFolderOpen] = useState(false);
  const [folderName, setFolderName] = useState("");
  const [bulkKind, setBulkKind] = useState("");
  const [bulkValue, setBulkValue] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setSearch(filters.search), 300);
    return () => clearTimeout(timer);
  }, [filters.search]);

  const load = useCallback(async () => {
    if (!workspaceId) return;
    setLoading(true);
    setError("");
    try {
      const result = await listMedia({
        data: {
          workspace_id: workspaceId,
          folder_id: filters.folder_id === "all" ? undefined : filters.folder_id,
          brand_id: filters.brand_id === "all" ? undefined : filters.brand_id,
          file_type: filters.file_type === "all" ? undefined : filters.file_type,
          favorite: filters.favorite || undefined,
          archived: filters.archived,
          search: search || undefined,
          sort: filters.sort,
          limit: 60,
        },
      });
      setData(result);
    } catch (e) {
      setError(e?.message ?? t("media.loadError"));
    } finally {
      setLoading(false);
    }
  }, [workspaceId, filters.folder_id, filters.brand_id, filters.file_type, filters.favorite, filters.archived, filters.sort, search]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!workspaceId) return;
    listBrands({ data: { workspace_id: workspaceId } })
      .then(setBrands)
      .catch(() => setBrands([]));
  }, [workspaceId]);

  const assets = data?.assets ?? [];
  const folders = data?.folders ?? [];
  const storage = data?.storage ?? { used: 0, limit: 1, label: "512 MB" };
  const urls = useSignedMedia(workspaceId, assets.map((a) => a.id));

  const toggle = (id) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]));

  const favorite = async (asset) => {
    try {
      await bulkUpdateMedia({ data: { workspace_id: workspaceId, ids: [asset.id], patch: { favorite: !asset.favorite } } });
      load();
    } catch (e) {
      toast.error(e?.message ?? t("common.error"));
    }
  };

  const applyBulk = async (patch) => {
    try {
      await bulkUpdateMedia({ data: { workspace_id: workspaceId, ids: selected, patch } });
      toast.success(t("media.updatedToast", { count: selected.length }));
      setSelected([]);
      load();
    } catch (e) {
      toast.error(e?.message ?? t("common.error"));
    }
  };

  const removeSelected = async () => {
    const failures = [];
    for (const id of selected) {
      try {
        await deleteMediaAsset({ data: { workspace_id: workspaceId, id } });
      } catch (e) {
        failures.push(e?.message ?? t("common.error"));
      }
    }
    if (failures.length) toast.error(failures[0]);
    else toast.success(t("media.deletedToast", { count: selected.length }));
    setSelected([]);
    setConfirmDelete(false);
    load();
  };

  const addFolder = async () => {
    try {
      await createFolder({ data: { workspace_id: workspaceId, name: folderName.trim() } });
      setFolderOpen(false);
      setFolderName("");
      toast.success(t("media.folderCreated"));
      load();
    } catch (e) {
      toast.error(e?.message ?? t("common.error"));
    }
  };

  const empty = !loading && assets.length === 0;
  const filtered =
    filters.search || filters.folder_id !== "all" || filters.brand_id !== "all" || filters.file_type !== "all" || filters.favorite || filters.archived;

  return (
    <div>
      <PageHeader
        title={t("media.title")}
        description={t("media.subtitle")}
        actions={
          <Button size="sm" variant="outline" onClick={() => setFolderOpen(true)}>
            <FolderPlus className="mr-1.5 size-3.5" />
            {t("media.newFolder")}
          </Button>
        }
      />

      <MediaToolbar
        filters={filters}
        onChange={setFilters}
        view={view}
        onView={setView}
        brands={brands}
        folders={folders}
        storage={storage}
        selectionCount={selected.length}
        onUpload={() => setUploadOpen(true)}
        onBulk={(kind) => {
          if (kind === "favorite") return applyBulk({ favorite: true });
          if (kind === "archive") return setConfirmArchive(true);
          if (kind === "delete") return setConfirmDelete(true);
          setBulkKind(kind);
          setBulkValue("");
        }}
      />

      <div className="mt-4">
        {error && (
          <Card className="border-destructive/30 bg-destructive/5 p-4">
            <p className="text-[12px] text-destructive">{error}</p>
            <Button size="sm" variant="outline" className="mt-2" onClick={load}>
              {t("common.retry")}
            </Button>
          </Card>
        )}

        {loading && !data && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="aspect-[4/3] w-full rounded-xl" />
            ))}
          </div>
        )}

        {empty && (
          <Card className="flex flex-col items-center gap-3 px-6 py-12 text-center">
            <div className="flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary">
              <ImageIcon className="size-5" />
            </div>
            <div>
              <p className="text-sm font-medium">
                {filtered ? t("media.emptyFiltered") : t("media.emptyLibrary")}
              </p>
              <p className="mt-1 text-[12px] text-muted-foreground">
                {filtered ? t("media.emptyFilteredHint") : t("media.emptyLibraryHint")}
              </p>
            </div>
            {filtered ? (
              <Button size="sm" variant="outline" onClick={() => setFilters(DEFAULT_FILTERS)}>
                {t("media.clearFilters")}
              </Button>
            ) : (
              <Button size="sm" onClick={() => setUploadOpen(true)}>
                <Upload className="mr-1.5 size-3.5" />
                {t("media.uploadMedia")}
              </Button>
            )}
          </Card>
        )}

        {!empty && !error && view === "grid" && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {assets.map((asset) => (
              <MediaCard
                key={asset.id}
                asset={asset}
                url={urls[asset.id]}
                selected={selected.includes(asset.id)}
                onToggle={toggle}
                onOpen={setDetail}
                onFavorite={favorite}
              />
            ))}
          </div>
        )}

        {!empty && !error && view === "list" && (
          <div className="space-y-1.5">
            {assets.map((asset) => (
              <MediaListRow
                key={asset.id}
                asset={asset}
                url={urls[asset.id]}
                selected={selected.includes(asset.id)}
                onToggle={toggle}
                onOpen={setDetail}
                onFavorite={favorite}
              />
            ))}
          </div>
        )}

        {loading && data && (
          <p className="mt-3 flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <Loader2 className="size-3 animate-spin" />
            {t("media.refreshing")}
          </p>
        )}
      </div>

      <MediaUploadDialog
        open={uploadOpen}
        onOpenChange={setUploadOpen}
        workspaceId={workspaceId}
        brands={brands}
        folders={folders}
        onUploaded={load}
      />

      {detail && (
        <MediaDetailPanel
          asset={detail}
          url={urls[detail.id]}
          workspaceId={workspaceId}
          brands={brands}
          folders={folders}
          onClose={() => setDetail(null)}
          onChanged={(updated) => {
            setDetail(updated);
            load();
          }}
          onDeleted={() => {
            setDetail(null);
            load();
          }}
        />
      )}

      <Dialog open={folderOpen} onOpenChange={setFolderOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("media.newFolder")}</DialogTitle>
          </DialogHeader>
          <div>
            <Label className="text-[12px]">{t("media.folderName")}</Label>
            <Input value={folderName} onChange={(e) => setFolderName(e.target.value)} maxLength={60} />
          </div>
          <DialogFooter>
            <Button size="sm" variant="ghost" onClick={() => setFolderOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button size="sm" onClick={addFolder} disabled={!folderName.trim()}>
              {t("media.createFolder")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!bulkKind} onOpenChange={(open) => (!open ? setBulkKind("") : null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{bulkKind === "folder" ? t("media.moveToFolder") : t("media.assignBrand")}</DialogTitle>
          </DialogHeader>
          <Select value={bulkValue} onValueChange={setBulkValue}>
            <SelectTrigger aria-label={bulkKind === "folder" ? t("media.targetFolder") : t("media.targetBrand")}>
              <SelectValue
                placeholder={bulkKind === "folder" ? t("media.chooseFolder") : t("media.chooseBrand")}
              />
            </SelectTrigger>
            <SelectContent>
              {bulkKind === "folder" ? (
                <>
                  <SelectItem value="none">{t("media.unfiled")}</SelectItem>
                  {folders.map((f) => (
                    <SelectItem key={f.id} value={f.id}>
                      {f.name}
                    </SelectItem>
                  ))}
                </>
              ) : (
                <>
                  <SelectItem value="shared">{t("media.shared")}</SelectItem>
                  {brands.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.name}
                    </SelectItem>
                  ))}
                </>
              )}
            </SelectContent>
          </Select>
          <DialogFooter>
            <Button size="sm" variant="ghost" onClick={() => setBulkKind("")}>
              {t("common.cancel")}
            </Button>
            <Button
              size="sm"
              disabled={!bulkValue}
              onClick={() => {
                const patch =
                  bulkKind === "folder"
                    ? { folder_id: bulkValue === "none" ? "" : bulkValue }
                    : { brand_id: bulkValue === "shared" ? "" : bulkValue };
                setBulkKind("");
                applyBulk(patch);
              }}
            >
              {t("common.apply")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmArchive} onOpenChange={setConfirmArchive}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("media.archiveTitle", { count: selected.length })}</AlertDialogTitle>
            <AlertDialogDescription>{t("media.archiveBody")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setConfirmArchive(false);
                applyBulk({ archived: true });
              }}
            >
              {t("media.archive")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("media.deleteTitle", { count: selected.length })}</AlertDialogTitle>
            <AlertDialogDescription>{t("media.deleteBody")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={removeSelected} className="bg-destructive text-destructive-foreground">
              {t("common.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}