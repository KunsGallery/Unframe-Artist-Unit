const {test}=require("node:test");
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {resolve,dirname}=require("node:path");
const {randomUUID}=require("node:crypto");
const {createMockUserToken}=require("@firebase/util");
const ts=require("typescript");

const host=process.env.FIRESTORE_EMULATOR_HOST;
const project=process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
const runnable=/^(127\.0\.0\.1|localhost):\d+$/.test(host || "") && /^demo-/.test(project || "");

test("actual credit API + Firestore REST/rules preserve existing grants, version and request receipt", {skip:!runnable}, async()=>{
  const apiKeyBefore=process.env.ANTHROPIC_API_KEY;
  const sourceCache=new Map();
  const uid="artist-"+randomUUID(), token=createMockUserToken({sub:uid,user_id:uid},project);
  const base=`http://${host}/v1/projects/${project}/databases/(default)/documents`;
  let generated=0, refuse=false;
  async function localFetch(url, options={}) {
    assert.ok(String(url).startsWith(base),"test may only call the local emulator");
    return fetch(url,options);
  }
  function load(file) {
    const absolute=resolve(file);
    if(sourceCache.has(absolute)) return sourceCache.get(absolute).exports;
    const module={exports:{}}; sourceCache.set(absolute,module);
    const code=ts.transpileModule(readFileSync(file,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
    new Function("module","exports","require","fetch",code)(module,module.exports,identifier=>{
      if(identifier==="@anthropic-ai/sdk") return class {
        beta={messages:{create:async()=>{ generated++; return {stop_reason:refuse?"refusal":"end_turn",content:[{type:"text",text:"확인용 작품 캡션"}]}; }}};
      };
      if(identifier.endsWith("/firebase-token")) return {verifyFirebaseIdToken:async(candidate)=>{
        assert.equal(candidate,token,"API uses only the test owner token");
        return {uid};
      }};
      if(identifier.startsWith(".")) return load(resolve(dirname(file),identifier+".ts"));
      return require(identifier);
    },localFetch);
    return module.exports;
  }
  try {
    process.env.ANTHROPIC_API_KEY="local-provider-stub";
    const seed=await localFetch(base+"/credit_wallets/"+uid,{method:"PATCH",headers:{authorization:"Bearer owner","content-type":"application/json"},
      body:JSON.stringify({fields:{balance:{integerValue:"4"}}})});
    assert.equal(seed.status,200,await seed.text());
    const handler=load("pages/api/credits/use.ts").default;
    const call=async(requestId,title="테스트 작품")=>{
      let status=0, body;
      await handler({method:"POST",headers:{authorization:"Bearer "+token},body:{tool:"work_caption",requestId,input:{title,notes:"저장하면 안 되는 입력 내용"}}},
        {setHeader(){},status(code){status=code;return this},json(value){body=value;return value}});
      return {status,body};
    };
    const paid=randomUUID();
    assert.deepEqual(await call(paid),{status:200,body:{text:"확인용 작품 캡션",balance:3,cost:1}});
    assert.equal((await call(paid)).body.code,"result_expired");
    assert.equal(generated,1);
    const {creditLedgerId}=load("app/server/credit-store.ts");
    const receipt=await localFetch(base+"/credit_ledger/"+creditLedgerId(uid,paid),{headers:{authorization:"Bearer "+token}});
    assert.equal(receipt.status,200);
    refuse=true;
    assert.equal((await call(randomUUID())).body.code,"refusal");
    assert.equal(generated,2);
    const balance=await(await localFetch(base+"/credit_wallets/"+uid,{headers:{authorization:"Bearer "+token}})).json();
    assert.equal(balance.fields.balance.integerValue,"3");
  } finally {
    if(apiKeyBefore===undefined) delete process.env.ANTHROPIC_API_KEY; else process.env.ANTHROPIC_API_KEY=apiKeyBefore;
  }
});

test("a paid reel is charged with the artist's own token, once, and only at a price the rules list", {skip:!runnable}, async()=>{
  const {readFile}=require("node:fs/promises");
  const uid="reel-"+randomUUID(), token=createMockUserToken({sub:uid,user_id:uid},project);
  const base=`http://${host}/v1/projects/${project}/databases/(default)/documents`;
  const cache=new Map();
  const load=file=>{
    const absolute=resolve(file); if(cache.has(absolute))return cache.get(absolute).exports;
    const module={exports:{}}; cache.set(absolute,module);
    const code=ts.transpileModule(readFileSync(file,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
    new Function("module","exports","require",code)(module,module.exports,id=>id.startsWith(".")?load(resolve(dirname(file),id+".ts")):require(id));
    return module.exports;
  };
  const deploy=async content=>assert.equal((await fetch(`http://${host}/emulator/v1/projects/${project}:securityRules`,{method:"PUT",headers:{"content-type":"application/json"},
    body:JSON.stringify({rules:{files:[{name:"firestore.rules",content}]}})})).status,200);
  const rules=await readFile("firestore.rules","utf8"), empty="function reelPrices() {\n      return {};";
  assert.ok(rules.includes(empty));
  await fetch(base+"/credit_wallets/"+uid,{method:"PATCH",headers:{authorization:"Bearer owner","content-type":"application/json"},body:JSON.stringify({fields:{balance:{integerValue:"5"}}})});
  const {settleReel}=load("app/server/reel-orbs.ts");
  const data={idToken:token,uid,id:randomUUID(),style:"detail",digest:"a".repeat(64),cost:2};
  try {
    await deploy(rules);
    assert.deepEqual(await settleReel(data),{kind:"disabled"},"no price in the rules, no charge");
    await deploy(rules.replace(empty,"function reelPrices() {\n      return {'reel_detail': 2};"));
    assert.deepEqual(await settleReel({...data,cost:1}),{kind:"disabled"},"the rules refuse another price");
    assert.deepEqual(await settleReel(data),{kind:"done",cost:2,balance:3});
    assert.deepEqual(await settleReel(data),{kind:"done",cost:2},"a retry reuses the receipt");
    assert.deepEqual(await settleReel({...data,digest:"b".repeat(64)}),{kind:"mismatch"});
    assert.deepEqual(await settleReel({...data,id:randomUUID(),cost:9}),{kind:"balance",balance:3});
  } finally { await deploy(rules); }
});
