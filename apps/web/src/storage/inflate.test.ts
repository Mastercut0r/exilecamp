import { deflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { inflateText } from "./inflate";

const compress = (data: string | Uint8Array) => new Uint8Array(deflateSync(data));

describe("inflateText", () => {
  it("inflates text whose characters lie across two parts", async () => {
    // Hardly compressible, so that it takes many parts.
    const text = Array.from({ length: 20_000 }, (_, i) => `ö${(i * 7919) % 10007}€`).join("");
    expect(await inflateText(compress(text), 1024 * 1024)).toBe(text);
  });

  it("accepts exactly the limit and nothing beyond", async () => {
    expect(await inflateText(compress("a".repeat(1000)), 1000)).toHaveLength(1000);
    await expect(inflateText(compress("a".repeat(1001)), 1000)).rejects.toMatchObject({
      code: "tooLarge",
    });
  });

  it("stops early at a small code with a lot of data", async () => {
    const bomb = compress(new Uint8Array(100 * 1024 * 1024));
    expect(bomb.length).toBeLessThan(150_000);
    await expect(inflateText(bomb, 4 * 1024 * 1024)).rejects.toMatchObject({
      code: "tooLarge",
    });
  });

  it("reports data that is cut off, changed or no zlib data", async () => {
    const data = compress("Path of Building ".repeat(500) + "end");
    const changed = data.slice();
    changed[changed.length - 1]! ^= 1;
    for (const damaged of [data.slice(0, -5), changed, new Uint8Array([1, 2, 3])]) {
      await expect(inflateText(damaged, 1024 * 1024)).rejects.toMatchObject({
        code: "damaged",
      });
    }
  });
});
