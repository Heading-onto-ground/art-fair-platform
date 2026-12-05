import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import TopBar from "@/app/components/TopBar";
import ArtistBottomNav from "@/app/components/ArtistBottomNav";
import { GalleryArtworkCard, type GalleryStudy } from "@/app/components/gallery/GalleryArtworkCard";
import { nativeInstagramGalleryEnabled } from "@/lib/gallery/nativeGate";
import { ImmersiveGallery } from "@/app/components/gallery/ImmersiveGallery";
import { loadSelectedLocalArtworks } from "@/lib/gallery/localPreviewArtworks";
import { DESKTOP_GALLERY_SRC, GALLERY_ROOM_NAMES, GALLERY_ROOMS, IMMERSIVE_GALLERY_SRC } from "@/lib/gallery/rooms";
import "@/app/components/gallery/gallery.css";
import "@/app/components/home/artwork-home.css";

export const metadata: Metadata = {
  title: { absolute: "DESIGN PREVIEW | ROB" },
  robots: { index: false, follow: false },
};

const STUDIES: GalleryStudy[] = [
  { id: "study-01", artist: "Preview", title: "Study 01", room: "0", ratio: 0.8 },
  { id: "study-02", artist: "Preview", title: "Study 02", room: "1", ratio: 1.35 },
  { id: "study-03", artist: "Preview", title: "Study 03", room: "2", ratio: 1 },
  { id: "study-04", artist: "Preview", title: "Study 04", room: "3", ratio: 0.72 },
  { id: "study-05", artist: "Preview", title: "Study 05", room: "4", ratio: 1.15 },
  { id: "study-06", artist: "Preview", title: "Study 06", room: "5", ratio: 0.9 },
  { id: "study-07", artist: "Preview", title: "Study 07", room: "6", ratio: 1.45 },
  { id: "study-08", artist: "Preview", title: "Study 08", room: "7", ratio: 1 },
  { id: "study-09", artist: "Preview", title: "Study 09", room: "8", ratio: 0.78 },
];

export default function DesignPreviewPage({
  searchParams,
}: {
  searchParams?: { set?: string; view?: string; device?: string; gallery?: string; works?: string; hang?: string };
}) {
  if (process.env.NODE_ENV === "production") notFound();
  const nine = searchParams?.set === "nine";
  const view = searchParams?.view ?? "home";
  const mobile = searchParams?.device === "mobile";
  const flat = searchParams?.gallery === "flat";
  const localMode = searchParams?.works === "local";
  const plain = searchParams?.hang === "before";
  const localWorks = localMode ? loadSelectedLocalArtworks() : null;
  const usingLocal = Boolean(localWorks && localWorks.length > 0);
  const studies = usingLocal && localWorks ? localWorks.slice(0, 3) : nine ? STUDIES : STUDIES.slice(0, 4);
  const catalog = usingLocal && localWorks ? localWorks : STUDIES;
  const discovery = view === "search" || view === "all";
  const href = (next: string, frame = mobile, space = !flat) => {
    const query = new URLSearchParams({ set: nine ? "nine" : "four", view: next });
    if (frame) query.set("device", "mobile");
    if (localMode) query.set("works", "local");
    if (plain) query.set("hang", "before");
    if (!frame && next === "home" && !space) query.set("gallery", "flat");
    return `/design-preview?${query.toString()}`;
  };
  const showImmersive = !mobile && view === "home" && !flat;

  if (mobile) {
    const frameSrc = href(view, false);
    return (
      <div className="phone-stage">
        <p className="gallery-banner">Mobile preview · 390px · {usingLocal ? "local 1wh13 artworks" : localMode ? "local files missing, study preview" : "design studies"} · native Instagram cards {nativeInstagramGalleryEnabled() ? "on" : "off"}</p>
        <nav className="phone-nav" aria-label="Mobile preview sections">
          <Link href={href("home")}>메인</Link>
          <Link href={href("all")}>모두 보기</Link>
          <Link href={href("search")}>검색</Link>
          <Link href={frameSrc}>넓은 화면</Link>
        </nav>
        <iframe className="phone-frame" src={frameSrc} title="ROB mobile gallery preview" width={390} height={844} />
      </div>
    );
  }

  return (
    <div className={`gallery-page af-page${plain ? " gallery-hang-before" : " gallery-hang-framed"}`}>
      <p className="gallery-banner">{usingLocal ? "Local 1wh13 preview · not operational" : localMode ? "Local artwork files were not found · study preview" : "Design preview · not operational artwork"} · native Instagram cards {nativeInstagramGalleryEnabled() ? "on" : "off"}</p>
      <TopBar />
      <main className={`af-wrap mobile-app-main${showImmersive ? "" : " rob-shell"}`}>
        <div className={showImmersive ? "rob-shell" : undefined}>
        <Link className={showImmersive ? "gallery-lead immersive-lead-mobile" : "gallery-lead"} href="/search">최근 작업물을 검색하세요.</Link>
        <div className="af-section-head">
          <h2>{view === "assets" ? "공간" : view === "search" ? "검색" : view === "all" ? "모두 보기" : view === "profile" ? "작가" : view === "detail" ? "작품" : view === "community" ? "커뮤니티" : view === "calls" ? "오픈콜" : "작품"}</h2>
          <Link href={href(view === "home" ? "all" : "home")}>{usingLocal ? `${catalog.length}점` : nine ? "9개 검토" : "4개 상태"}</Link>
        </div>
        </div>
        {showImmersive ? (
          <ImmersiveGallery
            studies={studies}
            gridStudies={usingLocal ? catalog : undefined}
            framed={!plain}
            lead={<Link className="immersive-search" href="/search">최근 작업물을 검색하세요.</Link>}
          />
        ) : view === "assets" ? (
          <section className="asset-sheet">
            <figure>
              <img src={DESKTOP_GALLERY_SRC} width={2400} height={1100} alt="Empty desktop white cube, 2400 by 1100" />
              <figcaption>Desktop White Cube · empty room</figcaption>
            </figure>
            <figure>
              <img src={IMMERSIVE_GALLERY_SRC} width={2400} height={1350} alt="Empty immersive skylight gallery, 2400 by 1350" />
              <figcaption>Desktop immersive skylight · empty room</figcaption>
            </figure>
            <div className="asset-rooms">
              {GALLERY_ROOMS.map((src, index) => (
                <figure key={src}>
                  <img src={src} width={800} height={800} alt={`Empty ${GALLERY_ROOM_NAMES[index]} room`} />
                  <figcaption>{`0${index + 1} ${GALLERY_ROOM_NAMES[index]}`}</figcaption>
                </figure>
              ))}
            </div>
          </section>
        ) : view === "profile" || view === "detail" || view === "community" || view === "calls" ? (
          <section className="gallery-archive">
            {view === "profile" ? <p>작가 이름, 짧은 소개, 그리고 아래 전시가 한 개인전의 순서입니다.</p> : null}
            {view === "detail" ? <p>한 작품을 원본 비율로 두고, 작가명과 제목만 캡션으로 둡니다.</p> : null}
            {view === "community" ? <article><h2>토론 제목</h2><p>본문은 카드 장식 없이 읽히는 편집 면입니다.</p></article> : null}
            {view === "calls" ? <article><h2>전시 기회</h2><p>장소 · 마감. 정보는 장식보다 앞에 둡니다.</p></article> : null}
            {view === "profile" || view === "detail" ? (
              <div className="gallery-show">
                {(view === "detail" ? catalog.slice(0, 1) : catalog.slice(0, 3)).map((study) => (
                  <GalleryArtworkCard key={study.id} study={study} framed={!plain} />
                ))}
              </div>
            ) : null}
          </section>
        ) : discovery ? (
          <div className="gallery-grid">
            {catalog.map((study) => (
              <GalleryArtworkCard key={study.id} study={study} framed={!plain} />
            ))}
          </div>
        ) : (
          <div className="gallery-show">
            {studies.map((study) => (
              <GalleryArtworkCard key={study.id} study={study} framed={!plain} />
            ))}
          </div>
        )}
        <nav className={`gallery-note${showImmersive ? " rob-shell" : ""}`} aria-label="Design preview sections">
          <Link href={href("home")}>메인</Link>
          {" · "}
          <Link href={href("all")}>모두 보기</Link>
          {" · "}
          <Link href={href("search")}>검색</Link>
          {" · "}
          <Link href={href("profile")}>프로필</Link>
          {" · "}
          <Link href={href("detail")}>상세</Link>
          {" · "}
          <Link href={href("community")}>커뮤니티</Link>
          {" · "}
          <Link href={href("calls")}>오픈콜</Link>
          {" · "}
          <Link href={href("assets")}>공간 에셋</Link>
          {" · "}
          <Link href={`/design-preview?set=${nine ? "four" : "nine"}&view=${view}${localMode ? "&works=local" : ""}${plain ? "&hang=before" : ""}${flat && view === "home" ? "&gallery=flat" : ""}`}>{nine ? "4점 보기" : "9점 보기"}</Link>
          {" · "}
          <Link href={`/design-preview?set=${nine ? "nine" : "four"}&view=${view}${localMode ? "&works=local" : ""}${plain ? "" : "&hang=before"}${flat && view === "home" ? "&gallery=flat" : ""}`}>{plain ? "액자 적용" : "이전 크기"}</Link>
          {" · "}
          <Link href={href(view, true)}>모바일 9분할</Link>
          {view === "home" ? (
            <>
              {" · "}
              <Link href={href("home", false, !showImmersive)}>{showImmersive ? "평면 전시" : "입체 전시"}</Link>
            </>
          ) : null}
        </nav>
      </main>
      <ArtistBottomNav lang="ko" />
    </div>
  );
}
