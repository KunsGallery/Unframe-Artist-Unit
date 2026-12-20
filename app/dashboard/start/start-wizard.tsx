"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { collection, onSnapshot } from "firebase/firestore";
import { ArrowLeft, ArrowRight, Check, Lock, Plus, ShieldCheck, Trash2, X } from "lucide-react";
import { MetaLine } from "../../components";
import { R2ImageUploader } from "../../components/r2-image-uploader";
import { useWorkSale, WorkSaleFields, type WorkSaleContext } from "../../components/work-sale-fields";
import { useAuth } from "../../auth-provider";
import { db } from "../../firebase-client";
import { useLanguage } from "../../i18n-provider";
import { tx } from "../../i18n-shared";
import { createArtistApplication, saveArtistIntake, useUserProfile, type ArtistSiteExhibition, type ArtistSiteWork, type UauUserProfile } from "../../profile";
import { DashboardSidebar } from "../dashboard-sidebar";
import { exactArtFair, fairPlace, mergeArtFairs, nearArtFairs, searchArtFairs, type ArtFair } from "../../artist/art-fairs";
import { bioMinimum, cvTarget, exhibitionDays, formatWorkSize, frameLabels, intakeSteps, isInstagramHandle, isWebUrl, normalizeInstagram, previousSizes, previousValues, publicArtistNames, reachableStep, statementMinimum, workProblems, workTarget, type ArtistIntake, type IntakeStepId, type WorkFrame } from "../../artist/artist-intake";
import { formatCvLine, toStoredEntry, validateCvEntry, type CvCategory } from "../../artist/cv-document";
import "./start-wizard.css";

type Locale = "en" | "ko";

const stepCopy: Record<IntakeStepId, { ko: string; en: string; need: (have: number) => [string, string] }> = {
  basic: { ko: "기본 정보", en: "Basics", need: () => ["이름, 사진, 한 줄 소개, 인스타그램을 채워 주세요", "Add your name, a photo, a one-line intro and Instagram"] },
  works: { ko: "작품", en: "Works", need: (have) => [`작품 ${workTarget}점 중 ${have}점 올렸어요`, `${have} of ${workTarget} works added`] },
  exhibition: { ko: "전시", en: "Exhibition", need: () => ["전시 1건을 넣어 주세요", "Add one exhibition"] },
  cv: { ko: "CV", en: "CV", need: (have) => [`CV ${cvTarget}줄 중 ${have}줄 있어요`, `${have} of ${cvTarget} CV lines`] },
  statement: { ko: "작가노트", en: "Statement", need: (have) => [`${statementMinimum}자 중 ${have}자 썼어요`, `${have} of ${statementMinimum} characters`] },
  portfolio: { ko: "포트폴리오", en: "Portfolio", need: () => ["포트폴리오 링크를 넣어 주세요", "Add a portfolio link"] },
};

const newId = () => Math.random().toString(36).slice(2, 10);
const emptyWork = (): ArtistSiteWork => ({ id: newId(), title: "", year: "", medium: "", series: "", sizeHeight: "", sizeWidth: "", sizeDepth: "", sizeUnit: "cm", saleStatus: "available" });
type ExhibitionDraft = { category: "solo" | "group" | "art-fair"; invited: boolean; invitedBy: string; fairName: string; fairId: string; gallery: string; title: string; venue: string; city: string; country: string; start: string; end: string; link: string };
const emptyExhibition = (): ExhibitionDraft => ({ category: "solo", invited: false, invitedBy: "", fairName: "", fairId: "", gallery: "", title: "", venue: "", city: "", country: "", start: "", end: "", link: "" });

export function StartWizard() {
  const { locale } = useLanguage();
  const { user, loading: authLoading } = useAuth();
  const { profile, loading } = useUserProfile(user?.uid);
  if (authLoading || (user && loading)) return <main className="dashboard-page"><p className="page-wrap">{tx(locale, "Opening your profile…", "프로필을 여는 중…")}</p></main>;
  if (!user) return <main className="dashboard-page page-wrap"><Link href="/login">{tx(locale, "Sign in to fill in your profile", "프로필을 채우려면 로그인해 주세요")}</Link></main>;
  if (profile?.accountType !== "artist") return <main className="dashboard-page"><div className="dashboard-wrap"><DashboardSidebar active="start" /><section className="dashboard-main"><h1>{tx(locale, "Artist profile", "작가 프로필")}</h1><p>{tx(locale, "This page is for artist accounts.", "작가 계정에서 쓸 수 있어요.")}</p></section></div></main>;
  return <Wizard key={user.uid} uid={user.uid} initial={profile} locale={locale} />;
}

function Wizard({ uid, initial, locale }: { uid: string; initial: UauUserProfile; locale: Locale }) {
  const t = (ko: string, en: string) => tx(locale, en, ko);
  const [intake, setIntake] = useState<ArtistIntake>({ instagramPublic: true, websitePublic: true, ...initial.artistIntake, website: initial.artistIntake?.website ?? initial.websiteUrl ?? "" });
  const [photo, setPhoto] = useState(initial.profileImageUrl || "");
  const [bio, setBio] = useState(initial.bio || "");
  const [city, setCity] = useState(initial.basedInCity || "");
  const [works, setWorks] = useState<ArtistSiteWork[]>(initial.siteWorks || []);
  const [records, setRecords] = useState<ArtistSiteExhibition[]>(initial.siteExhibitions || []);
  const [statement, setStatement] = useState(initial.artistStatement || "");
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [fairs, setFairs] = useState<ArtFair[]>(() => mergeArtFairs([]));
  const [requested, setRequested] = useState(Boolean(initial.artistIntake?.reviewRequestedAt));
  const [askingReview, setAskingReview] = useState(false);

  useEffect(() => {
    if (!db) return;
    return onSnapshot(collection(db, "art_fairs"), (snapshot) => setFairs(mergeArtFairs(snapshot.docs.map((item) => ({ id: item.id, ...item.data() }) as ArtFair))), () => undefined);
  }, []);

  const sale = useWorkSale(uid, initial.publicSlug);

  const draft = { profileImageUrl: photo, bio, siteWorks: works, siteExhibitions: records, artistStatement: statement, artistIntake: intake };
  const steps = intakeSteps(draft);
  const reach = reachableStep(steps);
  const allDone = steps.every((item) => item.done);
  const current = steps[step];
  const setField = <K extends keyof ArtistIntake>(key: K, value: ArtistIntake[K]) => setIntake((previous) => ({ ...previous, [key]: value }));

  // Each page saves on 다음; the public page (if any) gets only the public copy.
  async function save(id: IntakeStepId, extra: Partial<ArtistIntake> = {}) {
    const nextIntake = { ...intake, ...extra, instagram: normalizeInstagram(intake.instagram) };
    // Review fields are written only by the review request, so a page saved
    // later can't undo an admin's check with a stale copy.
    const { verification: _verification, reviewRequestedAt: _requestedAt, ...editable } = nextIntake;
    const intakeToSave: ArtistIntake = "reviewRequestedAt" in extra ? nextIntake : editable;
    const names = publicArtistNames(nextIntake);
    const website = (nextIntake.website || "").trim();
    const birthYear = (nextIntake.birthYear || "").trim();
    // Only fill CV name lines that have a value, so an empty field never wipes them.
    const cvSettings = Object.fromEntries(Object.entries({ nameKo: names.ko, nameEn: names.en, birthYear }).filter(([, value]) => value));
    const byStep: Record<IntakeStepId, [Partial<UauUserProfile>, Record<string, unknown>]> = {
      basic: [
        { artistIntake: intakeToSave, artistName: names.ko, displayName: names.ko, bio: bio.trim(), basedInCity: city.trim(), profileImageUrl: photo, websiteUrl: nextIntake.websitePublic ? website : "", cvSettings },
        { artistName: names.ko, displayName: names.ko, bio: bio.trim(), basedInCity: city.trim(), profileImageUrl: photo, websiteUrl: nextIntake.websitePublic ? website : "", instagram: nextIntake.instagramPublic ? nextIntake.instagram : "" },
      ],
      works: [{ siteWorks: works }, { siteWorks: works }],
      exhibition: [{ siteExhibitions: records }, { siteExhibitions: records }],
      cv: [{ siteExhibitions: records }, { siteExhibitions: records }],
      statement: [{ artistStatement: statement.trim() }, { artistStatement: statement.trim() }],
      portfolio: [{ artistIntake: intakeToSave }, {}],
    };
    const [privateValues, publicValues] = byStep[id];
    await saveArtistIntake(uid, initial.publicSlug, privateValues, publicValues);
    setIntake(nextIntake);
  }

  async function next() {
    if (!current.done || saving) return;
    setSaving(true); setError("");
    try {
      await save(current.id);
      if (step < steps.length - 1) { setStep(step + 1); window.scrollTo({ top: 0, behavior: "smooth" }); }
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : t("저장하지 못했어요. 잠시 뒤 다시 눌러 주세요.", "Could not save. Try again in a moment."));
    } finally { setSaving(false); }
  }

  async function requestReview(verification: "pending" | "overseas") {
    setSaving(true); setError("");
    try {
      const reviewRequestedAt = new Date().toISOString();
      await save("portfolio", { verification, reviewRequestedAt });
      await createArtistApplication(uid, { name: intake.legalNameKo || intake.legalNameEn || "", artistName: publicArtistNames(intake).ko, country: initial.country || "", basedInCity: city.trim(), practice: initial.practice || "", bio: bio.trim() });
      setRequested(true); setAskingReview(false);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : t("심사 요청을 보내지 못했어요.", "Could not send the review request."));
    } finally { setSaving(false); }
  }

  const doneCount = steps.filter((item) => item.done).length;

  return <main className="dashboard-page start-page"><div className="dashboard-wrap"><DashboardSidebar active="start" /><section className="dashboard-main start-wizard">
    <MetaLine>{t("작가 프로필", "ARTIST PROFILE")}</MetaLine>
    <h1>{requested ? t("심사 요청이 갔어요", "Review requested") : allDone ? t("다 채웠어요, 이제 심사 요청만 남았어요", "All filled in. Only the review request is left") : t("여섯 단계로 작가 프로필을 채워요", "Six steps to your artist profile")}</h1>
    <p className="start-lede">{t("심사를 통과하기 전에는 작가 페이지가 공개되지 않아요. 단계마다 저장되니 나눠서 채워도 돼요.", "Your page stays hidden until the review passes. Each step saves, so you can come back any time.")}</p>
    <div className="start-progress" aria-label={t("진행률", "Progress")}><span style={{ width: `${Math.round(doneCount / steps.length * 100)}%` }} /><b>{doneCount} / {steps.length}</b></div>

    <ol className="start-steps">
      {steps.map((item, index) => {
        const locked = index > reach;
        return <li key={item.id}><button type="button" className={`${index === step ? "cur" : ""}${item.done ? " done" : ""}`} disabled={locked} onClick={() => setStep(index)} aria-current={index === step ? "step" : undefined}>
          <span className="start-step-no">{item.done ? <Check size={13} /> : locked ? <Lock size={12} /> : index + 1}</span>{t(stepCopy[item.id].ko, stepCopy[item.id].en)}
        </button></li>;
      })}
    </ol>

    <section className="start-card">
      <div className="start-card-head"><span>{step + 1} / {steps.length} {t("단계", "step")}</span><h2>{t(stepCopy[current.id].ko, stepCopy[current.id].en)}</h2></div>
      {current.id === "basic" && <BasicStep t={t} intake={intake} setField={setField} photo={photo} setPhoto={setPhoto} bio={bio} setBio={setBio} city={city} setCity={setCity} uid={uid} />}
      {current.id === "works" && <WorksStep t={t} works={works} setWorks={setWorks} uid={uid} sale={sale} locale={locale} />}
      {current.id === "exhibition" && <ExhibitionStep t={t} records={records} setRecords={setRecords} fairs={fairs} />}
      {current.id === "cv" && <CvStep t={t} records={records} setRecords={setRecords} locale={locale} />}
      {current.id === "statement" && <div className="start-field"><label htmlFor="start-statement">{t("작가노트", "Artist statement")} <em>{t(`${statementMinimum}자 이상`, `${statementMinimum}+ characters`)}</em></label><textarea id="start-statement" rows={10} value={statement} onChange={(event) => setStatement(event.target.value)} placeholder={t("무엇을, 왜, 어떻게 만드는지 내 말로 적어 보세요. 다듬기는 나중에 해도 돼요.", "What you make, why and how, in your own words. You can polish it later.")} /><small>{statement.trim().length} / {statementMinimum}</small></div>}
      {current.id === "portfolio" && <PortfolioStep t={t} intake={intake} setField={setField} />}

      {error && <p className="start-error" role="alert">{error}</p>}
      <div className="start-foot">
        <button type="button" className="button" disabled={step === 0 || saving} onClick={() => setStep(step - 1)}><ArrowLeft size={14} /> {t("이전", "Back")}</button>
        {!current.done && <span className="start-why">{t(...stepCopy[current.id].need(current.have))}</span>}
        {step < steps.length - 1
          ? <button type="button" className="button button-blue" disabled={!current.done || saving} onClick={() => void next()}>{saving ? t("저장 중…", "Saving…") : t("저장하고 다음", "Save and continue")} <ArrowRight size={14} /></button>
          : <button type="button" className="button button-blue" disabled={!current.done || saving} onClick={() => void next()}>{saving ? t("저장 중…", "Saving…") : t("저장", "Save")}</button>}
      </div>
    </section>

    <section className="start-review">
      {requested ? <p><ShieldCheck size={16} /> {intake.verification === "overseas" ? t("심사 요청이 갔어요. 해외 작가라 관리자가 이메일과 인스타그램으로 확인할게요.", "Review requested. As an overseas artist, an admin will check your email and Instagram.") : t("심사 요청이 갔어요. 휴대폰 본인인증이 열리면 알려 드릴게요.", "Review requested. We'll let you know when the phone check opens.")}</p>
        : allDone ? <><p>{t("여섯 단계를 다 채웠어요. 본인인증하고 심사를 요청할 수 있어요.", "All six steps are done. Verify yourself and ask for a review.")}</p><div className="start-review-actions"><button type="button" className="button button-blue" disabled={saving} onClick={() => setAskingReview(true)}><ShieldCheck size={14} /> {t("본인인증하고 심사 요청하기", "Verify and request a review")}</button><button type="button" className="button" disabled={saving} onClick={() => void requestReview("overseas")}>{t("해외 작가라 국내 휴대폰이 없어요", "I'm overseas without a Korean phone")}</button></div></>
          : <p>{t("여섯 단계를 채우면 본인인증하고 심사 요청할 수 있어요. 인증은 한 번, 1분이면 돼요.", "Once all six steps are filled you can verify and ask for a review. It takes about a minute, once.")}</p>}
    </section>

    {askingReview && <div className="start-modal" role="dialog" aria-modal="true" aria-labelledby="start-auth-title"><div>
      <button type="button" className="start-modal-close" onClick={() => setAskingReview(false)} aria-label={t("닫기", "Close")}><X size={16} /></button>
      <h3 id="start-auth-title">{t("휴대폰 본인인증", "Phone verification")}</h3>
      <p>{t("휴대폰 본인인증은 연결을 준비하고 있어요. 지금은 심사 요청을 먼저 보내 두고, 인증이 열리면 한 번만 해 주시면 돼요.", "The phone check is being set up. Send the review request now and verify once it opens.")}</p>
      <div className="start-review-actions"><button type="button" className="button button-blue" disabled={saving} onClick={() => void requestReview("pending")}>{saving ? t("보내는 중…", "Sending…") : t("심사 요청 먼저 보내기", "Send the review request")}</button><button type="button" className="button" onClick={() => setAskingReview(false)}>{t("닫기", "Close")}</button></div>
    </div></div>}
  </section></div></main>;
}

type T = (ko: string, en: string) => string;

function BasicStep({ t, intake, setField, photo, setPhoto, bio, setBio, city, setCity, uid }: { t: T; intake: ArtistIntake; setField: <K extends keyof ArtistIntake>(key: K, value: ArtistIntake[K]) => void; photo: string; setPhoto: (value: string) => void; bio: string; setBio: (value: string) => void; city: string; setCity: (value: string) => void; uid: string }) {
  const igTyped = Boolean((intake.instagram || "").trim());
  return <div className="start-grid">
    <p className="start-note">{t("이름, 태어난 해, 휴대폰은 심사 요청 때 본인인증으로 한 번 확인해요. 공개되지 않고 관리자만 봐요.", "Name, birth year and phone are checked once when you ask for a review. They stay private; only admins see them.")}</p>
    <Field id="legal-ko" label={t("이름 (국문)", "Name (Korean)")} required value={intake.legalNameKo || ""} onChange={(value) => setField("legalNameKo", value)} placeholder={t("예) 한지우", "e.g. 한지우")} />
    <Field id="legal-en" label={t("이름 (영문)", "Name (English)")} value={intake.legalNameEn || ""} onChange={(value) => setField("legalNameEn", value)} placeholder="Jiwoo Han" />
    <Field id="birth" label={t("태어난 해", "Birth year")} value={intake.birthYear || ""} onChange={(value) => setField("birthYear", value.replace(/\D/g, "").slice(0, 4))} placeholder={t("예) 1990", "e.g. 1990")} inputMode="numeric" />
    <Field id="phone" label={t("휴대폰", "Phone")} value={intake.phone || ""} onChange={(value) => setField("phone", value)} placeholder="010-0000-0000" inputMode="tel" />
    <label className="start-check wide"><input type="checkbox" checked={intake.useStageName === true} onChange={(event) => setField("useStageName", event.target.checked)} /> {t("예명으로 활동해요", "I work under a stage name")} <small>{t("작가 페이지와 CV에는 예명만 보이고, 본명은 공개되지 않아요", "Only the stage name shows on your page and CV")}</small></label>
    {intake.useStageName && <>
      <Field id="stage-ko" label={t("예명 (국문)", "Stage name (Korean)")} value={intake.stageNameKo || ""} onChange={(value) => setField("stageNameKo", value)} placeholder={t("예) 지우한", "e.g. 지우한")} />
      <Field id="stage-en" label={t("예명 (영문)", "Stage name (English)")} value={intake.stageNameEn || ""} onChange={(value) => setField("stageNameEn", value)} placeholder="JIWOO HAN" />
      <p className="start-note wide">{t("본명은 관리자 확인과 본인인증에만 써요. 관리자 화면에는 본명과 예명이 함께 보여요.", "Your legal name is used only for admin checks; admins see both names.")}</p>
    </>}
    <div className="wide"><R2ImageUploader value={photo} assetType="profile" entityId={uid} label={t("작가 사진", "Artist photo")} description={t("얼굴이 보이는 사진이나 작업실 사진", "A portrait or a studio photo")} onChange={(url) => setPhoto(url)} /></div>
    <Field id="city" label={t("활동 도시", "City")} value={city} onChange={setCity} placeholder={t("서울", "Seoul")} />
    <div className="start-field wide"><label htmlFor="bio">{t("한 줄 소개", "One-line intro")} <em>{t(`${bioMinimum}자 이상`, `${bioMinimum}+ characters`)}</em></label><input id="bio" value={bio} onChange={(event) => setBio(event.target.value)} placeholder={t("10자 이상 적어 주세요 · 예) 밤의 식물과 빛의 잔상을 그려요", "At least 10 characters")} /><small>{bio.trim().length} / {bioMinimum}</small></div>
    <div className="start-field"><label htmlFor="ig">{t("인스타그램", "Instagram")} <em>{t("필수", "required")}</em></label><input id="ig" value={intake.instagram || ""} onChange={(event) => setField("instagram", event.target.value)} placeholder={t("@아이디", "@handle")} />{igTyped && !isInstagramHandle(intake.instagram) && <small className="start-bad">{t("영문, 숫자, 점, 밑줄로 된 아이디를 넣어 주세요", "Use letters, numbers, dots or underscores")}</small>}<label className="start-check"><input type="checkbox" checked={intake.instagramPublic !== false} onChange={(event) => setField("instagramPublic", event.target.checked)} /> {t("작가 페이지에 공개", "Show on my page")}</label></div>
    <div className="start-field"><label htmlFor="web">{t("웹사이트", "Website")} <em>{t("선택", "optional")}</em></label><input id="web" value={intake.website || ""} onChange={(event) => setField("website", event.target.value)} placeholder="https://" /><label className="start-check"><input type="checkbox" checked={intake.websitePublic !== false} onChange={(event) => setField("websitePublic", event.target.checked)} /> {t("작가 페이지에 공개", "Show on my page")}</label></div>
    <p className="start-note wide">{t("공개 여부와 상관없이 관리자는 인스타그램과 웹사이트를 볼 수 있어요.", "Admins can see Instagram and website either way.")}</p>
  </div>;
}

function Field({ id, label, value, onChange, placeholder, required, inputMode, list }: { id: string; label: string; value: string; onChange: (value: string) => void; placeholder?: string; required?: boolean; inputMode?: "numeric" | "tel" | "decimal"; list?: string }) {
  return <div className="start-field"><label htmlFor={id}>{label}{required && <em> *</em>}</label><input id={id} value={value} inputMode={inputMode} list={list} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} /></div>;
}

function Suggest({ items, onPick }: { items: { key: string; label: string; meta?: string }[]; onPick: (key: string) => void }) {
  if (!items.length) return null;
  return <ul className="start-suggest" role="listbox">{items.map((item) => <li key={item.key}><button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => onPick(item.key)}>{item.label}{item.meta && <small>{item.meta}</small>}</button></li>)}</ul>;
}

function WorksStep({ t, works, setWorks, uid, sale, locale }: { t: T; sale: WorkSaleContext; locale: Locale; works: ArtistSiteWork[]; setWorks: (works: ArtistSiteWork[]) => void; uid: string }) {
  const [draft, setDraft] = useState<ArtistSiteWork>(emptyWork);
  const [focus, setFocus] = useState<"" | "medium" | "series" | "size">("");
  const problems = workProblems(draft);
  const editing = works.some((work) => work.id === draft.id);
  const set = (patch: Partial<ArtistSiteWork>) => setDraft((current) => ({ ...current, ...patch }));
  const hint = (key: "medium" | "series") => focus === key ? previousValues(works.filter((work) => work.id !== draft.id), key, draft[key] || "").map((item) => ({ key: item.value, label: item.value, meta: t(`내 작품 ${item.count}점`, `${item.count} of my works`) })) : [];
  const sizes = focus === "size" ? previousSizes(works.filter((work) => work.id !== draft.id), draft.sizeHeight || "") : [];

  function saveWork() {
    if (problems.length) return;
    const work = { ...draft, dimensions: formatWorkSize(draft) };
    setWorks(editing ? works.map((item) => item.id === work.id ? work : item) : [...works, work]);
    setDraft(emptyWork());
  }

  return <div>
    <p className="start-note">{t("고화질 사진을 권해요. 긴 변 3,000px 이상이면 확대해도 또렷해요. 두 번째 작품부터는 재료, 시리즈, 크기를 앞서 쓴 값에서 고를 수 있어요.", "High-resolution photos work best (3,000px+ on the long side). From the second work, earlier materials, series and sizes are suggested.")}</p>
    {works.length > 0 && <ul className="start-list">{works.map((work) => <li key={work.id}>{work.thumbnailImageUrl || work.imageUrl ? <img src={work.thumbnailImageUrl || work.imageUrl} alt="" /> : <span className="start-thumb" />}<div><b>{work.title}</b><small>{[work.year, work.medium, formatWorkSize(work) || work.dimensions, work.frame ? t(frameLabels[work.frame].ko, frameLabels[work.frame].en) : ""].filter(Boolean).join(" · ")}</small></div><button type="button" className="text-button" onClick={() => setDraft({ ...emptyWork(), ...work })}>{t("고치기", "Edit")}</button><button type="button" className="icon-button" aria-label={t("지우기", "Remove")} onClick={() => setWorks(works.filter((item) => item.id !== work.id))}><Trash2 size={14} /></button></li>)}</ul>}
    <div className="start-grid start-work-form">
      <div className="wide"><R2ImageUploader value={draft.imageUrl} assetType="work" entityId={uid} label={t("작품 이미지", "Work image")} description={t("작품 전체가 보이는 고화질 사진", "A high-resolution photo of the whole work")} onChange={(url, variants) => set({ imageUrl: url, ...(variants || {}) })} /></div>
      <Field id="w-title" label={t("작품 제목", "Title")} required value={draft.title} onChange={(value) => set({ title: value })} placeholder={t("예) 밤의 정원 4", "e.g. Night Garden 4")} />
      <Field id="w-year" label={t("제작 연도", "Year")} required value={draft.year || ""} onChange={(value) => set({ year: value.replace(/\D/g, "").slice(0, 4) })} placeholder="2026" inputMode="numeric" />
      <div className="start-field start-combo" onFocus={() => setFocus("medium")} onBlur={() => setFocus("")}><label htmlFor="w-medium">{t("재료", "Medium")}<em> *</em></label><input id="w-medium" value={draft.medium || ""} onChange={(event) => set({ medium: event.target.value })} placeholder={t("예) 캔버스에 유채", "e.g. Oil on canvas")} autoComplete="off" /><Suggest items={hint("medium")} onPick={(value) => set({ medium: value })} /></div>
      <div className="start-field start-combo" onFocus={() => setFocus("series")} onBlur={() => setFocus("")}><label htmlFor="w-series">{t("시리즈", "Series")} <em>{t("선택", "optional")}</em></label><input id="w-series" value={draft.series || ""} onChange={(event) => set({ series: event.target.value })} placeholder={t("예) 밤의 정원", "e.g. Night Garden")} autoComplete="off" /><Suggest items={hint("series")} onPick={(value) => set({ series: value })} /></div>
      <div className="wide start-sizes">
        <div className="start-field start-combo" onFocus={() => setFocus("size")} onBlur={() => setFocus("")}><label htmlFor="w-h">{t("세로", "Height")}<em> *</em></label><input id="w-h" value={draft.sizeHeight || ""} inputMode="decimal" onChange={(event) => set({ sizeHeight: event.target.value })} placeholder="53" autoComplete="off" /><Suggest items={sizes.map((size) => ({ key: size.label, label: size.label, meta: t(`내 작품 ${size.count}점`, `${size.count} of my works`) }))} onPick={(label) => { const picked = sizes.find((size) => size.label === label); if (picked) set({ ...picked.size, sizeDepth: picked.size.sizeDepth || "" }); }} /></div>
        <Field id="w-w" label={t("가로", "Width")} required value={draft.sizeWidth || ""} onChange={(value) => set({ sizeWidth: value })} placeholder="45.5" inputMode="decimal" />
        <Field id="w-d" label={t("깊이 (선택)", "Depth (optional)")} value={draft.sizeDepth || ""} onChange={(value) => set({ sizeDepth: value })} placeholder="—" inputMode="decimal" />
        <fieldset className="start-seg"><legend>{t("단위", "Unit")}</legend>{(["cm", "mm"] as const).map((unit) => <label key={unit}><input type="radio" name="w-unit" checked={(draft.sizeUnit || "cm") === unit} onChange={() => set({ sizeUnit: unit })} />{unit}</label>)}</fieldset>
      </div>
      {problems.includes("depth") && <small className="start-bad wide">{t("깊이는 숫자로 넣어 주세요", "Depth must be a number")}</small>}
      <fieldset className="start-seg wide"><legend>{t("액자", "Frame")}<em> *</em></legend>{(Object.keys(frameLabels) as WorkFrame[]).map((frame) => <label key={frame}><input type="radio" name="w-frame" checked={draft.frame === frame} onChange={() => set({ frame })} />{t(frameLabels[frame].ko, frameLabels[frame].en)}</label>)}</fieldset>
      <fieldset className="start-seg wide"><legend>{t("판매 상태", "Availability")}</legend>{([["available", "판매 가능", "Available"], ["sold", "판매됨", "Sold"], ["not-for-sale", "비매품", "Not for sale"]] as const).map(([value, ko, en]) => <label key={value}><input type="radio" name="w-sale" checked={draft.saleStatus === value} onChange={() => set({ saleStatus: value })} />{t(ko, en)}</label>)}</fieldset>
      <div className="wide"><WorkSaleFields work={draft} sale={sale} locale={locale} onChange={set} /></div>
      <div className="wide start-inline-actions"><button type="button" className="button button-blue" disabled={problems.length > 0} onClick={saveWork}><Plus size={14} /> {editing ? t("작품 고친 내용 담기", "Update work") : t("작품 담기", "Add work")}</button>{editing && <button type="button" className="button" onClick={() => setDraft(emptyWork())}>{t("새 작품으로", "New work")}</button>}{problems.length > 0 && <small>{t("사진, 제목, 연도, 재료, 세로·가로, 액자를 채우면 담을 수 있어요", "Add a photo, title, year, medium, height, width and frame")}</small>}</div>
    </div>
  </div>;
}

function ExhibitionStep({ t, records, setRecords, fairs }: { t: T; records: ArtistSiteExhibition[]; setRecords: (records: ArtistSiteExhibition[]) => void; fairs: ArtFair[] }) {
  const [draft, setDraft] = useState<ExhibitionDraft>(emptyExhibition);
  const [fairFocus, setFairFocus] = useState(false);
  const set = (patch: Partial<ExhibitionDraft>) => setDraft((current) => ({ ...current, ...patch }));
  const isFair = draft.category === "art-fair";
  const suggestions = fairFocus && isFair ? searchArtFairs(draft.fairName, fairs) : [];
  const known = isFair ? (fairs.find((fair) => fair.id === draft.fairId) || exactArtFair(draft.fairName, fairs)) : undefined;
  const near = isFair && !known && draft.fairName.trim() && !fairFocus ? nearArtFairs(draft.fairName, fairs) : [];
  const days = exhibitionDays(draft.start, draft.end);
  const exhibitions = records.filter((record) => ["solo", "group", "art-fair"].includes(record.category || ""));
  const ready = /^\d{4}-\d{2}-\d{2}$/.test(draft.start) && (isFair ? Boolean(draft.fairName.trim()) : Boolean(draft.title.trim() && draft.venue.trim())) && (!draft.end || days > 0) && (!draft.invited || Boolean(draft.invitedBy.trim()));

  function pickFair(fair: ArtFair) { const place = fairPlace(fair); set({ fairId: fair.id, fairName: fair.en, city: place.city, country: place.country }); }

  function add() {
    if (!ready) return;
    const [year, month, day] = draft.start.split("-");
    const base: ArtistSiteExhibition = { id: newId(), category: draft.category, year, month, day, title: "", city: draft.city.trim() || undefined, country: draft.country.trim() || undefined, endDate: draft.end || undefined, externalUrl: isWebUrl(draft.link) ? draft.link.trim() : undefined };
    const entry: ArtistSiteExhibition = isFair
      ? { ...base, title: known ? known.en : draft.fairName.trim(), fairId: known?.id, fairRequested: known ? undefined : true, gallery: draft.gallery.trim() || undefined }
      : { ...base, title: draft.title.trim(), venue: draft.venue.trim(), ...(draft.category === "solo" && draft.invited ? { invitedBy: draft.invitedBy.trim(), galleryConfirmation: "requested" as const } : {}) };
    setRecords([...records, toStoredEntry(entry)]);
    setDraft(emptyExhibition());
  }

  return <div>
    {exhibitions.length > 0 && <ul className="start-list">{exhibitions.map((record) => <li key={record.id}><div><b>{record.year} · {formatCvLine(record, { language: "ko" })}</b><small>{record.fairRequested ? t("목록에 없는 페어라 관리자에게 추가 요청이 갔어요", "Not in the fair list yet; an add request went to admins") : record.galleryConfirmation === "requested" ? t(`초대 확인 중 · ${record.invitedBy || ""}`, `Invitation being checked · ${record.invitedBy || ""}`) : record.invitational ? t("초대 개인전 확인됨", "Invitation confirmed") : ""}</small></div><button type="button" className="icon-button" aria-label={t("지우기", "Remove")} onClick={() => setRecords(records.filter((item) => item.id !== record.id))}><Trash2 size={14} /></button></li>)}</ul>}
    <div className="start-grid">
      <div className="start-field"><label htmlFor="ex-cat">{t("구분", "Type")}</label><select id="ex-cat" value={draft.category} onChange={(event) => set({ category: event.target.value as ExhibitionDraft["category"], invited: false })}><option value="solo">{t("개인전", "Solo")}</option><option value="group">{t("단체전", "Group")}</option><option value="art-fair">{t("아트페어", "Art fair")}</option></select></div>
      {draft.category === "solo" && <div className="start-field"><label className="start-check"><input type="checkbox" checked={draft.invited} onChange={(event) => set({ invited: event.target.checked })} /> {t("초대 개인전이에요", "It was by invitation")}</label>{draft.invited && <><input aria-label={t("초대한 갤러리", "Inviting gallery")} value={draft.invitedBy} onChange={(event) => set({ invitedBy: event.target.value })} placeholder={t("초대한 갤러리 · 예) UNFRAME", "Inviting gallery")} /><small>{t("갤러리가 U.A.U에서 확인하거나 관리자가 증빙을 확인하면 (초대)가 붙어요. 확인 전에도 개인전으로 등록돼요.", "\"(Invitational)\" is added once the gallery or an admin confirms. The show is listed as solo meanwhile.")}</small></>}</div>}
      {isFair ? <>
        <div className="start-field start-combo" onFocus={() => setFairFocus(true)} onBlur={() => setFairFocus(false)}><label htmlFor="ex-fair">{t("페어 이름", "Fair")}<em> *</em></label><input id="ex-fair" value={draft.fairName} onChange={(event) => set({ fairName: event.target.value, fairId: "" })} placeholder={t("예) K, 아트부산, Frieze", "e.g. Kiaf, Art Busan, Frieze")} autoComplete="off" /><Suggest items={suggestions.map((fair) => ({ key: fair.id, label: `${fair.ko} · ${fair.en}`, meta: fair.city }))} onPick={(id) => { const fair = fairs.find((item) => item.id === id); if (fair) pickFair(fair); }} />
          {near.length > 0 && <small>{t("혹시 이 페어인가요?", "Did you mean")} {near.map((fair) => <button key={fair.id} type="button" className="text-button" onClick={() => pickFair(fair)}>{fair.ko}</button>)}</small>}
          {!known && draft.fairName.trim() && !fairFocus && <small>{t("목록에 없는 페어예요. 전시를 저장하면 관리자에게 추가 요청도 함께 가요.", "Not in the list. Saving also sends an add request to admins.")}</small>}
        </div>
        <Field id="ex-gallery" label={t("함께한 갤러리", "Gallery")} value={draft.gallery} onChange={(value) => set({ gallery: value })} placeholder={t("예) UNFRAME", "e.g. UNFRAME")} />
      </> : <>
        <Field id="ex-title" label={t("전시 제목", "Title")} required value={draft.title} onChange={(value) => set({ title: value })} placeholder={t("예) 밤의 정원", "e.g. Night Garden")} />
        <Field id="ex-venue" label={t("전시 장소", "Venue")} required value={draft.venue} onChange={(value) => set({ venue: value })} placeholder={t("예) UNFRAME", "e.g. UNFRAME")} />
      </>}
      <Field id="ex-city" label={t("도시", "City")} value={draft.city} onChange={(value) => set({ city: value })} placeholder={t("서울", "Seoul")} />
      <Field id="ex-country" label={t("나라", "Country")} value={draft.country} onChange={(value) => set({ country: value })} placeholder={t("한국", "Korea")} />
      <div className="wide start-dates"><div className="start-field"><label htmlFor="ex-start">{t("시작", "Start")}<em> *</em></label><input id="ex-start" type="date" value={draft.start} onChange={(event) => set({ start: event.target.value })} /></div><div className="start-field"><label htmlFor="ex-end">{t("끝", "End")}</label><input id="ex-end" type="date" min={draft.start || undefined} value={draft.end} onChange={(event) => set({ end: event.target.value })} /></div><span className="start-days">{days ? t(`총 ${days}일`, `${days} days`) : draft.end ? t("끝 날짜가 시작보다 빨라요", "End is before start") : ""}</span></div>
      <Field id="ex-link" label={t("관련 링크 (선택)", "Link (optional)")} value={draft.link} onChange={(value) => set({ link: value })} placeholder="https://" />
      <div className="wide start-inline-actions"><button type="button" className="button button-blue" disabled={!ready} onClick={add}><Plus size={14} /> {t("전시 담기", "Add exhibition")}</button></div>
    </div>
  </div>;
}

const cvCategoryLabels: [CvCategory, string, string][] = [["education", "학력", "Education"], ["solo", "개인전", "Solo"], ["group", "단체전", "Group"], ["art-fair", "아트페어", "Art fair"], ["award", "수상", "Award"], ["residency", "레지던시", "Residency"]];

function CvStep({ t, records, setRecords, locale }: { t: T; records: ArtistSiteExhibition[]; setRecords: (records: ArtistSiteExhibition[]) => void; locale: Locale }) {
  const [draft, setDraft] = useState<ArtistSiteExhibition>({ id: newId(), category: "education", year: "", title: "", venue: "" });
  const errors = useMemo(() => validateCvEntry(draft).errors, [draft]);
  return <div>
    <p className="start-note">{t(`CV는 ${cvTarget}줄 이상이면 돼요. 앞에서 넣은 전시도 한 줄로 세요. 더 자세히 고치거나 인쇄하려면 CV 페이지를 써 주세요.`, `${cvTarget} CV lines are enough; exhibitions you added count too. Use the CV page for more.`)} <Link href="/dashboard/cv">{t("CV 페이지 열기", "Open the CV page")}</Link></p>
    {records.length > 0 && <ul className="start-list">{records.map((record) => <li key={record.id}><div><b>{record.year} · {formatCvLine(record, { language: locale })}</b><small>{cvCategoryLabels.find(([id]) => id === (record.category || "group"))?.[locale === "ko" ? 1 : 2]}</small></div><button type="button" className="icon-button" aria-label={t("지우기", "Remove")} onClick={() => setRecords(records.filter((item) => item.id !== record.id))}><Trash2 size={14} /></button></li>)}</ul>}
    <div className="start-grid">
      <div className="start-field"><label htmlFor="cv-cat">{t("구분", "Type")}</label><select id="cv-cat" value={draft.category} onChange={(event) => setDraft({ ...draft, category: event.target.value as CvCategory })}>{cvCategoryLabels.map(([id, ko, en]) => <option key={id} value={id}>{t(ko, en)}</option>)}</select></div>
      <Field id="cv-year" label={t("연도", "Year")} required value={draft.year} onChange={(value) => setDraft({ ...draft, year: value.replace(/\D/g, "").slice(0, 4) })} placeholder="2019" inputMode="numeric" />
      <Field id="cv-title" label={draft.category === "residency" ? t("프로그램 (선택)", "Programme (optional)") : t("이름", "Title")} value={draft.title} onChange={(value) => setDraft({ ...draft, title: value })} placeholder={draft.category === "education" ? t("예) 회화과 졸업", "e.g. BFA in Painting") : ""} />
      <Field id="cv-venue" label={draft.category === "education" ? t("학교", "School") : t("장소·기관", "Venue / organiser")} value={draft.venue || ""} onChange={(value) => setDraft({ ...draft, venue: value })} placeholder={draft.category === "education" ? t("예) 홍익대학교", "e.g. Hongik University") : ""} />
      <div className="wide start-inline-actions"><button type="button" className="button button-blue" disabled={errors.length > 0} onClick={() => { setRecords([...records, toStoredEntry(draft)]); setDraft({ id: newId(), category: draft.category, year: "", title: "", venue: "" }); }}><Plus size={14} /> {t("한 줄 담기", "Add line")}</button></div>
    </div>
  </div>;
}

function PortfolioStep({ t, intake, setField }: { t: T; intake: ArtistIntake; setField: <K extends keyof ArtistIntake>(key: K, value: ArtistIntake[K]) => void }) {
  const typed = Boolean((intake.portfolioUrl || "").trim());
  return <div className="start-grid">
    <p className="start-note wide">{t("포트폴리오 PDF 올리기는 곧 열려요. 지금은 구글 드라이브, 노션, 개인 사이트처럼 열어 볼 수 있는 링크를 넣어 주세요.", "PDF upload opens soon. For now, add a link anyone can open, such as Google Drive, Notion or your own site.")}</p>
    <div className="start-field wide"><label htmlFor="pf">{t("포트폴리오 링크", "Portfolio link")}<em> *</em></label><input id="pf" value={intake.portfolioUrl || ""} onChange={(event) => setField("portfolioUrl", event.target.value)} placeholder="https://" />{typed && !isWebUrl(intake.portfolioUrl) && <small className="start-bad">{t("https://로 시작하는 주소를 넣어 주세요", "Use an address that starts with https://")}</small>}</div>
  </div>;
}
