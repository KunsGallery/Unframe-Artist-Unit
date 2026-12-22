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

/** Next to the publish switch: publishing also allows the introductions in section 4 of the terms. */
export function ShowcaseNotice({ locale }: { locale: Locale }) {
  if (!legalPublished) return null;
  return <p className="showcase-notice">{tx(locale,
    <>Once published, UNFRAME may introduce your work with your name on Instagram and the gallery website. The copyright stays yours. If you would rather not, write to hello@uau.unframe.kr. <Link href="/terms" target="_blank">Terms</Link></>,
    <>공개하면 UNFRAME이 인스타그램과 갤러리 홈페이지에 작가 이름과 함께 작품을 소개할 수 있어요. 저작권은 작가에게 있고, 원하지 않으면 hello@uau.unframe.kr로 알려 주세요. <Link href="/terms" target="_blank">이용약관 보기</Link></>)}</p>;
}
