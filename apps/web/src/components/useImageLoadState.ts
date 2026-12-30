import { useCallback, useState } from "react";

export type ImageLoadStatus = "loading" | "loaded" | "fallback";

/**
 * Tracks an image's load status so icons can keep a zero-shift placeholder
 * visible until the artwork is ready, and permanently if it is missing or fails.
 */
export function useImageLoadState(url: string | undefined) {
  // Keyed by the exact URL so switching images resets without stale state.
  const [result, setResult] = useState<{
    readonly url: string;
    readonly status: "loaded" | "fallback";
  } | null>(null);

  const settle = useCallback(
    (status: "loaded" | "fallback") => {
      if (!url) return;
      setResult((prev) =>
        prev?.url === url && prev.status === status ? prev : { url, status },
      );
    },
    [url],
  );

  // Cached images can complete before React attaches the load handlers.
  const ref = useCallback(
    (img: HTMLImageElement | null) => {
      if (!img?.complete) return;
      settle(img.naturalWidth > 0 ? "loaded" : "fallback");
    },
    [settle],
  );

  const status: ImageLoadStatus = !url
    ? "fallback"
    : result?.url === url
      ? result.status
      : "loading";

  return {
    status,
    imageProps: {
      ref,
      src: url,
      onLoad: () => settle("loaded"),
      onError: () => settle("fallback"),
    },
  };
}
