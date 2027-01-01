// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { scheduleTask } from "./schedule-task";

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
/** Like the one of the browser, on top of a timer. */
const postTask = vi.fn(
  (task: () => void, { delay, signal }: { delay?: number; signal: AbortSignal }) =>
    new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => resolve(task()), delay);
      signal.addEventListener("abort", () => {
        clearTimeout(timer);
        reject(signal.reason);
      });
    }),
);

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe.each([true, false])("scheduleTask with postTask: %s", (isSupported) => {
  it("runs later, and never once cancelled", async () => {
    if (isSupported) vi.stubGlobal("scheduler", { postTask });
    const task = vi.fn();
    const cancelled = vi.fn();
    scheduleTask(task);
    scheduleTask(cancelled)();
    expect(task).not.toHaveBeenCalled();
    await wait(20);
    expect(task).toHaveBeenCalledOnce();
    expect(cancelled).not.toHaveBeenCalled();
    expect(postTask).toHaveBeenCalledTimes(isSupported ? 2 : 0);
  });

  it("waits for the delay", async () => {
    if (isSupported) vi.stubGlobal("scheduler", { postTask });
    const task = vi.fn();
    scheduleTask(task, 60);
    await wait(10);
    expect(task).not.toHaveBeenCalled();
    await wait(100);
    expect(task).toHaveBeenCalledOnce();
  });
});
