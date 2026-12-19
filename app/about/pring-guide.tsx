import { ArrowDown } from "lucide-react";
import type { Locale } from "../i18n-shared";
import { audiences, words as w } from "./audiences";

const roles = [
  {
    id: "artist",
    title: w("작가의 어시스트", "The artist’s assistant"),
    line: w("포트폴리오 첫 장엔 어떤 작품을 놓을까요?", "Which piece should open your portfolio?"),
    action: w("보내는 곳에 맞춰 어떤 작품을 먼저 보여줄지 인사의 순서를 함께 잡아요.", "Think through which piece to show first, depending on who will read the portfolio."),
  },
  {
    id: "gallery",
    title: w("갤러리의 인턴", "The gallery’s intern"),
    line: w("전시 공고에 빠진 항목은 없을까요?", "Is anything missing from the open call?"),
    action: w("공고 초안에서 접수 마감과 제출 자료처럼 작가가 꼭 알아야 할 내용을 짚어봐요.", "Check a draft for details artists need, such as the deadline and what to send."),
  },
  {
    id: "collector",
    title: w("컬렉터의 개인 비서", "The collector’s personal assistant"),
    line: w("마음에 남은 한 점, 작가에게 뭘 물어볼까요?", "What would you like to ask about that piece?"),
    action: w("다시 보고 싶은 작품 옆에 크기나 연작에 관해 묻고 싶은 말을 정리해봐요.", "Put a question about the size or series into words while the work is in front of you."),
  },
  {
    id: "art-lover",
    title: w("아트러버의 도슨트", "The art lover’s docent"),
    line: w("이 작품은 어떤 재료로 만들었는지 같이 볼까요?", "Shall we look at what this work is made of?"),
    action: w("작품에 적힌 낯선 재료나 표현을 쉬운 말로 풀고, 어디부터 보면 좋을지 짚어봐요.", "Unpack an unfamiliar material or term and find a place to start looking."),
  },
];

export function PringGuide({ locale }: { locale: Locale }) {
  const t = (ko: string, en: string) => locale === "ko" ? ko : en;
  return <section className="ag-band ag-pring" id="pring" aria-labelledby="pring-title">
    <div className="ag-pring-intro">
      <div>
        <p className="ag-kicker">02 / MEET PRING</p>
        <h2 id="pring-title">{t("프링이를 소개해요.", "Meet Pring.")}</h2>
        <p className="ag-lead">{t("프링이는 언프레임의 마스코트예요. U.A.U에서는 작품을 만드는 사람, 전시를 여는 사람, 다시 보고 싶은 사람, 처음 보는 사람 곁에서 저마다 다른 역할을 맡아요.", "Pring is UNFRAME’s mascot. At U.A.U, Pring has a different part to play for the people who make art, put on exhibitions, return to a favourite work, or are simply looking for the first time.")}</p>
      </div>
      <figure className="ag-pring-figure">
        <div className="ag-pring-portrait">
          <img src="/assets/artist-templates/editorial.jpg" width={819} height={1920} loading="lazy" decoding="async"
            alt={t("파스텔빛 작업실에 앉아 있는 언프레임 마스코트 프링이", "Pring, the UNFRAME mascot, in a pastel-coloured studio")}/>
        </div>
        <figcaption>{t("U.A.U 포트폴리오 예시 속 프링이", "Pring in the U.A.U sample portfolio")}</figcaption>
      </figure>
    </div>
    <ul className="ag-pring-roles">
      {roles.map((role,i) => {
        const audience = audiences.find(item => item.id === role.id)!;
        return <li key={role.id}>
          <p className="ag-pring-folio">0{i+1} / {audience.label}</p>
          <h3>{role.title[locale]}</h3>
          <p className="ag-pring-line"><q>{role.line[locale]}</q></p>
          <p className="ag-pring-action">{role.action[locale]}</p>
          <a className="ag-link" href={`#${role.id}`}>{t(`${audience.name.ko} 안내`, `${audience.name.en} guide`)} <ArrowDown size={13} aria-hidden="true"/></a>
        </li>;
      })}
    </ul>
    <p className="ag-pring-disclosure">{t("위 대화는 프링이가 각 역할에서 어떻게 도울 수 있는지 보여주는 예시예요. 현재 제공되는 기능과 멤버십은 아래 이용 안내에서 확인할 수 있어요.", "These sample lines illustrate how Pring could help in each role. Check the guides below for the features and memberships described on this site.")}</p>
  </section>;
}
