import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { hideSiteFooter } from "@/lib/siteFooter";

const source = readFileSync(resolve(__dirname, "../app/components/SiteFooter.tsx"), "utf8");

describe("site footer", () => {
  it("lists only the confirmed operator, contact, and social accounts", () => {
    expect(source).toContain("https://noasart.kr");
    expect(source).toContain("mailto:contactnoaslab@gmail.com");
    expect(source).toContain("https://www.instagram.com/noas_no_art_special/");
    expect(source).toContain("https://www.threads.net/@noas_no_art_special");
    expect(source).toContain("@noas_no_art_special");
    expect(source).not.toContain("site-footer-mark");
    expect(source).not.toContain("<button");
    expect(source).not.toContain("utm_source");
    expect(source).not.toMatch(/사업자|대표자|통신판매/);
  });

  it("stays off print and embed surfaces", () => {
    expect(hideSiteFooter("/")).toBe(false);
    expect(hideSiteFooter("/ko/open-calls")).toBe(false);
    expect(hideSiteFooter("/artist/portfolio/print")).toBe(true);
    expect(hideSiteFooter("/ko/artist/portfolio/print")).toBe(true);
    expect(hideSiteFooter("/embed/artist/someone")).toBe(true);
  });
});
