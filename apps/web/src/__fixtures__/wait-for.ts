import { vi } from "vitest";

/**
 * Waits until the check passes. `vi.waitFor` gives up after one second, which a busy machine may
 * need to render the app. This waits nearly as long as a test may take (`testTimeout`), so that a
 * failure still shows the failed check.
 */
export const waitFor = (check: () => void) => vi.waitFor(check, { timeout: 14_000 });
