import { LegalDocument } from "@/app/components/legal/LegalDocument";
import { deletionStatusSections, type DeletionStatusView } from "@/lib/instagram/deletionStatusCopy";
import { getInstagramStore } from "@/lib/instagram/store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Deletion status | ROB", robots: { index: false, follow: false } };

async function loadView(code: string): Promise<DeletionStatusView> {
  if (!code) return { kind: "missing_code" };
  try {
    const row = await getInstagramStore().getDeletionByCode(code);
    if (!row) return { kind: "not_found" };
    return row.status === "COMPLETED" ? { kind: "completed" } : { kind: "received" };
  } catch {
    return { kind: "unavailable" };
  }
}

export default async function DeletionStatusPage({ searchParams }: { searchParams: { code?: string } }) {
  const code = String(searchParams.code || "").trim();
  const view = await loadView(code);
  return <LegalDocument title="Deletion status" updated={code || "No confirmation code"} sections={deletionStatusSections(view)} />;
}
