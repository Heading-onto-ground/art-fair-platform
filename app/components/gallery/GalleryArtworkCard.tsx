import { GALLERY_ROOMS } from "@/lib/gallery/rooms";

export type GalleryStudy = {
  id: string;
  artist: string;
  title: string;
  room: string;
  ratio: number;
  imageSrc?: string;
};

const INK = ["#191919", "#3c3c3c", "#6a6258", "#8d8376", "#2f3a36"];

export function GalleryArtworkCard({ study, framed = false }: { study: GalleryStudy; framed?: boolean }) {
  const width = 80;
  const height = Math.max(48, Math.round(80 / study.ratio));
  const ink = INK[Number(study.room) % INK.length];
  const mark = study.imageSrc ? (
    <img src={study.imageSrc} alt={`${study.artist} ${study.title}`} width={width} height={height} />
  ) : (
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${study.artist} ${study.title}`}>
      <rect width={width} height={height} fill="#f7f4ee" />
      <rect x="6" y="6" width={width - 12} height={height - 12} fill="none" stroke={ink} strokeWidth="1.4" />
      <line x1="10" y1={height - 14} x2={width - 10} y2="14" stroke={ink} strokeWidth="1.2" />
    </svg>
  );
  return (
    <article
      className="gallery-room"
      data-room={study.room}
      style={{ ["--room" as string]: `url("${GALLERY_ROOMS[Number(study.room) % GALLERY_ROOMS.length]}")` }}
    >
      <div className="gallery-stage">
        {framed ? <div className="floating-frame" style={{ ["--art-ratio" as string]: String(study.ratio) }}>{mark}</div> : mark}
      </div>
      <p className="gallery-caption">
        <strong>{study.artist}</strong>
        <span>{study.title}</span>
      </p>
    </article>
  );
}
