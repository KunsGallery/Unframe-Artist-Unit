"use client";

import { Suspense, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowUpRight, Plus, X } from "lucide-react";
import { collection, doc, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "../../firebase-client";
import { useLanguage } from "../../i18n-provider";
import { tx } from "../../i18n-shared";
import { canPostOnBoard, communityBoards, communityLimits, isCommunityBoard, normalizePostDraft, teamAuthorLabel, teamAuthorName, type CommunityBoard } from "../community-model";
import { CommunityGate, WriteNotice, useCommunityAccess } from "../community-client";

function NewPostForm() {
  const { locale } = useLanguage();
  const access = useCommunityAccess();
  const router = useRouter();
  const params = useSearchParams();
  const requested = params?.get("board") ?? null;
  const [board, setBoard] = useState<CommunityBoard>(isCommunityBoard(requested) ? requested : "note");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [options, setOptions] = useState(["", ""]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  if (!access.canRead) return <CommunityGate access={access} />;
  const boards = communityBoards.filter((item) => canPostOnBoard(item.id, access.profile, access.isAdmin));
  // The notice board is listed only for admins. If the chosen board is not on the list, use the first allowed one,
  // so the hint and the saved post always match what the select shows.
  const activeBoard: CommunityBoard = boards.some((item) => item.id === board) ? board : (boards[0]?.id ?? board);
  const asUnframe = activeBoard === "notice";
  const canSubmit = canPostOnBoard(activeBoard, access.profile, access.isAdmin) && (asUnframe || Boolean(access.authorName));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!db || !access.uid || !canSubmit) return;
    let draft;
    try { draft = normalizePostDraft({ board: activeBoard, title, body, pollOptions: options }); }
    catch (draftError) {
      const field = draftError instanceof Error ? draftError.message : "";
      setError(field === "pollOptions" ? tx(locale, "A poll needs 2 to 4 different options.", "투표는 서로 다른 보기 2~4개가 필요해요.") : tx(locale, "Add a title and some text.", "제목과 본문을 넣어 주세요."));
      return;
    }
    setSaving(true); setError("");
    try {
      const reference = doc(collection(db, "community_posts"));
      await setDoc(reference, {
        authorUid: access.uid,
        authorName: asUnframe ? teamAuthorName : access.authorName,
        authorSlug: asUnframe ? "" : access.authorSlug,
        ...draft,
        commentCount: 0,
        reportCount: 0,
        pinned: false,
        hidden: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      router.push(`/community/${reference.id}`);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : tx(locale, "The post could not be saved.", "글을 저장하지 못했어요."));
      setSaving(false);
    }
  }

  return <main className="community-page">
    <Link className="community-back" href="/community"><ArrowLeft size={14} /> {tx(locale, "Community", "커뮤니티")}</Link>
    <header className="community-head"><div><span className="meta-line">U.A.U COMMUNITY</span><h1>{tx(locale, "Write", "글쓰기")}</h1></div></header>
    <WriteNotice access={access} />
    {boards.length > 0 && <form className="community-form" onSubmit={submit}>
      <label>{tx(locale, "Board", "게시판")}<select value={activeBoard} onChange={(event) => setBoard(event.target.value as CommunityBoard)}>{boards.map((item) => <option key={item.id} value={item.id}>{tx(locale, item.en, item.ko)}</option>)}</select></label>
      <p className="community-form-hint">{asUnframe ? tx(locale, `Posted as ${teamAuthorLabel}.`, `${teamAuthorLabel} 이름으로 올라가요.`) : tx(locale, `Posted as ${access.authorName}.`, `${access.authorName} 이름으로 올라가요.`)}</p>
      <label>{tx(locale, "Title", "제목")}<input value={title} maxLength={communityLimits.title} onChange={(event) => setTitle(event.target.value)} required /></label>
      <label>{tx(locale, "Text", "본문")}<textarea value={body} rows={12} maxLength={communityLimits.body} onChange={(event) => setBody(event.target.value)} required /></label>
      {activeBoard === "poll" && <fieldset className="community-poll-fields"><legend>{tx(locale, "Options", "보기")}</legend>
        {options.map((option, index) => <div key={index} className="community-poll-field"><input value={option} maxLength={communityLimits.pollOption} placeholder={tx(locale, `Option ${index + 1}`, `보기 ${index + 1}`)} onChange={(event) => setOptions(options.map((value, at) => (at === index ? event.target.value : value)))} />{options.length > communityLimits.pollMin && <button type="button" className="icon-button" aria-label={tx(locale, "Remove option", "보기 빼기")} onClick={() => setOptions(options.filter((_, at) => at !== index))}><X size={14} /></button>}</div>)}
        {options.length < communityLimits.pollMax && <button type="button" className="text-link" onClick={() => setOptions([...options, ""])}><Plus size={13} /> {tx(locale, "Add an option", "보기 더하기")}</button>}
      </fieldset>}
      {error && <p role="alert" className="admin-editor-error">{error}</p>}
      <button className="button button-blue" type="submit" disabled={saving || !canSubmit}>{saving ? tx(locale, "Posting…", "올리는 중…") : tx(locale, "Post", "올리기")} <ArrowUpRight size={15} /></button>
    </form>}
  </main>;
}

export default function NewCommunityPostPage() {
  return <Suspense fallback={null}><NewPostForm /></Suspense>;
}
