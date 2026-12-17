"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Megaphone, MessageSquare, Pin, Plus } from "lucide-react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { db } from "../firebase-client";
import { useLanguage } from "../i18n-provider";
import { tx } from "../i18n-shared";
import { communityBoards, type CommunityBoard } from "./community-model";
import { MyActivity } from "./my-activity";
import { AuthorName, CommunityGate, WriteNotice, formatCommunityDate, sortPosts, useCommunityAccess, type CommunityPost } from "./community-client";

export default function CommunityPage() {
  const { locale } = useLanguage();
  const access = useCommunityAccess();
  const [board, setBoard] = useState<CommunityBoard | "all">("all");
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!db || !access.canRead) return;
    // Admins see hidden posts too; artists ask only for visible ones, as the rules require.
    const source = access.isAdmin ? collection(db, "community_posts") : query(collection(db, "community_posts"), where("hidden", "==", false));
    return onSnapshot(source, (snapshot) => {
      setPosts(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as CommunityPost)));
      setError(""); setReady(true);
    }, (snapshotError) => { setError(snapshotError.message); setReady(true); });
  }, [access.canRead, access.isAdmin]);

  // Pinned notices sit above the boards in red, on every tab; the "All" list leaves them out so they don't show twice.
  const pinnedNotices = useMemo(() => sortPosts(posts.filter((post) => post.board === "notice" && post.pinned && !post.hidden)), [posts]);
  const visible = useMemo(() => sortPosts(board === "all" ? posts.filter((post) => !pinnedNotices.includes(post)) : posts.filter((post) => post.board === board)), [board, pinnedNotices, posts]);
  const activeBoard = communityBoards.find((item) => item.id === board);

  if (!access.canRead) return <CommunityGate access={access} />;
  const canStart = access.isAdmin || (access.canWrite && Boolean(access.authorName));
  return <main className="community-page">
    <header className="community-head">
      <div><span className="meta-line">U.A.U COMMUNITY</span><h1>{tx(locale, "Atelier Board", "아틀리에 보드")}</h1></div>
      <p>{tx(locale, "A shared studio with the door closed and the lights on. Studio notes, questions, critique and open calls pile up in the order they arrive. A membership doesn't change anyone's place at the workbench.", "문은 닫혀 있지만 불은 켜져 있는 공동 작업실입니다. 작업 노트, 질문, 크리틱, 공모 소식이 올라온 순서대로 쌓입니다. 멤버십이 있어도 작업대 자리는 바뀌지 않습니다.")}</p>
      {canStart && <Link className="button button-blue" href={board === "all" ? "/community/new" : `/community/new?board=${board}`}><Plus size={15} /> {tx(locale, "Write", "글쓰기")}</Link>}
    </header>
    {pinnedNotices.length > 0 && <section className="community-pinned" aria-label={tx(locale, "Notices", "공지")}>
      {pinnedNotices.map((post) => <Link key={post.id} className="community-pinned-item" href={`/community/${post.id}`}><span className="community-pinned-label"><Megaphone size={13} /> {tx(locale, "Notice", "공지")}</span><strong>{post.title}</strong><ArrowUpRight size={15} aria-hidden="true" /></Link>)}
    </section>}
    <WriteNotice access={access} />
    {access.profile?.accountType === "artist" && <MyActivity uid={access.uid} />}
    <nav className="community-boards" aria-label={tx(locale, "Boards", "게시판")}>
      <button type="button" className={board === "all" ? "is-active" : ""} aria-pressed={board === "all"} onClick={() => setBoard("all")}>{tx(locale, "All", "전체")}</button>
      {communityBoards.map((item) => <button type="button" key={item.id} className={board === item.id ? "is-active" : ""} aria-pressed={board === item.id} onClick={() => setBoard(item.id)}>{tx(locale, item.en, item.ko)}</button>)}
    </nav>
    {activeBoard && <p className="community-board-note">{tx(locale, activeBoard.noteEn, activeBoard.noteKo)}</p>}
    {error && <p role="alert" className="admin-editor-error">{error}</p>}
    <ol className="community-list">
      {visible.map((post) => {
        const boardInfo = communityBoards.find((item) => item.id === post.board);
        return <li key={post.id} className={["community-row", post.pinned ? "is-pinned" : "", post.hidden ? "is-hidden" : "", post.board === "notice" ? "is-notice" : ""].filter(Boolean).join(" ")}>
          <div className="community-row-meta">
            {post.pinned && <span className="community-pin"><Pin size={11} /> {tx(locale, "Pinned", "고정")}</span>}
            <span>{boardInfo ? tx(locale, boardInfo.en, boardInfo.ko) : post.board}</span>
            {post.hidden && <span className="community-flag">{tx(locale, "Hidden", "가려짐")}</span>}
          </div>
          <Link className="community-row-title" href={`/community/${post.id}`}><h2>{post.title}</h2></Link>
          <div className="community-row-foot">
            <AuthorName name={post.authorName} slug={post.authorSlug} locale={locale} unframe={post.board === "notice"} />
            <span>{formatCommunityDate(post.createdAt, locale)}</span>
            <span className="community-count"><MessageSquare size={12} /> {post.commentCount || 0}</span>
          </div>
          <Link className="thread-open" href={`/community/${post.id}`} aria-label={tx(locale, `Open ${post.title}`, `${post.title} 열기`)}><ArrowUpRight size={16} /></Link>
        </li>;
      })}
    </ol>
    {ready && visible.length === 0 && <div className="empty-state"><h2>{tx(locale, "Nothing here yet.", "아직 글이 없어요.")}</h2><p>{canStart ? tx(locale, "The first note sets the tone. Start with what you're working on.", "첫 글이 분위기를 만들어요. 지금 하고 있는 작업부터 나눠 보세요.") : tx(locale, "Posts from the crew will appear here.", "크루 작가들의 글이 여기에 쌓여요.")}</p></div>}
  </main>;
}
