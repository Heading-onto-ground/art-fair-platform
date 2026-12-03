import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(__dirname, "..");

describe("ROB installable web app", () => {
  it("opens the ROB home and does not install Artist Ritual", () => {
    const manifest = readFileSync(resolve(root, "app/manifest.ts"), "utf8");
    const ritual = readFileSync(resolve(root, "app/artist/ritual/page.tsx"), "utf8");
    expect(manifest).toContain('name: "ROB"');
    expect(manifest).toContain('start_url: "/"');
    expect(manifest).not.toContain("Artist Ritual");
    expect(ritual).toContain('redirect("/")');
  });
});
