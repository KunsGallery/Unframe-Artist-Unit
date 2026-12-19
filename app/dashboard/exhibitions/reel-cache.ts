import type {PaidReelStyle} from "./model";
export type Cached={key:string;id:string;style:PaidReelStyle;digest:string;blob:Blob;cost:number;settled:boolean;uid:string;title:string;at:number};
function open():Promise<IDBDatabase>{
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open("uau-reel-exports",1);
    request.onupgradeneeded=()=>{request.result.createObjectStore("exports",{keyPath:"key"}).createIndex("uid","uid");};
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
    request.onblocked=()=>reject(new Error("local_storage"));
  });
}
async function transact<T>(mode:IDBTransactionMode, run:(s:IDBObjectStore)=>IDBRequest<T>):Promise<T>{
  const db=await open();
  try{return await new Promise<T>((resolve,reject)=>{
    const tx=db.transaction("exports",mode);
    const req=run(tx.objectStore("exports"));
    tx.oncomplete=()=>resolve(req.result);
    tx.onerror=()=>reject(tx.error||req.error);tx.onabort=()=>reject(tx.error||new Error("local_storage"));
  });}finally{db.close();}
}
export async function reelKey(uid:string,manifest:string){return uid+":"+await digestBlob(new Blob([manifest]));}
export async function digestBlob(blob:Blob){
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await blob.arrayBuffer())),b=>b.toString(16).padStart(2,"0")).join("");
}
export const readExport=(key:string)=>transact<Cached|undefined>("readonly",s=>s.get(key));
export const listExports=(uid:string)=>transact<Cached[]>("readonly",s=>s.index("uid").getAll(IDBKeyRange.only(uid)));
export const saveExport=(record:Cached)=>transact<IDBValidKey>("readwrite",s=>s.put(record));
export async function rememberExport(record:Cached):Promise<Cached>{
  try{await transact<IDBValidKey>("readwrite",s=>s.add(record));return record;}
  catch(error){const existing=await readExport(record.key);if(existing)return existing;throw error;}
}
