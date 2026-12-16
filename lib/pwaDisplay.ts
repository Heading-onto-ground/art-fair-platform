/**
 * Detect installed / standalone web-app display modes.
 * ROB ships a Web App Manifest (display: standalone) without a service worker.
 */

export type PwaDisplayMode = "browser" | "standalone" | "minimal-ui" | "fullscreen" | "unknown";

export function detectPwaDisplayMode(): PwaDisplayMode {
  if (typeof window === "undefined") return "unknown";
  try {
    if (window.matchMedia("(display-mode: standalone)").matches) return "standalone";
    if (window.matchMedia("(display-mode: minimal-ui)").matches) return "minimal-ui";
    if (window.matchMedia("(display-mode: fullscreen)").matches) return "fullscreen";
    // iOS Safari home-screen
    const nav = window.navigator as Navigator & { standalone?: boolean };
    if (nav.standalone) return "standalone";
    return "browser";
  } catch {
    return "unknown";
  }
}

export function isInstalledWebApp(): boolean {
  const mode = detectPwaDisplayMode();
  return mode === "standalone" || mode === "fullscreen" || mode === "minimal-ui";
}
