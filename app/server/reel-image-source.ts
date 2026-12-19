const pathPart=/^[A-Za-z0-9_-]{1,128}$/;
const imageFile=/^[A-Za-z0-9_-]{1,180}\.(?:jpg|jpeg|png|avif|webp)$/i;
export const reelImageLimit=4*1024*1024;
export const reelImageTypes=new Set(["image/jpeg","image/png","image/webp","image/avif"]);

/** No open URL relay: just this artist's own public R2 artwork objects, never private viewing-room media. */
export function publicWorkObject(candidate:unknown,uid:string,publicBase=process.env.R2_PUBLIC_URL||"https://assets.uau.unframe.kr"){
  if(typeof candidate!=="string"||candidate.length>750||!pathPart.test(uid))return null;
  try{
    const base=new URL(publicBase), target=new URL(candidate);
    if(base.protocol!=="https:"||target.protocol!=="https:"||base.username||base.password||base.search||base.hash||base.port||target.origin!==base.origin||target.username||target.password||target.search||target.hash)return null;
    const prefix=base.pathname.replace(/\/+$/,"")+"/uau/"+uid+"/work/";
    if(!target.pathname.startsWith(prefix))return null;
    const [entity,file,...rest]=target.pathname.slice(prefix.length).split("/");
    return rest.length===0&&pathPart.test(entity||"")&&imageFile.test(file||"")?target.href:null;
  }catch{return null;}
}
