import { LegalDocument } from "@/app/components/legal/LegalDocument";
import { deletionSections, LEGAL_UPDATED } from "@/lib/legal/reviewDocuments";

export const metadata = { title: "Data deletion | ROB", robots: { index: false, follow: false } };

export default function DataDeletionPage() {
  return <LegalDocument title="Data deletion" updated={LEGAL_UPDATED} sections={deletionSections} />;
}
