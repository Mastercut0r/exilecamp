export type InflateErrorCode = "damaged" | "tooLarge" | "unsupportedBrowser";

export class InflateError extends Error {
  constructor(readonly code: InflateErrorCode) {
    super(code);
    this.name = "InflateError";
  }
}

/**
 * Zlib shrinks data to 1/1000 at best and a browser inflates each written part completely, so
 * small parts keep what goes beyond the limit at about 1 MB.
 */
const INPUT_PART_BYTES = 1024;

/** Inflates zlib data to text and stops as soon as it has more than `maxBytes`. */
export async function inflateText(
  data: Uint8Array<ArrayBuffer>,
  maxBytes: number,
): Promise<string> {
  if (typeof DecompressionStream === "undefined") {
    throw new InflateError("unsupportedBrowser");
  }
  const { readable, writable } = new DecompressionStream("deflate");
  const writer = writable.getWriter();
  const write = async () => {
    for (let start = 0; start < data.length; start += INPUT_PART_BYTES) {
      await writer.ready;
      await writer.write(data.subarray(start, start + INPUT_PART_BYTES));
    }
    await writer.close();
  };
  // Damaged data fails the reader as well, which reports it.
  write().catch(() => undefined);

  const reader = readable.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read().catch(() => {
      throw new InflateError("damaged");
    });
    if (done) return text + decoder.decode();
    length += value.length;
    if (length > maxBytes) {
      reader.cancel().catch(() => undefined);
      throw new InflateError("tooLarge");
    }
    text += decoder.decode(value, { stream: true });
  }
}
