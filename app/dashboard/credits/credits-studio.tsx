"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { collection, doc, onSnapshot, query, where } from "firebase/firestore";
import { ArrowUpRight, Check, Copy } from "lucide-react";
import { useAuth } from "../../auth-provider";
import { db } from "../../firebase-client";
import { useLanguage } from "../../i18n-provider";
import { tx } from "../../i18n-shared";
import { useUserProfile, savePrivateWorkCaption } from "../../profile";
import { captionAlternatives, captionDraftMax, CaptionDraftError, captionInput, captionTarget, listCaptionWorks, type CaptionTarget } from "../../artist/work-caption-draft";
import { MetaLine } from "../../components";
import { DashboardSidebar } from "../dashboard-sidebar";
import { creditTools, priceFor, reasonLabel, spendPrices, translateShortMax, type CreditTool } from "../../credits/credit-model";
import { clearCreditRequest, creditRequest } from "../../credits/credit-request-client";
import { programReward } from "../../programs/programs-model";

type Entry = { id: string; delta: number; reason: string; note: string; at: Date | null };

const failures: Record<string, string> = {
  balance: "크레딧이 모자라요. 테마 챌린지나 오픈 스튜디오에서 뽑히면 크레딧이 생겨요.",
  busy: "다른 도구가 아직 쓰는 중이에요. 잠시 뒤 다시 눌러 주세요.",
  signin: "로그인이 풀렸어요. 다시 로그인해 주세요.",
  unavailable: "글쓰기 도구를 아직 켜지 않았어요. 곧 열려요.",
  refusal: "이 글은 도구가 쓰지 못했어요. 크레딧은 쓰지 않았어요.",
  failed: "도구가 바빠요. 크레딧은 쓰지 않았어요. 잠시 뒤 다시 해 주세요.",
  pending: "이전 요청의 결과를 아직 확인하지 못했어요. 내용을 바꾸지 말고 잠시 뒤 다시 눌러 주세요.",
  result_expired: "이 요청의 크레딧 사용은 이미 기록됐어요. 이전 문구는 다시 열 수 없어요. 새 글이 필요하면 내용을 바꿔 요청해 주세요.",
  expired: "이전 요청 시간이 끝났어요. 그 요청에는 크레딧이 쓰이지 않았어요.",
  account_limit: "오늘은 글쓰기 횟수를 모두 사용했어요. 내일 오전 9시부터 다시 쓸 수 있어요.",
  global_limit: "오늘의 전체 글쓰기 한도에 도달했어요. 내일 오전 9시부터 다시 쓸 수 있어요.",
  request_id: "글쓰기 화면을 새로고침한 뒤 다시 해 주세요.",
  request_mismatch: "원문을 확인하고 다시 요청해 주세요.",
};

export function CreditsStudio() {
  const { locale } = useLanguage();
  const t = (ko: string, en: string) => tx(locale, en, ko);
  const { user, loading } = useAuth();
  const { profile, loading: profileLoading } = useUserProfile(user?.uid);
  const [balance, setBalance] = useState<number | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [toolId, setToolId] = useState<CreditTool>("note_polish");
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const [result, setResult] = useState("");
  const [message, setMessage] = useState("");
  const [copied, setCopied] = useState(false);
  const [workId, setWorkId] = useState("");
  const [resultWork, setResultWork] = useState<{ uid: string; target: CaptionTarget } | null>(null);
  const [applyOpen, setApplyOpen] = useState(false);
  const [captionDraft, setCaptionDraft] = useState("");
  const [captionMessage, setCaptionMessage] = useState("");
  const [captionSaving, setCaptionSaving] = useState(false);
  const [captionSaved, setCaptionSaved] = useState(false);

  useEffect(() => {
    setWorkId(""); setResultWork(null); setResult(""); setValues({}); setApplyOpen(false);
    setCaptionMessage(""); setCaptionSaved(false);
  }, [user?.uid]);

  useEffect(() => {
    if (!user || !db) return;
    const stopWallet = onSnapshot(doc(db, "credit_wallets", user.uid), (snapshot) => setBalance(snapshot.exists() ? Number(snapshot.data().balance ?? 0) : 0), () => setBalance(0));
    const stopLedger = onSnapshot(query(collection(db, "credit_ledger"), where("uid", "==", user.uid)), (snapshot) => setEntries(snapshot.docs.map((item) => {
      const data = item.data();
      return { id: item.id, delta: Number(data.delta ?? 0), reason: String(data.reason ?? ""), note: typeof data.note === "string" ? data.note : "", at: typeof data.createdAt?.toDate === "function" ? data.createdAt.toDate() : null };
    }).sort((a, b) => (b.at?.getTime() ?? 0) - (a.at?.getTime() ?? 0)).slice(0, 30)), () => setEntries([]));
    return () => { stopWallet(); stopLedger(); };
  }, [user]);

  const tool = creditTools.find((item) => item.id === toolId)!;
  const works = useMemo(() => listCaptionWorks(profile?.uid === user?.uid ? profile?.siteWorks : undefined), [profile, user?.uid]);
  const selectedWork = works.find((work) => work.id === workId);
  const confirmedTarget = resultWork?.uid === user?.uid ? resultWork?.target : null;
  const alternatives = useMemo(() => captionAlternatives(result), [result]);
  const price = useMemo(() => toolId === "translate" ? spendPrices[(values.text ?? "").trim().length > translateShortMax ? "translate_long" : "translate_short"] : spendPrices[toolId], [toolId, values.text]);

  if (loading || (user && profileLoading)) return <main className="dashboard-page"><p className="page-wrap">{t("크레딧을 여는 중…", "Opening credits…")}</p></main>;
  if (!user) return <main className="dashboard-page page-wrap"><Link href="/login">{t("크레딧을 보려면 로그인해 주세요", "Sign in to see your credits")}</Link></main>;
  if (profile?.accountType !== "artist") return <main className="dashboard-page"><div className="dashboard-wrap"><DashboardSidebar active="credits" /><section className="dashboard-main"><h1>{t("크레딧", "Credits")}</h1><p>{t("크레딧은 작가 계정에서 써요.", "Credits are for artist accounts.")}</p></section></div></main>;

  const resetApplication = () => { setResultWork(null); setApplyOpen(false); setCaptionMessage(""); setCaptionSaved(false); setCaptionDraft(""); };
  const choose = (id: CreditTool) => {
    if (busy || captionSaving) return;
    setToolId(id); setWorkId(""); setValues({}); setResult(""); setMessage(""); resetApplication();
  };
  const chooseWork = (id: string) => {
    const next = works.find((work) => work.id === id);
    setWorkId(id); setValues(next ? captionInput(next) : {}); setResult(""); setMessage(""); resetApplication();
  };
  const beginApply = () => {
    setCaptionMessage(""); setApplyOpen(true);
    const suggested = alternatives[0] || "";
    setCaptionDraft(suggested.length <= captionDraftMax ? suggested : "");
  };
  const applyCaption = async () => {
    if (!confirmedTarget || !applyOpen || captionSaving || captionSaved) return;
    if (!captionDraft.trim() || captionDraft.trim().length > captionDraftMax) return;
    setCaptionSaving(true); setCaptionMessage("");
    try {
      await savePrivateWorkCaption(user.uid, confirmedTarget, captionDraft);
      setCaptionSaved(true); setApplyOpen(false);
      setCaptionMessage(t("해당 작품에 비공개 설명을 저장했어요. 공개 페이지와 크레딧은 그대로입니다.", "Saved to this work as a private caption. No public page or credit change."));
    } catch (error) {
      setCaptionMessage(error instanceof CaptionDraftError && ["work-missing", "work-changed", "caption-changed"].includes(error.code)
        ? t("다른 화면에서 이 작품이나 설명이 변경됐어요. 결과를 복사해 두고 최신 작품을 확인해 주세요.", "This work or its caption changed in another session. Copy the result and check the latest version.")
        : t("비공개 설명을 저장하지 못했어요. 문구는 여기 남아 있어요.", "The draft could not be saved. Your text is still here."));
    } finally { setCaptionSaving(false); }
  };
  const run = async () => {
    if (submitting.current || busy || captionSaving) return;
    if (toolId === "work_caption" && workId && !selectedWork) {
      setMessage(t("선택한 작품을 다시 골라 주세요.", "Choose the work again.")); return;
    }
    const target = toolId === "work_caption" && selectedWork ? captionTarget(selectedWork) : null;
    setMessage(""); setResult(""); setCopied(false); resetApplication();
    let priced: ReturnType<typeof priceFor>;
    try { priced = priceFor(toolId, values); }
    catch (error) {
      const code = error instanceof Error ? error.message : "";
      const field = tool.fields.find((item) => code.endsWith(`:${item.id}`));
      setMessage(code.startsWith("long") ? t(`'${field?.ko}'이 너무 길어요. ${field?.max}자까지 넣을 수 있어요.`, "Too long.") : t(`'${field?.ko ?? "내용"}'을 적어 주세요.`, "Fill in the required field."));
      return;
    }
    submitting.current = true;
    setBusy(true);
    try {
      const requestId = await creditRequest(user.uid, toolId, priced.values);
      const response = await fetch("/api/credits/use", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${await user.getIdToken()}` }, body: JSON.stringify({ tool: toolId, input: priced.values, requestId }) });
      const body = await response.json().catch(() => ({})) as { text?: string; error?: string; code?: string; retry?: boolean };
      if (response.ok && body.text) {
        setResult(body.text);
        if (target) setResultWork({ uid: user.uid, target });
        clearCreditRequest(user.uid, requestId);
      } else {
        if (body.code && body.code !== "result_expired" && body.retry === false) clearCreditRequest(user.uid, requestId);
        setMessage(t(failures[body.code || "pending"] || failures.failed, body.error || "The result wasn't confirmed. Retry without changing the text."));
      }
    } catch {
      setMessage(t(failures.pending, "The result wasn't confirmed. Retry without changing the text."));
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(result); setCopied(true); window.setTimeout(() => setCopied(false), 1800); }
    catch { setCaptionMessage(t("이 브라우저에서는 직접 문구를 선택해 복사해 주세요.", "In this browser, select and copy the text manually.")); }
  };

  return <main className="dashboard-page credits-page"><div className="dashboard-wrap"><DashboardSidebar active="credits" /><section className="dashboard-main">
    <div className="dashboard-top credits-top"><div><MetaLine>MY U.A.U / CREDITS</MetaLine><h1>{t("크레딧 쓰는 곳", "Credits")}</h1><p>{t(`테마 챌린지나 오픈 스튜디오에서 뽑히면 ${programReward} 크레딧이 생겨요. 글쓰기 도구에 쓸 수 있고, 순위나 추첨 확률에는 쓰이지 않아요.`, `A draw pick earns ${programReward} credits. Spend them on writing tools; they never buy ranking or draw odds.`)}</p></div>
      <div className="credits-balance" aria-live="polite"><span>{t("남은 크레딧", "Balance")}</span><strong>{balance ?? "–"}</strong><small><Link href="/challenge">{t("테마 챌린지", "Theme challenge")}</Link> · <Link href="/open-studio">{t("오픈 스튜디오", "Open studio")}</Link></small></div>
    </div>

    <div className="credits-tools" role="tablist" aria-label={t("글쓰기 도구", "Writing tools")}>{creditTools.map((item) => <button key={item.id} type="button" role="tab" aria-selected={item.id === toolId} disabled={busy || captionSaving} className={item.id === toolId ? "is-active" : ""} onClick={() => choose(item.id)}><b>{t(item.ko, item.en)}</b><span>{item.priceKo}</span><small>{t(item.leadKo, item.leadEn)}</small></button>)}</div>

    <div className="credits-desk">
      <form className="credits-form" onSubmit={(event) => { event.preventDefault(); void run(); }}>
        <h2>{t(tool.ko, tool.en)}</h2>
        {toolId === "work_caption" && <div className="credits-work-picker">
          <label htmlFor="credits-work-select"><span>{t("내 작품 불러오기", "Use one of my works")}</span>
            <select id="credits-work-select" value={workId} disabled={busy || captionSaving} onChange={(event) => chooseWork(event.target.value)}>
              <option value="">{t("작품 선택 없이 직접 입력", "Enter details manually")}</option>
              {works.map((work) => <option key={work.id} value={work.id}>{[work.title, work.year].filter(Boolean).join(" · ")}</option>)}
            </select>
          </label>
          <small>{works.length ? t("고른 작품의 제목과 정보를 가져와요. 메모를 추가한 뒤 생성하세요.", "The title and details are prefilled. Add your own notes before writing.") : t("프로필에 작품을 먼저 추가하면 저장한 작품을 선택할 수 있어요.", "Add works to your profile to select one here.")}</small>
        </div>}
        {tool.fields.map((field) => <label key={field.id}><span>{t(field.ko, field.en)}{field.required ? "" : t(" (선택)", " (optional)")}<em>{(values[field.id] ?? "").length} / {field.max}</em></span>
          {field.rows ? <textarea rows={field.rows} maxLength={field.max} value={values[field.id] ?? ""} placeholder={field.placeholderKo} onChange={(event) => setValues((current) => ({ ...current, [field.id]: event.target.value }))} />
            : <input readOnly={toolId === "work_caption" && Boolean(selectedWork) && field.id === "title"} maxLength={field.max} value={values[field.id] ?? ""} placeholder={field.placeholderKo} onChange={(event) => setValues((current) => ({ ...current, [field.id]: event.target.value }))} />}
        </label>)}
        <div className="credits-submit"><button type="submit" className="button button-blue" disabled={busy || captionSaving}>{busy ? t("쓰는 중… (20초쯤)", "Writing…") : t(`${price} 크레딧으로 쓰기`, `Write for ${price} credits`)}</button><small>{t("글이 완성됐을 때만 크레딧이 빠져요. 연결이 끊기면 내용을 그대로 두고 다시 눌러 주세요. 연결 복구가 지원되는 경우 완성된 글만 최대 24시간 다시 열 수 있어요.", "Credits are used only after generation succeeds. Retry unchanged if the connection drops. Where recovery is available, only the completed result can be reopened for 24 hours.")}</small></div>
        {message && <p className="credits-message" role="alert">{message}</p>}
      </form>
      <div className={`credits-result${result ? " has-result" : ""}`}>
        <div className="credits-result-head"><span>{t("결과", "Result")}</span>{result && <button type="button" className="button button-quiet" onClick={() => void copy()}>{copied ? <><Check size={14} /> {t("복사했어요", "Copied")}</> : <><Copy size={14} /> {t("복사", "Copy")}</>}</button>}</div>
        {result ? <div className="credits-result-text">{result}</div> : <p className="credits-result-empty">{t("왼쪽을 채우고 누르면 여기에 결과가 나와요. 마음에 들 때까지 고쳐 쓰는 건 작가님 몫이에요.", "Fill in the form and the result appears here.")}</p>}
        {result && confirmedTarget && !captionSaved && <section className="credits-apply">
          <h3>{t("이 작품에 설명 남기기", "Attach a private caption")}</h3>
          <p>{t("대상 작품", "Work")}: <strong>{confirmedTarget.title}</strong></p>
          {!applyOpen ? <button type="button" className="button button-quiet" onClick={beginApply}>{t("문구 골라 미리보기", "Preview the caption to save")}</button> : <>
            {alternatives.length > 1 && <div className="credits-options">{alternatives.map((text, i) => <button type="button" className="button button-quiet" key={i} disabled={captionSaving || text.length > captionDraftMax} onClick={() => setCaptionDraft(text)}>{t(`${i + 1}안 가져오기`, `Use option ${i + 1}`)}</button>)}</div>}
            {!!confirmedTarget.before && <details><summary>{t("현재 비공개 문구", "Current private caption")}</summary><p>{confirmedTarget.before}</p></details>}
            <label htmlFor="caption-draft">{t("확인한 문구만 편집하고 저장하세요", "Review and edit the approved caption")}</label>
            <textarea id="caption-draft" value={captionDraft} rows={5} maxLength={captionDraftMax} disabled={captionSaving} onChange={(event) => setCaptionDraft(event.target.value)} />
            <small>{captionDraft.length}/{captionDraftMax} · {t("내 작업용 문구입니다. 공개 페이지에는 표시되지 않아요.", "Private draft only. It will not appear on your public page.")}</small>
            <div className="credits-options">
              <button type="button" className="button button-blue" disabled={captionSaving || !captionDraft.trim()} onClick={() => void applyCaption()}>{captionSaving ? t("저장 중…", "Saving…") : t("확인한 문구를 비공개로 저장", "Confirm and save privately")}</button>
              <button type="button" className="button button-quiet" disabled={captionSaving} onClick={() => { setApplyOpen(false); setCaptionMessage(""); }}>{t("취소", "Cancel")}</button>
            </div>
          </>}
        </section>}
        {captionMessage && <p className="credits-caption-message" role="status">{captionMessage} {captionSaved && <Link href="/dashboard/portfolio" className="text-link">{t("포트폴리오에서 보기", "View in Portfolio Studio")}</Link>}</p>}
      </div>
    </div>

    <section className="credits-ledger"><h2>{t("크레딧 내역", "History")}</h2>
      {entries.length === 0 ? <p className="credits-result-empty">{t("아직 내역이 없어요.", "Nothing yet.")}</p> : <ul>{entries.map((entry) => <li key={entry.id}><span>{entry.at ? entry.at.toLocaleDateString("ko-KR") : ""}</span><b>{reasonLabel(entry.reason)}</b><small>{entry.note}</small><strong className={entry.delta > 0 ? "is-plus" : ""}>{entry.delta > 0 ? `+${entry.delta}` : entry.delta}</strong></li>)}</ul>}
      <p className="credits-foot"><Link className="text-link" href="/challenge">{t("이달의 테마 챌린지 보기", "This month's theme challenge")} <ArrowUpRight size={14} /></Link></p>
    </section>
  </section></div></main>;
}
