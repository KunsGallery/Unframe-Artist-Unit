"use client";
import Link from "next/link";
import {useEffect,useState} from "react";
import {useParams} from "next/navigation";
import {doc,onSnapshot} from "firebase/firestore";
import {db} from "../../../firebase-client";
import {useAuth} from "../../../auth-provider";
import {listenCall} from "../../store";
import {isClosed,httpsUrl,type Listing} from "../../model";
import {useClock} from "../../list";
import {saveGalleryCallForArtist} from "../../../dashboard/calls/call-prep-store";
import "../../calls.css";
export default function OpenCallDetail(){
 const params=useParams<{gallery:string;id:string}>();const gallery=params?.gallery||"",id=params?.id||"";const {user}=useAuth();const now=useClock();
 const [view,setView]=useState<{key:string;call:Listing|null;name:string;done:boolean}>();const [saved,setSaved]=useState("");const [busy,setBusy]=useState(false);const key=gallery+"/"+id;
 useEffect(()=>{
  setSaved("");if(!db||!gallery||!id||gallery.includes("/")||id.includes("/")){setView({key,call:null,name:"",done:true});return;}
  let alive=true,name="",record:Listing|null=null,gotHost=false,gotCall=false;
  const emit=()=>{if(alive)setView({key,name,call:name?record:null,done:gotHost&&gotCall});};
  const stopHost=onSnapshot(doc(db,"galleries",gallery),x=>{gotHost=true;name=x.exists()&&x.data().published===true?String(x.data().name||"갤러리"):"";emit();},()=>{gotHost=true;name="";emit();});
  const stopCall=listenCall(gallery,id,x=>{record=x;gotCall=true;emit();},()=>{record=null;gotCall=true;emit();});
  return()=>{alive=false;stopHost();stopCall();};
 },[gallery,id,key]);
 const call=view?.key===key&&view.done?view.call:null;
 const closed=call?isClosed(call,now):true;const href=call?httpsUrl(call.applyUrl):"";
 async function save(){if(!user||!call||busy)return;setBusy(true);try{await saveGalleryCallForArtist(user.uid,gallery,id,{title:call.title,sourceUrl:window.location.href.split(/[?#]/)[0],deadline:call.deadline.slice(0,10)});setSaved("저장한 공고에서 확인할 수 있어요.");}catch{setSaved("저장하지 못했어요. 다시 시도해 주세요.");}finally{setBusy(false);}}
 return <main className="calls-wrap calls-detail"><Link className="calls-back text-link" href="/open-calls">← 모든 공개모집</Link>{!view||view.key!==key||!view.done?<p role="status">공고를 불러오는 중이에요.</p>:!call?<><h1>공고를 열 수 없어요.</h1><p>비공개이거나 더 이상 볼 수 없는 공고예요.</p></>:<>
 <p className="calls-eyebrow">{closed?"모집 마감":"모집 중"} / {call.category}</p><h1>{call.title}</h1><Link className="text-link" href={"/galleries/"+encodeURIComponent(gallery)}>{view.name} ↗</Link>
 <p className="calls-status"><b>접수 마감</b>　{call.deadline.replace("T"," ")} (한국 시간)</p>
 {[["모집 대상",call.eligibility],["모집 내용",call.description],["제출 자료",call.requirements],["참가비·지원 사항",call.fees]].filter(([,v])=>v).map(([label,value])=><section key={label}><h2>{label}</h2><p className="calls-copy">{value}</p></section>)}
 <div className="calls-bar">{!closed&&href?<a className="button button-blue" href={href} target="_blank" rel="noopener noreferrer" onClick={e=>{if(isClosed(call)){e.preventDefault();}}}>공식 접수처에서 지원 ↗</a>:<strong>{closed?"접수가 마감되었어요.":"접수 링크를 확인해 주세요."}</strong>}
 {user?<button className="button" disabled={busy} onClick={save}>내 공고로 저장</button>:<Link className="text-link" href="/login">로그인하고 공고 저장</Link>}<Link className="text-link" href="/dashboard/calls">저장한 공고</Link></div>{saved&&<p role="status">{saved}</p>}
 <p className="calls-intro">지원서와 자료는 갤러리의 외부 접수처에서 제출해요. 저장만으로는 지원되지 않아요.</p></>}</main>;
}
