import { redirect } from "next/navigation";

export default function CommunityArchivePage() {
  redirect("/community?board=topic");
}
