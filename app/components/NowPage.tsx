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
          background: "transparent",
          minHeight: "calc(100vh - 56px)",
        }}
      >
        <NowFeed lang={lang} />
      </main>
    </>
  );
}
