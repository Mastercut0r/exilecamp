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
