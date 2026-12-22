// Every situation in which the site sends mail, shared by the admin page and the
// mail test API. Add a row here when a new kind of mail is added.
export const mailTestScenarios = [
  { id: "work-team", subject: "work", mail: "team", en: "Artwork inquiry · team notice", ko: "작품 문의 · 운영팀 알림", noteEn: "Sent to the team when someone asks about a work.", noteKo: "작품 페이지에서 문의가 오면 운영팀이 받는 메일" },
  { id: "work-artist", subject: "work", mail: "artist", en: "Artwork inquiry · artist notice", ko: "작품 문의 · 작가 알림", noteEn: "Sent to the artist, once their email address is confirmed.", noteKo: "이메일을 확인한 작가가 새 문의를 받을 때 받는 메일" },
  { id: "work-receipt", subject: "work", mail: "receipt", en: "Artwork inquiry · receipt", ko: "작품 문의 · 문의자 확인", noteEn: "Sent to the person who asked about a work.", noteKo: "작품을 문의한 사람이 받는 접수 확인 메일" },
  { id: "contact-team", subject: "contact", mail: "team", en: "Artist contact · team notice", ko: "작가 연락 · 운영팀 알림", noteEn: "Sent to the team when someone contacts an artist.", noteKo: "작가 페이지에서 연락이 오면 운영팀이 받는 메일" },
  { id: "contact-receipt", subject: "contact", mail: "receipt", en: "Artist contact · receipt", ko: "작가 연락 · 문의자 확인", noteEn: "Sent to the person who contacted an artist.", noteKo: "작가에게 연락한 사람이 받는 접수 확인 메일" },
  { id: "role-team", subject: "role", mail: "team", en: "Role change question · team notice", ko: "역할 변경 문의 · 운영팀 알림", noteEn: "Sent to the team when a member asks to change their role.", noteKo: "회원이 마이페이지에서 역할 변경을 문의하면 운영팀이 받는 메일" },
] as const;

export type MailTestScenario = typeof mailTestScenarios[number];
