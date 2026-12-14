import { afterEach, describe, expect, it, vi } from "vitest";

describe("pwaDisplay", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("detects standalone display-mode", async () => {
    vi.stubGlobal("window", {
      matchMedia: (query: string) => ({
        matches: query.includes("standalone"),
      }),
      navigator: {},
    });
    const { detectPwaDisplayMode, isInstalledWebApp } = await import("@/lib/pwaDisplay");
    expect(detectPwaDisplayMode()).toBe("standalone");
    expect(isInstalledWebApp()).toBe(true);
  });

  it("detects normal browser mode", async () => {
    vi.stubGlobal("window", {
      matchMedia: () => ({ matches: false }),
      navigator: {},
    });
    const { detectPwaDisplayMode, isInstalledWebApp } = await import("@/lib/pwaDisplay");
    expect(detectPwaDisplayMode()).toBe("browser");
    expect(isInstalledWebApp()).toBe(false);
  });
});
