import {creditLedgerId} from "./credit-store";
import {documentsUrl} from "./public-firestore";
import {paidReason,type PaidReelStyle} from "../dashboard/exhibitions/model";

type Fields=Record<string,{stringValue?:string;integerValue?:string;timestampValue?:string}>;
type Result={kind:"done";cost:number;balance?:number}|{kind:"mismatch"|"busy"|"pending"|"disabled"|"price_changed"}|{kind:"balance";balance:number};
type Document={fields?:Fields;updateTime?:string};
const integer=(n:number)=>({integerValue:String(n)});
const str=(s:string)=>({stringValue:s});
// Uses the artist's own ID token. firestore.rules hold the price list and refuse any
// other amount; a style missing from that list cannot be charged.
export async function settleReel({idToken,uid,id,style,digest,cost,expectedCost=cost}:{idToken:string;uid:string;id:string;style:PaidReelStyle;digest:string;cost:number|null;expectedCost?:number|null}):Promise<Result>{
  const base=documentsUrl();
  if(!base)throw new Error("no_project");
  const headers={authorization:"Bearer "+idToken,"content-type":"application/json"};
  const entryId=creditLedgerId(uid,"reel:"+id);
  const walletPath="credit_wallets/"+encodeURIComponent(uid);
  const receiptPath="credit_ledger/"+entryId;
  const name=(path:string)=>base.slice(base.indexOf("projects/"))+"/"+path;
  const read=async(path:string,hidden=false):Promise<Document|null>=>{
    const res=await fetch(base+"/"+path,{headers,cache:"no-store",signal:AbortSignal.timeout(4900)});
    // Rules answer 403, not 404, for a ledger entry that does not exist yet.
    if(res.status===404||(hidden&&res.status===403))return null;
    if(!res.ok)throw new Error("firestore_read");
    return res.json();
  };
  const receipt=async():Promise<Result|null>=>{
    const fields=(await read(receiptPath,true))?.fields;
    if(!fields)return null;
    const price=-Number(fields.delta?.integerValue);
    return fields.uid?.stringValue===uid&&fields.reason?.stringValue===paidReason(style)&&fields.renderDigest?.stringValue===digest&&Number.isSafeInteger(price)&&price>0
      ?{kind:"done",cost:price}:{kind:"mismatch"};
  };
  let refused=false;
  for(let round=0;round<2;round++){
    const existing=await receipt();
    if(existing)return existing;
    if(!cost)return {kind:"disabled"};
    if(expectedCost!==cost)return {kind:"price_changed"};
    const wallet=await read(walletPath);
    const balance=Number(wallet?.fields?.balance?.integerValue||0);
    if(!Number.isSafeInteger(balance)||balance<cost||!wallet?.updateTime)return {kind:"balance",balance:Number.isSafeInteger(balance)?balance:0};
    const lockedAt=Date.parse(wallet.fields?.lockedAt?.timestampValue||"");
    // Do not disturb the writing-tool wallet hold. Both paths use wallet updateTime as a precondition.
    if(Number.isFinite(lockedAt)&&Date.now()-lockedAt<90000)return {kind:"busy"};
    const writes=[
      {update:{name:name(walletPath),fields:{balance:integer(balance-cost),lastEntry:str(entryId)}},updateMask:{fieldPaths:["balance","lastEntry","lockedAt"]},updateTransforms:[{fieldPath:"updatedAt",setToServerValue:"REQUEST_TIME"}],currentDocument:{updateTime:wallet.updateTime}},
      {update:{name:name(receiptPath),fields:{uid:str(uid),delta:integer(-cost),reason:str(paidReason(style)),chars:integer(0),renderDigest:str(digest)}},updateTransforms:[{fieldPath:"createdAt",setToServerValue:"REQUEST_TIME"}],currentDocument:{exists:false}}
    ];
    try{
      const res=await fetch(base+":commit",{method:"POST",headers,body:JSON.stringify({writes}),cache:"no-store",signal:AbortSignal.timeout(4900)});
      if(res.ok)return {kind:"done",cost,balance:balance-cost};
      // Either the balance moved after it was read, or the rules have no such price.
      refused=res.status===403;
      if(![400,403,409,412,429,500,503].includes(res.status))return {kind:"pending"};
    } catch { return await receipt().catch(()=>null) || {kind:"pending"}; }
  }
  return await receipt().catch(()=>null) || {kind:refused?"disabled":"pending"};
}
