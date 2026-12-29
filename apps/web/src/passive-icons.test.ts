import { describe, expect, it } from "vitest";
import { resolvePassiveIconUrl } from "./passive-icons.js";

describe("resolvePassiveIconUrl", () => {
  it("resolves icon paths relative to the default root BASE_URL", () => {
    expect(resolvePassiveIconUrl("avoidchilling.png", "/")).toBe(
      "/passive-icons/avoidchilling.png",
    );
  });

  it("works when deployed under a subpath with or without trailing slash", () => {
    expect(resolvePassiveIconUrl("avoidchilling.png", "/poe2-planner/")).toBe(
      "/poe2-planner/passive-icons/avoidchilling.png",
    );
    expect(resolvePassiveIconUrl("avoidchilling.png", "/poe2-planner")).toBe(
      "/poe2-planner/passive-icons/avoidchilling.png",
    );
  });

  it("returns undefined for missing or blank iconFile", () => {
    expect(resolvePassiveIconUrl(undefined, "/")).toBeUndefined();
    expect(resolvePassiveIconUrl("   ", "/")).toBeUndefined();
  });
});
