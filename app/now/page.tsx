import type { Metadata } from "next";
import NowPage from "@/app/components/NowPage";
import { crawlRobots } from "@/lib/seo";

export const metadata: Metadata = {
  title: { absolute: "Now | ROB" },
  robots: crawlRobots(false, true),
};

export default function NowRoute() {
  return <NowPage />;
}
