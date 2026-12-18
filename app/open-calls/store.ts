"use client";
import {collection, doc, onSnapshot, query, where, Timestamp, serverTimestamp, setDoc, updateDoc, type DocumentData} from "firebase/firestore";
import {db} from "../firebase-client";
import {blankFields, categories, deadlineMillis, kstInput, validate, type FormFields,type Listing} from "./model";

function calls(gallery:string){if(!db)throw Error("연결할 수 없어요.");return collection(db,"galleries",gallery,"open_calls");}
export function row(id:string,galleryId:string,galleryName:string,data:DocumentData):Listing {
  const f={...blankFields};
  for(const k of ["title","eligibility","description","requirements","fees","applyUrl"] as const) f[k]=typeof data[k]==="string"? data[k]:"";
  f.category=categories.includes(data.category)?data.category:"기타";
  if(data.deadlineAt instanceof Timestamp)f.deadline=kstInput(data.deadlineAt.toMillis());
  return {...f,id,galleryId,galleryName,published:data.published===true};
}
export function listenCalls(gallery:string,name:string,onlyPublic:boolean,next:(c:Listing[])=>void,error:()=>void){
  const ref=calls(gallery);return onSnapshot(onlyPublic?query(ref,where("published","==",true)):ref,s=>next(s.docs.map(x=>row(x.id,gallery,name,x.data()))),error);
}
export function listenCall(gallery:string,id:string,next:(c:Listing|null)=>void,error:()=>void){
  return onSnapshot(doc(calls(gallery),id),s=>next(s.exists()&&s.data().published===true?row(id,gallery,"",s.data()):null),error);
}
export async function saveCall(gallery:string,id:string,form:FormFields){
  const problem=validate(form,false);if(problem)throw Error(problem);
  const ref=id?doc(calls(gallery),id):doc(calls(gallery));const ms=deadlineMillis(form.deadline);
  const data={title:form.title.trim(),category:form.category,eligibility:form.eligibility.trim(),description:form.description.trim(),requirements:form.requirements.trim(),fees:form.fees.trim(),applyUrl:form.applyUrl.trim(),deadlineAt:ms===null?null:Timestamp.fromMillis(ms),updatedAt:serverTimestamp()};
  if(id) await updateDoc(ref,data); else await setDoc(ref,{...data,published:false,createdAt:serverTimestamp()});return ref.id;
}
export function setVisibility(gallery:string,id:string,published:boolean){return updateDoc(doc(calls(gallery),id),{published,updatedAt:serverTimestamp()});}
