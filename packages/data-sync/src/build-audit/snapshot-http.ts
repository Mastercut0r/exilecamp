import { setTimeout as sleep } from "node:timers/promises";

export class FetchFailure extends Error {}

export const maxBytes = 16 * 1024 * 1024;

// Only for an explicitly authorized export file. Never follow a redirect to a profile API.
export async function download(url: URL, request = fetch, wait = sleep): Promise<string> {
  const host = url.hostname.replace(/\.+$/, "");
  if (url.protocol !== "https:" || url.username || url.password || /(^|\.)poe\.ninja$/.test(host)) {
    throw new FetchFailure("Only authorized HTTPS snapshots outside poe.ninja are supported.");
  }

  for (let attempt = 1; attempt <= 3; attempt++) {
    let delay = attempt * 1000;
    try {
      const response = await request(url, { redirect: "error", signal: AbortSignal.timeout(10000) });
      if (response.ok && response.body) {
        const chunks: Uint8Array[] = [];
        let size = 0;
        for await (const chunk of response.body) {
          size += chunk.length;
          if (size > maxBytes) throw new FetchFailure("Snapshot exceeds 16 MiB.");
          chunks.push(chunk);
        }
        return Buffer.concat(chunks).toString("utf8");
      }
      void response.body?.cancel().catch(() => {});
      if (response.status === 403) throw new FetchFailure("Snapshot access denied (403).");
      if (response.status === 429) {
        const retry = response.headers.get("retry-after");
        if (retry !== null) {
          const ms = /^\d+$/.test(retry) ? Number(retry) * 1000 : Date.parse(retry) - Date.now();
          if (!Number.isFinite(ms) || ms > 60000) throw new FetchFailure("Rate limited (429). Retry later.");
          delay = Math.max(delay, ms);
        }
        if (attempt === 3) throw new FetchFailure("Rate limited (429). Retry later.");
      } else if (response.status < 500) {
        throw new FetchFailure("Snapshot request failed.");
      }
    } catch (error) {
      if (error instanceof FetchFailure) throw error;
      // Never forward network diagnostics containing the URL.
    }
    if (attempt < 3) await wait(delay);
  }
  throw new FetchFailure("Snapshot unavailable after three attempts.");
}
