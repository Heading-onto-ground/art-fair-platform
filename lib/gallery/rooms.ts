export const DESKTOP_GALLERY_SRC = "/gallery/desktop/gallery-desktop-white-cube.webp";
export const IMMERSIVE_GALLERY_SRC = "/gallery/desktop/gallery-immersive-skylight.webp";

export const GALLERY_ROOMS = [
  "/gallery/rooms/gallery-room-01-white-cube.webp",
  "/gallery/rooms/gallery-room-02-concrete.webp",
  "/gallery/rooms/gallery-room-03-black.webp",
  "/gallery/rooms/gallery-room-04-sand.webp",
  "/gallery/rooms/gallery-room-05-industrial.webp",
  "/gallery/rooms/gallery-room-06-daylight.webp",
  "/gallery/rooms/gallery-room-07-charcoal.webp",
  "/gallery/rooms/gallery-room-08-warm-plaster.webp",
  "/gallery/rooms/gallery-room-09-muted-stone.webp",
] as const;

export const GALLERY_ROOM_NAMES = [
  "White Cube",
  "Concrete",
  "Black Room",
  "Sand Room",
  "Industrial",
  "Daylight",
  "Charcoal",
  "Warm Plaster",
  "Muted Stone",
] as const;

/** Same work keeps the same room across pages. No database column and no random redraw. */
export function galleryRoomIndex(id: string) {
  let hash = 0;
  for (let index = 0; index < id.length; index += 1) {
    hash = (hash + id.charCodeAt(index) * (index + 1)) % GALLERY_ROOMS.length;
  }
  return hash;
}

export function galleryRoomSrc(id: string) {
  return GALLERY_ROOMS[galleryRoomIndex(id)];
}

/** Keep source order. A short last row stays short. */
export function galleryRows<T>(items: readonly T[], size = 3): T[][] {
  const width = Math.max(1, size);
  const rows: T[][] = [];
  for (let index = 0; index < items.length; index += width) {
    rows.push(items.slice(index, index + width));
  }
  return rows;
}
