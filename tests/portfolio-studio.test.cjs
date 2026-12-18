const {test}=require("node:test");
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const ts=require("typescript");
const script=ts.transpileModule(readFileSync("app/dashboard/portfolio/model.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
const moduleObject={exports:{}};
new Function("module","exports","require",script)(moduleObject,moduleObject.exports,require);
const {storageKey,readDraft,move,imageSource,selectIds,portfolioPdfFilename}=moduleObject.exports;
test("portfolio presets independently restore ordered, permitted entries without introducing other owners' IDs",()=>{
 const draft=readDraft(JSON.stringify({call:{works:["B","A","missing","B"],records:["D"]},gallery:{works:["C"],records:[]}}),["A","B","C"],["D"]);
 assert.deepEqual(draft,{call:{works:["B","A"],records:["D"]},gallery:{works:["C"],records:[]}});
 assert.notEqual(storageKey("artist-A"),storageKey("artist-B"));
 assert.deepEqual(move(draft.call.works,0,1),["A","B"]);
 assert.deepEqual(draft.gallery.works,["C"]);
 assert.deepEqual(selectIds(["C","A","B"],["A","B","C"],2),["C","A"]);
});
test("invalid draft and unsafe image addresses degrade safely",()=>{
 assert.deepEqual(readDraft("{",["A"],[]).call,{works:["A"],records:[]});
 assert.equal(imageSource("javascript:alert(1)"),"");
 assert.equal(imageSource("//other.example/cover.png"),"");
 assert.equal(imageSource("https://name:secret@example.org/cover.png"),"");
 assert.equal(imageSource("https://cdn.example.org/cover.png"),"https://cdn.example.org/cover.png");
});

test("portfolio suggested PDF filename never becomes a path and preserves Korean display names",()=>{
 assert.equal(portfolioPdfFilename('윤/이나\u0000작가', '공모'), '윤 이나 작가 - 공모 - Portfolio.pdf');
 assert.equal(portfolioPdfFilename('', 'Gallery'), 'Artist - Gallery - Portfolio.pdf');
 assert.equal(Array.from(portfolioPdfFilename('윤'.repeat(290), '공모')).length,154);
});
