import { redirect } from "next/navigation";

export default function EarlierCommunityBoardPage() {
  redirect("/community?board=general");
}
