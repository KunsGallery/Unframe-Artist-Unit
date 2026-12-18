"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { doc, onSnapshot } from "firebase/firestore";
import { ArrowUpRight } from "lucide-react";
import { db } from "../../firebase-client";
import { useLanguage } from "../../i18n-provider";
import { tx } from "../../i18n-shared";
import { readViewingRoom, roomImageApi, roomSafeId, type ViewingRoom } from "../viewing-room-model";

export function ViewingInvitation({ token }: { token: string }) {
  const { locale } = useLanguage();
  const [room, setRoom] = useState<ViewingRoom | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!db || !roomSafeId(token)) { setLoading(false); return; }
    return onSnapshot(doc(db, "private_viewing_rooms", token), { includeMetadataChanges: true }, snapshot => {
      // A cached entry might predate the owner turning off access. Don't render it.
      if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) { setRoom(null); setLoading(false); return; }
      const fresh = snapshot.exists() ? readViewingRoom(token, snapshot.data()) : null;
      setRoom(fresh?.active === true ? fresh : null); setLoading(false);
    }, () => { setRoom(null); setLoading(false); });
  }, [token]);
  if (loading) return <main className="private-viewing-page"><p role="status">{tx(locale, "Opening the room…", "뷰잉룸을 여는 중…")}</p></main>;
  if (!room) return <main className="private-viewing-page"><div className="private-viewing-closed"><span>U.A.U / INVITATION</span><h1>{tx(locale, "This room is closed or unavailable.", "뷰잉룸이 닫혔거나 지금 열 수 없어요.")}</h1><p>{tx(locale, "Check your connection or ask the artist whether the invitation is on.", "인터넷 연결을 확인하거나 아티스트에게 초대 링크가 켜져 있는지 확인해 주세요.")}</p><Link className="text-link" href="/artists">{tx(locale, "Explore U.A.U artists", "U.A.U 아티스트 둘러보기")} <ArrowUpRight size={14}/></Link></div></main>;
  return <main className="private-viewing-page"><header><Link href="/" aria-label="u.a.u home"><img src="/assets/uau-logo-lockup.png" alt="u.a.u"/></Link><span>{tx(locale, "PRIVATE VIEWING ROOM", "프라이빗 뷰잉룸")}</span></header>
    <section className="private-viewing-heading"><span>{room.artistName} · U.A.U</span><h1>{room.title}</h1>{room.intro && <p>{room.intro}</p>}<small>{tx(locale, "A preview shared by invitation", "초대를 통해 먼저 공유된 작품입니다")}</small></section>
    <section className="private-viewing-grid">{room.works.map((work, index) => <article key={work.id}>
      <div><img src={work.privateAssetKey ? roomImageApi(room.id, work.id) : work.imageUrl} alt={work.title} referrerPolicy="no-referrer" loading={index > 1 ? "lazy" : "eager"}/></div>
      <span>{[work.year, work.medium, work.dimensions].filter(Boolean).join(" · ")}</span><h2>{work.title}</h2></article>)}</section>
    <footer>u.a.u / UNFRAME ARTIST UNIT <span>{tx(locale, "Shared privately by the artist", "아티스트가 초대로 공유한 페이지")}</span></footer></main>;
}
