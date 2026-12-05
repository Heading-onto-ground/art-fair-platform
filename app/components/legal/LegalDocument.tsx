import Link from "next/link";
import TopBar from "@/app/components/TopBar";
import { F, S } from "@/lib/design";

export type LegalSection = { heading: string; body: string[] };

export function LegalDocument(props: { title: string; updated: string; sections: LegalSection[] }) {
  return (
    <div style={{ minHeight: "100vh", background: "#F7F6F2", color: "#1A1A1A" }}>
      <TopBar />
      <main style={{ maxWidth: 720, margin: "0 auto", padding: "28px 20px 64px" }}>
        <h1 style={{ fontFamily: S, fontSize: 36, fontWeight: 500, margin: "0 0 8px" }}>{props.title}</h1>
        <p style={{ fontFamily: F, fontSize: 13, color: "#6E6860", marginTop: 0 }}>{props.updated}</p>
        {props.sections.map((section) => (
          <section key={section.heading}>
            <h2 style={{ fontFamily: S, fontSize: 22, fontWeight: 500, margin: "28px 0 8px" }}>{section.heading}</h2>
            {section.body.map((paragraph) => (
              <p key={paragraph.slice(0, 48)} style={{ fontFamily: F, fontSize: 15, lineHeight: 1.6, margin: "0 0 12px" }}>
                {paragraph}
              </p>
            ))}
          </section>
        ))}
        <p style={{ fontFamily: F, fontSize: 13, marginTop: 36 }}>
          <Link href="/privacy">Privacy</Link>
          {" · "}
          <Link href="/terms">Terms</Link>
          {" · "}
          <Link href="/data-deletion">Data deletion</Link>
          {" · "}
          <a href="mailto:contactnoaslab@gmail.com">contactnoaslab@gmail.com</a>
        </p>
      </main>
    </div>
  );
}
