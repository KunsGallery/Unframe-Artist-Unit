import type { Metadata } from "next";
import { terms } from "../legal/legal-content";
import { LegalPage } from "../legal/legal-page";

export const metadata: Metadata = { title: "이용약관 | U.A.U" };

export default function Page() {
  return <LegalPage document={terms} />;
}
