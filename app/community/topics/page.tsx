import { redirect } from "next/navigation";

export default function CommunityTopicsPage() {
  redirect("/community?board=topic");
}
