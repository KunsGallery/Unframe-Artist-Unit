"use client";
import Link from "next/link";
import {useEffect,useState} from "react";
import {collection,onSnapshot,query,where} from "firebase/firestore";
import {useAuth} from "../../auth-provider";
import {useUserProfile} from "../../profile";
import {db} from "../../firebase-client";
import {blankFields,callHref,categories,isClosed,limits,validate,type FormFields,type Listing} from "../../open-calls/model";
import {listenCalls,saveCall,setVisibility} from "../../open-calls/store";
import "../../open-calls/calls.css";
type Host={id:string;name:string;published:boolean};
const fields: {key:keyof typeof limits;label:string;long?:boolean;hint?:string}[]=[
 {key:"title",label:"공고 제목",hint:"예: 봄 기획전 참여 작가 모집"},
 {key:"eligibility",label:"모집 대상",hint:"지원 대상, 지역 또는 매체 조건"},
 {key:"description",label:"모집 내용",long:true,hint:"기획 의도, 일정, 장소와 선발 방식을 알려 주세요."},
 {key:"requirements",label:"제출 자료 (선택)",long:true,hint:"예: 대표작 5점, 작가노트, CV"},
 {key:"fees",label:"참가비·지원 사항 (선택)",hint:"예: 참가비 없음, 운송비 지원 여부"},
 {key:"applyUrl",label:"공식 접수 링크",hint:"https://"}
];
function Composer({host,onDirty}:{host:Host;onDirty:(dirty:boolean)=>void}){
 const [items,setItems]=useState<Listing[]>([]),[load,setLoad]=useState<"load"|"ready"|"error">("load");
 const [id,setId]=useState(""),[form,setForm]=useState<FormFields>({...blankFields}),[dirty,setDirty]=useState(false);
 const [busy,setBusy]=useState(false),[confirm,setConfirm]=useState<"publish"|"hide"|null>(null),[note,setNote]=useState("");
 useEffect(()=>{onDirty(dirty);},[dirty,onDirty]);
 const selected=items.find(x=>x.id===id);const live=!!selected?.published;
 useEffect(()=>listenCalls(host.id,host.name,false,x=>{setItems(x.sort((a,b)=>b.deadline.localeCompare(a.deadline)||a.title.localeCompare(b.title)));setLoad("ready");},()=>{setItems([]);setLoad("error");}),[host.id,host.name]);
 function choose(c?:Listing){if(dirty&&!window.confirm("저장하지 않은 내용을 버리고 이동할까요?"))return;setNote("");setConfirm(null);setDirty(false);setId(c?.id||"");setForm(c?{...c}:{...blankFields});}
 function change(k:keyof FormFields,v:string){setForm(f=>({...f,[k]:v}));setDirty(true);setConfirm(null);setNote("");}
 async function save(){if(busy||live)return;const err=validate(form,false);if(err){setNote(err);return;}setBusy(true);setNote("");try{setId(await saveCall(host.id,id,form));setDirty(false);setNote("초안을 저장했어요. 아직 공개되지 않았어요.");}catch{setNote("저장하지 못했어요. 권한과 연결 상태를 확인해 주세요.");}finally{setBusy(false);}}
 function request(p:"publish"|"hide"){if(p==="publish"){if(!host.published){setNote("먼저 갤러리 페이지를 공개해 주세요.");return;}if(dirty||!selected){setNote("변경한 내용을 먼저 초안으로 저장해 주세요.");return;}const err=validate(selected,true);if(err){setNote(err);return;}}setNote("");setConfirm(p);}
 async function apply(){if(!confirm||busy)return;setBusy(true);setNote("");try{await setVisibility(host.id,id,confirm==="publish");setNote(confirm==="publish"?"공고를 게시했어요.":"공개를 중지했어요. 이제 초안을 수정할 수 있어요.");setConfirm(null);}catch{setNote("변경하지 못했어요. 갤러리 공개 상태와 권한을 확인해 주세요.");}finally{setBusy(false);}}
 return <div className="calls-manage"><h2>내 공고</h2>{load==="load"?<p>불러오는 중이에요.</p>:load==="error"?<p role="alert">공고를 불러올 수 없어요. 잠시 후 다시 시도해 주세요.</p>:<><div className="calls-bar"><select className="calls-select" aria-label="편집할 공고" value={id} onChange={e=>choose(items.find(x=>x.id===e.target.value))} disabled={busy}><option value="">새 공고 작성</option>{items.map(c=><option key={c.id} value={c.id}>{c.published?(isClosed(c)?"[마감] ":"[게시 중] "):"[초안] "}{c.title}</option>)}</select></div>
 <p className="calls-status">{live?"공개된 공고예요. 내용을 고치려면 공개를 중지한 뒤 수정·재게시해 주세요.":"제목만으로도 초안을 저장할 수 있어요. 게시 전에는 나에게만 보여요."}</p>
 <form className="calls-form" noValidate onSubmit={e=>{e.preventDefault();void save();}}><fieldset disabled={busy||live}>{fields.map(({key,label,long,hint})=><label key={key}>{label}{long?<textarea value={form[key]} maxLength={limits[key]} placeholder={hint} onChange={e=>change(key,e.target.value)}/>:<input value={form[key]} type={key==="applyUrl"?"url":"text"} maxLength={limits[key]} placeholder={hint} onChange={e=>change(key,e.target.value)}/>}</label>)}
 <label>모집 유형<select value={form.category} onChange={e=>change("category",e.target.value)}>{categories.map(c=><option key={c}>{c}</option>)}</select></label>
 <label>마감 일시 (한국 시간)<input type="datetime-local" value={form.deadline} onChange={e=>change("deadline",e.target.value)}/></label></fieldset>
 <div className="calls-bar">{!live&&<button className="button" type="submit" disabled={busy}>초안 저장</button>}{id&&<button className="button button-blue" type="button" disabled={busy} onClick={()=>request(live?"hide":"publish")}>{live?"공개 중지":"게시하기"}</button>}{live&&<Link href={callHref(host.id,id)} className="text-link">공개 화면 보기 ↗</Link>}</div></form>
 {confirm&&<div className="calls-status" role="group" aria-label="공개 상태 확인"><p>{confirm==="publish"?"로그인하지 않은 방문자도 이 공고와 접수 링크를 볼 수 있어요. 게시할까요?":"공개 목록과 상세 화면에서 공고가 내려가요. 중지할까요?"}</p><div className="calls-bar"><button className="button button-blue" disabled={busy} onClick={apply}>{confirm==="publish"?"확인하고 게시":"확인하고 중지"}</button><button className="button" disabled={busy} onClick={()=>setConfirm(null)}>취소</button></div></div>}
 {note&&<p role="status">{note}</p>}</>}</div>;
}
function OwnerDesk({uid}:{uid:string}){
 const [dirty,setDirty]=useState(false);
 const [hosts,setHosts]=useState<Host[]>([]),[picked,setPicked]=useState(""),[load,setLoad]=useState<"load"|"ready"|"error">("load");
 useEffect(()=>{if(!db){setLoad("error");return;}return onSnapshot(query(collection(db,"galleries"),where("ownerUid","==",uid)),s=>{setHosts(s.docs.map(x=>({id:x.id,name:String(x.data().name||"갤러리"),published:x.data().published===true})));setLoad("ready");},()=>{setHosts([]);setLoad("error");});},[uid]);
 const host=hosts.find(x=>x.id===picked)||hosts[0];
 return load==="load"?<p>갤러리를 불러오는 중이에요.</p>:load==="error"?<p role="alert">갤러리 정보를 불러오지 못했어요.</p>:!host?<p>먼저 <Link href="/dashboard/organizations" className="text-link">갤러리 관리</Link>에서 내 갤러리를 등록해 주세요.</p>:<><label>올릴 갤러리 <select className="calls-select" value={host.id} onChange={e=>{if(!dirty||window.confirm("저장하지 않은 내용을 버리고 다른 갤러리로 이동할까요?"))setPicked(e.target.value);}}>{hosts.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>{!host.published&&<p>초안은 작성할 수 있어요. 게시하려면 먼저 <Link className="text-link" href="/dashboard/organizations">갤러리 페이지를 공개</Link>해 주세요.</p>}<Composer key={host.id} host={host} onDirty={setDirty}/></>;
}
export default function ManageGalleryCalls(){
 const {user,loading}=useAuth();const {profile,loading:profileLoading}=useUserProfile(user?.uid);
 return <main className="calls-wrap"><Link className="calls-back text-link" href="/dashboard">← 내 대시보드</Link><p className="calls-eyebrow">GALLERY / OPEN CALL DESK</p><h1>공개모집 관리</h1><p className="calls-intro">함께 작업할 작가를 만나보세요. 공고는 U.A.U.에서 소개하고, 지원서는 갤러리가 지정한 접수처에서 받아요.</p><div className="calls-bar"><Link className="text-link" href="/open-calls">공개모집 둘러보기 →</Link></div>
 {loading||profileLoading?<p>권한을 확인하고 있어요.</p>:!user?<Link className="button button-blue" href="/login">갤러리 계정으로 로그인</Link>:profile?.uid!==user.uid||profile?.accountType!=="gallery"||profile?.accessStatus!=="approved"?<p>승인된 갤러리 계정만 공고를 올릴 수 있어요.</p>:<OwnerDesk key={user.uid} uid={user.uid}/>}</main>;
}
