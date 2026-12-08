import TopBar from "@/app/components/TopBar";

export default function RootLoading() {
  return (
    <>
      <TopBar />
      <main id="main-content" className="rob-shell" style={{ minHeight: "50vh" }} />
    </>
  );
}
