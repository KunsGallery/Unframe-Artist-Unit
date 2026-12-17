"use client";

import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "../firebase-client";
import { useLanguage } from "../i18n-provider";
import { tx } from "../i18n-shared";
import { ActivityLine } from "../components/activity-marks";
import { activityMarkSlots, activityParts, communityParts, scoreMax, type ActivityMarks } from "./activity-model";

type MyScore = {
  total: number;
  activity: number;
  parts: Record<string, number>;
  community: Record<string, number> & { total: number };
  marks: ActivityMarks;
};

/** An artist's own score. Nobody else's score or rank is ever shown here. */
export function MyActivity({ uid }: { uid: string | null }) {
  const { locale } = useLanguage();
  const [score, setScore] = useState<MyScore | null | undefined>(undefined);

  useEffect(() => {
    if (!db || !uid) return;
    return onSnapshot(doc(db, "activity_scores", uid), (snapshot) => setScore(snapshot.exists() ? (snapshot.data() as MyScore) : null), () => setScore(null));
  }, [uid]);

  if (!uid || score === undefined) return null;
  return <details className="community-mine">
    <summary>
      <span className="meta-line">{tx(locale, "MY ACTIVITY", "나의 활동")}</span>
      <ActivityLine marks={score?.marks} locale={locale} size={12} labels />
      <span className="community-mine-total">{score ? <><b>{score.total}</b> / {scoreMax}</> : tx(locale, "Counted once a day", "하루 한 번 세요")}</span>
    </summary>
    <div className="community-mine-body">
      {!score && <p>{tx(locale, "Your first count hasn't run yet. Marks fill in after the next daily count.", "아직 첫 계산 전이에요. 다음 하루 계산 뒤에 칸이 채워져요.")}</p>}
      <ul className="community-mine-marks">{activityMarkSlots.map((slot) => <li key={slot.id} className={score?.marks?.[slot.id] ? "is-on" : ""}><b>{tx(locale, slot.en, slot.ko)}</b> {tx(locale, slot.ruleEn, slot.ruleKo)}</li>)}</ul>
      {score && <ul className="community-mine-parts">
        {activityParts.map((part) => <li key={part.id}><span>{tx(locale, part.en, part.ko)}</span><b>{score.parts?.[part.id] ?? 0}/{part.max}</b></li>)}
        {communityParts.map((part) => <li key={part.id}><span>{tx(locale, `Community ${part.en.toLowerCase()}`, `커뮤니티 ${part.ko}`)}</span><b>{score.community?.[part.id] ?? 0}/{part.max}</b></li>)}
      </ul>}
      <p className="community-mine-note">{tx(locale, "Only you can see this. Activity counts the last 90 days, community the last 30. Editor picks are chosen by UNFRAME each month; the score is a reference, not a ranking.", "이 점수는 나만 볼 수 있어요. 활동은 최근 90일, 커뮤니티는 최근 30일을 세요. 에디터 픽은 UNFRAME이 매달 고르고, 점수는 참고일 뿐 순위가 아니에요.")}</p>
    </div>
  </details>;
}
