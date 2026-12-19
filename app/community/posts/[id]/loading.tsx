import TopBar from "@/app/components/TopBar";

export default function CommunityPostLoading() {
  return (
    <>
      <TopBar />
      <main id="main-content" className="rob-shell" style={{ minHeight: "50vh", padding: "28px 0 96px" }}>
        <div style={{ height: 14, width: 120, background: "#EFEAE3" }} />
        <div style={{ height: 36, width: "68%", background: "#EFEAE3", margin: "18px 0 28px" }} />
        <div style={{ display: "grid", gap: 10 }}>
          <div style={{ height: 16, width: "100%", background: "#EFEAE3" }} />
          <div style={{ height: 16, width: "92%", background: "#EFEAE3" }} />
          <div style={{ height: 16, width: "80%", background: "#EFEAE3" }} />
        </div>
      </main>
    </>
  );
}
