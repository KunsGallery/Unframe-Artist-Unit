import type { ApplicationStatus, ExhibitStatus, PaymentStatus, PriceDisplay } from "./model";

export type T = (ko: string, en: string) => string;

export const statusLabel = (status: ApplicationStatus, t: T) => ({
  received: t("접수", "Received"), reviewing: t("검토 중", "In review"), confirmed: t("참가 확정", "Confirmed"),
  waitlisted: t("대기", "Waitlisted"), declined: t("불참", "Not selected"), withdrawn: t("철회", "Withdrawn"),
}[status]);

export const paymentLabel = (status: PaymentStatus, t: T) => ({
  unpaid: t("입금 전", "Not paid"), paid: t("입금 확인", "Paid"), refunded: t("환불", "Refunded"),
}[status]);

export const exhibitLabel = (status: ExhibitStatus, t: T) => ({
  none: t("아직 안 받음", "Not started"), draft: t("작성 중", "In progress"), submitted: t("제출됨", "Submitted"), revision: t("수정 요청", "Changes requested"),
}[status]);

export const priceDisplayLabel = (value: PriceDisplay, t: T) => ({
  price: t("가격 표시", "Show price"), inquiry: t("가격 문의", "Price on request"), sold: t("판매 완료", "Sold"), hidden: t("표시 안 함", "Don't show"),
}[value]);

const problemText: Record<string, [string, string]> = {
  id: ["페어 주소는 영문 소문자·숫자·하이픈 3~40자로 정해 주세요.", "Use 3 to 40 lower-case letters, digits or hyphens for the fair address."],
  title: ["페어 이름을 적어 주세요.", "Add the fair's name."],
  dates: ["날짜를 확인해 주세요. 끝나는 날은 시작일과 같거나 뒤여야 해요.", "Check the dates. The end date can't be before the start."],
  closes: ["신청을 받으려면 신청 마감일이 필요해요.", "Set the last day to apply before opening applications."],
  email: ["문의 이메일 형식을 확인해 주세요.", "Check the contact email."],
  booths: ["부스 타입은 1~8개, 이름이 있어야 해요.", "Add 1 to 8 booth types, each with a name."],
  rules: ["참가 규정 주소는 https://로 시작해야 해요.", "The rules link must start with https://."],
  notice: ["공고 본문이 너무 길어요.", "The notice is too long."],
  name: ["갤러리 이름을 국문·영문 모두 적어 주세요.", "Add the gallery name in Korean and English."],
  contact: ["담당자 이름과 이메일을 적어 주세요.", "Add a contact name and email."],
  booth: ["부스 타입을 골라 주세요.", "Choose a booth type."],
  length: ["참가 이력이나 메시지가 너무 길어요.", "History or message is too long."],
  website: ["웹사이트는 http로 시작하는 주소로 적어 주세요.", "Start the website with http."],
  artists: ["출품 작가를 한 명 이상 넣어 주세요.", "Add at least one artist."],
  "artist-names": ["작가 이름을 국문·영문 모두 적어 주세요.", "Add each artist's name in Korean and English."],
  works: ["작품을 한 점 이상 넣어 주세요.", "Add at least one work."],
  "work-artist": ["작품마다 작가를 골라 주세요.", "Choose the artist for each work."],
  titles: ["작품 제목을 국문·영문 모두 적어 주세요.", "Add each title in Korean and English."],
  images: ["작품마다 이미지를 올려 주세요.", "Upload an image for each work."],
  prices: ["가격 표시를 고른 작품은 숫자로 가격을 적어 주세요.", "Enter a number for works that show a price."],
  count: ["작가는 30명, 작품은 60점까지 넣을 수 있어요.", "Up to 30 artists and 60 works per booth."],
  deadlines: ["마감 항목마다 이름이 있어야 하고, 10개까지 넣을 수 있어요.", "Each deadline needs a name; up to 10."],
  schedule: ["일정마다 내용이 있어야 하고, 12개까지 넣을 수 있어요.", "Each schedule item needs a label; up to 12."],
  spots: ["부스 번호는 비어 있으면 안 되고 서로 달라야 해요. 200개까지 넣을 수 있어요.", "Booth numbers must be filled in and unique; up to 200."],
  plan: ["도면 이미지 주소를 확인해 주세요.", "Check the plan image."],
  "inquiry-name": ["이름을 적어 주세요.", "Add your name."],
  "inquiry-contact": ["답을 받을 이메일이나 전화번호를 적어 주세요.", "Add an email address or phone number."],
  "inquiry-message": ["문의 내용을 적어 주세요.", "Write your question."],
  "inquiry-link": ["문의 내용에는 링크를 넣을 수 없어요.", "Links can't be included in the message."],
};
export const problemMessages = (problems: string[], t: T) => problems.map(key => t(...(problemText[key] ?? ["입력한 내용을 확인해 주세요.", "Check the form."])));

export function saveError(error: unknown, t: T) {
  const code = (error as { code?: string })?.code;
  if (code === "permission-denied") return t("지금 상태에서는 저장할 수 없어요. 화면을 새로 열어 상태를 확인해 주세요.", "This can't be saved right now. Reload the page to check its status.");
  if (code === "unavailable") return t("연결이 끊겼어요. 잠시 뒤 다시 저장해 주세요.", "Connection lost. Try saving again in a moment.");
  return t("저장하지 못했어요. 다시 시도해 주세요.", "Couldn't save. Please try again.");
}

export function downloadText(filename: string, text: string, type = "text/csv;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = url; link.download = filename; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
