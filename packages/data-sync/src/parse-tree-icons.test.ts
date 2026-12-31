import { mkdtemp, readdir, readFile, rm, stat, utimes, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { deflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import {
  computeBc1SliceBytes,
  decodeBc1Mipmap,
  decodeDdsSlice,
  decodePngToRgba,
  encodeRgbaToPng,
  extractPassiveTreeIcons,
  normalizePassiveIconFileName,
  parseDdsBc1Buffer,
  resizeIconRgbaTo64,
  syncPassiveIconFiles,
} from "./parse-tree-icons.js";

function packRgb565(r5: number, g6: number, b5: number): number {
  return ((r5 & 0x1f) << 11) | ((g6 & 0x3f) << 5) | (b5 & 0x1f);
}

function buildBc1Block(c0: number, c1: number, codes: readonly number[]): Buffer {
  const buf = Buffer.alloc(8);
  buf.writeUInt16LE(c0, 0);
  buf.writeUInt16LE(c1, 2);
  let indices = 0;
  for (let i = 0; i < 16; i += 1) {
    indices |= ((codes[i] ?? 0) & 0x3) << (i * 2);
  }
  buf.writeUInt32LE(indices >>> 0, 4);
  return buf;
}

function buildSyntheticDdsBc1(params: {
  readonly width: number;
  readonly height: number;
  readonly mipMapCount: number;
  readonly arraySize: number;
  readonly dxgiFormat?: number;
  readonly fourCC?: string;
  readonly fillSlice?: (sliceIndexZeroBased: number, sliceBuf: Buffer) => void;
}): Buffer {
  const bytesPerSlice = computeBc1SliceBytes(
    params.width,
    params.height,
    params.mipMapCount,
  );
  const totalSize = 148 + params.arraySize * bytesPerSlice;
  const buf = Buffer.alloc(totalSize);

  buf.write("DDS ", 0, 4, "ascii");
  buf.writeUInt32LE(124, 4); // dwSize
  buf.writeUInt32LE(params.height, 12);
  buf.writeUInt32LE(params.width, 16);
  buf.writeUInt32LE(params.mipMapCount, 28);
  buf.write(params.fourCC ?? "DX10", 84, 4, "ascii");
  buf.writeUInt32LE(params.dxgiFormat ?? 71, 128);
  buf.writeUInt32LE(params.arraySize, 140);

  if (params.fillSlice) {
    for (let s = 0; s < params.arraySize; s += 1) {
      const start = 148 + s * bytesPerSlice;
      params.fillSlice(s, buf.subarray(start, start + bytesPerSlice));
    }
  }

  return buf;
}

describe("parse-tree-icons", () => {
  it("decodes BC1 4-color opaque blocks accurately", () => {
    // c0 = pure red (31, 0, 0) = 0xF800; c1 = pure blue (0, 0, 31) = 0x001F -> c0 > c1
    const c0 = packRgb565(31, 0, 0);
    const c1 = packRgb565(0, 0, 31);
    const codes = [0, 1, 2, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    const block = buildBc1Block(c0, c1, codes);

    const rgba = decodeBc1Mipmap(block, 0, 4, 4);
    expect([...rgba.slice(0, 4)]).toEqual([255, 0, 0, 255]); // code 0: c0
    expect([...rgba.slice(4, 8)]).toEqual([0, 0, 255, 255]); // code 1: c1
    expect([...rgba.slice(8, 12)]).toEqual([170, 0, 85, 255]); // code 2: 2/3 c0 + 1/3 c1
    expect([...rgba.slice(12, 16)]).toEqual([85, 0, 170, 255]); // code 3: 1/3 c0 + 2/3 c1
  });

  it("decodes BC1 3-color + transparent blocks accurately (c0 <= c1)", () => {
    // c0 = pure blue (0x001F), c1 = pure red (0xF800) -> c0 <= c1
    const c0 = packRgb565(0, 0, 31);
    const c1 = packRgb565(31, 0, 0);
    const codes = [0, 1, 2, 3, 3, 3, 3, 3, 0, 0, 0, 0, 0, 0, 0, 0];
    const block = buildBc1Block(c0, c1, codes);

    const rgba = decodeBc1Mipmap(block, 0, 4, 4);
    expect([...rgba.slice(0, 4)]).toEqual([0, 0, 255, 255]); // code 0
    expect([...rgba.slice(4, 8)]).toEqual([255, 0, 0, 255]); // code 1
    expect([...rgba.slice(8, 12)]).toEqual([127, 0, 127, 255]); // code 2: midpoint
    expect([...rgba.slice(12, 16)]).toEqual([0, 0, 0, 0]); // code 3: transparent
  });

  it("rejects invalid DDS headers, wrong DXGI format, and mismatched file sizes", () => {
    expect(() => parseDdsBc1Buffer(Buffer.alloc(100), "tiny")).toThrow(
      /file too small/i,
    );

    const badMagic = buildSyntheticDdsBc1({
      width: 64,
      height: 64,
      mipMapCount: 1,
      arraySize: 1,
    });
    badMagic.write("NOPE", 0, 4, "ascii");
    expect(() => parseDdsBc1Buffer(badMagic, "badMagic")).toThrow(
      /invalid DDS magic/i,
    );

    const badFourCC = buildSyntheticDdsBc1({
      width: 64,
      height: 64,
      mipMapCount: 1,
      arraySize: 1,
      fourCC: "DXT1",
    });
    expect(() => parseDdsBc1Buffer(badFourCC, "badFourCC")).toThrow(
      /unsupported DDS FourCC/i,
    );

    const badFormat = buildSyntheticDdsBc1({
      width: 64,
      height: 64,
      mipMapCount: 1,
      arraySize: 1,
      dxgiFormat: 98, // BC7
    });
    expect(() => parseDdsBc1Buffer(badFormat, "badFormat")).toThrow(
      /unsupported DXGI format 98/i,
    );

    const valid = buildSyntheticDdsBc1({
      width: 64,
      height: 64,
      mipMapCount: 1,
      arraySize: 1,
    });
    expect(() =>
      parseDdsBc1Buffer(valid.subarray(0, valid.length - 8), "truncated"),
    ).toThrow(/unexpected file size/i);
  });

  it("uses 1-based slice indexing and skips out-of-bounds indices", () => {
    const redBlock = buildBc1Block(packRgb565(31, 0, 0), packRgb565(0, 0, 0), [
      0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    ]);
    const greenBlock = buildBc1Block(
      packRgb565(0, 63, 0),
      packRgb565(0, 0, 0),
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    );

    const buf = buildSyntheticDdsBc1({
      width: 64,
      height: 64,
      mipMapCount: 2,
      arraySize: 2,
      fillSlice: (sliceIdx, sliceBuf) => {
        const block = sliceIdx === 0 ? redBlock : greenBlock;
        for (let off = 0; off < (64 / 4) * (64 / 4) * 8; off += 8) {
          block.copy(sliceBuf, off);
        }
      },
    });

    const sheet = parseDdsBc1Buffer(buf, "test_64");
    expect(decodeDdsSlice(sheet, 0)).toBeUndefined();
    expect(decodeDdsSlice(sheet, 3)).toBeUndefined();

    const slice1 = decodeDdsSlice(sheet, 1);
    const slice2 = decodeDdsSlice(sheet, 2);
    expect([...slice1!.slice(0, 4)]).toEqual([255, 0, 0, 255]);
    expect([...slice2!.slice(0, 4)]).toEqual([0, 255, 0, 255]);

    const extracted = extractPassiveTreeIcons({
      requiredIconPaths: new Set([
        "Art/2DArt/SkillIcons/passives/FirstIcon.dds",
        "Art/2DArt/SkillIcons/passives/VaalPact.dds",
      ]),
      ddsCoords: {
        "skills_64_64_BC1.dds.zst": {
          "Art/2DArt/SkillIcons/passives/FirstIcon.dds": 1,
          "Art/2DArt/SkillIcons/passives/VaalPact.dds": 3, // out of bounds (arraySize=2)
        },
      },
      sheets: new Map([["skills_64_64_BC1.dds.zst", sheet]]),
    });

    expect(
      extracted.iconFileByRawPath.get(
        "Art/2DArt/SkillIcons/passives/FirstIcon.dds",
      ),
    ).toBe("firsticon.png");
    expect(
      extracted.iconFileByRawPath.has(
        "Art/2DArt/SkillIcons/passives/VaalPact.dds",
      ),
    ).toBe(false);
    expect(extracted.skipped).toHaveLength(1);
    expect(extracted.skipped[0]?.index).toBe(3);
  });

  it("normalizes filenames and aborts on filename collisions", () => {
    expect(
      normalizePassiveIconFileName(
        "Art/2DArt/SkillIcons/passives/avoidchilling.dds",
      ),
    ).toBe("avoidchilling.png");
    expect(
      normalizePassiveIconFileName(
        "Art/2DArt/SkillIcons/passives/Gemling/GemlingNode.dds",
      ),
    ).toBe("gemling-gemlingnode.png");
    expect(
      normalizePassiveIconFileName(
        "Art/2DArt/SkillIcons/passives/Storm Weaver.dds",
      ),
    ).toBe("storm-weaver.png");
    expect(
      normalizePassiveIconFileName(
        "Art/2DArt/SkillIcons/Support/UpheavalSupport.dds",
      ),
    ).toBe("upheavalsupport.png");

    const sheet = parseDdsBc1Buffer(
      buildSyntheticDdsBc1({
        width: 64,
        height: 64,
        mipMapCount: 1,
        arraySize: 2,
      }),
      "collision_64",
    );

    expect(() =>
      extractPassiveTreeIcons({
        requiredIconPaths: new Set([
          "Art/2DArt/SkillIcons/passives/Storm Weaver.dds",
          "Art/2DArt/SkillIcons/passives/Storm_Weaver.dds",
        ]),
        ddsCoords: {
          "skills_64_64_BC1.dds.zst": {
            "Art/2DArt/SkillIcons/passives/Storm Weaver.dds": 1,
            "Art/2DArt/SkillIcons/passives/Storm_Weaver.dds": 2,
          },
        },
        sheets: new Map([["skills_64_64_BC1.dds.zst", sheet]]),
      }),
    ).toThrow(/collision/i);
  });

  it("downscales 128x128 RGBA to 64x64 and round-trips PNG losslessly", () => {
    const rgba128 = new Uint8Array(128 * 128 * 4);
    for (let i = 0; i < rgba128.length; i += 4) {
      rgba128[i] = 40;
      rgba128[i + 1] = 120;
      rgba128[i + 2] = 200;
      rgba128[i + 3] = 255;
    }
    const downscaled = resizeIconRgbaTo64(rgba128, 128, 128);
    expect(downscaled.length).toBe(64 * 64 * 4);
    expect([...downscaled.slice(0, 4)]).toEqual([40, 120, 200, 255]);

    const png = encodeRgbaToPng(64, 64, downscaled);
    const decoded = decodePngToRgba(png);
    expect(decoded).toBeDefined();
    expect(decoded?.width).toBe(64);
    expect(decoded?.height).toBe(64);
    expect(Buffer.compare(decoded!.rgba, downscaled)).toBe(0);
  });

  it("weights partly covered pixels when the size is no multiple of 64", () => {
    // 96 -> 64: the first target pixel covers source pixel 0 fully and half of pixel 1
    const rgba = new Uint8Array(96 * 96 * 4);
    for (let i = 0; i < 96 * 96; i += 1) {
      rgba.set([i % 96 === 1 ? 90 : 0, 50, 0, 255], i * 4);
    }
    const out = resizeIconRgbaTo64(rgba, 96, 96);
    expect([...out.slice(0, 12)]).toEqual([30, 50, 0, 255, 30, 50, 0, 255, 0, 50, 0, 255]);
    expect(() => resizeIconRgbaTo64(rgba, 32, 32)).toThrow(/Unsupported/);
  });

  it("only rewrites PNGs when pixels change and deletes stale files", async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "poe2-icons-test-"));
    try {
      const rgba = new Uint8Array(64 * 64 * 4).fill(180);
      const stalePath = path.join(tmpDir, "stale-old-icon.png");
      await writeFile(stalePath, Buffer.from("stale"));

      // First sync writes icon and deletes stale file
      const first = await syncPassiveIconFiles(
        tmpDir,
        new Map([["alpha.png", rgba]]),
      );
      expect(first).toEqual({
        totalCount: 1,
        writtenCount: 1,
        unchangedCount: 0,
        removedCount: 1,
      });
      expect(await readdir(tmpDir)).toEqual(["alpha.png"]);

      // Re-encode with different zlib compression level (level 1 -> different bytes, identical pixels)
      const alphaPath = path.join(tmpDir, "alpha.png");
      const originalBytes = await readFile(alphaPath);
      const stride = 64 * 4;
      const rawScanlines = Buffer.alloc(64 * (1 + stride));
      for (let y = 0; y < 64; y += 1) {
        rawScanlines.set(
          rgba.subarray(y * stride, (y + 1) * stride),
          y * (1 + stride) + 1,
        );
      }
      const altIdat = deflateSync(rawScanlines, { level: 1 });
      // Replace IDAT inside existing PNG via a quick rebuild with level 1
      const altPng = Buffer.concat([
        originalBytes.subarray(0, 33), // signature + IHDR
        (() => {
          const chunk = Buffer.alloc(12 + altIdat.length);
          chunk.writeUInt32BE(altIdat.length, 0);
          chunk.write("IDAT", 4, 4, "ascii");
          altIdat.copy(chunk, 8);
          return chunk;
        })(),
        originalBytes.subarray(originalBytes.length - 12), // IEND
      ]);
      await writeFile(alphaPath, altPng);
      const past = new Date(2020, 0, 1);
      await utimes(alphaPath, past, past);
      const mtimeBefore = (await stat(alphaPath)).mtimeMs;

      // Second sync sees identical decoded pixels -> does NOT rewrite the file
      const second = await syncPassiveIconFiles(
        tmpDir,
        new Map([["alpha.png", rgba]]),
      );
      expect(second).toEqual({
        totalCount: 1,
        writtenCount: 0,
        unchangedCount: 1,
        removedCount: 0,
      });
      expect((await stat(alphaPath)).mtimeMs).toBe(mtimeBefore);

      // Mutate one pixel -> file IS rewritten
      const changed = new Uint8Array(rgba);
      changed[0] = 10;
      const third = await syncPassiveIconFiles(
        tmpDir,
        new Map([["alpha.png", changed]]),
      );
      expect(third).toEqual({
        totalCount: 1,
        writtenCount: 1,
        unchangedCount: 0,
        removedCount: 0,
      });
    } finally {
      await rm(tmpDir, { recursive: true, force: true });
    }
  });
});
