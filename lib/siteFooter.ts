import { splitLocalePath } from "@/lib/history/localeUrl";

export function hideSiteFooter(path: string): boolean {
  const bare = splitLocalePath(path).path;
  return bare === "/artist/portfolio/print" || bare.startsWith("/embed/");
}
