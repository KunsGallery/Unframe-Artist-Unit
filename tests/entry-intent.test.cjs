const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const ts = require("typescript");
function loadSource(path) {
  const compiled = ts.transpileModule(readFileSync(path, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const module = { exports: {} };
  new Function("module", "exports", "require", compiled)(module, module.exports, require);
  return module.exports;
}
const { entryRoutes } = loadSource("app/login/entry-intent.ts");
test("known sign-in and onboarding intents end on the same internal page", () => {
  for (const [intent, destination] of [["portfolio-studio","/dashboard/portfolio"],["portfolio","/dashboard/profile"],["crew","/dashboard#crew"]]) {
    const routes = entryRoutes(intent);
    assert.equal(routes.destination, destination);
    assert.equal(routes.onboarding, "/onboarding?intent=" + intent);
    assert.equal(entryRoutes(new URL(routes.onboarding,"https://example.invalid").searchParams.get("intent")).destination,destination);
  }
});
test("unrecognised and duplicate intents use the default dashboard", () => {
  for (const intent of [undefined,null,[],["portfolio-studio","crew"],"unknown","/some-page"]) {
    assert.deepEqual(entryRoutes(intent),{destination:"/dashboard",onboarding:"/onboarding"});
  }
});
