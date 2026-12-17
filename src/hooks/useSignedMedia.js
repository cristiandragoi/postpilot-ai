import { useEffect, useRef, useState } from "react";
import { signMedia } from "@/lib/media-fns";

/**
 * Resolves short-lived signed URLs for a set of assets.
 *
 * Signed URLs expire, so they are cached per asset id and re-requested in batches of
 * at most 24 rather than per card. A failed batch leaves the tile in its placeholder
 * state instead of breaking the grid.
 */
export function useSignedMedia(workspaceId, ids = []) {
  const [urls, setUrls] = useState({});
  const cache = useRef({});
  const key = ids.join(",");

  useEffect(() => {
    if (!workspaceId || !ids.length) return;
    const missing = ids.filter((id) => id && !cache.current[id]);
    if (!missing.length) return;
    let alive = true;
    signMedia({ data: { workspace_id: workspaceId, ids: missing.slice(0, 24) } })
      .then((result) => {
        if (!alive) return;
        cache.current = { ...cache.current, ...result.urls };
        setUrls((prev) => ({ ...prev, ...result.urls }));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [workspaceId, key]);

  return urls;
}

/** One-off signing for a download or a single large preview. */
export async function signedUrlFor(workspaceId, id) {
  const result = await signMedia({ data: { workspace_id: workspaceId, ids: [id] } });
  return result.urls[id] ?? "";
}