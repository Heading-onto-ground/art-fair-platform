import { LegalDocument } from "@/app/components/legal/LegalDocument";
import { LEGAL_UPDATED, termsSections } from "@/lib/legal/reviewDocuments";

export const metadata = { title: "Terms | ROB", robots: { index: false, follow: false } };

export default function TermsPage() {
  return <LegalDocument title="Terms" updated={LEGAL_UPDATED} sections={termsSections} />;
}
