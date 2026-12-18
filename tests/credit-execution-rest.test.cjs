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
  const apiKeyBefore=process.env.ANTHROPIC_API_KEY, flagBefore=process.env.CREDITS_HARDENED_EXECUTION;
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
    const legacy=randomUUID();
    delete process.env.CREDITS_HARDENED_EXECUTION;
    assert.deepEqual(await call(legacy),{status:200,body:{text:"확인용 작품 캡션",balance:3,cost:1}});
    assert.equal((await call(legacy)).body.code,"result_expired");
    assert.equal(generated,1);
    const {creditLedgerId}=load("app/server/credit-store.ts");
    const legacyReceipt=await localFetch(base+"/credit_ledger/"+creditLedgerId(uid,legacy),{headers:{authorization:"Bearer "+token}});
    assert.equal(legacyReceipt.status,200);
    process.env.CREDITS_HARDENED_EXECUTION="1";
    const protectedID=randomUUID();
    assert.deepEqual(await call(protectedID),{status:200,body:{text:"확인용 작품 캡션",balance:2,cost:1}});
    assert.deepEqual(await call(protectedID),{status:200,body:{text:"확인용 작품 캡션",balance:2,cost:1}});
    assert.equal((await call(protectedID,"다른 작품")).body.code,"request_mismatch");
    assert.equal(generated,2);
    const protectedPath=base+"/credit_execution_requests/"+creditLedgerId(uid,protectedID);
    assert.equal((await localFetch(protectedPath,{headers:{authorization:"Bearer "+token}})).status,403);
    const replay=await(await localFetch(protectedPath,{headers:{authorization:"Bearer owner"}})).json();
    assert.equal(replay.fields.state.stringValue,"success");
    assert.equal(JSON.stringify(replay).includes("저장하면 안 되는 입력 내용"),false);
    refuse=true;
    assert.equal((await call(randomUUID())).body.code,"refusal");
    assert.equal(generated,3);
    const balance=await(await localFetch(base+"/credit_wallets/"+uid,{headers:{authorization:"Bearer "+token}})).json();
    assert.equal(balance.fields.balance.integerValue,"2");
  } finally {
    if(apiKeyBefore===undefined) delete process.env.ANTHROPIC_API_KEY; else process.env.ANTHROPIC_API_KEY=apiKeyBefore;
    if(flagBefore===undefined) delete process.env.CREDITS_HARDENED_EXECUTION; else process.env.CREDITS_HARDENED_EXECUTION=flagBefore;
  }
});
