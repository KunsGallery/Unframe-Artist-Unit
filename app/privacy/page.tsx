import type { Metadata } from "next";
import { privacy } from "../legal/legal-content";
import { LegalPage } from "../legal/legal-page";

export const metadata: Metadata = { title: "개인정보처리방침 | U.A.U" };

export default function Page() {
  return <LegalPage document={privacy} />;
}
