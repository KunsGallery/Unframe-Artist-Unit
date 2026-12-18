const {test}=require("node:test");
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const ts=require("typescript");
function load(file,requires={}) {
  const src=ts.transpileModule(readFileSync(file,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
  const m={exports:{}};
  new Function("module","exports","require",src)(m,m.exports,(id)=>requires[id]||require(id));
  return m.exports;
}
const intake=load("app/artist/artist-intake.ts");
const {captionTarget,captionInput,captionAlternatives,listCaptionWorks,omitPrivateWorkCaptions,preservePrivateWorkCaptions,revisePrivateWorkCaption}=load("app/artist/work-caption-draft.ts",{"./artist-intake":intake});
const target={id:"work-a",title:"한낮의 시간",year:"2026",imageUrl:"https://cdn.example/a.jpg",sizeHeight:"45",sizeWidth:"70",sizeUnit:"cm",medium:"아크릴",captionDraft:"기존 비공개 문구"};
const other={id:"work-b",title:"다른 작품"};
test("selecting owned work pre-fills only permitted text fields; duplicates can't bind",()=>{
  assert.deepEqual(captionInput(target),{title:"한낮의 시간",details:"2026 · 아크릴 · 45 × 70 cm",notes:""});
  assert.deepEqual(listCaptionWorks([target,{...target},other]),[other]);
  assert.deepEqual(captionAlternatives("A. 전시 캡션용 2~3문장\n낮의 표면.\n\nB. 온라인 소개용 4~5문장\n깊어지는 오후."),["낮의 표면.","깊어지는 오후."]);
});
test("approved caption changes only the bound work, rejects a stale or missing target",()=>{
  const before=captionTarget(target);
  const result=revisePrivateWorkCaption([target,other],before,"  내가 승인한 한 줄.  ");
  assert.deepEqual(result,[{...target,captionDraft:"내가 승인한 한 줄."},other]);
  assert.throws(()=>revisePrivateWorkCaption([other],before,"quote"),{code:"work-missing"});
  assert.throws(()=>revisePrivateWorkCaption([{...target,imageUrl:"https://cdn.example/different.jpg"}],before,"quote"),{code:"work-changed"});
  assert.throws(()=>revisePrivateWorkCaption(result,before,"quote"),{code:"caption-changed"});
  assert.throws(()=>revisePrivateWorkCaption([target],before," ".repeat(481)),{code:"caption-invalid"});
});
test("private copy never enters public work projection and ordinary stale form save preserves latest",()=>{
  const [pub]=omitPrivateWorkCaptions([target]);
  assert.equal("captionDraft" in pub,false);
  assert.deepEqual(preservePrivateWorkCaptions([{...pub,captionDraft:"stale",medium:"유화"},other],[target,other]),[{...target,medium:"유화"},other]);
  assert.deepEqual(preservePrivateWorkCaptions([{...pub,title:"새 작품",imageUrl:"https://cdn.example/new.jpg"}],[target]),[{...pub,title:"새 작품",imageUrl:"https://cdn.example/new.jpg"}]);
});
