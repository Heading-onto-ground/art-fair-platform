"use client";

import { useLayoutEffect, useRef, useState } from "react";
import type { GalleryStudy } from "@/app/components/gallery/GalleryArtworkCard";
import { quadMatrix3d } from "@/lib/gallery/homography";
import { centerWallRect, sideWallQuad, type WallPoint } from "@/lib/gallery/wallProjection";

const SOURCE_WIDTH = 480;

type Pose = {
  matrix?: string;
  left: number;
  top: number;
  width: number;
  height: number;
  captionX: number;
  captionY: number;
};

function captionAnchor(points: WallPoint[]): { x: number; y: number } {
  const bottomLeft = points[3];
  const bottomRight = points[2];
  return { x: (bottomLeft.x + bottomRight.x) / 2, y: (bottomLeft.y + bottomRight.y) / 2 };
}

export function HungPiece({ study, zone }: { study: GalleryStudy; zone: "left" | "center" | "right" }) {
  const pieceRef = useRef<HTMLElement>(null);
  const [pose, setPose] = useState<Pose | null>(null);

  useLayoutEffect(() => {
    const room = pieceRef.current?.closest(".immersive-room");
    if (!(room instanceof HTMLElement)) return;
    const measure = () => {
      const width = room.clientWidth;
      const height = room.clientHeight;
      if (width < 10 || height < 10) return;
      const sourceHeight = SOURCE_WIDTH / Math.max(study.ratio, 0.2);
      if (zone === "center") {
        const rect = centerWallRect(study.ratio);
        setPose({
          left: rect.left * width,
          top: rect.top * height,
          width: rect.width * width,
          height: rect.height * height,
          captionX: rect.left + rect.width / 2,
          captionY: rect.top + rect.height,
        });
        return;
      }
      const quad = sideWallQuad(zone, study.ratio).map((point) => ({ x: point.x * width, y: point.y * height }));
      const anchor = captionAnchor(sideWallQuad(zone, study.ratio));
      setPose({
        matrix: quadMatrix3d(SOURCE_WIDTH, sourceHeight, quad),
        left: 0,
        top: 0,
        width: SOURCE_WIDTH,
        height: sourceHeight,
        captionX: anchor.x,
        captionY: anchor.y,
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(room);
    return () => observer.disconnect();
  }, [study.ratio, zone]);

  const frameStyle = pose
    ? {
        left: pose.left,
        top: pose.top,
        width: pose.width,
        height: pose.height,
        transform: pose.matrix,
        visibility: "visible" as const,
      }
    : { visibility: "hidden" as const };

  return (
    <article className="hung-piece" data-zone={zone} ref={pieceRef}>
      <div className="hung-frame" style={frameStyle}>
        {study.imageSrc ? (
          <img src={study.imageSrc} alt={`${study.artist} ${study.title}`} />
        ) : null}
      </div>
      <p
        className="hung-caption"
        style={pose ? { left: `${pose.captionX * 100}%`, top: `calc(${pose.captionY * 100}% + 10px)` } : undefined}
      >
        <strong>{study.artist}</strong>
        <span>{study.title}</span>
      </p>
    </article>
  );
}
