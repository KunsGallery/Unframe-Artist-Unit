"use client";

import { useEffect } from "react";
import { useLanguage } from "../../i18n-provider";
import { tx } from "../../i18n-shared";
import { receiveNaverAnswer } from "../naver-sign-in";

export function NaverReturn() {
  const { locale } = useLanguage();
  useEffect(() => { receiveNaverAnswer(window.location.search); }, []);
  return <main className="dashboard-page"><div className="auth-guard">{tx(locale, "Finishing Naver sign-in…", "네이버 로그인을 마치고 있습니다…")}</div></main>;
}
