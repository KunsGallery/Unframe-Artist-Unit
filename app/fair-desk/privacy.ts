import type { T } from "./labels";

/** What galleries are told about who can see their inquiries and sales. Keep it true to firestore.rules. */
export const privacyNote = (t: T) => t(
  "문의와 판매·예약 기록은 우리 갤러리 계정만 볼 수 있어요. 페어 운영위원회와 UNFRAME의 관리자 화면에는 나오지 않고, 접근 규칙으로도 갤러리 계정 말고는 읽을 수 없게 막혀 있어요. 다만 데이터가 저장되는 Firebase 데이터베이스는 서비스 운영자가 기술적으로 직접 열 수 있어요. 공개 페이지에는 '판매 완료' 표시만 나가고 금액은 나가지 않아요.",
  "Inquiries and sale records are visible only to your gallery account. They don't appear on the fair committee's or UNFRAME's admin screens, and the access rules block every other account from reading them. The service operator can still technically open the Firebase database where the data is stored. The public page shows only 'Sold', never the amount.",
);

export const inquiryNote = (t: T) => t(
  "문의 내용과 연락처는 이 갤러리에만 전달돼요. 페어 운영위원회와 UNFRAME의 화면에서는 볼 수 없어요.",
  "Your message and contact details go to this gallery only. The fair committee and UNFRAME can't see them on their screens.",
);
