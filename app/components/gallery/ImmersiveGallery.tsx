import type { ReactNode } from "react";
import { galleryRows } from "@/lib/gallery/rooms";
import { GalleryArtworkCard, type GalleryStudy } from "@/app/components/gallery/GalleryArtworkCard";
import { HungPiece } from "@/app/components/gallery/HungPiece";

const ZONES = ["left", "center", "right"] as const;
const INK = ["#191919", "#3c3c3c", "#6a6258", "#8d8376", "#2f3a36"];

function StudyMark({ study, reflect = false, framed = false }: { study: GalleryStudy; reflect?: boolean; framed?: boolean }) {
  const width = 80;
  const height = Math.max(48, Math.round(80 / study.ratio));
  const ink = INK[Number(study.room) % INK.length];
  const mark = study.imageSrc ? (
    <img
      className={reflect ? "immersive-reflection" : undefined}
      src={study.imageSrc}
      alt={reflect ? "" : `${study.artist} ${study.title}`}
      aria-hidden={reflect || undefined}
      width={width}
      height={height}
    />
  ) : (
    <svg
      className={reflect ? "immersive-reflection" : undefined}
      viewBox={`0 0 ${width} ${height}`}
      role={reflect ? undefined : "img"}
      aria-hidden={reflect || undefined}
      aria-label={reflect ? undefined : `${study.artist} ${study.title}`}
    >
      <rect width={width} height={height} fill="#f7f4ee" />
      <rect x="6" y="6" width={width - 12} height={height - 12} fill="none" stroke={ink} strokeWidth="1.4" />
      <line x1="10" y1={height - 14} x2={width - 10} y2="14" stroke={ink} strokeWidth="1.2" />
    </svg>
  );
  if (reflect || !framed) return mark;
  return <div className="floating-frame">{mark}</div>;
}

export function ImmersiveGallery({
  studies,
  gridStudies,
  lead,
  framed = true,
}: {
  studies: GalleryStudy[];
  gridStudies?: GalleryStudy[];
  lead?: ReactNode;
  framed?: boolean;
}) {
  const grid = gridStudies ?? studies;
  return (
    <>
      <div className="immersive-rooms">
        {galleryRows(studies, 3).map((room, roomIndex) => (
          <section className="immersive-room" key={room[0].id} aria-label="Immersive gallery">
            {roomIndex === 0 ? lead : null}
            {room.map((study, index) => (
              framed ? (
                <HungPiece study={study} zone={ZONES[index]} key={study.id} />
              ) : (
                <article className="immersive-piece" data-zone={ZONES[index]} key={study.id}>
                  <div className="immersive-plane">
                    <div className="immersive-art">
                      <StudyMark study={study} />
                      <StudyMark study={study} reflect />
                    </div>
                  </div>
                  <p>
                    <strong>{study.artist}</strong>
                    <span>{study.title}</span>
                  </p>
                </article>
              )
            ))}
          </section>
        ))}
      </div>
      <div className="immersive-fallback gallery-grid">
        {grid.map((study) => (
          <GalleryArtworkCard key={study.id} study={study} framed={framed} />
        ))}
      </div>
    </>
  );
}
