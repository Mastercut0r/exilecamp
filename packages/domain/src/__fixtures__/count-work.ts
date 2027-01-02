export interface WorkCount {
  /** How often a regular expression ran on a text. */
  readonly regexRuns: number;
  /** Length of every list, map and set that was walked through, added up. */
  readonly listEntries: number;
}

const LIST_WALKS = [
  Symbol.iterator,
  "every",
  "filter",
  "find",
  "findIndex",
  "flatMap",
  "forEach",
  "includes",
  "indexOf",
  "join",
  "map",
  "reduce",
  "some",
  "sort",
] as const;
const COLLECTION_WALKS = [Symbol.iterator, "entries", "forEach", "keys", "values"] as const;

/**
 * Counts the work of a calculation instead of its duration. The same calculation always gives the
 * same numbers, no matter how fast or busy the machine is. A lost cache or a loop that runs too
 * often shows up as higher numbers. Only for synchronous calculations.
 *
 * Loops with an index are not counted.
 */
export function countWork(calculate: () => unknown): WorkCount {
  let regexRuns = 0;
  let listEntries = 0;
  const restores: (() => void)[] = [];
  const watch = <T extends object>(
    prototype: T,
    keys: readonly PropertyKey[],
    onCall: (self: T) => void,
  ) => {
    for (const key of keys) {
      const original = Object.getOwnPropertyDescriptor(prototype, key)!;
      const method = original.value as (...args: unknown[]) => unknown;
      Object.defineProperty(prototype, key, {
        ...original,
        value(this: T, ...args: unknown[]) {
          onCall(this);
          return Reflect.apply(method, this, args);
        },
      });
      restores.push(() => Object.defineProperty(prototype, key, original));
    }
  };

  try {
    // `test`, `match`, `replace` and `split` all call `exec`.
    watch(RegExp.prototype, ["exec"], () => (regexRuns += 1));
    watch(Array.prototype, LIST_WALKS, ({ length }) => (listEntries += length));
    watch(Map.prototype, COLLECTION_WALKS, ({ size }) => (listEntries += size));
    watch(Set.prototype, COLLECTION_WALKS, ({ size }) => (listEntries += size));
    calculate();
  } finally {
    // By index, because the iterator of arrays may still be watched.
    for (let i = restores.length - 1; i >= 0; i -= 1) restores[i]!();
  }
  return { regexRuns, listEntries };
}
