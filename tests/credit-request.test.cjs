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
const {validCreditRequestId}=load("app/server/credit-store.ts",name=>name.startsWith("./")?{}:require(name));
const {creditRequest,clearCreditRequest}=load("app/credits/credit-request-client.ts");

test("request keys are validated, scoped per artist and text, and retain only crypto digests in session storage",async()=>{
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
