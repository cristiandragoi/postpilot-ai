import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Building2, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import PageHeader from "@/components/app/PageHeader";
import EmptyState from "@/components/app/EmptyState";
import BrandDialog from "@/components/app/BrandDialog";
import { useWorkspace } from "@/lib/WorkspaceContext";
import { deleteBrand, listBrands } from "@/lib/server-fns";
import { useTranslation } from "@/i18n/LanguageProvider";

export const Route = createFileRoute("/_authed/brands")({
  head: () => ({ meta: [{ title: "Brands — PostPilot" }] }),
  component: BrandsPage,
});

function BrandsPage() {
  const t = useTranslation();
  const { workspace, loading } = useWorkspace();
  const [brands, setBrands] = useState(null);
  const [dialog, setDialog] = useState({ open: false, brand: null });
  const [error, setError] = useState("");

  const refresh = () => {
    if (!workspace?.id) return;
    listBrands({ data: { workspace_id: workspace.id } })
      .then(setBrands)
      .catch((e) => setError(e?.message ?? t("brands.loadError")));
  };

  useEffect(() => {
    refresh();
  }, [workspace?.id]);

  const remove = async (brand) => {
    if (!window.confirm(t("brands.deleteConfirm", { name: brand.name }))) return;
    try {
      await deleteBrand({ data: { id: brand.id, workspace_id: workspace.id } });
      refresh();
    } catch (e) {
      setError(e?.message ?? t("brands.deleteError"));
    }
  };

  if (loading || brands === null) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-44 rounded-2xl" />
        ))}
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title={t("brands.title")}
        description={t("brands.description")}
        actions={
          <Button size="sm" className="rounded-full" onClick={() => setDialog({ open: true, brand: null })}>
            <Plus className="mr-1 size-3.5" />
            {t("brands.newBrand")}
          </Button>
        }
      />

      {error && (
        <p className="mb-4 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-[12px] text-destructive">
          {error}
        </p>
      )}

      {brands.length === 0 ? (
        <EmptyState
          icon={Building2}
          title={t("brands.empty.title")}
          body={t("brands.empty.body")}
          action={
            <Button onClick={() => setDialog({ open: true, brand: null })}>
              <Plus className="mr-1.5 size-4" />
              {t("brands.empty.cta")}
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {brands.map((brand) => (
            <Card key={brand.id} className="group relative flex flex-col transition-shadow hover:shadow-md">
              <CardContent className="flex flex-1 flex-col p-5">
                <div className="flex items-start gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 font-display text-sm font-semibold text-primary">
                    {brand.name.slice(0, 2).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-sm font-semibold">{brand.name}</p>
                    <p className="truncate text-[11px] text-muted-foreground">{brand.industry || t("brands.noIndustry")}</p>
                  </div>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" className="size-7 shrink-0" aria-label={t("brands.actions")}>
                        <MoreHorizontal className="size-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => setDialog({ open: true, brand })}>
                        <Pencil className="mr-2 size-3.5" />
                        {t("common.edit")}
                      </DropdownMenuItem>
                      <DropdownMenuItem className="text-destructive" onClick={() => remove(brand)}>
                        <Trash2 className="mr-2 size-3.5" />
                        {t("common.delete")}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>

                <p className="mt-3 line-clamp-2 text-[12.5px] leading-relaxed text-muted-foreground">
                  {brand.description || t("brands.noDescription")}
                </p>

                <div className="mt-3 flex flex-wrap gap-1">
                  {(brand.content_pillars ?? []).slice(0, 3).map((p) => (
                    <span key={p} className="rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">
                      {p}
                    </span>
                  ))}
                  {!brand.content_pillars?.length && (
                    <span className="text-[10px] text-muted-foreground">{t("brands.noPillars")}</span>
                  )}
                </div>

                <div className="mt-4 flex items-center gap-2 border-t border-border pt-3">
                  <span className="text-[11px] text-muted-foreground">
                    {brand.tone_of_voice ? brand.tone_of_voice.slice(0, 42) : t("brands.noTone")}
                  </span>
                  <Button asChild size="sm" variant="ghost" className="ml-auto h-7 text-[11px]">
                    <Link to="/studio" search={{ brand: brand.id }}>
                      {t("brands.generate")}
                    </Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {dialog.open && (
        <BrandDialog
          key={dialog.brand?.id ?? "new"}
          open={dialog.open}
          onOpenChange={(open) => setDialog({ open, brand: open ? dialog.brand : null })}
          brand={dialog.brand}
          workspaceId={workspace.id}
          onSaved={refresh}
        />
      )}
    </div>
  );
}