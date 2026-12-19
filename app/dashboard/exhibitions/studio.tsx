"use client";
import Link from "next/link";
import {useEffect,useRef,useState} from "react";
import {useAuth} from "../../auth-provider";
import {useLanguage} from "../../i18n-provider";
import {useUserProfile,type UauUserProfile} from "../../profile";
import {DashboardSidebar} from "../dashboard-sidebar";
import {calendarDay,checklist,datesFor,draftsKey,isId,maxDrafts,moveWork,newDraft,readDrafts,reelStyles,safeImage,titleFile,type Draft,type PaidReelStyle,type ReelStyle} from "./model";
import {createScene,encode,length,paint,type Reel,type Source} from "./reel-render";
import {digestBlob,listExports,readExport,reelKey,rememberExport,saveExport,type Cached} from "./reel-cache";
import "./studio.css";

type Prices=Record<PaidReelStyle,number|null>;
const enTasks=["Check work details","Plan packing","Confirm delivery","Print labels","Check placement & lighting","Photograph the show","Opening","Arrange collection"];
const koTasks=["작품 목록과 정보 확인","포장 준비","반입 시간 확인","캡션 인쇄","작품 위치와 조명 확인","전시 전경 촬영","오프닝","철수와 반출 확인"];
function upload(blob:Blob,name:string){const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
export function ExhibitionStudio({prices}:{prices:Prices}){
 const {user,loading}=useAuth();
 const {profile,loading:waiting}=useUserProfile(user?.uid);
 const {locale}=useLanguage();
 const ko=locale==="ko";
 if(loading||(user&&waiting))return <main className="page-wrap"><p role="status">{ko?"전시 준비를 여는 중…":"Opening the exhibition studio…"}</p></main>;
 if(!user)return <main className="page-wrap"><h1>{ko?"전시 준비":"Exhibition studio"}</h1><Link href="/login?intent=exhibition-studio">{ko?"로그인하고 전시 준비하기":"Sign in to plan an exhibition"}</Link></main>;
 if(!profile||profile.uid!==user.uid||profile.accountType!=="artist")return <main className="page-wrap"><p>{ko?"작가 계정에서 이용할 수 있어요.":"This studio is for artist accounts."}</p></main>;
 return <Workspace key={user.uid} profile={profile} ko={ko} uid={user.uid} token={()=>user.getIdToken()} prices={prices}/>;
}

function Workspace({profile,uid,ko,token,prices}:{profile:UauUserProfile;uid:string;ko:boolean;token:()=>Promise<string>;prices:Prices}){
 const t=(kr:string,en:string)=>ko?kr:en;
 const privacy=t("전시 초안은 이 브라우저에만 저장해요. 공개 프로필과 작품은 바뀌지 않아요.","Drafts stay in this browser. Your public profile and artworks are unchanged.");
 const available=(profile.siteWorks||[]).flatMap(w=>isId(w.id)&&w.title?.trim()?[{id:w.id,title:w.title.trim(),url:safeImage(w.imageUrl)||safeImage(w.displayImageUrl),alternateUrl:safeImage(w.displayImageUrl)||undefined,details:[w.year,w.medium,w.dimensions||([w.sizeHeight,w.sizeWidth,w.sizeDepth].filter(Boolean).join(" × ")+(w.sizeHeight||w.sizeWidth?" "+(w.sizeUnit||"cm"):""))].filter(Boolean).join(" · ")}]:[]);
 const name=profile.artistName||profile.displayName||t("작가","Artist");
 const [drafts,setDrafts]=useState<Draft[]>([]),[current,setCurrent]=useState(""),[ready,setReady]=useState(false),[notice,setNotice]=useState(""),[print,setPrint]=useState<"labels"|"list"|null>(null);
 const [busy,setBusy]=useState(false);
 useEffect(()=>{let stored:Draft[]=[];try{stored=readDrafts(localStorage.getItem(draftsKey(uid)));}catch{}setDrafts(stored);setCurrent(stored[0]?.id||"");setReady(true);},[uid]);
 const draft=drafts.find(d=>d.id===current);
 const works=draft?draft.works.flatMap(id=>{const w=available.find(a=>a.id===id);return w?[w]:[];}):[];
 const dates=draft?[draft.start,draft.end].filter(Boolean).join(" ~ "):"";
 const suggestion=draft?.note?.trim()||"";
 const invitation=[draft?.title,name,dates,draft?.venue,suggestion].filter(Boolean).join("\n");
 const deadlines=draft?datesFor(draft):null;
 const canPrint=Boolean(draft?.title.trim()&&works.length);
 function persist(next:Draft[]){
  setDrafts(next);
  try{localStorage.setItem(draftsKey(uid),JSON.stringify(next));setNotice("");}
  catch{setNotice(t("브라우저에 저장하지 못했어요. 이번 화면에서만 유지돼요.","Could not save locally. Changes stay on this page only."));}
 }
 function change(value:Partial<Draft>){persist(drafts.map(d=>d.id===current?{...d,...value}:d));}
 function add(){if(!ready||busy||drafts.length>=maxDrafts)return;const d=newDraft(crypto.randomUUID());persist([d,...drafts]);setCurrent(d.id);}
 function remove(){if(!draft||!window.confirm(t("이 브라우저에서 전시 초안을 지울까요? 작품은 지우지 않아요.","Delete this draft from this browser? Your works will stay.")))return;const next=drafts.filter(d=>d.id!==current);persist(next);setCurrent(next[0]?.id||"");}
 async function printDoc(kind:"labels"|"list"){if(!canPrint||busy||!draft)return;setPrint(kind);await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));const previous=document.title;document.title=titleFile(draft.title)+(kind==="labels"?t(" - 작품 캡션"," - Labels"):t(" - 반입 체크리스트"," - Delivery checklist"));try{window.print();}finally{document.title=previous;setPrint(null);}}
 async function copyInvitation(){try{await navigator.clipboard.writeText(invitation);setNotice(t("초대 문구를 복사했어요.","Invitation copied."));}catch{setNotice(t("복사하지 못했어요. 아래 문구를 직접 선택해 주세요.","Copy did not work. You can select the text below."));}}
 const navigation=({active:"exhibitions"} as unknown as Parameters<typeof DashboardSidebar>[0]);
 return <main className="dashboard-page exhibition-studio"><div className="dashboard-wrap"><DashboardSidebar {...navigation}/><section className="dashboard-main">
  <header className="exhibition-heading"><p>U.A.U. / ARTIST TOOLS</p><h1>{t("전시 준비","Exhibition studio")}</h1><p>{t("출품작을 한 번 고르면, 같은 목록으로 캡션과 반입표, 릴스까지 만들 수 있어요.","Choose the works once. Use the same list for wall labels, delivery and a reel.")}</p><small>{privacy}</small></header>
  <div className="exhibition-actions"> <button type="button" disabled={!ready||busy||drafts.length>=maxDrafts} onClick={add}>{t("새 전시","New exhibition")}</button>
  {drafts.length>0&&<label>{t("내 전시 초안","Exhibition drafts")} <select disabled={busy} value={current} onChange={e=>setCurrent(e.target.value)}>{drafts.map(d=><option key={d.id} value={d.id}>{d.title.trim()||t("제목 없는 전시","Untitled exhibition")}</option>)}</select></label>}
  {draft&&<button type="button" className="exhibition-subtle" disabled={busy} onClick={remove}>{t("초안 지우기","Delete draft")}</button>}</div>
  <p role="status">{notice}</p>
  {!draft&&ready&&<p>{t("전시가 아직 없어요. 새 전시를 만들어 출품작부터 골라 보세요.","No drafts yet. Start an exhibition and choose the works.")}</p>}
  {draft&&<><div className="exhibition-columns"><section className="exhibition-panel"><h2>{t("전시 정보","Exhibition details")}</h2>
   <label>{t("전시 제목","Exhibition title")}<input disabled={busy} value={draft.title} maxLength={100} onChange={e=>change({title:e.target.value})}/></label>
   <label>{t("전시 장소","Venue")}<input disabled={busy} value={draft.venue} maxLength={120} onChange={e=>change({venue:e.target.value})}/></label>
   <div className="exhibition-dates"><label>{t("시작일","Starts")}<input disabled={busy} type="date" value={draft.start} onChange={e=>{const start=calendarDay(e.target.value);change({start,...(start&&draft.end&&draft.end<start?{end:""}:{})});}}/></label><label>{t("마지막 날","Ends")}<input disabled={busy} type="date" min={draft.start||undefined} value={draft.end} onChange={e=>change({end:!draft.start||e.target.value>=draft.start?calendarDay(e.target.value):""})}/></label></div>
   <label>{t("초대에 전할 이야기 (선택)","A line for the invitation (optional)")}<textarea disabled={busy} value={draft.note} maxLength={400} onChange={e=>change({note:e.target.value})}/></label>
   <details><summary>{t("초대 문구 보기","Preview invitation")}</summary><p className="exhibition-invite">{invitation}</p><button type="button" onClick={copyInvitation} disabled={!draft.title.trim()}>{t("초대 문구 복사","Copy invitation")}</button></details>
  </section><section className="exhibition-panel"><h2>{t("출품작","Works")} <small>{works.length}</small></h2><p>{t("선택한 순서로 캡션과 반입표를 만들고, 사진이 있는 앞쪽 5점을 릴스에 써요.","Labels and the delivery list follow this order. The first five works with photos appear in the reel.")}</p>
  {!available.length&&<Link href="/dashboard/profile">{t("포트폴리오에 작품 추가하기","Add works to your portfolio")}</Link>}
  {works.length>0&&<ol className="exhibition-works">{works.map((w,i)=><li key={w.id}><span>{w.title}</span><button aria-label={t(w.title+" 위로", "Move up "+w.title)} type="button" disabled={busy||i===0} onClick={()=>change({works:moveWork(draft.works,w.id,-1)})}>↑</button><button aria-label={t(w.title+" 아래로", "Move down "+w.title)} type="button" disabled={busy||i===works.length-1} onClick={()=>change({works:moveWork(draft.works,w.id,1)})}>↓</button></li>)}</ol>}
  {available.length>0&&<details className="exhibition-pick" open><summary>{t("내 포트폴리오에서 고르기","Choose from your portfolio")}</summary>{available.map(w=><label key={w.id}><input type="checkbox" checked={draft.works.includes(w.id)} disabled={busy||(!draft.works.includes(w.id)&&draft.works.length>=50)} onChange={e=>change({works:e.target.checked?[...draft.works,w.id]:draft.works.filter(id=>id!==w.id)})}/>{w.title}</label>)}</details>}
  </section></div>
  <section className="exhibition-panel"><h2>{t("준비 체크리스트","Preparation checklist")}</h2><p>{t("전시 날짜 기준으로 잡은 권장 일정이에요. 반입과 철수 시간은 장소와 직접 확인해 주세요.","Suggested dates only. Confirm delivery and collection with the venue.")}</p><ul className="exhibition-checklist">{checklist.map((task,i)=><li key={task}><label><input type="checkbox" checked={draft.done.includes(task)} disabled={busy} onChange={e=>change({done:e.target.checked?[...draft.done,task]:draft.done.filter(k=>k!==task)})}/>{(ko?koTasks:enTasks)[i]}</label><span>{deadlines?.[task]}</span></li>)}</ul>
  <div className="exhibition-actions"><button type="button" disabled={!canPrint||busy} onClick={()=>{void printDoc("labels");}}>{t("캡션 인쇄 / PDF","Print labels / PDF")}</button><button type="button" disabled={!canPrint||busy} onClick={()=>{void printDoc("list");}}>{t("반입표 인쇄 / PDF","Print delivery list / PDF")}</button></div>
  </section>
  <ReelStudio key={draft.id} project={draft.id} title={draft.title} artist={name} works={works.filter(w=>w.url).slice(0,5)} dates={dates} venue={draft.venue} style={draft.style} setStyle={style=>change({style})} setBusy={setBusy} ko={ko} uid={uid} token={token} prices={prices}/>
  </>}
 </section></div>
 {draft&&print&&<div className="exhibition-print" aria-hidden="true">
 <h1>{draft.title}</h1><p>{[name,draft.venue,dates].filter(Boolean).join(" · ")}</p>
 {print==="labels"?<div className="exhibition-print-labels">{works.map(w=><article key={w.id}><p>{name}</p><h2>{w.title}</h2><p>{w.details}</p></article>)}</div>:<><h2>{t("작품 반입 체크리스트","Delivery checklist")}</h2><table><thead><tr><th>{t("번호","No.")}</th><th>{t("작품명","Work")}</th><th>{t("작품 정보","Details")}</th><th>{t("확인","Received")}</th></tr></thead><tbody>{works.map((w,i)=><tr key={w.id}><td>{i+1}</td><td>{w.title}</td><td>{w.details}</td><td>□</td></tr>)}</tbody></table></>}
 </div>}
 </main>;
}

function ReelStudio({project,title,artist,venue,dates,works,style,setStyle,setBusy,ko,uid,token,prices}:{project:string;title:string;artist:string;venue:string;dates:string;works:Source[];style:ReelStyle;setStyle:(s:ReelStyle)=>void;setBusy:(value:boolean)=>void;ko:boolean;uid:string;token:()=>Promise<string>;prices:Prices}){
 const t=(kr:string,en:string)=>ko?kr:en;
 const reel:Reel={title:title.trim(),artist,venue:venue.trim(),dates,works,style};
 const manifest=JSON.stringify(["uau-reel-v1",project,reel]);
 const preview=useRef<HTMLCanvasElement>(null),abort=useRef<AbortController|null>(null),frame=useRef<number|null>(null),downloadBusy=useRef(false);
 const [working,setWorking]=useState(false),[message,setMessage]=useState(""),[progress,setProgress]=useState(0),[seen,setSeen]=useState(""),[saved,setSaved]=useState<Cached[]>([]);
 const styleNames={basic:t("작품 소개","Work introduction"),detail:t("디테일 컷","Detail cut"),beat:t("비트 컷","Beat cut")};
 const cost=style==="basic"?0:prices[style];
 const can=Boolean(reel.title&&works.length);
 useEffect(()=>{let active=true;void listExports(uid).then(rows=>{if(active)setSaved(rows.filter(r=>r.settled).sort((a,b)=>b.at-a.at));}).catch(()=>{});return()=>{active=false;};},[uid]);
 useEffect(()=>{setSeen("");setMessage("");const c=preview.current?.getContext("2d");if(c)c.clearRect(0,0,270,480);return()=>{if(frame.current!==null)cancelAnimationFrame(frame.current);};},[manifest]);
 useEffect(()=>()=>{abort.current?.abort();if(frame.current!==null)cancelAnimationFrame(frame.current);},[]);
 async function audition(){
   if(!can||working)return;
   if(frame.current!==null)cancelAnimationFrame(frame.current);
   const canvas=preview.current,c=canvas?.getContext("2d");
   if(!canvas||!c)return;
   setMessage(t("작품 사진을 불러오는 중…","Loading work images…"));
   const expected=manifest;
   try{
    const scene=await createScene(reel,token);if(canvas.dataset.manifest!==expected)return;
    const start=performance.now();
    const draw=(now:number)=>{const elapsed=Math.min(length,(now-start)/1000);paint(c,scene,elapsed,canvas.width,canvas.height);if(elapsed<length)frame.current=requestAnimationFrame(draw);};
    frame.current=requestAnimationFrame(draw);setSeen(expected);setMessage(t("미리보기는 무료이며 소리가 없어요.","Preview is free and silent."));
   }catch{setMessage(t("작품 사진을 불러오지 못했어요. 작품 목록에서 사진을 확인해 주세요.","A work image could not be loaded. Check the photos in your portfolio."));}
 }
 async function save(){
   if(!can||downloadBusy.current||seen!==manifest||(style!=="basic"&&!cost))return;
   if(cost&&!window.confirm(t(styleNames[style]+" MP4를 받는 데 "+cost+" 오브를 쓸까요?","Spend "+cost+" Orbs on this "+styleNames[style]+" MP4?")))return;
   downloadBusy.current=true;setBusy(true);setWorking(true);setProgress(0);setMessage(t("영상을 만드는 중…","Rendering the video…"));
   const session=new AbortController();abort.current=session;
   try{
     if(style==="basic"){
       const clip=await encode(await createScene(reel,token),setProgress,session.signal);
       if(session.signal.aborted)return;
       upload(clip,titleFile(title)+".mp4");
     }else{
       const key=await reelKey(uid,manifest);let record=await readExport(key);
       if(!record){
         const blob=await encode(await createScene(reel,token),setProgress,session.signal);
         if(session.signal.aborted)return;
         record=await rememberExport({key,id:crypto.randomUUID(),uid,style,blob,digest:await digestBlob(blob),cost:cost!,settled:false,title:titleFile(title),at:Date.now()});
       }
       if(session.signal.aborted)return;
       if(!record.settled){
         // Keep the finished file and its operation ID before asking the server to settle.
         const res=await fetch("/api/reels/export",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+await token()},body:JSON.stringify({id:record.id,style:record.style,digest:record.digest,expectedCost:cost}),signal:AbortSignal.timeout(20000)});
         const body=await res.json().catch(()=>null);
         if(!res.ok||body?.kind!=="done")throw new Error(body?.code||"pending");
         const updated={...record,settled:true};
         await saveExport(updated);
         record=updated;
       }
       setSaved(previous=>[record!,...previous.filter(x=>x.key!==record!.key)]);
       upload(record.blob,record.title+" - "+styleNames[record.style]+".mp4");
     }
     setMessage(t("MP4 다운로드를 시작했어요.","MP4 download started."));
   }catch(error){
     const code=error instanceof Error?error.message:"";
     const status:Record<string,string>={
       balance:t("오브가 부족해요. 이 영상은 차감하지 않았어요.","Not enough Orbs. This video was not charged."),
       busy:t("다른 요청을 처리 중이에요. 같은 영상으로 다시 시도해 주세요.","Another request is running. Retry the same video."),
       price_changed:t("오브 비용이 바뀌었어요. 이 요청은 차감하지 않았어요. 새 비용을 확인해 주세요.","The Orb cost changed. This request was not charged. Check the new price."),
       disabled:t("이 스타일은 아직 미리보기만 열려 있어요.","This style is preview-only for now."),
       pending:t("오브 사용 결과를 확인 중이에요. 같은 영상으로 다시 시도해 주세요.","The Orb result is unconfirmed. Retry the same video."),
       signin:t("다시 로그인한 뒤 같은 영상으로 시도해 주세요.","Sign in again and retry the same video."),
       artist:t("작가 계정을 확인하지 못했어요.","The artist account could not be verified."),
       unsupported:t("이 브라우저는 MP4 제작을 지원하지 않아요. 최신 Chrome 또는 Safari에서 열어 주세요.","This browser cannot make MP4s. Try a recent Chrome or Safari."),
       missing_audio:t("비트 컷 음원을 불러오지 못했어요.","The Beat cut audio could not be loaded."),
       invalid_audio:t("비트 컷 음원을 열지 못했어요.","The Beat cut audio is not available."),
     };
     setMessage(session.signal.aborted?t("영상 제작을 멈췄어요.","Rendering stopped."):status[code]||t("다운로드를 마치지 못했어요. 같은 영상으로 다시 시도해 주세요.","Download did not finish. Retry the same video."));
   }finally{downloadBusy.current=false;abort.current=null;setBusy(false);setWorking(false);}
 }
 return <section className="exhibition-panel exhibition-reel"><h2>{t("작품으로 릴스 만들기","Make a reel from your works")}</h2><p>{t("따로 촬영하지 않아도 돼요. 사진은 기존 작품을 쓰고, 색이나 형태를 바꾸지 않아요. 15초, 9:16 MP4예요.","Use your existing work photos. We leave the colours and shapes alone. The MP4 is 15 seconds, 9:16.")}</p>
 <div className="exhibition-reel-body"><canvas ref={preview} width={270} height={480} data-manifest={manifest} aria-label={t("릴스 미리보기","Reel preview")}/>
 <div className="exhibition-reel-options"><fieldset disabled={working}><legend>{t("편집 스타일","Editing style")}</legend>{reelStyles.map(option=><label key={option}><input type="radio" name={"reel-style-"+project} checked={option===style} onChange={()=>setStyle(option)}/><span><strong>{styleNames[option]}</strong><small>{option==="basic"?t("무료 · 작품 전체","Free · full works"):option==="detail"?t("전체와 디테일을 한 화면에","Whole work and close-up on screen"):t("배경 비트에 맞춰 바뀌는 화면","Cuts set to a backing beat")}</small></span><small>{option==="basic"?"":prices[option]?prices[option]+t(" 오브"," Orbs"):t("미리보기","Preview")}</small></label>)}</fieldset>
 <div className="exhibition-actions"><button type="button" disabled={!can||working} onClick={()=>{void audition();}}>{t("무료 미리보기","Free preview")}</button><button type="button" disabled={!can||working||seen!==manifest||cost===null} onClick={()=>{void save();}}>{working?t("만드는 중…","Rendering…"):cost?t("MP4 받기 · ","Get MP4 · ")+cost+t(" 오브"," Orbs"):t("MP4 받기","Get MP4")}</button></div>
 {working&&<progress max={100} value={progress} aria-label={t("영상 제작 진행률","Rendering progress")}/>}
 {message&&<p role="status">{message}</p>}
 {cost===null&&<p>{t("이 스타일은 지금 미리보기만 할 수 있어요.","This style is preview-only for now.")}</p>}
 {!can&&<p>{t("전시 제목과 사진이 있는 작품 한 점 이상이 필요해요.","Add an exhibition title and at least one work with a photo.")}</p>}
 </div></div>
 {!!saved.length&&<details><summary>{t("이 브라우저에 저장한 오브 영상","Orb reels saved in this browser")}</summary><ul>{saved.map(file=><li key={file.key}><button type="button" onClick={()=>upload(file.blob,file.title+" - "+styleNames[file.style]+".mp4")}>{file.title} · {styleNames[file.style]} · {t("다시 받기","Get again")}</button></li>)}</ul></details>}
 </section>;
}
