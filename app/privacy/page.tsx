import { LegalDocument } from "@/app/components/legal/LegalDocument";
import { LEGAL_UPDATED, privacySections } from "@/lib/legal/reviewDocuments";

export const metadata = { title: "Privacy | ROB", robots: { index: false, follow: false } };

export default function PrivacyPage() {
  return <LegalDocument title="Privacy" updated={LEGAL_UPDATED} sections={privacySections} />;
}
