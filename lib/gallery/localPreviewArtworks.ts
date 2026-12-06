import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import type { GalleryStudy } from "@/app/components/gallery/GalleryArtworkCard";

export type LocalArtworkManifestItem = {
  artwork_local_id: string;
  source_pdf: string;
  source_page: number;
  source_image_index: number;
  title_on_page: string;
  width: number;
  height: number;
  aspect_ratio: number;
  file_hash: string;
  rights_status: string;
  duplicate_status: string;
  preview_eligible: boolean;
  preview_selected: boolean;
  local_file_path: string;
};

type Manifest = { artworks?: LocalArtworkManifestItem[] };

export function localPreviewManifestPath(): string {
  return path.join(process.cwd(), "local-preview", "artworks", "manifest.json");
}

export function readLocalPreviewManifest(): LocalArtworkManifestItem[] {
  const manifestPath = localPreviewManifestPath();
  if (!existsSync(manifestPath)) return [];
  const parsed = JSON.parse(readFileSync(manifestPath, "utf8")) as Manifest;
  return Array.isArray(parsed.artworks) ? parsed.artworks : [];
}

export function localPreviewFile(id: string): { filePath: string; contentType: string } | null {
  if (!/^[a-z0-9-]+$/.test(id)) return null;
  const item = readLocalPreviewManifest().find((row) => row.artwork_local_id === id && row.preview_selected);
  if (!item) return null;
  const root = path.resolve(process.cwd(), "local-preview", "artworks");
  const filePath = path.resolve(process.cwd(), item.local_file_path);
  const relative = path.relative(root, filePath);
  if (relative.startsWith("..") || path.isAbsolute(relative)) return null;
  if (!existsSync(filePath)) return null;
  return { filePath, contentType: "image/jpeg" };
}

/** Selected local works become gallery studies. Missing files leave the study preview in place. */
export function loadSelectedLocalArtworks(): GalleryStudy[] | null {
  const selected = readLocalPreviewManifest().filter((item) => item.preview_selected && item.preview_eligible);
  if (selected.length === 0) return null;
  return selected.map((item, index) => ({
    id: item.artwork_local_id,
    artist: "1wh13",
    title: item.title_on_page,
    room: String(index % 9),
    ratio: item.aspect_ratio,
    imageSrc: `/api/local-preview-artwork/${item.artwork_local_id}`,
  }));
}

export function previewWallAndGrid<T>(works: readonly T[]): { walls: T[]; grid: T[] } {
  return { walls: works.slice(0, 3), grid: [...works] };
}
