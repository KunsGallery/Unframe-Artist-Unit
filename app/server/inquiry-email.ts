// Inquiry mail content. Kept free of imports so it can be tested in isolation.

export type InquiryMailInput = {
  artistName: string;
  artistSlug: string;
  subjectLabel: string;
  workTitle?: string;
  workMeta?: string;
  imageUrl?: string;
  message: string;
  requesterName: string;
  requesterEmail: string;
};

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

// The team notice is painted blue with a paper panel; the receipt is paper with a
// blue panel. Text a person typed always sits on paper, because mail apps turn
// addresses in it into blue links.
type Theme = { page: string; text: string; panel: string; panelText: string; highlight: string; highlightText: string };
const teamTheme: Theme = { page: blue, text: paper, panel: paper, panelText: ink, highlight: blueSoft, highlightText: ink };
const receiptTheme: Theme = { page: paper, text: ink, panel: blue, panelText: paper, highlight: blueSoft, highlightText: ink };

function layout(theme: Theme, preview: string, body: string) {
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only"><style>:root{color-scheme:light only;}@media (max-width:480px){.px{padding-left:22px !important;padding-right:22px !important;}.title{font-size:30px !important;}}</style></head>
<body style="margin:0;padding:0;background:${theme.page};" bgcolor="${theme.page}"><div style="display:none;max-height:0;overflow:hidden;">${escapeHtml(preview.slice(0, 90))}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${theme.page}" style="background:${theme.page};"><tr><td align="center">
<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;color:${theme.text};font-family:${sans};font-size:15px;line-height:1.6;word-break:keep-all;overflow-wrap:anywhere;">
<tr><td class="px" style="padding:28px 36px 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="padding-bottom:14px;border-bottom:1px solid ${theme.text};font-family:${serif};font-size:26px;line-height:1;letter-spacing:-1px;color:${theme.text};">u.a.u</td><td align="right" valign="bottom" style="padding-bottom:14px;border-bottom:1px solid ${theme.text};font-size:11px;line-height:1.3;letter-spacing:1.5px;color:${theme.text};">UNFRAME ARTIST UNIT</td></tr></table></td></tr>
${body}
<tr><td class="px" bgcolor="${ink}" style="padding:26px 36px;background:${ink};font-size:12px;color:${paper};">u.a.u — A gallery that stays connected.</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table></body></html>`;
}

function heading(title: string, note: string) {
  return `<tr><td class="px title" style="padding:34px 36px 0;font-family:${serif};font-size:38px;line-height:1.18;letter-spacing:-0.045em;">${title}</td></tr>
<tr><td class="px" style="padding:14px 36px 30px;font-size:14px;">${note}</td></tr>`;
}

function workImage(input: InquiryMailInput) {
  return /^https:\/\//.test(input.imageUrl || "") ? `<tr><td><img src="${escapeHtml(input.imageUrl!)}" alt="${escapeHtml(input.workTitle || input.subjectLabel)}" width="600" style="display:block;width:100%;height:auto;border:0;"></td></tr>` : "";
}

function details(rows: Array<[string, string]>, color: string) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="color:${color};">${rows.map(([label, value], index) => {
    const line = index ? `border-top:1px dashed ${color};` : "";
    return `<tr><td width="84" valign="top" style="padding:12px 12px 12px 0;${line}font-size:12px;line-height:1.8;">${label}</td><td valign="top" style="padding:12px 0;${line}font-size:15px;">${value}</td></tr>`;
  }).join("")}</table>`;
}

function inquiryRows(input: InquiryMailInput): Array<[string, string]> {
  const isWork = Boolean(input.imageUrl || input.workMeta);
  const title = `<span style="font-family:${serif};font-size:22px;line-height:1.3;letter-spacing:-0.02em;">${escapeHtml(input.workTitle || input.subjectLabel)}</span>${input.workMeta ? `<br><span style="font-size:13px;">${escapeHtml(input.workMeta)}</span>` : ""}`;
  return [[isWork ? "작품" : "문의 목적", title], ["작가", escapeHtml(input.artistName)]];
}

function messageBlock(theme: Theme, message: string) {
  return `<span style="background:${theme.highlight};color:${theme.highlightText};padding:2px 6px;font-family:${serif};font-size:20px;line-height:1.5;letter-spacing:-0.03em;">문의 내용</span><div style="padding-top:12px;color:${ink};">${multiline(message)}</div>`;
}

// Outlook on Windows ignores rounded corners, so it gets the same pill as VML.
function button(href: string, label: string, background: string, color: string) {
  const url = escapeHtml(href);
  return `<!--[if mso]><v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${url}" style="height:48px;v-text-anchor:middle;width:200px;" arcsize="50%" stroke="f" fillcolor="${background}"><w:anchorlock/><center style="color:${color};font-family:Arial,sans-serif;font-size:15px;font-weight:bold;">${label}</center></v:roundrect><![endif]--><!--[if !mso]><!--><a href="${url}" style="display:inline-block;padding:13px 30px;border-radius:100px;background:${background};color:${color};text-decoration:none;font-size:15px;line-height:22px;font-weight:bold;">${label}</a><!--<![endif]-->`;
}

export function buildTeamMail(input: InquiryMailInput, opts: { from: string; to: string; siteUrl: string }): MailMessage {
  const artistPage = `${opts.siteUrl}/artist/${encodeURIComponent(input.artistSlug)}`;
  const html = layout(teamTheme, input.message, `${heading(`${escapeHtml(input.artistName)} 작가에게 새 문의가 도착했습니다.`, "작가의 문의함에 저장됐습니다. 작가에게 확인을 부탁해 주세요.")}
${workImage(input)}
<tr><td class="px" bgcolor="${teamTheme.panel}" style="padding:20px 36px 30px;background:${teamTheme.panel};color:${teamTheme.panelText};">${details([...inquiryRows(input), ["보낸 사람", `${escapeHtml(input.requesterName)} &lt;${escapeHtml(input.requesterEmail)}&gt;`]], teamTheme.panelText)}<div style="padding-top:22px;">${messageBlock(teamTheme, input.message)}</div></td></tr>
<tr><td class="px" style="padding:26px 36px 0;font-size:14px;">이 메일에 답장하면 문의자에게 바로 전달됩니다.<br>Reply to this email to answer directly.</td></tr>
<tr><td class="px" style="padding:22px 36px 40px;">${button(artistPage, "작가 페이지 보기", paper, blue)}</td></tr>`);
  const text = [`${input.artistName} 작가에게 새 문의가 도착했습니다.`, "작가의 문의함에 저장됐습니다. 작가에게 확인을 부탁해 주세요.", "", input.workTitle || input.subjectLabel, input.workMeta || "", "", input.message, "", `보낸 사람: ${input.requesterName} <${input.requesterEmail}>`, "이 메일에 답장하면 문의자에게 바로 전달됩니다.", "", `작가 페이지: ${artistPage}`].join("\n");
  return { from: opts.from, to: [opts.to], subject: `[u.a.u] ${input.artistName} 작가 새 문의 — ${input.subjectLabel}`, html, text, reply_to: input.requesterEmail };
}

export function buildRequesterMail(input: InquiryMailInput, opts: { from: string; siteUrl: string }): MailMessage {
  const artistPage = `${opts.siteUrl}/artist/${encodeURIComponent(input.artistSlug)}`;
  const html = layout(receiptTheme, input.message, `${heading(`${escapeHtml(input.artistName)} 작가에게 문의가 전달되었습니다.`, "Your inquiry has been delivered to the artist.")}
${workImage(input)}
<tr><td class="px" bgcolor="${receiptTheme.panel}" style="padding:20px 36px;background:${receiptTheme.panel};color:${receiptTheme.panelText};">${details(inquiryRows(input), receiptTheme.panelText)}</td></tr>
<tr><td class="px" style="padding:28px 36px 0;">${messageBlock(receiptTheme, input.message)}</td></tr>
<tr><td class="px" style="padding:22px 36px 0;font-size:14px;color:${muted};">작가가 답장하면 이 이메일 주소로 연락이 갑니다.</td></tr>
<tr><td class="px" style="padding:22px 36px 40px;">${button(artistPage, "작가 페이지 보기", blue, "#FFFFFF")}</td></tr>`);
  const text = [`${input.artistName} 작가에게 문의가 전달되었습니다. / Your inquiry has been delivered to the artist.`, "", input.workTitle || input.subjectLabel, "", input.message, "", "작가가 답장하면 이 이메일 주소로 연락이 갑니다.", "", `작가 페이지: ${artistPage}`].join("\n");
  return { from: opts.from, to: [input.requesterEmail], subject: `[u.a.u] ${input.artistName} 작가에게 문의가 전달되었습니다`, html, text };
}
