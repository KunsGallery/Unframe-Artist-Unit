const {test}=require("node:test");
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {randomUUID,webcrypto}=require("node:crypto");
const ts=require("typescript");
function load(path, loader=require) {
  const source=ts.transpileModule(readFileSync(path,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const mock={exports:{}};
  new Function("module","exports","require",source)(mock,mock.exports,loader);
  return mock.exports;
}
const {makeCreditExecutor,creditLimits,validCreditRequestId}=load("app/server/credit-execution.ts");
const {creditRequest,clearCreditRequest}=load("app/credits/credit-request-client.ts");
const fixtureDate=Date.parse("2026-12-18T06:00:00Z");
function fixture({balances={artist:10}, limits={account:10,total:80,alert:64}}={}) {
  const docs=new Map();
  let serial=0, clock=fixtureDate;
  const events=[],errors=[],actions=[];
  const put=(path,data)=>docs.set(path,{updateTime:String(++serial),data:structuredClone(data)});
  for(const [uid,balance] of Object.entries(balances)) put("credit_wallets/"+uid,{balance});
  const store={
    before:null, after:null,
    async read(path) { return docs.has(path) ? structuredClone(docs.get(path)) : null; },
    async commit(changes) {
      await store.before?.(changes);
      if(changes.some(({path,before})=>docs.get(path)?.updateTime!==before?.updateTime)) return false;
      for(const {path,before,data,merge,timestamp} of changes) {
        put(path,{...(merge&&before?before.data:{}),...data,...(timestamp?{[timestamp]:new Date(clock)}:{})});
      }
      actions.push(changes);
      await store.after?.(changes);
      return true;
    }
  };
  const execute=makeCreditExecutor({store,limits,now:()=>clock,onThreshold:event=>events.push(event),onFailure:stage=>errors.push(stage)});
  const work=(values={notes:"이전 입력 비공개"} , uid="artist",requestId=randomUUID()) => ({uid,requestId,tool:"work_caption",values,cost:1,reason:"work_caption"});
  const balance=(uid="artist")=>docs.get("credit_wallets/"+uid)?.data.balance;
  const matches=(collection)=>[...docs].filter(([key])=>key.startsWith(collection+"/"));
  const advance=(ms)=>{clock+=ms};
  return {docs,actions,events,errors,store,put,execute,work,balance,matches,advance};
}
const caption=async()=>({text:"빛이 머무는 곳"});
const delay=()=>new Promise(resolve=>setImmediate(resolve));

test("simultaneous duplicate reserve calls one provider, settles exactly one debit, and replays with zero remaining credits",async()=>{
  const f=fixture({balances:{artist:1}}), work=f.work();
  let calls=0, release;
  const generate=async()=>{
    calls++;
    await new Promise(resolve=>{release=resolve});
    return caption();
  };
  const running=f.execute(work,generate);
  while(!release) await delay();
  assert.equal((await f.execute(work,()=>assert.fail("duplicate provider call"))).code,"pending");
  release();
  const result=await running;
  assert.equal(result.balance,0);
  assert.deepEqual(await f.execute(work,()=>assert.fail("duplicate provider call")),result);
  assert.equal(f.balance(),0);
  assert.equal(calls,1);
  assert.equal(f.matches("credit_ledger").length,1);
  assert.equal(f.matches("credit_execution_requests")[0][1].data.text,"빛이 머무는 곳");
  assert.equal(JSON.stringify([...f.docs]).includes("이전 입력 비공개"),false);
});
test("provider timeout/refusal release exact ownership, leave balance untouched and still count attempted provider calls",async()=>{
  const f=fixture({limits:{account:2,total:5,alert:4}}), a=f.work(),b=f.work();
  assert.equal((await f.execute(a,async()=>{throw new Error("fake timeout")})).code,"failed");
  assert.equal((await f.execute(a,()=>assert.fail("terminal failure must not rerun"))).code,"failed");
  assert.equal((await f.execute(b,async()=>({text:null}))).code,"refusal");
  assert.equal((await f.execute(f.work(),()=>assert.fail("cap must prevent provider calls"))).code,"account_limit");
  assert.equal(f.balance(),10);
  assert.equal(f.matches("credit_ledger").length,0);
  assert.deepEqual(f.errors,["generation"]);
  const account=f.matches("credit_execution_accounts")[0][1].data;
  assert.equal(account.count,2);
  assert.equal(account.heldUntil,undefined);
});
test("aggregate daily threshold alerts once, cap is shared across accounts, resets at midnight UTC",async()=>{
  const f=fixture({balances:{artist:10,second:10},limits:{account:3,total:3,alert:2}});
  await f.execute(f.work(),caption);
  await f.execute(f.work({},"second"),caption);
  await f.execute(f.work(),caption);
  assert.equal((await f.execute(f.work({},"second"),()=>assert.fail("global cap must prevent provider calls"))).code,"global_limit");
  assert.deepEqual(f.events,[{day:"2026-12-18",count:2,cap:3,threshold:2}]);
  f.advance(24*60*60*1000);
  assert.equal((await f.execute(f.work({},"second"),caption)).kind,"success");
});
test("lost acknowledgement for successful debit reconciles and neither charge nor provider runs twice",async()=>{
  const f=fixture();
  f.store.after=changes=>{if(changes.some(change=>change.path.startsWith("credit_ledger/")))throw new Error("fake lost acknowledgement")};
  const request=f.work();
  const result=await f.execute(request,caption);
  assert.equal(result.balance,9);
  assert.equal(f.balance(),9);
  assert.equal(f.matches("credit_ledger").length,1);
  assert.deepEqual(f.errors,["settlement"]);
  assert.deepEqual(await f.execute(request,()=>assert.fail("do not regenerate")),result);
  f.advance(2*24*60*60*1000);
  assert.equal((await f.execute(request,()=>assert.fail("never regenerate expired receipt"))).code,"result_expired");
  f.docs.delete(f.matches("credit_execution_requests")[0][0]);
  assert.equal((await f.execute(request,()=>assert.fail("never regenerate after TTL cleanup"))).code,"result_expired");
});
test("failed reservation acknowledgement cannot invoke the provider, stale workers cannot touch newer work",async()=>{
  const f=fixture(), request=f.work();
  f.store.after=changes=>{if(changes[0].data.state==="pending")throw new Error("fake persistence timeout")};
  const result=await f.execute(request,()=>assert.fail("unconfirmed reservation"));
  assert.equal(result.code,"pending");
  f.store.after=null; f.advance(92_000);
  assert.equal((await f.execute(request,()=>assert.fail("expired request"))).code,"expired");
  let release;
  const long=f.execute(f.work(),async()=>{await new Promise(resolve=>{release=resolve});return caption()});
  while(!release) await delay();
  f.advance(92_000);
  await f.execute(f.work(),caption);
  release();
  assert.equal((await long).code,"expired");
  assert.equal(f.balance(),9);
});
test("wallet balance is guarded by its current version, preserving grants made mid-run",async()=>{
  const f=fixture();
  let granted=false;
  f.store.before=changes=>{
    if(!granted&&changes.some(change=>change.path==="credit_wallets/artist")) {
      granted=true;
      f.put("credit_wallets/artist",{balance:20,note:"grant preserved"});
    }
  };
  assert.equal((await f.execute(f.work(),caption)).balance,19);
  assert.equal(f.docs.get("credit_wallets/artist").data.note,"grant preserved");
});
test("verified account identity and normalized inputs bind replays",async()=>{
  const f=fixture({balances:{artist:10,second:10}});
  const id=randomUUID(), a=f.work({notes:"one",title:"two"},"artist",id);
  const outcome=await f.execute(a,caption);
  assert.deepEqual(await f.execute(f.work({title:"two",notes:"one"},"artist",id),()=>assert.fail("same normalized request")),outcome);
  assert.equal((await f.execute(f.work({notes:"someone else's content"},"artist",id),()=>assert.fail("mismatch"))).code,"request_mismatch");
  assert.equal((await f.execute(f.work({notes:"personal"},"second",id),caption)).kind,"success");
  assert.equal(f.matches("credit_ledger").length,2);
});
test("invalid policy configuration fails closed; separately scoped keys retain only crypto digests in session storage",async()=>{
  assert.deepEqual(creditLimits({}),{account:10,total:80,alert:64});
  assert.equal(creditLimits({CREDITS_DAILY_ACCOUNT_ATTEMPTS:"NaN"}),null);
  assert.equal(creditLimits({CREDITS_DAILY_GLOBAL_ATTEMPTS:"3"}),null);
  assert.equal(validCreditRequestId(randomUUID()),true);
  assert.equal(validCreditRequestId("anything"),false);
  const saved=new Map();
  global.sessionStorage={getItem:key=>saved.get(key),setItem:(key,value)=>saved.set(key,value)};
  Object.defineProperty(globalThis,"crypto",{value:webcrypto,configurable:true});
  const one=await creditRequest("artist","note_polish",{text:"confidential text"});
  assert.equal(await creditRequest("artist","note_polish",{text:"confidential text"}),one);
  assert.notEqual(await creditRequest("artist","note_polish",{text:"other"}),one);
  assert.notEqual(await creditRequest("second","note_polish",{text:"confidential text"}),one);
  assert.equal(JSON.stringify([...saved.values()]).includes("confidential text"),false);
  clearCreditRequest("artist",one);
  assert.notEqual(await creditRequest("artist","note_polish",{text:"confidential text"}),one);
});
