export const categories = ["전시", "레지던시", "프로젝트", "기타"] as const;
export type Category = typeof categories[number];
export type FormFields = {title:string;category:Category;eligibility:string;description:string;requirements:string;fees:string;applyUrl:string;deadline:string};
export const blankFields:FormFields = {title:"",category:"전시",eligibility:"",description:"",requirements:"",fees:"",applyUrl:"",deadline:""};
export const limits = {title:120,eligibility:600,description:6000,requirements:1600,fees:500,applyUrl:1000};
export function kstInput(ms:number):string {
  return Number.isFinite(ms) ? new Date(ms+9*3600000).toISOString().slice(0,16) : "";
}
export function deadlineMillis(input:string) {
  if(!/^20\d\d-\d\d-\d\dT\d\d:\d\d$/.test(input)) return null;
  const ms = Date.parse(input+":00+09:00"); return Number.isFinite(ms) && kstInput(ms)===input ? ms : null;
}
export function httpsUrl(s:string) {
  if(!/^https:\/\/[^\s/@?#\\]+(?:[/?#][^\s\\]*)?$/.test(s) || s.length>limits.applyUrl) return "";
  try { const u=new URL(s);return u.hostname.includes(".") && !u.username && !u.password && u.protocol==="https:" ? s : ""; }catch{return "";}
}
export function validate(form:FormFields,publish:boolean,now=Date.now()):string {
  for(const [key,length] of Object.entries(limits)) if(form[key as keyof typeof limits].length>length) return "입력란의 글자 수를 줄여 주세요.";
  if(!form.title.trim()) return "공고 제목을 적어 주세요.";
  if(!categories.includes(form.category)) return "모집 유형을 선택해 주세요.";
  if(form.applyUrl && !httpsUrl(form.applyUrl.trim())) return "접수처에는 https://로 시작하는 공식 링크를 적어 주세요.";
  const ms=deadlineMillis(form.deadline);
  if(form.deadline && ms===null) return "유효한 마감 일시를 선택해 주세요.";
  if(publish && (!form.eligibility.trim() || !form.description.trim() || !httpsUrl(form.applyUrl.trim()) || ms===null)) return "게시하려면 모집 대상, 모집 내용, 마감 일시와 공식 접수 링크가 필요해요.";
  if(publish && ms!==null && ms<=now) return "마감 일시는 현재보다 뒤여야 해요 (한국 시간).";
  return "";
}
export type Listing=FormFields & {id:string;galleryId:string;galleryName:string;published:boolean};
export function isClosed(call:Pick<FormFields,"deadline">,now=Date.now()){const end=deadlineMillis(call.deadline);return end===null || end<=now;}
export function callHref(gallery:string,id:string){return "/open-calls/"+encodeURIComponent(gallery)+"/"+encodeURIComponent(id);}
export function sortListings(rows:Listing[],now:number){return [...rows].sort((a,b)=>Number(isClosed(a,now))-Number(isClosed(b,now)) || (isClosed(a,now)?b.deadline.localeCompare(a.deadline):a.deadline.localeCompare(b.deadline)) || a.id.localeCompare(b.id));}
