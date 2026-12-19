import type {NextApiRequest,NextApiResponse} from "next";
import {verifyFirebaseIdToken} from "../../../app/server/firebase-token";
import {documentsUrl} from "../../../app/server/public-firestore";
import {publicWorkObject,reelImageLimit,reelImageTypes} from "../../../app/server/reel-image-source";
export const config={api:{bodyParser:{sizeLimit:"2kb"},responseLimit:"4mb"},maxDuration:15};
export default async function handler(req:NextApiRequest,res:NextApiResponse){
  res.setHeader("Cache-Control","no-store");
  res.setHeader("X-Content-Type-Options","nosniff");
  if(req.method!=="POST"){res.setHeader("Allow","POST");return res.status(405).end();}
  const idToken=req.headers.authorization?.startsWith("Bearer ")?req.headers.authorization.slice(7):"";
  const project=process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if(!idToken||!project)return res.status(401).end();
  try{
    const {uid}=await verifyFirebaseIdToken(idToken,project);
    const target=publicWorkObject(req.body?.url,uid);
    if(!target)return res.status(400).end();
    const artist=await fetch(documentsUrl()+"/users/"+encodeURIComponent(uid),{headers:{authorization:"Bearer "+idToken},cache:"no-store",signal:AbortSignal.timeout(3500)});
    if(!artist.ok||(await artist.json())?.fields?.accountType?.stringValue!=="artist")return res.status(403).end();
    const image=await fetch(target,{redirect:"error",cache:"no-store",signal:AbortSignal.timeout(4500)});
    if(!image.ok||!image.body)return res.status(404).end();
    const type=image.headers.get("content-type")?.split(";")[0].toLowerCase()||"";
    if(!reelImageTypes.has(type)){await image.body.cancel();return res.status(415).end();}
    if(Number(image.headers.get("content-length"))>reelImageLimit){await image.body.cancel();return res.status(413).end();}
    const reader=image.body.getReader(),chunks:Buffer[]=[];
    let total=0;
    for(;;){
      const {done,value}=await reader.read();if(done)break;
      total+=value.byteLength;
      if(total>reelImageLimit){await reader.cancel();return res.status(413).end();}
      chunks.push(Buffer.from(value));
    }
    if(!total)return res.status(404).end();
    res.setHeader("Content-Type",type);return res.status(200).send(Buffer.concat(chunks,total));
  }catch{return res.status(503).end();}
}
