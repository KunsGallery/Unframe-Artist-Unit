"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import {collection,onSnapshot,query,where} from "firebase/firestore";
import {db} from "../firebase-client";
import {callHref,isClosed,sortListings,type Listing} from "./model";
import {listenCalls} from "./store";
export function useClock(){const [now,setNow]=useState(0);useEffect(()=>{const tick=()=>setNow(Date.now());tick();const t=setInterval(tick,1000);window.addEventListener("focus",tick);return()=>{clearInterval(t);window.removeEventListener("focus",tick);};},[]);return now;}
type ListState={rows:Listing[];loading:boolean;error:boolean};
export function CallList({compact=false}:{compact?:boolean}){
  const [state,setState]=useState<ListState>({rows:[],loading:true,error:false});
  const [mode,setMode]=useState<"open"|"closed"|"all">("open");
  const now=useClock();
  useEffect(()=>{
    if(!db){setState({rows:[],loading:false,error:true});return;}
    const groups=new Map<string, {name:string;rows:Listing[];ready:boolean;bad:boolean;stop:()=>void}>();
    let live=true;
    const emit=()=>{if(live)setState({rows:Array.from(groups.values()).flatMap(x=>x.rows),loading:Array.from(groups.values()).some(x=>!x.ready),error:Array.from(groups.values()).some(x=>x.bad)});};
    const clear=()=>{for(const g of Array.from(groups.values()))g.stop();groups.clear();};
    const stop=onSnapshot(query(collection(db,"galleries"),where("published","==",true)),snapshot=>{
      const ids=new Set(snapshot.docs.map(x=>x.id));
      for(const [id,g] of Array.from(groups)) if(!ids.has(id)){g.stop();groups.delete(id);}
      for(const doc of snapshot.docs){const name=String(doc.data().name||"갤러리");const old=groups.get(doc.id);if(old?.name===name)continue;old?.stop();
        const entry={name,rows:[] as Listing[],ready:false,bad:false,stop:()=>{}};groups.set(doc.id,entry);
        entry.stop=listenCalls(doc.id,name,true,rows=>{if(groups.get(doc.id)!==entry)return;Object.assign(entry,{rows,ready:true,bad:false});emit();},()=>{if(groups.get(doc.id)!==entry)return;Object.assign(entry,{rows:[],ready:true,bad:true});emit();});
      }emit();
    },()=>{clear();if(live)setState({rows:[],loading:false,error:true});});
    return()=>{live=false;stop();clear();};
  },[]);
  const rows=sortListings(state.rows,now).filter(x=>mode==="all"||(mode==="closed")===isClosed(x,now));
  return <><div className="calls-tabs" aria-label="모집 상태">{!compact&&(["open","closed","all"] as const).map((key,i)=><button type="button" key={key} aria-pressed={mode===key} onClick={()=>setMode(key)}>{["모집 중","마감","전체"][i]}</button>)}</div>
    {state.loading&&<p role="status">공고를 불러오는 중이에요.</p>}{state.error&&<p role="alert">일부 공고를 불러오지 못했어요. 잠시 후 새로고침해 주세요.</p>}
    {!state.loading&&!state.error&&rows.length===0&&<p className="empty-state">{mode==="closed"?"아직 마감된 공고가 없어요.":mode==="all"?"아직 공개된 공고가 없어요.":"지금 모집 중인 공고가 없어요."}</p>}
    {(compact?rows.slice(0,3):rows).map(x=><Link className="calls-card" key={x.galleryId+"/"+x.id} href={callHref(x.galleryId,x.id)}><span className="calls-tag">{isClosed(x,now)?"마감":"모집 중"} · {x.category}</span><h2>{x.title}</h2><p>{x.galleryName} · {x.deadline.replace("T"," ")} 마감 (한국 시간)</p></Link>)}
  </>;
}
