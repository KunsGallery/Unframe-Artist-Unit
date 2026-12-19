const {test}=require("node:test");
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {resolve,dirname}=require("node:path");
const ts=require("typescript");
function loader(fakes={},testFetch=global.fetch){
  const cache=new Map();
  function load(file){
    const absolute=resolve(file);
    if(cache.has(absolute))return cache.get(absolute).exports;
    const module={exports:{}};cache.set(absolute,module);
    const code=ts.transpileModule(readFileSync(absolute,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
    new Function("module","exports","require","fetch",code)(module,module.exports,identifier=>{
      const stub=Object.keys(fakes).find(s=>identifier.endsWith(s));if(stub)return fakes[stub];
      return identifier.startsWith(".")?load(resolve(dirname(absolute),identifier+".ts")):require(identifier);
    },testFetch);
    return module.exports;
  }
  return load;
}
const model=loader()("app/dashboard/exhibitions/model.ts");
test("local exhibition inputs reject duplicate ids and invalid days",()=>{
  const encoded=JSON.stringify([{id:"a",title:"Exhibition",start:"2026-02-29",end:"2026-03-02",works:["a","a","wrong/id","b"],done:["arrival","made up"],style:"bet"},{id:"a"},{id:"!!!!"}]);
  assert.deepEqual(model.readDrafts(encoded),[{id:"a",title:"Exhibition",venue:"",start:"",end:"2026-03-02",works:["a","b"],done:["arrival"],style:"basic",note:""}]);
  assert.equal(model.calendarDay("2028-02-29"),"2028-02-29");
  assert.equal(model.datesFor({start:"2027-01-01",end:"2027-01-04"}).works,"2026-12-18");
  assert.equal(model.datesFor({start:"2027-01-01",end:"2027-01-04"}).pickup,"2027-01-04");
  assert.deepEqual(model.moveWork(["a","b"],"b",-1),["b","a"]);
  assert.equal(model.safeImage("javascript:alert(1)"),"");
});
test("paid reel prices are opt-in and use separate reason without redefining the writing ledger",()=>{
  assert.deepEqual(model.stylePrices({}),{detail:null,beat:null});
  assert.deepEqual(model.stylePrices({UAU_REEL_DETAIL_ORBS:"2",UAU_REEL_BEAT_ORBS:"15"}),{detail:2,beat:15});
  assert.equal(model.reelPrice("51"),null);assert.equal(model.reelPrice("0"),null);
  assert.equal(model.paidReason("beat"),"reel_beat");
});
test("orb server settlement is atomic, replays the same MP4, and cannot reuse a receipt for a different file",async()=>{
  const base="http://local.test/v1/projects/demo-uau/databases/(default)/documents";
  const docs=new Map([["credit_wallets/u",{updateTime:"v1",fields:{balance:{integerValue:"6"}}}]]);
  let charges=0;
  const reply=(value,status=200)=>new Response(JSON.stringify(value),{status});
  const load=loader({"/firebase-admin":{getFirestoreServerToken:async()=>"test"}, "/public-firestore":{documentsUrl:()=>base}},async(url,o={})=>{
    assert.ok(url.startsWith(base));
    if(o.method!=="POST"){
      const result=docs.get(url.slice(base.length+1));return reply(result||{},result?200:404);
    }
    const {writes}=JSON.parse(o.body),[wallet,entry]=writes;
    const path=x=>x.update.name.split("/documents/")[1];
    const a=path(wallet),b=path(entry);
    assert.equal(entry.currentDocument.exists,false);
    if(docs.get(a)?.updateTime!==wallet.currentDocument.updateTime||docs.has(b))return reply({},409);
    docs.set(a,{updateTime:"v"+(++charges+1),fields:wallet.update.fields});docs.set(b,{fields:entry.update.fields});
    return reply({});
  });
  const {settleReel}=load("app/server/reel-orbs.ts");
  const data={uid:"u",id:"retry-1",style:"detail",digest:"d",cost:3};
  const result=await Promise.all([settleReel(data),settleReel(data)]);
  assert.equal(charges,1);
  for(const r of result){assert.equal(r.kind,"done");assert.equal(r.cost,3);}
  assert.deepEqual(await settleReel({...data,digest:"another"}),{kind:"mismatch"});
  assert.deepEqual(await settleReel({...data,id:"retry-2",cost:4}),{kind:"balance",balance:3});
  assert.equal(charges,1);
});

test("reel artwork fallback only admits the signed-in artist's public work image shape",()=>{
  const {publicWorkObject}=loader()("app/server/reel-image-source.ts");
  const base="https://assets.uau.unframe.kr";
  const known=base+"/uau/artist/work/w1/abc.webp";
  assert.equal(publicWorkObject(known,"artist",base),known);
  for(const candidate of [
    base+"/uau-viewing/artist/w1.webp",base+"/uau/different/work/w1/abc.webp",known+"?x=1",
    base+"/uau/artist/work/w1/abc.svg",base+"/uau/artist/work/w1/%2Fabc.webp",
    "https://cdn.other.test/uau/artist/work/w1/abc.webp",base+"/uau/artist/cover/w1/abc.webp",
  ])assert.equal(publicWorkObject(candidate,"artist",base),null);
});
