export const reelStyles = ["basic", "detail", "beat"] as const;
export type ReelStyle = typeof reelStyles[number];
export type PaidReelStyle = Exclude<ReelStyle, "basic">;
export const checklist = ["works", "packing", "arrival", "labels", "lighting", "images", "opening", "pickup"] as const;
export const maxDrafts = 12;
export type Task = typeof checklist[number];
export type Draft = {id:string; title:string; venue:string; start:string; end:string; works:string[]; done:Task[]; style:ReelStyle; note:string};
export function clean(v:unknown,n:number) {return typeof v==="string"?v.trim().slice(0,n):"";}
export const isId=(v:unknown):v is string=>typeof v==="string" && /^[a-z0-9_-]{1,128}$/i.test(v);
export function calendarDay(v:unknown) {
  if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v)) return "";
  const date=new Date(v+"T00:00:00Z");
  return !Number.isNaN(+date)&&date.toISOString().slice(0,10)===v?v:"";
}
export function readDrafts(raw:string|null):Draft[] {
  const out:Draft[]=[];
  try {
    const parsed:unknown=JSON.parse(raw||"[]");
    if(!Array.isArray(parsed))return [];
    for(const x of parsed.slice(0,maxDrafts)){
      if(!x||!isId(x.id)||out.some(y=>y.id===x.id))continue;
      const start=calendarDay(x.start),end=calendarDay(x.end);
      out.push({id:x.id,title:clean(x.title,100),venue:clean(x.venue,120),start,end:start&&end<start?"":end,works:Array.from(new Set<string>(Array.isArray(x.works)?x.works.filter(isId):[])).slice(0,50),done:checklist.filter(t=>Array.isArray(x.done)&&x.done.includes(t)),style:reelStyles.find(t=>t===x.style)||"basic",note:clean(x.note,400)});
    }
  } catch {}
  return out;
}
export const draftsKey=(uid:string)=>"uau.exhibition-drafts.v1:"+uid;
export const newDraft=(id:string):Draft=>({id,title:"",venue:"",start:"",end:"",works:[],done:[],style:"basic",note:""});
export const paidStyle=(v:unknown):v is PaidReelStyle=>v==="detail"||v==="beat";
export function reelPrice(value:unknown){if(typeof value!=="string"||!/^\d{1,2}$/.test(value))return null;const amount=Number(value);return amount>=1&&amount<=50?amount:null;}
export const stylePrices=(env:Record<string,string|undefined>)=>({detail:reelPrice(env.UAU_REEL_DETAIL_ORBS),beat:reelPrice(env.UAU_REEL_BEAT_ORBS)});
export const paidReason=(style:PaidReelStyle)=>style==="detail"?"reel_detail":"reel_beat";
export function dateOffset(day:string,days:number) {
  const date=calendarDay(day);
  if(!date)return "";
  const d=new Date(date+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+days);
  return d.toISOString().slice(0,10);
}
export function datesFor(d:Pick<Draft,"start"|"end">):Record<Task,string> {
  return {works:dateOffset(d.start,-14),packing:dateOffset(d.start,-7),arrival:dateOffset(d.start,-1),labels:dateOffset(d.start,-3),lighting:dateOffset(d.start,-1),images:d.start,opening:d.start,pickup:d.end};
}
export function moveWork(ids:string[],id:string,delta:number){const i=ids.indexOf(id),j=i+delta;if(i<0||j<0||j>=ids.length)return ids;const next=ids.slice();[next[i],next[j]]=[next[j],next[i]];return next;}
export function safeImage(v:unknown) {if(typeof v!=="string")return "";try{const x=new URL(v, "https://uau.unframe.kr"); if(x.protocol!=="https:"&&!(x.protocol==="http:"&&["localhost","127.0.0.1"].includes(x.hostname)))return "";return v.startsWith("/")&&!v.startsWith("//")?v:x.href;}catch{return "";}}
export const titleFile=(v:string)=>v.trim().replace(/[\\/:*?"<>|\x00-\x1f]/g," ").slice(0,80)||"uau-exhibition";
