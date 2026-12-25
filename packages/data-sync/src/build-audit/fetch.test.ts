import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchBuilds } from "./fetch.js";
import { download } from "./snapshot-http.js";

const args = ["--league", "Standard", "--snapshot", "2026-01-01T00:00:00Z", "--limit", "2"];
const local = [...args, "--source", "local", "--offline"];
const https = [...args, "--source", "https"];
const url = new URL("https://example.invalid/snapshot");
const one = Buffer.from("sample one").toString("base64url");
const two = Buffer.from("sample two").toString("base64url");
let root: string;
let cache: string;
let file: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "audit-"));
  cache = join(root, "cache");
  file = join(root, "input");
});
afterEach(async () => rm(root, { recursive: true, force: true }));

describe("private build snapshots", () => {
  it("counts partial failures, strips extra fields and reuses a snapshot offline", async () => {
    const body = JSON.stringify({
      league: "Standard", roster_size: 305, snapshot_version: "0646-20260804-18501",
      builds: [null, { pob_export: one, account: "private" }, { pob_export: one + "==" },
        { pob_export: two }, { pob_export: "!" }],
    });
    const request = vi.fn<typeof fetch>().mockResolvedValue(new Response(body));
    const report = await fetchBuilds(https, cache, url.href, request);
    expect(report).toMatchObject({ available: 5, invalid: 2, duplicates: 1, selected: 2,
      population: 305, version: "0646-20260804-18501", cacheHit: false });
    const dir = join(cache, (await readdir(cache))[0]!);
    const raw = await readFile(join(dir, "snapshot.json"), "utf8");
    expect(raw).not.toContain("private");
    expect(JSON.parse(raw).cases).toMatchObject([
      { caseId: "case-000001", code: one }, { caseId: "case-000002", code: two },
    ]);
    const manifest = await readFile(join(dir, "manifest.json"), "utf8");
    expect(manifest).not.toContain(one);
    expect(manifest).not.toContain("private");
    expect(await fetchBuilds([...https, "--offline"], cache, undefined, request))
      .toEqual({ ...report, cacheHit: true });
    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith(url, { signal: expect.any(AbortSignal), redirect: "error" });
  });

  it("limits unique lines in order and refuses conflicting local data", async () => {
    await writeFile(file, [one, "", one, two, one + "AA"].join("\r\n"));
    const request = vi.fn<typeof fetch>();
    const input = [...local, "--file", file];
    expect(await fetchBuilds(input, cache, undefined, request)).toMatchObject({
      available: 4, duplicates: 1, selected: 2, population: null,
    });
    expect((await fetchBuilds(local, cache, undefined, request)).cacheHit).toBe(true);
    await writeFile(file, two);
    await expect(fetchBuilds(input, cache, undefined, request)).rejects.toThrow("different data");
    expect(request).not.toHaveBeenCalled();
  });

  it.each([
    ['{"changed":[]}', "Invalid snapshot"],
    ['{"builds":[{"changed":"private"}]}', "No usable exports"],
    ['{"league":"Hardcore","builds":[]}', "metadata mismatch"],
    ['{"scraped_at":"2025-01-01T00:00:00Z","builds":[]}', "metadata mismatch"],
  ])("rejects schema or metadata drift", async (body, message) => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(new Response(body));
    await expect(fetchBuilds(https, cache, url.href, request)).rejects.toThrow(message);
    expect(await readdir(root)).toEqual([]);
  });

  it("never sends requests for offline misses or internal APIs", async () => {
    const request = vi.fn<typeof fetch>();
    await expect(fetchBuilds([...https, "--offline"], cache, url.href, request)).rejects.toThrow("missing");
    await expect(fetchBuilds(local, cache, undefined, request)).rejects.toThrow("missing");
    await expect(fetchBuilds([...args, "--source", "poe.ninja"], cache, undefined, request))
      .rejects.toThrow("selection");
    await expect(fetchBuilds(https, cache, "https://www.poe.ninja./", request)).rejects.toThrow("authorized");
    expect(request).not.toHaveBeenCalled();
  });
});

describe("authorized snapshot transport", () => {
  it("respects Retry-After, backs off after a transient failure and then succeeds", async () => {
    const request = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 429, headers: { "Retry-After": "9" } }))
      .mockRejectedValueOnce(new Error("private"))
      .mockResolvedValueOnce(new Response(one));
    const wait = vi.fn().mockResolvedValue(undefined);
    expect(await download(url, request, wait)).toBe(one);
    expect(wait.mock.calls).toEqual([[9000], [2000]]);
  });

  it.each([[403, 1], [429, 1], [503, 3]])("bounds attempts for %i", async (status, attempts) => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(null, { status, headers: { "Retry-After": "3600" } }),
    );
    await expect(download(url, request, vi.fn())).rejects.toThrow();
    expect(request).toHaveBeenCalledTimes(attempts);
  });
});
