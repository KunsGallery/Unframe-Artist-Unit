// Draws each frame at frame/fps as in UNFRAME Main's reel-encoder and unframe-video.
// Only source pixels are used. The full work is contained; cropped views are clearly supplemental.
import type {ReelStyle} from "./model";
export const length=15;
export const width=1080,height=1920,fps=30,bpm=108;
export type Source={id:string;title:string;url:string;alternateUrl?:string;details:string};
export type Reel={title:string;artist:string;venue:string;dates:string;style:ReelStyle;works:Source[]};
type Scene=Reel&{images:HTMLImageElement[]};
type MuxerCtor=new(o:unknown)=>{addVideoChunk(c:EncodedVideoChunk,m?:EncodedVideoChunkMetadata):void;addAudioChunkRaw(d:Uint8Array,type:"key",timestamp:number,duration:number,meta?:unknown):void;finalize():void;target:{buffer:ArrayBuffer}};
const sampleRate=48000;

/** ADTS packets hold the same original AAC-LC rhythm in every browser. */
async function reelBeat(signal:AbortSignal):Promise<Uint8Array[]>{
  const res=await fetch("/media/uau-reel-beat.aac",{signal,cache:"force-cache"});
  if(!res.ok||Number(res.headers.get("content-length"))>300000)throw new Error("missing_audio");
  const data=new Uint8Array(await res.arrayBuffer()),frames:Uint8Array[]=[];
  if(data.length>300000)throw new Error("missing_audio");
  for(let offset=0;offset<data.length;){
    if(offset+7>data.length||data[offset]!==0xff||((data[offset+1]&0xf6)!==0xf0))throw new Error("invalid_audio");
    const crc=(data[offset+1]&1)===0,header=crc?9:7;
    const packet=(data[offset+3]&3)<<11|data[offset+4]<<3|(data[offset+5]>>5);
    const profile=(data[offset+2]>>6)+1;
    const frequency=(data[offset+2]>>2)&15;
    const channels=((data[offset+2]&1)<<2)|(data[offset+3]>>6);
    if(profile!==2||frequency!==3||channels!==1||(data[offset+6]&3)!==0||packet<=header||offset+packet>data.length)throw new Error("invalid_audio");
    frames.push(data.subarray(offset+header,offset+packet));
    offset+=packet;
  }
  // FFmpeg AAC-LC adds one 1024-sample priming block before the source waveform.
  const usable=frames.slice(1,1+Math.ceil(length*sampleRate/1024));
  if(usable.length<Math.ceil(length*sampleRate/1024))throw new Error("invalid_audio");
  return usable;
}

function loadImage(url:string):Promise<HTMLImageElement>{
  return new Promise((resolve,reject)=>{
    const image=new Image();
    image.crossOrigin="anonymous";
    const timer=setTimeout(()=>{image.src="";reject(new Error("image_timeout"));},12000);
    image.onerror=()=>{clearTimeout(timer);reject(new Error("image_load"));};
    image.onload=()=>{clearTimeout(timer);image.naturalWidth&&image.naturalHeight?resolve(image):reject(new Error("image_load"));};
    image.src=url;
  });
}
async function workImage(work:Source,getToken?:()=>Promise<string>){
  try{return await loadImage(work.url);}catch{}
  if(work.alternateUrl&&work.alternateUrl!==work.url){try{return await loadImage(work.alternateUrl);}catch{}}
  if(getToken){
    for(const url of Array.from(new Set([work.alternateUrl,work.url].filter((value):value is string=>Boolean(value))))){
      try{
        const response=await fetch("/api/reels/work-image",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+await getToken()},body:JSON.stringify({url}),signal:AbortSignal.timeout(11000)});
        if(!response.ok)continue;
        const objectUrl=URL.createObjectURL(await response.blob());
        try{return await loadImage(objectUrl);}finally{URL.revokeObjectURL(objectUrl);}
      }catch{}
    }
  }
  throw new Error("image_load");
}
export async function createScene(reel:Reel,getToken?:()=>Promise<string>):Promise<Scene>{
  if(reel.works.length<1||reel.works.length>5)throw new Error("works");
  const images=await Promise.all(reel.works.map(w=>workImage(w,getToken)));
  if(document.fonts)await document.fonts.ready;
  return {...reel,images};
}
function photo(ctx:CanvasRenderingContext2D,img:HTMLImageElement,x:number,y:number,w:number,h:number,fit:boolean,slide=0){
  ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();
  const min=fit?Math.min:Math.max;
  const scale=min(w/img.naturalWidth,h/img.naturalHeight)*(fit?1:1.32);
  const nw=img.naturalWidth*scale,nh=img.naturalHeight*scale;
  ctx.drawImage(img,x+(w-nw)/2+Math.max(0,nw-w)*slide,y+(h-nh)/2+Math.max(0,nh-h)*slide/2,nw,nh);
  ctx.restore();
}
function label(ctx:CanvasRenderingContext2D,value:string,x:number,y:number,size:number,maxW:number,color:string,bold=false){
  const text=value.trim();if(!text)return;
  ctx.fillStyle=color;ctx.font=(bold?"600 ":"")+size+"px system-ui, sans-serif";ctx.textAlign="left";
  const chars=Array.from(text);
  while(chars.length>1&&ctx.measureText(chars.join("")).width>maxW)chars.pop();
  if(chars.length<Array.from(text).length){chars.pop();chars.push("…");}
  ctx.fillText(chars.join(""),x,y);
}
export function paint(ctx:CanvasRenderingContext2D,s:Scene,t:number,canvasW:number,canvasH:number){
  ctx.save();ctx.scale(canvasW/width,canvasH/height);
  const main="#1b1714",ivory="#fbf7ee",muted="#74685e",line="#b3543f";
  ctx.fillStyle=ivory;ctx.fillRect(0,0,width,height);
  const beatSeconds=60/bpm;
  const beatCount=19;
  const first=2,last=s.style==="beat"?first+beatCount*beatSeconds:12.4;
  const onCard=t<first||t>=last;
  const i=Math.max(0,Math.min(s.works.length-1,Math.floor((t-first)/(last-first)*s.works.length)));
  const img=s.images[onCard?0:i],work=s.works[i];
  ctx.fillStyle=line;ctx.fillRect(92,114,896,3);
  if(onCard){
    label(ctx,s.artist,100,218,46,880,main);
    photo(ctx,img,98,290,884,1020,true);
    label(ctx,s.title,100,1490,76,880,main,true);
    label(ctx,s.venue,100,1596,46,880,main);
    label(ctx,s.dates,100,1670,38,880,muted);
  } else if(s.style==="detail"){
    photo(ctx,img,96,245,888,687,true);
    photo(ctx,img,96,960,888,562,false,0.26*Math.sin(t*0.91));
    label(ctx,work.title,100,1634,58,880,main,true);
    label(ctx,work.details,100,1710,37,880,muted);
  } else if(s.style==="beat"){
    const beat=Math.max(0,Math.floor((t-first)/beatSeconds));
    const cursor=Math.min(s.works.length-1,Math.floor(beat*s.works.length/beatCount));
    const shot=beat%3;
    photo(ctx,s.images[cursor],96,280,888,1192,shot!==1,shot===1?(beat%2?0.32:-0.32):0);
    label(ctx,s.works[cursor].title,100,1604,60,880,main,true);
    label(ctx,s.works[cursor].details,100,1680,37,880,muted);
  }else{
    photo(ctx,img,96,280,888,1192,true);
    label(ctx,work.title,100,1604,60,880,main,true);
    label(ctx,work.details,100,1680,37,880,muted);
  }
  ctx.restore();
}
const breathe=()=>new Promise<void>(resolve=>setTimeout(resolve,2));
export async function encode(scene:Scene,onProgress:(p:number)=>void,signal:AbortSignal):Promise<Blob>{
  if(typeof VideoEncoder==="undefined"||typeof VideoFrame==="undefined")throw new Error("unsupported");
  const opts={width,height,bitrate:7_000_000,framerate:fps,avc:{format:"avc" as const}};
  let config:VideoEncoderConfig|undefined;
  for(const codec of ["avc1.420028","avc1.4d0028","avc1.640028"]) {
    try{const choice={...opts,codec};if((await VideoEncoder.isConfigSupported(choice)).supported){config=choice;break;}}catch{}
  }
  if(!config)throw new Error("unsupported");
  const {Muxer,ArrayBufferTarget}=await import(/* webpackIgnore: true */ "/vendor/mp4-muxer-5.2.2/mp4-muxer.esm.js" as string) as {Muxer:MuxerCtor;ArrayBufferTarget:new()=>unknown};
  const withAudio=scene.style==="beat";
  const beats=withAudio?await reelBeat(signal):[];
  const muxer=new Muxer({target:new ArrayBufferTarget(),fastStart:"in-memory",firstTimestampBehavior:"offset",video:{codec:"avc",width,height,frameRate:fps},...(withAudio?{audio:{codec:"aac",sampleRate,numberOfChannels:1}}:{})});
  let failure:Error|null=null;
  const canvas=document.createElement("canvas");canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext("2d",{alpha:false});
  if(!ctx)throw new Error("canvas");
  const controller=new VideoEncoder({output:(chunk,meta)=>{try{muxer.addVideoChunk(chunk,meta);}catch{failure=new Error("mux_video");}},error:e=>{failure=e;}});
  try{
    controller.configure(config);
    for(let f=0;f<length*fps;f++){
      if(signal.aborted)throw new Error("cancel");
      if(failure)throw failure;
      paint(ctx,scene,f/fps,width,height);
      const frame=new VideoFrame(canvas,{timestamp:Math.round(f*1e6/fps),duration:Math.round(1e6/fps)});
      try{controller.encode(frame,{keyFrame:f%(fps*2)===0});}finally{frame.close();}
      while(controller.encodeQueueSize>4&&!failure&&!signal.aborted)await breathe();
      if(f%6===0){onProgress(Math.floor(f/(length*fps)*92));await breathe();}
    }
    await controller.flush();
    if(failure)throw failure;
    if(withAudio){
      const total=sampleRate*length;
      beats.forEach((packet,i)=>{
        const offset=i*1024, at=Math.round(offset/sampleRate*1e6), end=Math.round(Math.min(total,offset+1024)/sampleRate*1e6);
        if(signal.aborted)throw new Error("cancel");
        muxer.addAudioChunkRaw(packet,"key",at,end-at,i===0?{decoderConfig:{codec:"mp4a.40.2",sampleRate,numberOfChannels:1,description:new Uint8Array([0x11,0x88])}}:undefined);
      });
    }
    if(signal.aborted)throw new Error("cancel");
    muxer.finalize();
    const blob=new Blob([muxer.target.buffer],{type:"video/mp4"});
    if(blob.size<1000)throw new Error("empty");
    onProgress(100);
    return blob;
  }finally{if(controller.state!=="closed")controller.close();}
}
