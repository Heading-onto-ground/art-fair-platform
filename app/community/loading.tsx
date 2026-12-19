import TopBar from "@/app/components/TopBar";

export default function CommunityLoading() {
  return (
    <>
      <TopBar />
      <main id="main-content" className="rob-shell" style={{ minHeight: "50vh", padding: "28px 0 96px" }}>
        <div style={{ height: 28, width: 160, background: "#EFEAE3", marginBottom: 18 }} />
        <div style={{ display: "grid", gap: 10 }}>
          <div style={{ height: 18, width: "70%", background: "#EFEAE3" }} />
          <div style={{ height: 18, width: "54%", background: "#EFEAE3" }} />
          <div style={{ height: 18, width: "62%", background: "#EFEAE3" }} />
          <div style={{ height: 18, width: "48%", background: "#EFEAE3" }} />
        </div>
      </main>
    </>
  );
}
