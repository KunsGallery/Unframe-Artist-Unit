"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, ArrowUpRight, Flag, Pin } from "lucide-react";
import { collection, deleteDoc, doc, increment, onSnapshot, query, runTransaction, serverTimestamp, setDoc, updateDoc, where, writeBatch } from "firebase/firestore";
import { db } from "../../firebase-client";
import { useLanguage } from "../../i18n-provider";
import { tx } from "../../i18n-shared";
import { afterReport, communityBoards, communityLimits, isTeamAuthor, reportId, tallyVotes, teamAuthorLabel, teamAuthorName, voteId } from "../community-model";
import { AuthorName, CommunityGate, WriteNotice, formatCommunityDate, useCommunityAccess, type CommunityComment, type CommunityPost } from "../community-client";

export default function CommunityPostPage() {
  const { locale } = useLanguage();
  const access = useCommunityAccess();
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const postId = String(params?.id || "");
  const [post, setPost] = useState<CommunityPost | null>(null);
  const [missing, setMissing] = useState(false);
  const [comments, setComments] = useState<CommunityComment[]>([]);
  const [votes, setVotes] = useState<{ uid: string; option: number }[]>([]);
  const [commentBody, setCommentBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!db || !access.canRead || !postId) return;
    return onSnapshot(doc(db, "community_posts", postId), (snapshot) => {
      if (!snapshot.exists()) { setPost(null); setMissing(true); return; }
      setPost({ id: snapshot.id, ...snapshot.data() } as CommunityPost); setMissing(false);
    }, () => { setPost(null); setMissing(true); });
  }, [access.canRead, postId]);

  useEffect(() => {
    if (!db || !access.canRead || !postId) return;
    const source = access.isAdmin
      ? query(collection(db, "community_comments"), where("postId", "==", postId))
      : query(collection(db, "community_comments"), where("postId", "==", postId), where("hidden", "==", false));
    return onSnapshot(source, (snapshot) => {
      const next = snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as CommunityComment));
      next.sort((a, b) => (a.createdAt?.toMillis() ?? Number.MAX_SAFE_INTEGER) - (b.createdAt?.toMillis() ?? Number.MAX_SAFE_INTEGER));
      setComments(next);
    }, () => setComments([]));
  }, [access.canRead, access.isAdmin, postId]);

  const isPoll = post?.board === "poll" && Array.isArray(post.pollOptions);
  useEffect(() => {
    if (!db || !access.canRead || !postId || !isPoll) return;
    return onSnapshot(query(collection(db, "community_votes"), where("postId", "==", postId)), (snapshot) => {
      setVotes(snapshot.docs.map((item) => item.data() as { uid: string; option: number }));
    }, () => setVotes([]));
  }, [access.canRead, isPoll, postId]);

  const tally = useMemo(() => tallyVotes(post?.pollOptions?.length || 0, votes), [post?.pollOptions?.length, votes]);
  const myVote = votes.find((vote) => vote.uid === access.uid)?.option;
  const totalVotes = tally.reduce((sum, count) => sum + count, 0);

  if (!access.canRead) return <CommunityGate access={access} />;
  if (missing) return <main className="community-page"><Link className="community-back" href="/community"><ArrowLeft size={14} /> {tx(locale, "Community", "커뮤니티")}</Link><div className="empty-state"><h2>{tx(locale, "This post isn't open.", "열 수 없는 글이에요.")}</h2><p>{tx(locale, "It may have been removed or hidden after reports.", "지워졌거나 신고가 쌓여 가려졌을 수 있어요.")}</p></div></main>;
  if (!post || !db) return <main className="community-page"><div className="auth-guard">{tx(locale, "Opening…", "여는 중…")}</div></main>;
  const firestore = db;
  const boardInfo = communityBoards.find((item) => item.id === post.board);
  const isAuthor = post.authorUid === access.uid;
  const canComment = !post.hidden && (access.isAdmin || (access.canWrite && Boolean(access.authorName)));
  const commentAsUnframe = !(access.canWrite && access.authorName);

  async function run(action: () => Promise<unknown>, done = "") {
    setBusy(true); setMessage("");
    try { await action(); setMessage(done); }
    catch (actionError) { setMessage(actionError instanceof Error ? actionError.message : tx(locale, "That didn't go through. Try again.", "처리하지 못했어요. 다시 시도해 주세요.")); }
    finally { setBusy(false); }
  }

  function vote(option: number) {
    if (!access.uid || myVote === option) return;
    const reference = doc(firestore, "community_votes", voteId(postId, access.uid));
    void run(async () => {
      if (myVote !== undefined) await deleteDoc(reference);
      await setDoc(reference, { postId, uid: access.uid, option, createdAt: serverTimestamp() });
    });
  }

  function addComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = commentBody.trim();
    if (!access.uid || !body || !canComment) return;
    void run(async () => {
      const reference = doc(collection(firestore, "community_comments"));
      const batch = writeBatch(firestore);
      batch.set(reference, { postId, authorUid: access.uid, authorName: commentAsUnframe ? teamAuthorName : access.authorName, authorSlug: commentAsUnframe ? "" : access.authorSlug, body, reportCount: 0, hidden: false, createdAt: serverTimestamp() });
      batch.update(doc(firestore, "community_posts", postId), { commentCount: increment(1), lastCommentId: reference.id });
      await batch.commit();
      setCommentBody("");
    });
  }

  function report(targetType: "post" | "comment", targetId: string) {
    if (!access.uid || !access.canWrite) return;
    const reason = window.prompt(tx(locale, "What's wrong with it? (optional)", "어떤 점이 문제인가요? (적지 않아도 돼요)"));
    if (reason === null) return;
    const uid = access.uid;
    void run(() => runTransaction(firestore, async (transaction) => {
      const target = doc(firestore, targetType === "post" ? "community_posts" : "community_comments", targetId);
      const snapshot = await transaction.get(target);
      if (!snapshot.exists()) throw new Error(tx(locale, "It's already gone.", "이미 사라진 글이에요."));
      const next = afterReport(Number(snapshot.data().reportCount || 0), snapshot.data().hidden === true);
      transaction.set(doc(firestore, "community_reports", reportId(targetId, uid)), { targetType, targetId, reporterUid: uid, reason: reason.trim().slice(0, 500), createdAt: serverTimestamp() });
      transaction.update(target, next);
    }), tx(locale, "Reported. The U.A.U team will take a look.", "신고했어요. 운영진이 살펴볼게요."));
  }

  const moderate = (fields: Record<string, unknown>, targetId = postId, collectionName = "community_posts") => void run(() => updateDoc(doc(firestore, collectionName, targetId), fields));
  const removePost = () => {
    if (!window.confirm(tx(locale, "Delete this post?", "이 글을 지울까요?"))) return;
    void run(async () => { await deleteDoc(doc(firestore, "community_posts", postId)); router.push("/community"); });
  };

  return <main className="community-page">
    <Link className="community-back" href="/community"><ArrowLeft size={14} /> {tx(locale, "Community", "커뮤니티")}</Link>
    <article className={post.board === "notice" ? "community-post is-notice" : "community-post"}>
      <div className="community-row-meta">
        {post.pinned && <span className="community-pin"><Pin size={11} /> {tx(locale, "Pinned", "고정")}</span>}
        <span>{boardInfo ? tx(locale, boardInfo.en, boardInfo.ko) : post.board}</span>
        {post.hidden && <span className="community-flag">{tx(locale, "Hidden", "가려짐")}</span>}
      </div>
      <h1>{post.title}</h1>
      <div className="community-row-foot"><AuthorName name={post.authorName} slug={post.authorSlug} locale={locale} unframe={post.board === "notice"} /><span>{formatCommunityDate(post.createdAt, locale)}</span></div>
      <div className="community-body">{post.body}</div>
      {isPoll && <div className="community-poll" role="group" aria-label={tx(locale, "Poll", "투표")}>
        {post.pollOptions!.map((option, index) => {
          const share = totalVotes ? Math.round((tally[index] / totalVotes) * 100) : 0;
          return <button type="button" key={index} className={myVote === index ? "community-poll-option is-mine" : "community-poll-option"} disabled={busy || post.hidden} aria-pressed={myVote === index} onClick={() => vote(index)}>
            <span className="community-poll-bar" style={{ width: `${myVote === undefined ? 0 : share}%` }} aria-hidden="true" />
            <span className="community-poll-label">{option}</span>
            {myVote !== undefined && <span className="community-poll-count">{tally[index]}</span>}
          </button>;
        })}
        <p className="community-form-hint">{myVote === undefined ? tx(locale, "Vote to see the count. You can change your vote.", "투표하면 결과가 보여요. 나중에 바꿀 수 있어요.") : tx(locale, `${totalVotes} votes`, `${totalVotes}명 참여`)}</p>
      </div>}
      <div className="community-actions">
        {access.canWrite && !isAuthor && !post.hidden && <button type="button" className="text-link" disabled={busy} onClick={() => report("post", post.id)}><Flag size={12} /> {tx(locale, "Report", "신고")}</button>}
        {isAuthor && <button type="button" className="text-link" disabled={busy} onClick={removePost}>{tx(locale, "Delete", "삭제")}</button>}
        {access.isAdmin && <>
          <button type="button" className="text-link" disabled={busy} onClick={() => moderate({ pinned: !post.pinned })}>{post.pinned ? tx(locale, "Unpin", "고정 풀기") : tx(locale, "Pin", "고정")}</button>
          <button type="button" className="text-link" disabled={busy} onClick={() => moderate(post.hidden ? { hidden: false, reportCount: 0 } : { hidden: true })}>{post.hidden ? tx(locale, "Show again", "다시 보이기") : tx(locale, "Hide", "가리기")}</button>
          {!isAuthor && <button type="button" className="text-link" disabled={busy} onClick={removePost}>{tx(locale, "Delete", "삭제")}</button>}
          {post.reportCount > 0 && <span className="community-flag">{tx(locale, `${post.reportCount} reports`, `신고 ${post.reportCount}건`)}</span>}
        </>}
      </div>
      {message && <p role="status" className="community-notice">{message}</p>}
    </article>
    <section className="community-comments" aria-label={tx(locale, "Comments", "댓글")}>
      <h2>{tx(locale, "Comments", "댓글")} <span>{comments.length}</span></h2>
      <ol>
        {comments.map((comment) => <li key={comment.id} className={comment.hidden ? "community-comment is-hidden" : "community-comment"}>
          <div className="community-row-foot"><AuthorName name={comment.authorName} slug={comment.authorSlug} locale={locale} unframe={isTeamAuthor(comment.authorName, comment.authorSlug)} /><span>{formatCommunityDate(comment.createdAt, locale)}</span>{comment.hidden && <span className="community-flag">{tx(locale, "Hidden", "가려짐")}</span>}</div>
          <p>{comment.body}</p>
          <div className="community-actions">
            {access.canWrite && comment.authorUid !== access.uid && !comment.hidden && <button type="button" className="text-link" disabled={busy} onClick={() => report("comment", comment.id)}><Flag size={11} /> {tx(locale, "Report", "신고")}</button>}
            {access.isAdmin && <button type="button" className="text-link" disabled={busy} onClick={() => moderate(comment.hidden ? { hidden: false, reportCount: 0 } : { hidden: true }, comment.id, "community_comments")}>{comment.hidden ? tx(locale, "Show again", "다시 보이기") : tx(locale, "Hide", "가리기")}</button>}
          </div>
        </li>)}
      </ol>
      <WriteNotice access={access} />
      {canComment && <form className="community-form community-comment-form" onSubmit={addComment}>
        <label>{commentAsUnframe ? tx(locale, `Comment as ${teamAuthorLabel}`, `${teamAuthorLabel}로 댓글 달기`) : tx(locale, "Your comment", "댓글")}<textarea rows={4} value={commentBody} maxLength={communityLimits.comment} onChange={(event) => setCommentBody(event.target.value)} required /></label>
        <button className="button button-blue" type="submit" disabled={busy || !commentBody.trim()}>{tx(locale, "Comment", "댓글 달기")} <ArrowUpRight size={15} /></button>
      </form>}
    </section>
  </main>;
}
