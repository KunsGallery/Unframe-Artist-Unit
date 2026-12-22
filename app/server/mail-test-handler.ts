// Admin-only mail tests. Uses the real templates with sample content and always
// delivers to the team address, so nobody outside the team can receive one.
import type { InquiryMailInput, MailMessage, NowShowing, RoleRequestMailInput } from "./inquiry-email";
import type { MailTestScenario } from "../mail-test-scenarios";

const adminRoles = ["super_admin", "editor", "curator", "support", "finance", "moderator"];

export type MailTestDeps = {
  verifyToken(token: string): Promise<{ uid: string }>;
  readAdmin(token: string, uid: string): Promise<{ active?: unknown; role?: unknown } | null>;
  send(message: MailMessage): Promise<boolean>;
  buildTeamMail(input: InquiryMailInput, opts: { from: string; to: string; siteUrl: string }): MailMessage;
  buildArtistMail(input: InquiryMailInput, opts: { from: string; to: string; siteUrl: string }): MailMessage;
  buildRequesterMail(input: InquiryMailInput, opts: { from: string; siteUrl: string; nowShowing?: NowShowing | null }): MailMessage;
  readNowShowing(): Promise<NowShowing | null>;
  buildRoleRequestMail(input: RoleRequestMailInput, opts: { from: string; to: string; siteUrl: string }): MailMessage;
  scenarios: readonly MailTestScenario[];
  purposes: readonly { readonly id: string; readonly ko: string }[];
  config: { from?: string; to?: string; siteUrl: string; hasApiKey: boolean };
};

export type MailTestResult = { status: number; body: { ok?: true; to?: string; error?: string; missing?: string[] } };

const fail = (status: number, error: string): MailTestResult => ({ status, body: { error } });

export async function handleMailTest(token: string | undefined, body: unknown, deps: MailTestDeps): Promise<MailTestResult> {
  if (!token) return fail(401, "Please sign in again.");
  let uid: string;
  try { uid = (await deps.verifyToken(token)).uid; } catch { return fail(401, "Please sign in again."); }
  const admin = await deps.readAdmin(token, uid);
  if (admin?.active !== true || !adminRoles.includes(String(admin.role))) return fail(403, "Only administrators can send test mail.");

  const id = (body as { scenario?: unknown } | null)?.scenario;
  const scenario = deps.scenarios.find((item) => item.id === id);
  if (!scenario) return fail(400, "Unknown test mail.");

  const { from, to, siteUrl, hasApiKey } = deps.config;
  if (!from || !to || !hasApiKey) {
    const missing = [!hasApiKey && "RESEND_API_KEY", !from && "INQUIRY_EMAIL_FROM", !to && "INQUIRY_COPY_EMAIL"].filter((name): name is string => Boolean(name));
    return { status: 503, body: { error: "Mail is not configured.", missing } };
  }

  const purpose = deps.purposes.find((item) => item.id === "curation")?.ko ?? "작가 연락";
  const title = scenario.subject === "work" ? "테스트 작품" : purpose;
  const input: InquiryMailInput = {
    artistName: "테스트",
    artistSlug: "test",
    subjectLabel: title,
    workTitle: title,
    workMeta: scenario.subject === "work" ? "2026 · Oil on canvas · 100 × 80 cm" : undefined,
    imageUrl: `${siteUrl}/assets/portfolio-example/${scenario.subject === "work" ? "study-1" : "study-2"}.jpg`,
    aboutWork: scenario.subject === "work",
    message: "관리자 페이지에서 보낸 테스트 메일입니다.\n실제 문의가 아니므로 답하지 않아도 됩니다.",
    requesterName: "테스트 문의자",
    requesterEmail: to,
  };
  // With nothing on, real receipts leave this part out; the test shows a sample instead.
  const sample: NowShowing = { id: "test", kind: "exhibition", title: "테스트 전시 (예시)", startDate: "2026-01-01", endDate: "2026-12-31", imageUrl: `${siteUrl}/assets/portfolio-example/study-2.jpg` };
  const mail = scenario.subject === "role"
    ? deps.buildRoleRequestMail({ name: "테스트 회원", email: to, current: "아티스트", requested: "갤러리 / 프로젝트 스페이스", note: "관리자 페이지에서 보낸 테스트 메일입니다.\n실제 문의가 아니므로 처리하지 않아도 됩니다." }, { from, to, siteUrl })
    : scenario.mail === "team"
    ? deps.buildTeamMail(input, { from, to, siteUrl })
    : scenario.mail === "artist"
    ? deps.buildArtistMail(input, { from, to, siteUrl })
    : deps.buildRequesterMail(input, { from, siteUrl, nowShowing: await deps.readNowShowing().catch(() => null) ?? sample });
  try {
    if (!await deps.send({ ...mail, to: [to], subject: `[테스트] ${mail.subject}` })) return fail(502, "The mail was not sent.");
  } catch (error) {
    return fail(502, error instanceof Error ? error.message : "The mail was not sent.");
  }
  return { status: 200, body: { ok: true, to } };
}
