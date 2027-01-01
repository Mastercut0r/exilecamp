import type { Steps } from "@poe2-planner/domain";

interface TaskScheduler {
  postTask(
    task: () => void,
    options: { readonly delay?: number; readonly signal: AbortSignal },
  ): Promise<void>;
}

/**
 * Runs `task` as soon as the page had a chance to respond and paint. Returns a function that
 * cancels it.
 *
 * Browsers delay timers that start each other by at least 4 ms, which adds up for a calculation in
 * many short steps. `postTask` does not wait. Where it is missing (Safari), a timer does the same.
 */
export function scheduleTask(task: () => void, delay = 0): () => void {
  const { scheduler } = window as { scheduler?: Partial<TaskScheduler> };
  if (!scheduler?.postTask) {
    const timer = window.setTimeout(task, delay);
    return () => window.clearTimeout(timer);
  }
  const controller = new AbortController();
  const { signal } = controller;
  scheduler.postTask(task, { delay, signal }).catch((error: unknown) => {
    // Cancelling rejects as well, which is no error.
    if (!signal.aborted) throw error;
  });
  return () => controller.abort();
}

/** Longest time anything is calculated without a pause. Leaves the rest of a frame to the page. */
const SLICE_MS = 10;

/**
 * Continues for one time slice. `undefined`: there is more to do. A failed calculation ends without
 * a `value`, it must not keep the others, or the page, waiting.
 */
export function runSlice<T>(steps: Steps<T>): { readonly value?: T } | undefined {
  const end = performance.now() + SLICE_MS;
  try {
    do {
      const step = steps.next();
      if (step.done) return { value: step.value };
    } while (performance.now() < end);
    return undefined;
  } catch (error) {
    console.error(error);
    return {};
  }
}
