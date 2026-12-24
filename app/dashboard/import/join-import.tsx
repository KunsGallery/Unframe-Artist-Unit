"use client";

import Link from "next/link";
import { linkWithPopup } from "firebase/auth";
import { ArrowRight, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../../auth-provider";
import type { T } from "../../components/work-fields";
import { useLanguage } from "../../i18n-provider";
import { tx } from "../../i18n-shared";
import { finishImport, findJoinInfo, ImportError, runImport, type ImportProblem } from "../../join-import/client";
import { fieldChoices, importOrbs, workChoices, type ImportOrbs, type JoinFound } from "../../join-import/model";
import { authProvider } from "../../login/providers";
import { useUserProfile } from "../../profile";
import { DashboardSidebar } from "../dashboard-sidebar";
import { ImportChoices } from "./import-choices";
import "../start/start-wizard.css";
import "./join-import.css";

type Stage = "intro" | "finding" | "choose" | "saving" | "done";

const problems: Record<ImportProblem, [string, string]> = {
  "sign-in": ["로그인이 풀렸어요. 다시 로그인해 주세요.", "Please sign in again."],
  "no-google": ["join에서 쓰던 구글 계정을 먼저 연결해 주세요.", "Connect the Google account you use on join first."],
  "no-account": ["이 구글 계정으로 join에 가입한 기록이 없어요. join에서 쓰던 구글 계정이 맞는지 확인해 주세요.", "No join account uses this Google account. Check that it is the one you use there."],
  "no-data": ["join에 아직 적어 둔 정보가 없어요. 프로필은 U.A.U에서 바로 채우셔도 돼요.", "There is nothing saved on join yet. You can fill in your profile here."],
  busy: ["여러 번 불러와서 잠시 쉬어야 해요. 한 시간 뒤에 다시 해 주세요.", "Too many tries. Please try again in an hour."],
  failed: ["지금은 join에서 불러오지 못했어요. 잠시 뒤 다시 눌러 주세요.", "join could not be reached. Try again in a moment."],
};

export function JoinImport() {
  const { locale } = useLanguage();
  const t: T = (ko, en) => tx(locale, en, ko);
  const { user, loading: authLoading } = useAuth();
  const { profile, loading } = useUserProfile(user?.uid);
  const [stage, setStage] = useState<Stage>("intro");
  const [linkedNow, setLinkedNow] = useState(false);
  const [found, setFound] = useState<JoinFound | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [error, setError] = useState("");
  const [photo, setPhoto] = useState(0);
  const [asking, setAsking] = useState(false);
  const [result, setResult] = useState<{ count: number; withoutPhoto: string[]; orbs: ImportOrbs } | null>(null);

  const fields = useMemo(() => found ? fieldChoices(found, profile) : [], [found, profile]);
  const works = useMemo(() => found ? workChoices(found, profile) : [], [found, profile]);
  const chosenFields = fields.filter((item) => !item.taken && picked.has(item.key));
  const chosenWorks = works.filter((item) => !item.taken && picked.has(item.id));
  const chosen = chosenFields.length + chosenWorks.length;
  const open = fields.some((item) => !item.taken) || works.some((item) => !item.taken);

  // Each step is a new page to read, so start it at the top.
  const page = stage === "saving" ? "choose" : stage === "choose" || stage === "done" ? stage : "";
  useEffect(() => { if (page) window.scrollTo({ top: 0 }); }, [page]);

  if (authLoading || (user && loading)) return <main className="dashboard-page"><p className="page-wrap">{t("여는 중…", "Opening…")}</p></main>;
  if (!user) return <main className="dashboard-page page-wrap"><Link href="/login">{t("join 정보를 불러오려면 로그인해 주세요", "Sign in to bring in your details")}</Link></main>;
  const shell = (content: React.ReactNode) => <main className="dashboard-page start-page"><div className="dashboard-wrap"><DashboardSidebar active="start" /><section className="dashboard-main start-wizard join-import"><h1>{t("join 정보 불러오기", "Bring in your join details")}</h1>{content}</section></div></main>;
  if (profile?.accountType !== "artist") return shell(<p>{t("작가 계정에서 쓸 수 있어요.", "This page is for artist accounts.")}</p>);

  const hasGoogle = linkedNow || user.providerData.some((item) => item.providerId === "google.com");
  const show = (caught: unknown) => setError(t(...problems[caught instanceof ImportError && problems[caught.code] ? caught.code : "failed"]));

  async function connectGoogle() {
    setError("");
    try {
      const { user: updated } = await linkWithPopup(user!, authProvider("google.com"));
      await updated.getIdToken(true);
      setLinkedNow(true);
    } catch (caught) {
      const code = (caught as { code?: string }).code || "";
      if (/popup-closed-by-user|cancelled-popup-request/.test(code)) return;
      setError(/credential-already-in-use|email-already-in-use/.test(code)
        ? t("이 구글 계정은 다른 U.A.U 계정에서 쓰고 있어요. 그 계정으로 로그인해서 불러와 주세요.", "Another U.A.U account uses this Google account. Sign in with that one.")
        : t("구글 계정을 연결하지 못했어요. 다시 눌러 주세요.", "Google was not connected. Please try again."));
    }
  }

  async function find() {
    setStage("finding"); setError("");
    try {
      const next = await findJoinInfo(user!);
      setFound(next);
      setPicked(new Set([...fieldChoices(next, profile).filter((item) => !item.taken).map((item) => item.key), ...workChoices(next, profile).filter((item) => !item.taken).map((item) => item.id)]));
      setStage("choose");
    } catch (caught) { show(caught); setStage("intro"); }
  }

  async function bring() {
    if (!found || !chosen) return;
    setStage("saving"); setError(""); setPhoto(0);
    try {
      const saved = await runImport(user!, found, chosenFields.map((item) => item.key), chosenWorks.map((item) => item.work), setPhoto);
      // The details are in; if only this last step fails, the artist can press it again on the last page.
      // "already" on the second try means the first one paid and only its answer was lost.
      const orbs = await finishImport(user!).catch(async (): Promise<ImportOrbs> => {
        const second = await finishImport(user!).catch((): ImportOrbs => "waiting");
        return second === "already" ? "paid" : second;
      });
      setResult({ ...saved, orbs });
      setStage("done");
    } catch { setError(t("저장하지 못했어요. 잠시 뒤 다시 눌러 주세요.", "Could not save. Try again in a moment.")); setStage("choose"); }
  }

  async function askOrbs() {
    setError(""); setAsking(true);
    try {
      const orbs = await finishImport(user!);
      setResult((current) => ({ count: 0, withoutPhoto: [], ...current, orbs }));
      setStage("done");
      if (orbs === "waiting" && result) setError(t("아직 넣지 못했어요. 잠시 뒤 다시 눌러 주세요.", "Not yet. Please try again in a moment."));
    } catch (caught) { show(caught); }
    setAsking(false);
  }

  const toggle = (id: string) => setPicked((current) => { const next = new Set(current); if (!next.delete(id)) next.add(id); return next; });
  const alert = error && <p className="start-error" role="alert">{error}</p>;

  if (stage === "done" && result) return shell(<section className="start-card" role="status">
    <h2>{result.count > 0 ? t(`${result.count}가지를 가져왔어요.`, `${result.count} items are in your profile.`) : t("새로 가져올 정보가 없었어요.", "There was nothing new to bring in.")}</h2>
    {result.withoutPhoto.length > 0 && <p className="start-note">{t(`사진을 옮기지 못한 작품이 있어요: ${result.withoutPhoto.join(", ")}. '내 작품'에서 사진만 올려 주세요.`, `These works came without a photo: ${result.withoutPhoto.join(", ")}. Add it in My works.`)}</p>}
    <p>{{
      paid: t(`추가 오브 ${importOrbs}개가 들어왔어요.`, `Your ${importOrbs} extra Orbs are in your wallet.`),
      already: t(`추가 오브 ${importOrbs}개는 이미 받으셨어요.`, `You already have your ${importOrbs} extra Orbs.`),
      used: t("이 join 정보로는 다른 U.A.U 계정에서 추가 오브를 이미 받았어요.", "Another U.A.U account already received the extra Orbs for these join details."),
      waiting: t(`추가 오브 ${importOrbs}개를 아직 넣지 못했어요. 가져온 정보는 잘 저장되어 있으니, 아래 버튼을 눌러 다시 받아 주세요. 계속 안 되면 UNFRAME이 확인해서 넣어 드려요.`, `Your ${importOrbs} extra Orbs are not in yet. Your details are saved; press below to try again. If it keeps failing, UNFRAME will add them for you.`),
    }[result.orbs]}</p>
    {result.orbs === "waiting" && <button type="button" className="button ji-orbs" disabled={asking} onClick={() => void askOrbs()}>{asking ? t("넣는 중…", "Adding…") : t(`오브 ${importOrbs}개 다시 받기`, `Get the ${importOrbs} Orbs`)}</button>}
    {alert}
    <div className="start-review-actions"><Link className="button button-blue" href="/dashboard/start">{t("프로필 이어서 채우기", "Continue your profile")} <ArrowRight size={14} /></Link><Link className="button" href="/dashboard/works">{t("내 작품 보기", "See my works")}</Link></div>
  </section>);

  if ((stage === "choose" || stage === "saving") && found) return shell(<>
    <p className="start-lede">{t("가져올 것만 남기고 체크를 풀어 주세요. U.A.U에 이미 적은 내용은 바뀌지 않아요.", "Untick anything you don't want. What you already wrote in U.A.U stays as it is.")}</p>
    <section className="start-card">
      <ImportChoices t={t} fields={fields} works={works} picked={picked} onToggle={toggle} disabled={stage === "saving"} />
      <p className="start-note">{t("작품 가격과 주소, 포트폴리오 파일은 가져오지 않아요. 누르면 고른 정보를 U.A.U 프로필에 저장하는 데 동의하는 거예요.", "Prices, address and portfolio file are left out. Pressing the button means you agree to save what you ticked in your U.A.U profile.")}{profile.publicSlug ? ` ${t("작가 페이지가 공개되어 있다면 작품과 작가노트는 바로 보여요.", "If your artist page is public, works and statement show there right away.")}` : ""}</p>
      {alert}
      <div className="start-foot">
        <button type="button" className="button" disabled={stage === "saving"} onClick={() => { setStage("intro"); setFound(null); setError(""); }}>{t("그만두기", "Cancel")}</button>
        <button type="button" className="button button-blue" disabled={(open && !chosen) || stage === "saving" || asking} onClick={() => void (open ? bring() : askOrbs())}>{stage === "saving"
          ? chosenWorks.length && photo < chosenWorks.length ? t(`작품 사진 옮기는 중 ${photo + 1}/${chosenWorks.length}`, `Copying photo ${photo + 1}/${chosenWorks.length}`) : t("저장 중…", "Saving…")
          : open ? t(`고른 ${chosen}가지 가져오기`, `Bring in ${chosen}`) : asking ? t("넣는 중…", "Adding…") : t(`추가 오브 ${importOrbs}개 받기`, `Get ${importOrbs} extra Orbs`)}</button>
      </div>
    </section>
  </>);

  return shell(<>
    <p className="start-lede">{t("UNFRAME 신청 사이트(join.unframe.kr)에 적어 둔 이름, 연락처, 작가노트, 작품을 U.A.U 프로필로 가져와요.", "Bring the name, contact, statement and works you saved on join.unframe.kr into your U.A.U profile.")}</p>
    <section className="start-card">
      <ol className="ji-steps">
        <li>{t("같은 구글 계정으로 적어 둔 정보만 찾아요.", "We look only for details saved with the same Google account.")}</li>
        <li>{t("찾은 내용을 보고 가져올 것을 골라요.", "You see what was found and choose.")}</li>
        <li>{t(`가져오기를 마치면 추가 오브 ${importOrbs}개를 드려요. 한 번만 받을 수 있어요.`, `When you finish you get ${importOrbs} extra Orbs, once.`)}</li>
      </ol>
      {hasGoogle
        ? <button type="button" className="button button-blue" disabled={stage === "finding"} onClick={() => void find()}><Search size={14} /> {stage === "finding" ? t("찾는 중…", "Looking…") : t("join에서 내 정보 찾기", "Find my join details")}</button>
        : <><p className="start-note">{t("지금 계정에는 구글 로그인이 연결되어 있지 않아요. 연결하면 다음부터 구글로도 이 계정에 들어올 수 있어요.", "This account has no Google sign-in yet. Once connected, you can also open it with Google.")}</p><button type="button" className="button button-blue" onClick={() => void connectGoogle()}>{t("join에서 쓰던 구글 계정 연결하기", "Connect the Google account you use on join")}</button></>}
      {alert}
    </section>
  </>);
}
