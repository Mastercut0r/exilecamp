/**
 * Resolves the public URL for a passive tree icon file (e.g. `"avoidchilling.png"`),
 * respecting Vite's `BASE_URL` so deployments under a subpath work reliably.
 */
export function resolvePassiveIconUrl(
  iconFile: string | undefined,
  baseUrl: string = import.meta.env.BASE_URL,
): string | undefined {
  const trimmed = iconFile?.trim();
  if (!trimmed) return undefined;
  const normalizedBase = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  return `${normalizedBase}passive-icons/${encodeURIComponent(trimmed)}`;
}
