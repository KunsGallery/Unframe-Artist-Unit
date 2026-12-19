import type {NextApiRequest,NextApiResponse} from "next";
import {paidStyle,stylePrices} from "../../../app/dashboard/exhibitions/model";
import {verifyFirebaseIdToken} from "../../../app/server/firebase-token";
import {settleReel} from "../../../app/server/reel-orbs";
import {documentsUrl} from "../../../app/server/public-firestore";

export const config={api:{bodyParser:{sizeLimit:"2kb"}},maxDuration:26};
export default async function handler(req:NextApiRequest,res:NextApiResponse){
  res.setHeader("Cache-Control","no-store");
  if(req.method!=="POST"){res.setHeader("Allow","POST");return res.status(405).json({code:"method"});}
  const {id,style,digest,expectedCost}=req.body||{};
  if(typeof id!=="string"||!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)||!paidStyle(style)||typeof digest!=="string"||!/^[0-9a-f]{64}$/.test(digest))return res.status(400).json({code:"input"});
  const auth=req.headers.authorization;
  const token=auth?.startsWith("Bearer ")?auth.slice(7):"";
  const project=process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if(!token||!project)return res.status(401).json({code:"signin"});
  let uid:string;
  try{uid=(await verifyFirebaseIdToken(token,project)).uid;if(!uid||uid.includes("/"))throw new Error("uid");}
  catch{return res.status(401).json({code:"signin"});}
  const cost=stylePrices(process.env)[style];
  if(!Number.isInteger(expectedCost)||expectedCost<1||expectedCost>50)return res.status(400).json({code:"input"});
  try{
    const r=await fetch(documentsUrl()+"/users/"+encodeURIComponent(uid),{headers:{authorization:"Bearer "+token},cache:"no-store",signal:AbortSignal.timeout(4000)});
    if(r.status===403||r.status===404)return res.status(403).json({code:"artist"});
    if(!r.ok)throw new Error("account_check");
    const artist=await r.json();
    if(artist?.fields?.accountType?.stringValue!=="artist")return res.status(403).json({code:"artist"});
    const result=await settleReel({idToken:token,uid,id,style,digest,cost,expectedCost});
    if(result.kind==="done")return res.status(200).json(result);
    if(result.kind==="balance")return res.status(402).json({code:"balance",balance:result.balance});
    return res.status(["pending","disabled"].includes(result.kind)?503:409).json({code:result.kind});
  }catch{return res.status(503).json({code:"pending"});}
}
