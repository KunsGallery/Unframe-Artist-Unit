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
const { buildTeamMail, buildRequesterMail } = loadSource("app/server/inquiry-email.ts");

const siteUrl = "https://uau.unframe.kr";
const input = { artistName: "프링", artistSlug: "pring", subjectLabel: "Blue Room", workTitle: "Blue Room", workMeta: "2026 · Oil", imageUrl: "https://assets.example/work.jpg", message: "Is this work available?", requesterName: "Kim", requesterEmail: "a@b.com" };

test("team mail names the artist, replies to requester and links the artist page", () => {
  const mail = buildTeamMail(input, { from: "u.a.u <hello@uau.unframe.kr>", to: "team@x.com", siteUrl });
  assert.equal(mail.reply_to, "a@b.com");
  assert.deepEqual(mail.to, ["team@x.com"]);
  assert.equal(mail.subject, "[u.a.u] 프링 작가 새 문의 — Blue Room");
  assert.ok(mail.html.includes(`${siteUrl}/artist/pring`));
});

test("user text is escaped and newlines kept", () => {
  const message = "<script>x</script>\nline & two";
  const mail = buildTeamMail({ ...input, message, requesterName: "<b>Kim</b>" }, { from: "f@x.com", to: "team@x.com", siteUrl });
  assert.ok(mail.html.includes("&lt;script&gt;"));
  assert.ok(mail.html.includes("<br>"));
  assert.ok(mail.html.includes("&amp;"));
  assert.ok(!mail.html.includes("<script>"));
  assert.ok(!mail.html.includes("<b>Kim</b>"));
  assert.ok(mail.text.includes(message));
});

test("requester receipt names the artist", () => {
  const mail = buildRequesterMail(input, { from: "f@x.com", siteUrl });
  assert.equal(mail.subject, "[u.a.u] 프링 작가에게 문의가 전달되었습니다");
  assert.deepEqual(mail.to, ["a@b.com"]);
  assert.ok(mail.html.includes(`${siteUrl}/artist/pring`));
  assert.equal(mail.reply_to, undefined);
});

test("non-https images are left out", () => {
  const mail = buildTeamMail({ ...input, imageUrl: "javascript:alert(1)" }, { from: "f@x.com", to: "team@x.com", siteUrl });
  assert.ok(!mail.html.includes("javascript:"));
});

test("the hero image address cannot break out of the style", () => {
  const { html } = buildTeamMail({ ...input, imageUrl: "https://a.example/x');color:red;('.jpg?a=1&b=\"2" }, { from: "f@x.com", to: "team@x.com", siteUrl });
  assert.ok(!html.includes("');color:red"));
  assert.ok(html.includes("https://a.example/x%27%29;color:red;%28%27.jpg"));
});

test("mail without an image still has its heading", () => {
  const { html } = buildRequesterMail({ ...input, imageUrl: undefined }, { from: "f@x.com", siteUrl });
  assert.ok(html.includes("프링 작가에게 문의가 전달되었습니다."));
  assert.ok(!html.includes("url("));
});
