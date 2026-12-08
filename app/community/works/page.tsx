import { redirect } from "next/navigation";

export default function CommunityWorksPage() {
  redirect("/community?board=topic");
}
