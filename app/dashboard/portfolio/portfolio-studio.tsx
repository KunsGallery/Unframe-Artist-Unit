"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "../../auth-provider";
import { useLanguage } from "../../i18n-provider";
import { useUserProfile, type UauUserProfile } from "../../profile";
import { readSavedCall, recordCallPdfExport } from "../calls/call-prep-store";
import { DashboardSidebar } from "../dashboard-sidebar";
import { defaults, imageSource, limits, move, portfolioPdfFilename, presetNames, readDraft, selectIds, storageKey, type Draft, type Preset, type Selection } from "./model";
import "./portfolio.css";

type CallLink = {callId:string|null;invalidCallLink:boolean};

export function PortfolioStudio({callId,invalidCallLink}:CallLink) {
  const { user, loading } = useAuth();
  const { profile, loading: profileLoading } = useUserProfile(user?.uid);
  const { locale } = useLanguage();
  const ko = locale === "ko";
  if (loading || (user && profileLoading)) return <main className="page-wrap"><p role="status">{ko ? "포트폴리오를 여는 중…" : "Opening portfolio…"}</p></main>;
  if (!user) return <main className="page-wrap"><Link href="/login?intent=portfolio-studio">{ko ? "로그인하고 내 포트폴리오 열기" : "Sign in to open your portfolio"}</Link></main>;
  if (profile?.uid !== user.uid || profile.accountType !== "artist") return <main className="page-wrap"><p>{ko ? "작가 계정에서 이용할 수 있어요." : "Available for artist accounts."}</p></main>;
  return <Workspace key={JSON.stringify([user.uid,callId,invalidCallLink])} uid={user.uid} profile={profile} ko={ko} callId={callId} invalidCallLink={invalidCallLink} />;
}

type VerifiedCall = {id:string;title:string};
type PendingHistory = {callId:string;filename:string;preset:string};

function Workspace({uid,profile,ko,callId,invalidCallLink}: {uid:string;profile:UauUserProfile;ko:boolean} & CallLink) {
  const works=(profile.siteWorks || []).filter(w=>w.id&&w.title?.trim()&&imageSource(w.imageUrl||w.displayImageUrl));
  const records=(profile.siteExhibitions || []).filter(r=>r.id&&r.title?.trim());
  const workIds=works.map(w=>w.id), recordIds=records.map(r=>r.id);
  const [preset,setPreset]=useState<Preset>("call");
  const [draft,setDraft]=useState<Draft>(()=>defaults(workIds,recordIds));
  const [ready,setReady]=useState(false), [status,setStatus]=useState(""), [printing,setPrinting]=useState(false), [preview,setPreview]=useState(false);
  const [verifiedCall,setVerifiedCall]=useState<VerifiedCall|null>(null);
  const [callLoading,setCallLoading]=useState(Boolean(callId));
  const [pendingHistory,setPendingHistory]=useState<PendingHistory|null>(null);
  const [recording,setRecording]=useState(false);
  const recordingRef=useRef(false);
  const sheet=useRef<HTMLElement>(null);
  useEffect(()=>{
    if (!callId) return;
    let active=true;
    void readSavedCall(uid,callId).then(call=>{
      if (active) setVerifiedCall({id:call.id,title:call.title});
    }).catch(()=>{
      if (active) setVerifiedCall(null);
    }).finally(()=>{
      if (active) setCallLoading(false);
    });
    return ()=>{ active=false; };
  },[uid,callId]);
  const name=profile.artistName || profile.displayName || (ko?"작가":"Artist");
  const label=(key:Preset)=>key==="call"?(ko?"공모":"Open call"):(ko?"갤러리":"Gallery");
  useEffect(()=>{
    let raw=null;
    try { raw=localStorage.getItem(storageKey(uid)); } catch {}
    setDraft(readDraft(raw,workIds,recordIds)); setReady(true);
  // The workspace identity is keyed to UID; an updated source is reconciled below.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[uid]);
  const active: Selection={
    works:selectIds(draft[preset].works,workIds,limits.works),
    records:selectIds(draft[preset].records,recordIds,limits.records)
  };
  function change(kind:keyof Selection, ids:string[]) {
    const next={...draft,[preset]:{...active,[kind]:ids}};
    setDraft(next);
    try { localStorage.setItem(storageKey(uid),JSON.stringify(next)); setStatus(ko?"이 브라우저에 저장됨":"Saved in this browser"); }
    catch { setStatus(ko?"브라우저 저장소를 사용할 수 없어 이번 화면에서만 유지돼요.":"Browser storage is unavailable. Changes stay on this page only."); }
  }
  function pick(kind:keyof Selection,id:string, checked:boolean) {
    change(kind,checked?[...active[kind],id]:active[kind].filter(key=>key!==id));
  }
  async function print() {
    if (!ready || printing || recording || callLoading || !sheet.current || !active.works.length) return;
    setPrinting(true);
    try {
      const images=Array.from(sheet.current.querySelectorAll("img"));
      await Promise.all(images.map(img=>img.decode()));
      if (document.fonts) await document.fonts.ready;
      const filename=portfolioPdfFilename(name,label(preset));
      const previous=document.title;
      document.title=filename.slice(0,-4);
      try { window.print(); } finally { document.title=previous; }
      if (verifiedCall?.id===callId) setPendingHistory({callId:verifiedCall.id,filename,preset:label(preset)});
      setStatus(ko?"인쇄 창에서 PDF로 저장을 선택해 주세요.":"Choose Save as PDF in the print dialog.");
    } catch { setStatus(ko?"작품 이미지를 불러오지 못했어요. 미리보기에서 확인한 뒤 다시 시도해 주세요.":"An image could not be loaded. Check the preview and try again."); }
    finally { setPrinting(false); }
  }
  async function confirmHistory() {
    if (!pendingHistory || verifiedCall?.id!==callId || verifiedCall.id!==pendingHistory.callId || recordingRef.current) return;
    const filename=pendingHistory.filename.trim();
    if (!filename) return;
    recordingRef.current=true;
    setRecording(true);
    try {
      await recordCallPdfExport(uid,verifiedCall.id,{filename,preset:pendingHistory.preset});
      setPendingHistory(null);
      setStatus(ko?"저장한 공고에 PDF 파일명과 날짜를 남겼어요.":"The PDF filename and date are in your saved call.");
    } catch {
      setStatus(ko?"공고에 기록을 남기지 못했어요. 저장한 PDF는 그대로예요. 공고가 아직 저장되어 있다면 다시 시도해 주세요.":"The history entry could not be saved. Your PDF is unchanged. Retry if the call is still saved.");
    } finally {
      recordingRef.current=false;
      setRecording(false);
    }
  }
  function chooseList(kind:keyof Selection, options:{id:string;title:string}[]) {
    const selected=active[kind];
    return <section className="pf-picks"><h2>{kind==="works"?(ko?"작품":"Works"):(ko?"전시·이력":"Exhibitions & CV")} <small>{selected.length}/{limits[kind]}</small></h2>
      {!options.length&&<p>{ko?"등록된 항목이 없어요.":"No entries yet."}</p>}
      {selected.length>0&&<ol className="pf-sort">{selected.map((id,i)=><li key={id}><span>{options.find(item=>item.id===id)?.title}</span><button type="button" disabled={printing||i===0} aria-label={ko?"위로":"Move up"} onClick={()=>change(kind,move(selected,i,-1))}>↑</button><button type="button" disabled={printing||i===selected.length-1} aria-label={ko?"아래로":"Move down"} onClick={()=>change(kind,move(selected,i,1))}>↓</button></li>)}</ol>}
      <details open><summary>{ko?"포함할 항목 선택":"Choose entries"}</summary><div className="pf-checks">{options.map(item=><label key={item.id}><input type="checkbox" checked={selected.includes(item.id)} disabled={!ready||printing||(!selected.includes(item.id)&&selected.length>=limits[kind])} onChange={e=>pick(kind,item.id,e.target.checked)}/>{item.title}</label>)}</div></details>
    </section>;
  }
  return <main className="dashboard-page pf-page"><div className="dashboard-wrap"><DashboardSidebar active="cv"/><section className="dashboard-main">
    <header className="pf-heading"><p>ARTIST TOOLS / PRIVATE DRAFT</p><h1>{ko?"포트폴리오 스튜디오":"Portfolio Studio"}</h1><p>{ko?"프로필의 작품과 전시 이력을 골라 16:9 PDF 포트폴리오를 만들어요. 편집은 이 브라우저에만 남고 공개 프로필은 그대로예요.":"Build a 16:9 PDF with your existing works and CV. Edits stay in this browser and do not change your public profile."}</p><Link href="/dashboard/profile">{ko?"프로필에서 작품·이력 관리":"Manage source entries"}</Link></header>
    {(callId || invalidCallLink) && <aside className="pf-call" aria-label={ko?"연결된 공고":"Linked call"} aria-busy={callLoading}>
      {callLoading ? <p role="status">{ko?"저장한 공고를 확인하는 중…":"Checking saved call…"}</p>
        : verifiedCall ? <p><strong>{verifiedCall.title}</strong><br />{ko?"PDF로 저장한 뒤 이 공고에 준비 기록을 남길 수 있어요.":"After saving a PDF you can record it in this call."}</p>
        : <p>{ko?"연결된 공고를 확인하지 못했어요. PDF는 기록 없이 계속 만들 수 있어요.":"We couldn't verify the linked call. You can still make a PDF without recording it."}</p>}
      <Link href="/dashboard/calls">{ko?"저장한 공고 보기":"View saved calls"}</Link>
    </aside>}
    <div className="pf-actions"><div className="pf-tabs" role="group" aria-label={ko?"용도":"Purpose"}>{presetNames.map(key=><button type="button" key={key} aria-pressed={preset===key} disabled={printing} onClick={()=>setPreset(key)}>{label(key)}</button>)}</div><button type="button" aria-pressed={preview} onClick={()=>setPreview(!preview)}>{preview?(ko?"편집":"Edit"):(ko?"미리보기":"Preview")}</button><button type="button" className="pf-export" onClick={print} disabled={!ready||printing||recording||callLoading||!active.works.length}>{printing?(ko?"준비 중…":"Preparing…"):(ko?"PDF 인쇄 / 저장":"Print / Save PDF")}</button></div>
    <p role="status" className="pf-status">{status}</p><p className="pf-privacy-note">{ko?"비공개 작품 설명을 작성했다면 PDF에 최대 180자까지 포함돼요. 전달 전에 미리보기에서 확인해 주세요.":"If a work has a private caption, the PDF includes up to 180 characters. Check the preview before sharing."}</p>
    {pendingHistory && <form className="pf-call pf-call-confirm" onSubmit={event=>{event.preventDefault();void confirmHistory();}}>
      <h2>{ko?"PDF를 저장했나요?":"Did you save the PDF?"}</h2>
      <p>{ko?"저장한 경우에만 공고에 기록해 주세요. 파일명과 날짜만 기록하며 PDF 파일은 업로드하지 않아요.":"Record it only if you saved it. We record the name and date without uploading the PDF."}</p>
      <label>{ko?"저장한 PDF 파일명":"Saved PDF filename"}<input type="text" required maxLength={180} disabled={recording} value={pendingHistory.filename} onChange={e=>setPendingHistory({...pendingHistory,filename:e.target.value})} /></label>
      <div className="pf-actions"><button type="submit" disabled={recording||!pendingHistory.filename.trim()}>{recording?(ko?"기록 중…":"Recording…"):(ko?"PDF로 저장했어요 · 기록 남기기":"I saved the PDF · Record it")}</button><button type="button" disabled={recording} onClick={()=>setPendingHistory(null)}>{ko?"기록 안 하기":"Don't record"}</button></div>
    </form>}
    <div className={"pf-layout"+(preview?" pf-preview-only":"")}><aside className="pf-editor">
      {chooseList("works",works)}{chooseList("records",records)}
    </aside><article ref={sheet} className="pf-sheet" aria-label={ko?"비공개 포트폴리오 미리보기":"Private portfolio preview"}>
      <section className="pf-slide pf-cover"><small>PORTFOLIO / {label(preset)}</small><h2>{name}</h2><p>{(profile.bio||"").trim().slice(0,280)}</p><small>{active.works.length} WORKS</small></section>
      {active.works.map((id,i)=>{const work=works.find(w=>w.id===id)!;const caption="captionDraft" in work && typeof work.captionDraft==="string" ? work.captionDraft.trim() : "";const dimensions=work.dimensions||[work.sizeHeight,work.sizeWidth,work.sizeDepth].filter(Boolean).join(" × ")+(work.sizeHeight||work.sizeWidth?" "+(work.sizeUnit||"cm"):"");return <figure className="pf-slide pf-work" key={id}><div className="pf-image"><img src={imageSource(work.imageUrl||work.displayImageUrl)} alt={work.title} /></div><figcaption><span>{String(i+1).padStart(2,"0")}</span><div><strong>{work.title}</strong><p>{[work.year,work.medium,dimensions].filter(Boolean).join(" · ")}</p>{caption && <p className="pf-caption-note">{caption.length > 180 ? caption.slice(0,179)+"…" : caption}</p>}</div></figcaption></figure>})}
      {Array.from({length:Math.ceil(active.records.length/8)},(_,page)=><section className="pf-slide pf-records" key={page}><small>SELECTED RECORDS</small><h2>{ko?"전시·이력":"Exhibitions & CV"}</h2><ul>{active.records.slice(page*8,(page+1)*8).map(id=>{const record=records.find(r=>r.id===id)!;return <li key={id}><span>{record.year}</span><p><strong>{record.title}</strong> {[record.venue,record.city].filter(Boolean).join(", ")}</p></li>})}</ul></section>)}
    </article></div>
  </section></div></main>;
}
