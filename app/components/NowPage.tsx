"use client";

import TopBar from "@/app/components/TopBar";
import NowFeed from "@/app/components/NowFeed";
import { useLanguage } from "@/lib/useLanguage";

export default function NowPage() {
  const { lang } = useLanguage();

  return (
    <>
      <TopBar hideOnMobile />
      <main
        id="main-content"
        className="mobile-app-main now-main af-page"
        style={{
          maxWidth: 1120,
          margin: "0 auto",
          padding: "20px 12px 48px",
          background: "transparent",
          minHeight: "calc(100vh - 56px)",
        }}
      >
        <NowFeed lang={lang} />
      </main>
    </>
  );
}
