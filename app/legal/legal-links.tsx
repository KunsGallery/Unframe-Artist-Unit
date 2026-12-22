import Link from "next/link";
import { tx, type Locale } from "../i18n-shared";
import { legalPublished } from "./legal-content";

/** Footer links. Nothing shows until the documents are approved. */
export function LegalLinks({ locale }: { locale: Locale }) {
  if (!legalPublished) return null;
  return <><Link href="/terms">{tx(locale, "Terms", "이용약관")}</Link><Link href="/privacy">{tx(locale, "Privacy policy", "개인정보처리방침")}</Link></>;
}

/** Shown under the sign-up and Google buttons once the documents are approved. */
export function LegalNotice({ locale }: { locale: Locale }) {
  if (!legalPublished) return null;
  return <p className="auth-legal">{tx(locale,
    <>By creating an account you agree to the <Link href="/terms">terms</Link> and confirm you have read the <Link href="/privacy">privacy policy</Link>.</>,
    <>계정을 만들면 <Link href="/terms">이용약관</Link>에 동의하고 <Link href="/privacy">개인정보처리방침</Link>을 확인한 것으로 봅니다.</>)}</p>;
}
