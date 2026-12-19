"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function AdminCommunityTopicsRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/admin/community?board=topic");
  }, [router]);
  return null;
}
