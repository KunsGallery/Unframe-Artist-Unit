"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { collection, doc, onSnapshot, query, where } from "firebase/firestore";
import { ArrowUpRight, Check, Copy } from "lucide-react";
import { useAuth } from "../../auth-provider";
import { db } from "../../firebase-client";
import { useLanguage } from "../../i18n-provider";
import { tx } from "../../i18n-shared";
import { useUserProfile } from "../../profile";
import { MetaLine } from "../../components";
import { DashboardSidebar } from "../dashboard-sidebar";
import { creditTools, priceFor, reasonLabel, spendPrices, translateShortMax, type CreditTool } from "../../credits/credit-model";
import { programReward } from "../../programs/programs-model";

type Entry = { id: string; delta: number; reason: string; note: string; at: Date | null };

const failures: Record<string, string> = {
  balance: "크레딧이 모자라요. 테마 챌린지나 오픈 스튜디오에서 뽑히면 크레딧이 생겨요.",
  busy: "다른 도구가 아직 쓰는 중이에요. 잠시 뒤 다시 눌러 주세요.",
  signin: "로그인이 풀렸어요. 다시 로그인해 주세요.",
  unavailable: "글쓰기 도구를 아직 켜지 않았어요. 곧 열려요.",
  refusal: "이 글은 도구가 쓰지 못했어요. 크레딧은 쓰지 않았어요.",
  failed: "도구가 바빠요. 크레딧은 쓰지 않았어요. 잠시 뒤 다시 해 주세요.",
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
  const [result, setResult] = useState("");
  const [message, setMessage] = useState("");
  const [copied, setCopied] = useState(false);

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
  const price = useMemo(() => toolId === "translate" ? spendPrices[(values.text ?? "").trim().length > translateShortMax ? "translate_long" : "translate_short"] : spendPrices[toolId], [toolId, values.text]);

  if (loading || (user && profileLoading)) return <main className="dashboard-page"><p className="page-wrap">{t("크레딧을 여는 중…", "Opening credits…")}</p></main>;
  if (!user) return <main className="dashboard-page page-wrap"><Link href="/login">{t("크레딧을 보려면 로그인해 주세요", "Sign in to see your credits")}</Link></main>;
  if (profile?.accountType !== "artist") return <main className="dashboard-page"><div className="dashboard-wrap"><DashboardSidebar active="credits" /><section className="dashboard-main"><h1>{t("크레딧", "Credits")}</h1><p>{t("크레딧은 작가 계정에서 써요.", "Credits are for artist accounts.")}</p></section></div></main>;

  const choose = (id: CreditTool) => { setToolId(id); setValues({}); setResult(""); setMessage(""); };
  const run = async () => {
    setMessage(""); setResult(""); setCopied(false);
    try { priceFor(toolId, values); }
    catch (error) {
      const code = error instanceof Error ? error.message : "";
      const field = tool.fields.find((item) => code.endsWith(`:${item.id}`));
      setMessage(code.startsWith("long") ? t(`'${field?.ko}'이 너무 길어요. ${field?.max}자까지 넣을 수 있어요.`, "Too long.") : t(`'${field?.ko ?? "내용"}'을 적어 주세요.`, "Fill in the required field."));
      return;
    }
    if ((balance ?? 0) < price) { setMessage(t(failures.balance, "Not enough credits.")); return; }
    setBusy(true);
    try {
      const response = await fetch("/api/credits/use", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${await user.getIdToken()}` }, body: JSON.stringify({ tool: toolId, input: values }) });
      const body = await response.json().catch(() => ({})) as { text?: string; code?: string };
      if (response.ok && body.text) setResult(body.text);
      else setMessage(failures[body.code ?? "failed"] ?? failures.failed);
    } catch { setMessage(failures.failed); }
    finally { setBusy(false); }
  };
  const copy = async () => { await navigator.clipboard.writeText(result); setCopied(true); window.setTimeout(() => setCopied(false), 1800); };

  return <main className="dashboard-page credits-page"><div className="dashboard-wrap"><DashboardSidebar active="credits" /><section className="dashboard-main">
    <div className="dashboard-top credits-top"><div><MetaLine>MY U.A.U / CREDITS</MetaLine><h1>{t("크레딧 쓰는 곳", "Credits")}</h1><p>{t(`테마 챌린지나 오픈 스튜디오에서 뽑히면 ${programReward} 크레딧이 생겨요. 글쓰기 도구에 쓸 수 있고, 순위나 추첨 확률에는 쓰이지 않아요.`, `A draw pick earns ${programReward} credits. Spend them on writing tools; they never buy ranking or draw odds.`)}</p></div>
      <div className="credits-balance" aria-live="polite"><span>{t("남은 크레딧", "Balance")}</span><strong>{balance ?? "–"}</strong><small><Link href="/challenge">{t("테마 챌린지", "Theme challenge")}</Link> · <Link href="/open-studio">{t("오픈 스튜디오", "Open studio")}</Link></small></div>
    </div>

    <div className="credits-tools" role="tablist" aria-label={t("글쓰기 도구", "Writing tools")}>{creditTools.map((item) => <button key={item.id} type="button" role="tab" aria-selected={item.id === toolId} className={item.id === toolId ? "is-active" : ""} onClick={() => choose(item.id)}><b>{t(item.ko, item.en)}</b><span>{item.priceKo}</span><small>{t(item.leadKo, item.leadEn)}</small></button>)}</div>

    <div className="credits-desk">
      <form className="credits-form" onSubmit={(event) => { event.preventDefault(); void run(); }}>
        <h2>{t(tool.ko, tool.en)}</h2>
        {tool.fields.map((field) => <label key={field.id}><span>{t(field.ko, field.en)}{field.required ? "" : t(" (선택)", " (optional)")}<em>{(values[field.id] ?? "").length} / {field.max}</em></span>
          {field.rows ? <textarea rows={field.rows} maxLength={field.max} value={values[field.id] ?? ""} placeholder={field.placeholderKo} onChange={(event) => setValues((current) => ({ ...current, [field.id]: event.target.value }))} />
            : <input maxLength={field.max} value={values[field.id] ?? ""} placeholder={field.placeholderKo} onChange={(event) => setValues((current) => ({ ...current, [field.id]: event.target.value }))} />}
        </label>)}
        <div className="credits-submit"><button type="submit" className="button button-blue" disabled={busy}>{busy ? t("쓰는 중… (20초쯤)", "Writing…") : t(`${price} 크레딧으로 쓰기`, `Write for ${price} credits`)}</button><small>{t("결과가 나왔을 때만 크레딧이 빠져요. 쓴 글은 따로 저장하지 않아요.", "Credits are used only when a result comes back. Your text isn't stored.")}</small></div>
        {message && <p className="credits-message" role="alert">{message}</p>}
      </form>
      <div className={`credits-result${result ? " has-result" : ""}`}>
        <div className="credits-result-head"><span>{t("결과", "Result")}</span>{result && <button type="button" className="button button-quiet" onClick={() => void copy()}>{copied ? <><Check size={14} /> {t("복사했어요", "Copied")}</> : <><Copy size={14} /> {t("복사", "Copy")}</>}</button>}</div>
        {result ? <div className="credits-result-text">{result}</div> : <p className="credits-result-empty">{t("왼쪽을 채우고 누르면 여기에 결과가 나와요. 마음에 들 때까지 고쳐 쓰는 건 작가님 몫이에요.", "Fill in the form and the result appears here.")}</p>}
      </div>
    </div>

    <section className="credits-ledger"><h2>{t("크레딧 내역", "History")}</h2>
      {entries.length === 0 ? <p className="credits-result-empty">{t("아직 내역이 없어요.", "Nothing yet.")}</p> : <ul>{entries.map((entry) => <li key={entry.id}><span>{entry.at ? entry.at.toLocaleDateString("ko-KR") : ""}</span><b>{reasonLabel(entry.reason)}</b><small>{entry.note}</small><strong className={entry.delta > 0 ? "is-plus" : ""}>{entry.delta > 0 ? `+${entry.delta}` : entry.delta}</strong></li>)}</ul>}
      <p className="credits-foot"><Link className="text-link" href="/challenge">{t("이달의 테마 챌린지 보기", "This month's theme challenge")} <ArrowUpRight size={14} /></Link></p>
    </section>
  </section></div></main>;
}
