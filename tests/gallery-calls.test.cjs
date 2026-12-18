const test=require("node:test"),assert=require("node:assert/strict"),ts=require("typescript");
const model={exports:{}};
new Function("module","exports",ts.transpileModule(require("node:fs").readFileSync("app/open-calls/model.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(model,model.exports);
const m=model.exports,f={...m.blankFields,title:"제목",eligibility:"모든 작가",description:"전시 안내",deadline:"2027-01-02T00:00",applyUrl:"https://forms.example.test/call"};
test("title-only draft; visible notices require applicant information and a future Korean deadline",()=>{
 assert.equal(m.validate({...m.blankFields,title:"초안"},false),"");assert.ok(m.validate({...m.blankFields,title:"초안"},true));
 const ms=Date.parse("2027-01-01T15:00Z");assert.equal(m.deadlineMillis(f.deadline),ms);assert.equal(m.kstInput(ms),f.deadline);assert.equal(m.validate(f,true,ms-1),"");assert.ok(m.validate(f,true,ms));assert.equal(m.isClosed(f,ms),true);assert.equal(m.isClosed(f,ms-1),false);assert.equal(m.deadlineMillis("2027-02-30T12:00"),null);
});
test("accept only explicit HTTPS application destinations without credentials",()=>{assert.equal(m.httpsUrl(f.applyUrl),f.applyUrl);for(const s of ["//forms.example.com","https://example.com@else.example","http://example.com","javascript:void(0)","https://x.test\\@else.test","https://x.test/a b","https://x.test:invalid"])assert.equal(m.httpsUrl(s),"",s);});
test("open calls sort by closest deadline; closed calls remain available newest first",()=>{const rows=["2027-01-03T12:00","2027-01-05T12:00","2027-01-01T12:00","2027-01-02T12:00"].map((deadline,i)=>({...f,deadline,id:String(i)}));assert.deepEqual(m.sortListings(rows,m.deadlineMillis("2027-01-02T13:00")).map(x=>x.id),["0","1","3","2"]);});
