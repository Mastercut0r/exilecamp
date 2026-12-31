/**
 * Duration of the fastest of several runs in ms. Other processes can only slow a run down, so this
 * is the closest to the real cost. A calculation that got slower is slower in every run.
 */
export function fastestRunMs(runs: number, calculate: () => unknown): number {
  let fastest = Infinity;
  for (let i = 0; i < runs; i += 1) {
    const start = performance.now();
    calculate();
    fastest = Math.min(fastest, performance.now() - start);
  }
  return fastest;
}
