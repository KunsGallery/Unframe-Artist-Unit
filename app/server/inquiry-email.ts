// Inquiry mail content. Kept free of imports so it can be tested in isolation.

export type InquiryMailInput = {
  artistName: string;
  artistSlug: string;
  subjectLabel: string;
  workTitle?: string;
  workMeta?: string;
  /** Large image at the top: the work asked about, or the artist's lead work. */
  imageUrl?: string;
  /** True when the inquiry is about one work rather than the artist. */
  aboutWork?: boolean;
  message: string;
  requesterName: string;
  requesterEmail: string;
};

/** Something running on U.A.U now, shown at the end of receipts. */
export type NowShowing = { id: string; kind: "exhibition" | "project" | "challenge"; title: string; startDate: string; endDate?: string; imageUrl?: string };

export type MailMessage = {
  from: string;
  to: string[];
  subject: string;
  html: string;
  text: string;
  reply_to?: string;
};

const paper = "#F4F0E8";
const ink = "#171817";
const muted = "#6D6A62";
const blue = "#1438EE";
const blueSoft = "#D9E0FF";
const serif = "Baskerville,Georgia,'Times New Roman',AppleMyungjo,'Nanum Myeongjo',Batang,serif";
const sans = "'Helvetica Neue',Helvetica,Arial,'Apple SD Gothic Neo','Malgun Gothic',sans-serif";

export function escapeHtml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function multiline(value: string) {
  return escapeHtml(value).replace(/\r?\n/g, "<br>");
}

// Artwork leads. Brand blue is kept for the button; larger areas use its pastel.
function layout(preview: string, body: string) {
  return `<!doctype html><html lang="ko" xmlns:v="urn:schemas-microsoft-com:vml"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only"><style>:root{color-scheme:light only;}@media (max-width:480px){.px{padding-left:22px !important;padding-right:22px !important;}.title{font-size:30px !important;}.hero{height:440px !important;}.gap{width:28px !important;}}</style></head>
<body style="margin:0;padding:0;background:${paper};" bgcolor="${paper}"><div style="display:none;max-height:0;overflow:hidden;">${escapeHtml(preview.slice(0, 90))}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${paper}" style="background:${paper};"><tr><td align="center">
<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;color:${ink};font-family:${sans};font-size:15px;line-height:1.6;word-break:keep-all;overflow-wrap:anywhere;">
${body}
<tr><td class="px" bgcolor="${ink}" style="padding:26px 36px;background:${ink};font-size:12px;color:${paper};">u.a.u — A gallery that stays connected.</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table></body></html>`;
}

// Only https, with every character that could end a CSS url() or attribute encoded.
function safeImageUrl(value?: string) {
  if (!/^https:\/\//.test(value || "")) return "";
  try { return new URL(value!).href.replace(/['"()<>\\\s]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`); } catch { return ""; }
}

// The artwork fills the top as a background, with the name on a small label and the
// heading on a solid panel so both stay readable over any work. Outlook on Windows
// needs VML for background images. Without an image the panel stands alone.
function hero(input: InquiryMailInput, title: string, note: string) {
  const brand = `<span style="font-family:${serif};font-size:24px;line-height:1;letter-spacing:-1px;">u.a.u</span>`;
  const unit = `<span style="font-size:10px;letter-spacing:1.5px;">UNFRAME ART UNION</span>`;
  const words = `<div class="title" style="font-family:${serif};font-size:38px;line-height:1.16;letter-spacing:-0.05em;">${title}</div><div style="padding-top:12px;font-size:14px;">${note}</div>`;
  const image = safeImageUrl(input.imageUrl);
  if (!image) return `<tr><td class="px" bgcolor="${blueSoft}" style="padding:26px 36px 34px;background:${blueSoft};">${brand}&nbsp;&nbsp; ${unit}<div style="height:64px;line-height:64px;">&nbsp;</div>${words}</td></tr>`;
  const url = escapeHtml(image);
  return `<tr><td class="hero" height="540" valign="top" background="${url}" bgcolor="${blueSoft}" style="height:540px;background-color:${blueSoft};background-image:url('${url}');background-position:center;background-size:cover;background-repeat:no-repeat;">
<!--[if mso]><v:rect fill="true" stroke="false" style="width:600px;height:540px;"><v:fill type="frame" src="${url}" color="${blueSoft}"/><v:textbox inset="0,0,0,0"><![endif]-->
<table class="hero" role="presentation" width="100%" height="540" cellpadding="0" cellspacing="0" border="0" style="height:540px;"><tr><td valign="top" colspan="2"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="${paper}" style="padding:14px 20px;background:${paper};color:${ink};">${brand}&nbsp;&nbsp; ${unit}</td></tr></table></td></tr>
<tr><td valign="bottom" style="vertical-align:bottom;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="px" bgcolor="${paper}" style="padding:28px 36px 24px;background:${paper};color:${ink};">${words}</td></tr></table></td><td class="gap" width="72" style="width:72px;font-size:0;">&nbsp;</td></tr></table>
<!--[if mso]></v:textbox></v:rect><![endif]-->
</td></tr>`;
}

function details(rows: Array<[string, string]>) {
  return `<tr><td class="px" bgcolor="${blueSoft}" style="padding:16px 36px;background:${blueSoft};"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="color:${ink};">${rows.map(([label, value], index) => {
    const line = index ? `border-top:1px dashed ${ink};` : "";
    return `<tr><td width="84" valign="top" style="padding:12px 12px 12px 0;${line}font-size:12px;line-height:1.8;">${label}</td><td valign="top" style="padding:12px 0;${line}font-size:15px;">${value}</td></tr>`;
  }).join("")}</table></td></tr>`;
}

function inquiryRows(input: InquiryMailInput): Array<[string, string]> {
  const title = `<span style="font-family:${serif};font-size:22px;line-height:1.3;letter-spacing:-0.02em;">${escapeHtml(input.workTitle || input.subjectLabel)}</span>${input.workMeta ? `<br><span style="font-size:13px;">${escapeHtml(input.workMeta)}</span>` : ""}`;
  return [[input.aboutWork ? "작품" : "문의 목적", title], ["작가", escapeHtml(input.artistName)]];
}

function messageBlock(message: string) {
  return `<tr><td class="px" style="padding:30px 36px 0;"><span style="background:${blueSoft};padding:2px 6px;font-family:${serif};font-size:20px;line-height:1.5;letter-spacing:-0.03em;">문의 내용</span><div style="padding-top:12px;color:${ink};">${multiline(message)}</div></td></tr>`;
}

function outlineButton(href: string, label: string) {
  return `<a href="${escapeHtml(href)}" style="display:inline-block;padding:8px 18px;border:1px solid ${ink};border-radius:100px;color:${ink};text-decoration:none;font-size:13px;line-height:18px;font-weight:bold;">${label}</a>`;
}

function showingPeriod(item: NowShowing) {
  return `${item.startDate.replace(/-/g, ".")} – ${(item.endDate || "").replace(/-/g, ".")}`.trim();
}

const showingLabels = { exhibition: "전시 보기", project: "프로젝트 보기", challenge: "챌린지 보기" };

function showingUrl(item: NowShowing, siteUrl: string) {
  return item.kind === "challenge" ? `${siteUrl}/challenge` : `${siteUrl}/exhibitions/${encodeURIComponent(item.id)}`;
}

function nowShowingBlock(item: NowShowing, siteUrl: string) {
  const image = safeImageUrl(item.imageUrl);
  const picture = image ? `<td width="132" valign="top" style="width:132px;padding-right:20px;"><img src="${escapeHtml(image)}" alt="" width="132" style="display:block;width:132px;height:auto;border:0;"></td>` : "";
  return `<tr><td class="px" style="padding:0 36px 40px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td colspan="2" style="padding:26px 0 18px;border-top:1px dashed ${ink};font-family:${serif};font-size:20px;line-height:1.5;letter-spacing:-0.03em;">지금 U.A.U에서</td></tr>
<tr>${picture}<td valign="top"><div style="font-family:${serif};font-size:20px;line-height:1.3;letter-spacing:-0.02em;">${escapeHtml(item.title)}</div><div style="padding:6px 0 16px;font-size:13px;color:${muted};">${escapeHtml(showingPeriod(item))}</div>${outlineButton(showingUrl(item, siteUrl), showingLabels[item.kind])}</td></tr></table></td></tr>`;
}

// Outlook on Windows ignores rounded corners, so it gets the same pill as VML.
function button(href: string, label: string) {
  const url = escapeHtml(href);
  return `<!--[if mso]><v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${url}" style="height:48px;v-text-anchor:middle;width:200px;" arcsize="50%" stroke="f" fillcolor="${blue}"><w:anchorlock/><center style="color:#FFFFFF;font-family:Arial,sans-serif;font-size:15px;font-weight:bold;">${label}</center></v:roundrect><![endif]--><!--[if !mso]><!--><a href="${url}" style="display:inline-block;padding:13px 30px;border-radius:100px;background:${blue};color:#FFFFFF;text-decoration:none;font-size:15px;line-height:22px;font-weight:bold;">${label}</a><!--<![endif]-->`;
}

export function buildTeamMail(input: InquiryMailInput, opts: { from: string; to: string; siteUrl: string; artistMailed?: boolean }): MailMessage {
  const note = opts.artistMailed ? "작가에게도 메일로 알렸습니다." : "작가의 문의함에 저장됐습니다. 작가에게 확인을 부탁해 주세요.";
  const artistPage = `${opts.siteUrl}/artist/${encodeURIComponent(input.artistSlug)}`;
  const html = layout(input.message, `${hero(input, `${escapeHtml(input.artistName)} 작가에게 새 문의가 도착했습니다.`, note)}
${details([...inquiryRows(input), ["보낸 사람", `${escapeHtml(input.requesterName)} &lt;${escapeHtml(input.requesterEmail)}&gt;`]])}
${messageBlock(input.message)}
<tr><td class="px" style="padding:24px 36px 0;font-size:14px;color:${muted};">이 메일에 답장하면 문의자에게 바로 전달됩니다.<br>Reply to this email to answer directly.</td></tr>
<tr><td class="px" style="padding:24px 36px 44px;">${button(artistPage, "작가 페이지 보기")}</td></tr>`);
  const text = [`${input.artistName} 작가에게 새 문의가 도착했습니다.`, note, "", input.workTitle || input.subjectLabel, input.workMeta || "", "", input.message, "", `보낸 사람: ${input.requesterName} <${input.requesterEmail}>`, "이 메일에 답장하면 문의자에게 바로 전달됩니다.", "", `작가 페이지: ${artistPage}`].join("\n");
  return { from: opts.from, to: [opts.to], subject: `[u.a.u] ${input.artistName} 작가 새 문의 — ${input.subjectLabel}`, html, text, reply_to: input.requesterEmail };
}

/** Tells the artist. Replying answers the person who asked. */
export function buildArtistMail(input: InquiryMailInput, opts: { from: string; to: string; siteUrl: string }): MailMessage {
  const inbox = `${opts.siteUrl}/dashboard/inquiries`;
  const html = layout(input.message, `${hero(input, "새 문의가 도착했습니다.", "You have a new inquiry on U.A.U.")}
${details([...inquiryRows(input), ["보낸 사람", `${escapeHtml(input.requesterName)} &lt;${escapeHtml(input.requesterEmail)}&gt;`]])}
${messageBlock(input.message)}
<tr><td class="px" style="padding:24px 36px 0;font-size:14px;color:${muted};">이 메일에 답장하면 문의한 분에게 바로 전달됩니다.<br>Reply to this email to answer directly.</td></tr>
<tr><td class="px" style="padding:24px 36px 44px;">${button(inbox, "문의함 열기")}</td></tr>`);
  const text = ["새 문의가 도착했습니다. / You have a new inquiry on U.A.U.", "", input.workTitle || input.subjectLabel, input.workMeta || "", "", input.message, "", `보낸 사람: ${input.requesterName} <${input.requesterEmail}>`, "이 메일에 답장하면 문의한 분에게 바로 전달됩니다.", "", `문의함: ${inbox}`].join("\n");
  return { from: opts.from, to: [opts.to], subject: `[u.a.u] 새 문의가 도착했습니다 — ${input.subjectLabel}`, html, text, reply_to: input.requesterEmail };
}

export function buildRequesterMail(input: InquiryMailInput, opts: { from: string; siteUrl: string; nowShowing?: NowShowing | null }): MailMessage {
  const artistPage = `${opts.siteUrl}/artist/${encodeURIComponent(input.artistSlug)}`;
  const html = layout(input.message, `${hero(input, `${escapeHtml(input.artistName)} 작가에게 문의가 전달되었습니다.`, "Your inquiry has been delivered to the artist.")}
${details(inquiryRows(input))}
${messageBlock(input.message)}
<tr><td class="px" style="padding:24px 36px 0;font-size:14px;color:${muted};">작가가 답장하면 이 이메일 주소로 연락이 갑니다.</td></tr>
<tr><td class="px" style="padding:24px 36px 44px;">${button(artistPage, "작가 페이지 보기")}</td></tr>
${opts.nowShowing ? nowShowingBlock(opts.nowShowing, opts.siteUrl) : ""}`);
  const text = [`${input.artistName} 작가에게 문의가 전달되었습니다. / Your inquiry has been delivered to the artist.`, "", input.workTitle || input.subjectLabel, "", input.message, "", "작가가 답장하면 이 이메일 주소로 연락이 갑니다.", "", `작가 페이지: ${artistPage}`, ...(opts.nowShowing ? ["", `지금 U.A.U에서: ${opts.nowShowing.title} (${showingPeriod(opts.nowShowing)})`, showingUrl(opts.nowShowing, opts.siteUrl)] : [])].join("\n");
  return { from: opts.from, to: [input.requesterEmail], subject: `[u.a.u] ${input.artistName} 작가에게 문의가 전달되었습니다`, html, text };
}

export type RoleRequestMailInput = { name: string; email: string; current: string; requested: string; note: string };

/** Tells the team that someone asked to change the role they chose at sign-up. */
export function buildRoleRequestMail(input: RoleRequestMailInput, opts: { from: string; to: string; siteUrl: string }): MailMessage {
  const html = layout(input.note, `${hero({ artistName: "", artistSlug: "", subjectLabel: "", message: "", requesterName: "", requesterEmail: "" }, "역할 변경 문의가 도착했습니다.", "관리자 페이지에서 승인하거나 보류해 주세요. 그 전까지 지금 역할이 유지됩니다.")}
${details([["보낸 사람", `${escapeHtml(input.name)}${input.email ? ` &lt;${escapeHtml(input.email)}&gt;` : ""}`], ["지금 역할", escapeHtml(input.current)], ["바꿀 역할", `<span style="font-family:${serif};font-size:22px;line-height:1.3;letter-spacing:-0.02em;">${escapeHtml(input.requested)}</span>`]])}
${messageBlock(input.note)}
<tr><td class="px" style="padding:24px 36px 44px;">${button(`${opts.siteUrl}/admin/access`, "역할 승인 화면 열기")}</td></tr>`);
  const text = ["역할 변경 문의가 도착했습니다.", "", `보낸 사람: ${input.name}${input.email ? ` <${input.email}>` : ""}`, `지금 역할: ${input.current}`, `바꿀 역할: ${input.requested}`, "", input.note, "", `${opts.siteUrl}/admin/access`].join("\n");
  return { from: opts.from, to: [opts.to], subject: `[u.a.u] 역할 변경 문의 — ${input.name} (${input.current} → ${input.requested})`, html, text, ...(input.email ? { reply_to: input.email } : {}) };
}

export type AccountClosureMailInput = { uid: string; email: string; name: string; slug: string };

/** Asks the team to clear what a closing account cannot delete by itself. */
export function buildAccountClosureMail(input: AccountClosureMailInput, opts: { from: string; to: string }): MailMessage {
  const rows: Array<[string, string]> = [["이름", input.name || "—"], ["이메일", input.email || "—"], ["페이지", input.slug || "—"], ["계정 ID", input.uid]];
  const todo = "남은 기록을 확인해 지워 주세요: 주고받은 문의, 크루 승인 기록, 커뮤니티 댓글, 크레딧·피드백 기록, 올린 이미지와 영상 파일(media_assets에서 계정 ID로 찾습니다). 법으로 보관해야 하는 결제 기록은 남겨 둡니다.";
  const html = layout("회원 탈퇴", `${hero({ artistName: "", artistSlug: "", subjectLabel: "", message: "", requesterName: "", requesterEmail: "" }, "회원이 탈퇴를 신청했습니다.", "공개 페이지와 계정은 회원 화면에서 바로 삭제됩니다.")}
${details(rows.map(([label, value]) => [label, escapeHtml(value)]))}
<tr><td class="px" style="padding:30px 36px 44px;">${todo}</td></tr>`);
  return { from: opts.from, to: [opts.to], subject: `[u.a.u] 회원 탈퇴 — ${input.name || input.email || input.uid}`, html, text: ["회원이 탈퇴를 신청했습니다.", "", ...rows.map(([label, value]) => `${label}: ${value}`), "", todo].join("\n") };
}
