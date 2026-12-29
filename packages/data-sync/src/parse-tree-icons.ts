import { mkdir, readdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { deflateSync, inflateSync, zstdDecompressSync } from "node:zlib";

export const PASSIVE_ICON_SHEETS = [
  "skills_128_128_BC1.dds.zst",
  "skills_64_64_BC1.dds.zst",
] as const;

export type PassiveIconSheetName = (typeof PASSIVE_ICON_SHEETS)[number];

export const PASSIVE_ICON_TARGET_SIZE = 64;

const DDS_HEADER_TOTAL_BYTES = 148;
const DDS_MAGIC = 0x20534444; // "DDS "
const DDS_HEADER_SIZE = 124;
const FOURCC_DX10 = 0x30315844; // "DX10"
const DXGI_FORMAT_BC1_UNORM = 71;

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

export interface ParsedDdsBc1Sheet {
  readonly width: number;
  readonly height: number;
  readonly mipMapCount: number;
  readonly arraySize: number;
  readonly bytesPerSlice: number;
  readonly data: Buffer;
}

export interface SkippedPassiveIcon {
  readonly rawIconPath: string;
  readonly sheetName?: string;
  readonly index?: number;
  readonly reason: string;
}

export interface ExtractedPassiveIcons {
  readonly iconFileByRawPath: ReadonlyMap<string, string>;
  readonly rgbaByFileName: ReadonlyMap<string, Uint8Array>;
  readonly skipped: readonly SkippedPassiveIcon[];
}

export interface SyncPassiveIconFilesResult {
  readonly totalCount: number;
  readonly writtenCount: number;
  readonly unchangedCount: number;
  readonly removedCount: number;
}

/**
 * Derives a deterministic `.png` filename from a PoB2 passive icon path:
 * path after `passives/` without extension, lowercased, non-alphanumerics as `-`.
 * For icons outside `passives/`, uses only the file basename.
 */
export function normalizePassiveIconFileName(rawIconPath: string): string {
  const normalizedSlashes = rawIconPath.replace(/\\/g, "/");
  const lower = normalizedSlashes.toLowerCase();
  const marker = "passives/";
  const markerIndex = lower.indexOf(marker);
  const relevant =
    markerIndex !== -1
      ? lower.slice(markerIndex + marker.length)
      : lower.slice(lower.lastIndexOf("/") + 1);
  const withoutExt = relevant.replace(/\.[^./]+$/, "");
  const slug = withoutExt.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  if (!slug) {
    throw new Error(
      `Could not derive passive icon filename from "${rawIconPath}".`,
    );
  }
  return `${slug}.png`;
}

/**
 * Computes the byte size of one texture-array slice across all mipmap levels
 * for BC1 compression (8 bytes per 4x4 block).
 */
export function computeBc1SliceBytes(
  width: number,
  height: number,
  mipMapCount: number,
): number {
  let total = 0;
  let mipW = width;
  let mipH = height;
  for (let mip = 0; mip < mipMapCount; mip += 1) {
    total += Math.ceil(mipW / 4) * Math.ceil(mipH / 4) * 8;
    mipW = Math.max(1, mipW >> 1);
    mipH = Math.max(1, mipH >> 1);
  }
  return total;
}

/**
 * Parses and validates an uncompressed DDS texture-array buffer with a DX10
 * header and BC1 (DXGI_FORMAT_BC1_UNORM = 71) pixel format.
 */
export function parseDdsBc1Buffer(
  buffer: Buffer,
  label = "DDS buffer",
): ParsedDdsBc1Sheet {
  if (buffer.length < DDS_HEADER_TOTAL_BYTES) {
    throw new Error(
      `${label}: file too small (${buffer.length} bytes, expected at least ${DDS_HEADER_TOTAL_BYTES} bytes for DDS+DX10 header).`,
    );
  }

  const magic = buffer.readUInt32LE(0);
  if (magic !== DDS_MAGIC) {
    throw new Error(
      `${label}: invalid DDS magic 0x${magic.toString(16)} (expected "DDS ").`,
    );
  }

  const headerSize = buffer.readUInt32LE(4);
  if (headerSize !== DDS_HEADER_SIZE) {
    throw new Error(
      `${label}: invalid DDS header size ${headerSize} (expected ${DDS_HEADER_SIZE}).`,
    );
  }

  const height = buffer.readUInt32LE(12);
  const width = buffer.readUInt32LE(16);
  if (width === 0 || height === 0) {
    throw new Error(
      `${label}: invalid DDS dimensions ${width}x${height}.`,
    );
  }

  const rawMipCount = buffer.readUInt32LE(28);
  const mipMapCount = rawMipCount === 0 ? 1 : rawMipCount;

  const fourCC = buffer.readUInt32LE(84);
  if (fourCC !== FOURCC_DX10) {
    throw new Error(
      `${label}: unsupported DDS FourCC 0x${fourCC.toString(16)} (expected "DX10").`,
    );
  }

  const dxgiFormat = buffer.readUInt32LE(128);
  if (dxgiFormat !== DXGI_FORMAT_BC1_UNORM) {
    throw new Error(
      `${label}: unsupported DXGI format ${dxgiFormat} (expected ${DXGI_FORMAT_BC1_UNORM} = BC1_UNORM).`,
    );
  }

  const arraySize = buffer.readUInt32LE(140);
  if (arraySize === 0) {
    throw new Error(`${label}: invalid DDS arraySize 0.`);
  }

  const bytesPerSlice = computeBc1SliceBytes(width, height, mipMapCount);
  const expectedBytes = DDS_HEADER_TOTAL_BYTES + arraySize * bytesPerSlice;
  if (buffer.length !== expectedBytes) {
    throw new Error(
      `${label}: unexpected file size ${buffer.length} bytes (expected ${expectedBytes} bytes for ${arraySize} slices of ${width}x${height} with ${mipMapCount} mipmaps).`,
    );
  }

  return {
    width,
    height,
    mipMapCount,
    arraySize,
    bytesPerSlice,
    data: buffer,
  };
}

/**
 * Decompresses a `.dds.zst` file using Node's built-in Zstandard decoder and
 * validates the resulting DDS/DX10 BC1 texture array.
 */
export function parseDdsZstSheet(
  compressed: Buffer,
  label = "DDS.zst",
): ParsedDdsBc1Sheet {
  let decompressed: Buffer;
  try {
    decompressed = Buffer.from(zstdDecompressSync(compressed));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`${label}: zstd decompression failed: ${message}`);
  }
  return parseDdsBc1Buffer(decompressed, label);
}

/**
 * Decodes a single BC1 (DXT1) compressed mipmap level into tightly packed RGBA
 * bytes (4 bytes per pixel).
 */
export function decodeBc1Mipmap(
  data: Buffer,
  byteOffset: number,
  width: number,
  height: number,
): Uint8Array {
  const blocksX = Math.ceil(width / 4);
  const blocksY = Math.ceil(height / 4);
  const neededBytes = blocksX * blocksY * 8;
  if (byteOffset < 0 || byteOffset + neededBytes > data.length) {
    throw new Error(
      `BC1 decode out of range: offset ${byteOffset} + ${neededBytes} exceeds buffer length ${data.length}.`,
    );
  }

  const rgba = new Uint8Array(width * height * 4);
  const paletteR = new Uint8Array(4);
  const paletteG = new Uint8Array(4);
  const paletteB = new Uint8Array(4);
  const paletteA = new Uint8Array(4);

  let ptr = byteOffset;
  for (let by = 0; by < blocksY; by += 1) {
    for (let bx = 0; bx < blocksX; bx += 1) {
      const c0 = data.readUInt16LE(ptr);
      const c1 = data.readUInt16LE(ptr + 2);
      const indices = data.readUInt32LE(ptr + 4);
      ptr += 8;

      const r0Raw = (c0 >> 11) & 0x1f;
      const g0Raw = (c0 >> 5) & 0x3f;
      const b0Raw = c0 & 0x1f;
      const r0 = (r0Raw << 3) | (r0Raw >> 2);
      const g0 = (g0Raw << 2) | (g0Raw >> 4);
      const b0 = (b0Raw << 3) | (b0Raw >> 2);

      const r1Raw = (c1 >> 11) & 0x1f;
      const g1Raw = (c1 >> 5) & 0x3f;
      const b1Raw = c1 & 0x1f;
      const r1 = (r1Raw << 3) | (r1Raw >> 2);
      const g1 = (g1Raw << 2) | (g1Raw >> 4);
      const b1 = (b1Raw << 3) | (b1Raw >> 2);

      paletteR[0] = r0;
      paletteG[0] = g0;
      paletteB[0] = b0;
      paletteA[0] = 255;

      paletteR[1] = r1;
      paletteG[1] = g1;
      paletteB[1] = b1;
      paletteA[1] = 255;

      if (c0 > c1) {
        paletteR[2] = Math.round((2 * r0 + r1) / 3);
        paletteG[2] = Math.round((2 * g0 + g1) / 3);
        paletteB[2] = Math.round((2 * b0 + b1) / 3);
        paletteA[2] = 255;

        paletteR[3] = Math.round((r0 + 2 * r1) / 3);
        paletteG[3] = Math.round((g0 + 2 * g1) / 3);
        paletteB[3] = Math.round((b0 + 2 * b1) / 3);
        paletteA[3] = 255;
      } else {
        paletteR[2] = (r0 + r1) >> 1;
        paletteG[2] = (g0 + g1) >> 1;
        paletteB[2] = (b0 + b1) >> 1;
        paletteA[2] = 255;

        paletteR[3] = 0;
        paletteG[3] = 0;
        paletteB[3] = 0;
        paletteA[3] = 0;
      }

      for (let py = 0; py < 4; py += 1) {
        const y = by * 4 + py;
        if (y >= height) continue;
        for (let px = 0; px < 4; px += 1) {
          const x = bx * 4 + px;
          if (x >= width) continue;
          const code = (indices >>> (2 * (py * 4 + px))) & 0x3;
          const dst = (y * width + x) * 4;
          rgba[dst] = paletteR[code]!;
          rgba[dst + 1] = paletteG[code]!;
          rgba[dst + 2] = paletteB[code]!;
          rgba[dst + 3] = paletteA[code]!;
        }
      }
    }
  }

  return rgba;
}

/**
 * Decodes a 1-based slice index from a parsed DDS BC1 texture array.
 * Returns `undefined` when the index is outside `1..sheet.arraySize`.
 */
export function decodeDdsSlice(
  sheet: ParsedDdsBc1Sheet,
  oneBasedIndex: number,
): Uint8Array | undefined {
  if (
    !Number.isInteger(oneBasedIndex) ||
    oneBasedIndex < 1 ||
    oneBasedIndex > sheet.arraySize
  ) {
    return undefined;
  }
  const sliceOffset =
    DDS_HEADER_TOTAL_BYTES + (oneBasedIndex - 1) * sheet.bytesPerSlice;
  return decodeBc1Mipmap(sheet.data, sliceOffset, sheet.width, sheet.height);
}

/**
 * Downscales 128x128 RGBA image data to 64x64 using an alpha-weighted 2x2 box
 * filter. Passes 64x64 images through unchanged.
 */
export function resizeIconRgbaTo64(
  rgba: Uint8Array,
  width: number,
  height: number,
): Uint8Array {
  if (width === PASSIVE_ICON_TARGET_SIZE && height === PASSIVE_ICON_TARGET_SIZE) {
    return rgba;
  }
  if (width === 128 && height === 128) {
    const out = new Uint8Array(
      PASSIVE_ICON_TARGET_SIZE * PASSIVE_ICON_TARGET_SIZE * 4,
    );
    for (let y = 0; y < PASSIVE_ICON_TARGET_SIZE; y += 1) {
      for (let x = 0; x < PASSIVE_ICON_TARGET_SIZE; x += 1) {
        const sx = x * 2;
        const sy = y * 2;
        const i00 = (sy * 128 + sx) * 4;
        const i01 = i00 + 4;
        const i10 = ((sy + 1) * 128 + sx) * 4;
        const i11 = i10 + 4;

        const a00 = rgba[i00 + 3]!;
        const a01 = rgba[i01 + 3]!;
        const a10 = rgba[i10 + 3]!;
        const a11 = rgba[i11 + 3]!;
        const aSum = a00 + a01 + a10 + a11;

        const dst = (y * PASSIVE_ICON_TARGET_SIZE + x) * 4;
        if (aSum === 0) {
          out[dst] = 0;
          out[dst + 1] = 0;
          out[dst + 2] = 0;
          out[dst + 3] = 0;
        } else {
          out[dst] = Math.round(
            (rgba[i00]! * a00 +
              rgba[i01]! * a01 +
              rgba[i10]! * a10 +
              rgba[i11]! * a11) /
              aSum,
          );
          out[dst + 1] = Math.round(
            (rgba[i00 + 1]! * a00 +
              rgba[i01 + 1]! * a01 +
              rgba[i10 + 1]! * a10 +
              rgba[i11 + 1]! * a11) /
              aSum,
          );
          out[dst + 2] = Math.round(
            (rgba[i00 + 2]! * a00 +
              rgba[i01 + 2]! * a01 +
              rgba[i10 + 2]! * a10 +
              rgba[i11 + 2]! * a11) /
              aSum,
          );
          out[dst + 3] = Math.round(aSum / 4);
        }
      }
    }
    return out;
  }

  throw new Error(
    `Unsupported passive icon dimensions ${width}x${height} (expected 64x64 or 128x128).`,
  );
}

// --- Minimal lossless RGBA PNG encoder & decoder (zero dependencies) ---

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC32_TABLE[(c ^ buf[i]!) & 0xff]! ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type: string, data: Buffer): Buffer {
  const chunk = Buffer.allocUnsafe(12 + data.length);
  chunk.writeUInt32BE(data.length, 0);
  chunk.write(type, 4, 4, "ascii");
  data.copy(chunk, 8);
  const crc = crc32(chunk.subarray(4, 8 + data.length));
  chunk.writeUInt32BE(crc, 8 + data.length);
  return chunk;
}

export function encodeRgbaToPng(
  width: number,
  height: number,
  rgba: Uint8Array,
): Buffer {
  if (rgba.length !== width * height * 4) {
    throw new Error(
      `RGBA buffer length ${rgba.length} does not match ${width}x${height}x4.`,
    );
  }

  const ihdr = Buffer.allocUnsafe(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const stride = width * 4;
  const rawScanlines = Buffer.allocUnsafe(height * (1 + stride));
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (1 + stride);
    rawScanlines[rowStart] = 0; // Filter type 0 (None)
    rawScanlines.set(
      rgba.subarray(y * stride, (y + 1) * stride),
      rowStart + 1,
    );
  }

  const compressed = deflateSync(rawScanlines, { level: 9 });
  return Buffer.concat([
    PNG_SIGNATURE,
    makePngChunk("IHDR", ihdr),
    makePngChunk("IDAT", compressed),
    makePngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

export function decodePngToRgba(
  png: Buffer,
): { readonly width: number; readonly height: number; readonly rgba: Uint8Array } | undefined {
  if (png.length < 33 || !png.subarray(0, 8).equals(PNG_SIGNATURE)) {
    return undefined;
  }

  let width = 0;
  let height = 0;
  const idatChunks: Buffer[] = [];
  let offset = 8;

  while (offset + 12 <= png.length) {
    const length = png.readUInt32BE(offset);
    const type = png.toString("ascii", offset + 4, offset + 8);
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (dataEnd + 4 > png.length) return undefined;

    if (type === "IHDR") {
      if (length !== 13) return undefined;
      width = png.readUInt32BE(dataStart);
      height = png.readUInt32BE(dataStart + 4);
      const bitDepth = png[dataStart + 8];
      const colorType = png[dataStart + 9];
      const interlace = png[dataStart + 12];
      if (bitDepth !== 8 || colorType !== 6 || interlace !== 0) {
        return undefined;
      }
    } else if (type === "IDAT") {
      idatChunks.push(png.subarray(dataStart, dataEnd));
    } else if (type === "IEND") {
      break;
    }

    offset = dataEnd + 4;
  }

  if (width === 0 || height === 0 || idatChunks.length === 0) {
    return undefined;
  }

  let raw: Buffer;
  try {
    raw = inflateSync(Buffer.concat(idatChunks));
  } catch {
    return undefined;
  }

  const stride = width * 4;
  if (raw.length !== height * (1 + stride)) {
    return undefined;
  }

  const rgba = new Uint8Array(height * stride);
  const bpp = 4;

  for (let y = 0; y < height; y += 1) {
    const srcRow = y * (1 + stride);
    const filter = raw[srcRow]!;
    const dstRow = y * stride;
    const prevRow = (y - 1) * stride;

    for (let i = 0; i < stride; i += 1) {
      const x = raw[srcRow + 1 + i]!;
      const a = i >= bpp ? rgba[dstRow + i - bpp]! : 0;
      const b = y > 0 ? rgba[prevRow + i]! : 0;
      const c = y > 0 && i >= bpp ? rgba[prevRow + i - bpp]! : 0;

      let recon: number;
      switch (filter) {
        case 0:
          recon = x;
          break;
        case 1:
          recon = (x + a) & 0xff;
          break;
        case 2:
          recon = (x + b) & 0xff;
          break;
        case 3:
          recon = (x + ((a + b) >> 1)) & 0xff;
          break;
        case 4:
          recon = (x + paethPredictor(a, b, c)) & 0xff;
          break;
        default:
          return undefined;
      }
      rgba[dstRow + i] = recon;
    }
  }

  return { width, height, rgba };
}

/**
 * Extracts and resizes all requested passive icon paths from the parsed PoB2
 * DDS sheets using `tree.json`'s `ddsCoords` lookup table.
 */
export function extractPassiveTreeIcons(params: {
  readonly requiredIconPaths: ReadonlySet<string>;
  readonly ddsCoords: Readonly<
    Record<string, Readonly<Record<string, number | readonly number[]>>>
  >;
  readonly sheets: ReadonlyMap<PassiveIconSheetName, ParsedDdsBc1Sheet>;
}): ExtractedPassiveIcons {
  const iconFileByRawPath = new Map<string, string>();
  const rawPathByFileName = new Map<string, string>();
  const rgbaByFileName = new Map<string, Uint8Array>();
  const skipped: SkippedPassiveIcon[] = [];

  const sortedPaths = [...params.requiredIconPaths].sort((a, b) =>
    a.localeCompare(b, "en"),
  );

  for (const rawIconPath of sortedPaths) {
    let matchedSheetName: PassiveIconSheetName | undefined;
    let matchedIndex: number | undefined;

    for (const sheetName of PASSIVE_ICON_SHEETS) {
      const sheetCoords = params.ddsCoords[sheetName];
      const coord = sheetCoords?.[rawIconPath];
      if (typeof coord === "number") {
        matchedSheetName = sheetName;
        matchedIndex = coord;
        break;
      }
    }

    if (matchedSheetName === undefined || matchedIndex === undefined) {
      skipped.push({
        rawIconPath,
        reason: "not found in skills_128_128 or skills_64_64 ddsCoords",
      });
      continue;
    }

    const sheet = params.sheets.get(matchedSheetName);
    if (!sheet) {
      throw new Error(
        `Missing loaded DDS sheet "${matchedSheetName}" required for "${rawIconPath}".`,
      );
    }

    const decoded = decodeDdsSlice(sheet, matchedIndex);
    if (!decoded) {
      skipped.push({
        rawIconPath,
        sheetName: matchedSheetName,
        index: matchedIndex,
        reason: `slice index ${matchedIndex} out of bounds (sheet has ${sheet.arraySize} slices)`,
      });
      continue;
    }

    const fileName = normalizePassiveIconFileName(rawIconPath);
    const existingRaw = rawPathByFileName.get(fileName);
    if (existingRaw !== undefined && existingRaw !== rawIconPath) {
      throw new Error(
        `Passive icon filename collision: "${existingRaw}" and "${rawIconPath}" both normalize to "${fileName}".`,
      );
    }

    const resized = resizeIconRgbaTo64(decoded, sheet.width, sheet.height);
    rawPathByFileName.set(fileName, rawIconPath);
    iconFileByRawPath.set(rawIconPath, fileName);
    rgbaByFileName.set(fileName, resized);
  }

  return {
    iconFileByRawPath,
    rgbaByFileName,
    skipped,
  };
}

/**
 * Writes extracted 64x64 passive icon PNGs into `outputDir`:
 * - Only rewrites a PNG if its decoded RGBA pixels differ (prevents git noise
 *   from zlib compression variations across Node versions).
 * - Removes stale `.png` files in `outputDir` that are no longer referenced.
 */
export async function syncPassiveIconFiles(
  outputDir: string,
  rgbaByFileName: ReadonlyMap<string, Uint8Array>,
): Promise<SyncPassiveIconFilesResult> {
  await mkdir(outputDir, { recursive: true });

  const sortedFileNames = [...rgbaByFileName.keys()].sort((a, b) =>
    a.localeCompare(b, "en"),
  );

  let writtenCount = 0;
  let unchangedCount = 0;

  for (const fileName of sortedFileNames) {
    const rgba = rgbaByFileName.get(fileName)!;
    const targetPath = path.join(outputDir, fileName);

    let pixelsIdentical = false;
    try {
      const existingBytes = await readFile(targetPath);
      const existingDecoded = decodePngToRgba(existingBytes);
      if (
        existingDecoded &&
        existingDecoded.width === PASSIVE_ICON_TARGET_SIZE &&
        existingDecoded.height === PASSIVE_ICON_TARGET_SIZE &&
        Buffer.compare(existingDecoded.rgba, rgba) === 0
      ) {
        pixelsIdentical = true;
      }
    } catch {
      // File does not exist yet or cannot be read -> write fresh PNG
    }

    if (pixelsIdentical) {
      unchangedCount += 1;
    } else {
      const pngBuffer = encodeRgbaToPng(
        PASSIVE_ICON_TARGET_SIZE,
        PASSIVE_ICON_TARGET_SIZE,
        rgba,
      );
      await writeFile(targetPath, pngBuffer);
      writtenCount += 1;
    }
  }

  // Remove stale files no longer needed
  const existingEntries = await readdir(outputDir, { withFileTypes: true });
  let removedCount = 0;
  for (const entry of existingEntries) {
    if (!entry.isFile()) continue;
    if (!rgbaByFileName.has(entry.name)) {
      await unlink(path.join(outputDir, entry.name));
      removedCount += 1;
    }
  }

  return {
    totalCount: sortedFileNames.length,
    writtenCount,
    unchangedCount,
    removedCount,
  };
}
