"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { FileUp, Pencil, Plus, Printer, Trash2, X } from "lucide-react";
import { MetaLine } from "../../components";
import { useAuth } from "../../auth-provider";
import { useLanguage } from "../../i18n-provider";
import { tx } from "../../i18n-shared";
import { db } from "../../firebase-client";
import { saveArtistCv, useUserProfile } from "../../profile";
import { activeSealTier } from "../../membership-seal";
import { trialActive } from "../../invites/model";
import { inviteStore } from "../../invites/store";
import { DashboardSidebar } from "../dashboard-sidebar";
import { CvSheet } from "../../components/cv-sheet";
import { cvCategories, cvCategoryOf, cvFonts, cvHeadings, cvSortKey, formatCvLine, fromStoredEntry, groupSelectionLimit, needsGroupSelection, resolveCvSettings, toStoredEntry, validateCvEntry, type CvCategory, type CvEntry, type CvField, type CvSettings } from "../../artist/cv-document";
import { parseCvText, type CvImportResult } from "../../artist/cv-import";
import { CvFileError, readCvFile } from "../../artist/cv-import-file";
import { safeExternalUrl } from "../../artist/cv";
import "../../cv.css";

type Locale = "en" | "ko";

const fieldCopy: Record<CvCategory, { title: [string, string, string]; venue: [string, string, string] }> = {
  education: { title: ["Degree / major", "학위·전공", "BFA in Painting"], venue: ["School", "학교", "Hongik University"] },
  solo: { title: ["Exhibition title", "전시명", "Quiet Rooms"], venue: ["Venue", "장소 (갤러리·미술관)", "Kün’s Gallery"] },
  group: { title: ["Exhibition title", "전시명", "FOURWARD"], venue: ["Venue", "장소 (갤러리·미술관)", "Kün’s Gallery"] },
  "art-fair": { title: ["Fair name", "페어명", "Art Busan 2025"], venue: ["Fair venue", "장소 (전시장)", "BEXCO"] },
  award: { title: ["Award", "상 이름", "Grand Prize"], venue: ["Organizer / competition", "주최·공모전", "Mudeung Art Competition"] },
  residency: { title: ["Programme (optional)", "프로그램명 (선택)", "Artist-in-Residence"], venue: ["Residency", "기관", "Cité internationale des arts"] },
};

const months = Array.from({ length: 12 }, (_, index) => String(index + 1).padStart(2, "0"));
const days = Array.from({ length: 31 }, (_, index) => String(index + 1).padStart(2, "0"));
const dedupeKey = (entry: CvEntry) => [cvCategoryOf(entry), entry.year, (entry.title || "").toLowerCase().replace(/\s+/g, ""), (entry.venue || "").toLowerCase().replace(/\s+/g, "")].join("|");

const fieldError = (locale: Locale, field: CvField) => ({
  year: tx(locale, "Enter a four-digit year.", "연도를 네 자리로 넣어 주세요."),
  month: tx(locale, "Choose a month before the day.", "일을 넣으려면 월을 먼저 골라 주세요."),
  day: tx(locale, "This day does not exist in that month.", "그 달에는 없는 날짜예요."),
  title: tx(locale, "This line needs a title.", "이름(제목)을 넣어 주세요."),
  venue: tx(locale, "Enter the residency.", "기관 이름을 넣어 주세요."),
})[field];

export function CvStudio() {
  const { locale } = useLanguage();
  const { user, loading: authLoading } = useAuth();
  const { profile, loading: profileLoading } = useUserProfile(user?.uid);
  const [member, setMember] = useState(false);
  const [trial, setTrial] = useState(false);
  const paid = member || trial;

  // Paid membership lives on the public profile and is written only by reviewers.
  useEffect(() => {
    if (!db || !profile?.publicSlug) { setMember(false); return; }
    return onSnapshot(doc(db, "public_profiles", profile.publicSlug), (snapshot) => setMember(Boolean(activeSealTier(snapshot.data()?.membership))), () => setMember(false));
  }, [profile?.publicSlug]);

  // An invite gives 30 days of the same member tools, with no payment.
  useEffect(() => {
    if (!db || !user) { setTrial(false); return; }
    void inviteStore(db).myInvite(user.uid).then((invite) => setTrial(trialActive(invite))).catch(() => setTrial(false));
  }, [user]);

  if (authLoading || (user && profileLoading)) return <main className="dashboard-page"><p className="page-wrap">{tx(locale, "Opening your CV…", "CV를 여는 중…")}</p></main>;
  if (!user) return <main className="dashboard-page page-wrap"><Link href="/login">{tx(locale, "Sign in to write your CV", "CV를 쓰려면 로그인해 주세요")}</Link></main>;
  if (profile?.accountType !== "artist") return <main className="dashboard-page"><div className="dashboard-wrap"><DashboardSidebar active="cv" /><section className="dashboard-main"><h1>CV</h1><p>{tx(locale, "The CV tool is for artist accounts.", "CV 도구는 작가 계정에서 쓸 수 있어요.")}</p></section></div></main>;
  return <CvWorkspace key={user.uid} sidebar={<DashboardSidebar active="cv" />} initialEntries={profile.siteExhibitions || []} initialSettings={{ nameKo: profile.artistName || "", ...profile.cvSettings }} legacyText={profile.artistCv || ""} paid={paid} onSave={(entries, settings) => saveArtistCv(user.uid, profile.publicSlug, entries, settings)} />;
}

// The CV screen itself, without loading or saving, so it can be shown with any data.
export function CvWorkspace({ sidebar, initialEntries, initialSettings, legacyText, paid, onSave }: { sidebar: React.ReactNode; initialEntries: CvEntry[]; initialSettings: CvSettings; legacyText: string; paid: boolean; onSave: (entries: CvEntry[], settings: CvSettings) => Promise<void> }) {
  const { locale } = useLanguage();
  const [entries, setEntries] = useState<CvEntry[]>(() => initialEntries.map(fromStoredEntry));
  const [settings, setSettings] = useState<CvSettings>(initialSettings);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [editing, setEditing] = useState<CvEntry | null>(null);
  const [selectOpen, setSelectOpen] = useState(false);
  const selectDialog = useRef<HTMLDialogElement>(null);
  const groupCount = useRef(initialEntries.filter((entry) => cvCategoryOf(entry) === "group").length);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => { if (dirty) { event.preventDefault(); event.returnValue = ""; } };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  useEffect(() => { if (selectOpen) selectDialog.current?.showModal(); else selectDialog.current?.close(); }, [selectOpen]);

  function change(next: CvEntry[]) {
    setEntries(next);
    setDirty(true);
    setStatus(null);
    const count = next.filter((entry) => cvCategoryOf(entry) === "group").length;
    // Crossing 15 group shows opens the picker once.
    if (count > groupSelectionLimit && groupCount.current <= groupSelectionLimit) setSelectOpen(true);
    groupCount.current = count;
  }

  function updateSettings(values: Partial<CvSettings>) {
    setSettings((current) => ({ ...current, ...values }));
    setDirty(true);
    setStatus(null);
  }

  const invalid = useMemo(() => entries.filter((entry) => validateCvEntry(entry).errors.length), [entries]);
  const resolved = resolveCvSettings(settings, paid);

  async function save() {
    if (invalid.length) { setStatus({ kind: "error", text: tx(locale, `${invalid.length} record(s) need fixing before saving.`, `저장하기 전에 고칠 항목이 ${invalid.length}개 있어요.`) }); return; }
    setSaving(true);
    try {
      const cleanSettings: CvSettings = {
        nameKo: settings.nameKo?.trim() || undefined,
        nameEn: settings.nameEn?.trim() || undefined,
        birthYear: settings.birthYear?.trim() || undefined,
        language: settings.language,
        font: settings.font,
        hideFooter: settings.hideFooter,
      };
      await onSave(entries.map(toStoredEntry), cleanSettings);
      setDirty(false);
      setStatus({ kind: "ok", text: tx(locale, "Saved. Exhibitions also appear on your artist page.", "저장했어요. 전시 기록은 작가 페이지에도 보여요.") });
    } catch (error) {
      setStatus({ kind: "error", text: error instanceof Error ? error.message : tx(locale, "Could not save.", "저장하지 못했어요.") });
    } finally {
      setSaving(false);
    }
  }

  async function print() {
    await document.fonts?.ready;
    window.print();
  }

  return <main className="dashboard-page cv-studio-page"><div className="dashboard-wrap">{sidebar}<section className="dashboard-main cv-studio">
    <div className="dashboard-top cv-studio-top"><div><MetaLine>{tx(locale, "MY U.A.U / CV", "MY U.A.U / CV")}</MetaLine><h1>{tx(locale, "International CV", "국제 양식 CV")}</h1><p>{tx(locale, "Free for every artist. Enter your records once and print an A4 CV in the gallery format.", "모든 작가에게 무료예요. 이력을 한 번 입력하면 갤러리 양식의 A4 CV로 출력할 수 있어요.")}</p></div>
      <div className="cv-studio-actions"><button type="button" className="button button-outline" onClick={() => void print()}><Printer size={16} /> {tx(locale, "Print / PDF", "인쇄·PDF")}</button><button type="button" className="button cv-primary" disabled={saving || !dirty} onClick={() => void save()}>{saving ? tx(locale, "Saving…", "저장 중…") : dirty ? tx(locale, "Save", "저장") : tx(locale, "Saved", "저장됨")}</button></div>
    </div>
    {status && <p role={status.kind === "error" ? "alert" : "status"} className={`cv-status cv-status-${status.kind}`}>{status.text}</p>}

    <div className="cv-studio-grid">
      <div className="cv-studio-form">
        <NameCard locale={locale} settings={settings} onChange={updateSettings} />
        <ImportCard locale={locale} legacyText={legacyText} existing={entries} hasName={Boolean(settings.nameEn)} onImport={(added, name) => { change([...entries, ...added]); if (name) updateSettings({ ...(name.ko && !settings.nameKo ? { nameKo: name.ko } : {}), ...(name.en && !settings.nameEn ? { nameEn: name.en } : {}) }); }} />
        {cvCategories.map((category) => <CategoryBlock key={category} locale={locale} category={category} entries={entries} language={resolved.language} editing={editing} onEdit={setEditing} onDelete={(id) => change(entries.filter((entry) => entry.id !== id))} onSave={(entry) => { change(entries.some((item) => item.id === entry.id) ? entries.map((item) => item.id === entry.id ? entry : item) : [...entries, entry]); setEditing(null); }} onCancel={() => setEditing(null)} onPick={() => setSelectOpen(true)} />)}
        <SettingsCard locale={locale} settings={settings} paid={paid} onChange={updateSettings} />
      </div>
      <div className="cv-studio-preview" aria-label={tx(locale, "A4 preview", "A4 미리보기")}>
        <div className="cv-preview-label"><span>{tx(locale, "A4 preview", "A4 미리보기")}</span>{invalid.length > 0 && <span className="cv-preview-warn">{tx(locale, `${invalid.length} to fix`, `고칠 항목 ${invalid.length}개`)}</span>}</div>
        <FitToWidth><CvSheet entries={entries.filter((entry) => !validateCvEntry(entry).errors.length)} settings={settings} paid={paid} /></FitToWidth>
      </div>
    </div>

    <dialog ref={selectDialog} className="cv-select-dialog" onClose={() => setSelectOpen(false)}>
      {selectOpen && <GroupPicker locale={locale} entries={entries} language={resolved.language} onDone={(selectedIds) => { change(entries.map((entry) => cvCategoryOf(entry) === "group" ? { ...entry, selected: selectedIds.has(entry.id) || undefined } : entry)); setSelectOpen(false); }} onClose={() => setSelectOpen(false)} />}
    </dialog>
  </section></div></main>;
}

// Scales the 210mm sheet down to the preview column.
function FitToWidth({ children }: { children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const node = box.current;
    if (!node) return;
    const observer = new ResizeObserver(() => setScale(Math.min(1, node.clientWidth / 794)));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return <div className="cv-fit" ref={box}><div className="cv-fit-inner" style={{ zoom: scale }}>{children}</div></div>;
}

function NameCard({ locale, settings, onChange }: { locale: Locale; settings: CvSettings; onChange: (values: Partial<CvSettings>) => void }) {
  return <section className="cv-card">
    <h2>{tx(locale, "Name line", "이름 줄")}</h2>
    <p className="cv-card-note">{tx(locale, "Contact details and where you work belong on your artist page, not on the CV.", "연락처와 작업 지역은 CV가 아니라 작가 페이지에 넣어 주세요.")}</p>
    <div className="cv-fields cv-fields-3">
      <label>{tx(locale, "Name in Korean", "국문 이름")}<input value={settings.nameKo || ""} onChange={(event) => onChange({ nameKo: event.target.value })} placeholder="홍길동" /></label>
      <label>{tx(locale, "Name in English", "영문 이름")}<input value={settings.nameEn || ""} onChange={(event) => onChange({ nameEn: event.target.value })} placeholder="Gildong Hong" /></label>
      <label>{tx(locale, "Year of birth (optional)", "출생연도 (선택)")}<input inputMode="numeric" maxLength={4} value={settings.birthYear || ""} onChange={(event) => onChange({ birthYear: event.target.value.replace(/\D/g, "") })} placeholder="1990" /><small>{tx(locale, "Shown small beside the name.", "이름 옆에 작게 표시돼요.")}</small></label>
    </div>
    <div className="cv-placeholder-row"><span>{tx(locale, "Identity verification", "본인인증")}</span><button type="button" disabled>{tx(locale, "Coming soon", "준비 중")}</button></div>
  </section>;
}

function ImportCard({ locale, legacyText, existing, hasName, onImport }: { locale: Locale; legacyText: string; existing: CvEntry[]; hasName: boolean; onImport: (entries: CvEntry[], name?: CvImportResult["name"]) => void }) {
  const [text, setText] = useState("");
  const [result, setResult] = useState<CvImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const known = useMemo(() => new Set(existing.map(dedupeKey)), [existing]);
  const fresh = result ? result.entries.filter((entry) => !known.has(dedupeKey(entry))) : [];

  async function readFile(file?: File) {
    if (!file) return;
    setError(null);
    try {
      const content = await readCvFile(file);
      setText(content);
      setResult(parseCvText(content));
    } catch (problem) {
      setResult(null);
      setError(problem instanceof CvFileError && problem.reason === "unsupported"
        ? tx(locale, "PDF, HWP and image files can't be read yet. Open the file, copy the text and paste it here.", "PDF·HWP·이미지 파일은 아직 읽지 못해요. 파일을 열어 글을 복사해 여기에 붙여 넣어 주세요.")
        : tx(locale, "This file could not be read. Try pasting its text instead.", "파일을 읽지 못했어요. 글을 복사해 붙여 넣어 주세요."));
    }
  }

  const counts = cvCategories.map((category) => [category, fresh.filter((entry) => cvCategoryOf(entry) === category).length] as const).filter(([, count]) => count);
  return <section className="cv-card cv-import">
    <h2>{tx(locale, "Bring in an existing CV", "기존 CV 불러오기")}</h2>
    <p className="cv-card-note">{tx(locale, "Paste your CV or choose a .docx / .txt file. Records are filled in for you to check before adding.", "CV 글을 붙여 넣거나 .docx·.txt 파일을 고르면 항목을 채워 드려요. 추가하기 전에 확인할 수 있어요.")}</p>
    <textarea rows={5} value={text} onChange={(event) => { setText(event.target.value); setResult(null); }} placeholder={"개인전 | Solo Exhibitions\n2025 Kün’s Gallery, “Title”, Seoul, Korea"} />
    <div className="cv-import-actions">
      <label className="button button-outline cv-file-button"><FileUp size={16} /> {tx(locale, "Choose file", "파일 고르기")}<input type="file" accept=".docx,.txt,.md,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.pdf,.hwp" onChange={(event) => { void readFile(event.target.files?.[0]); event.target.value = ""; }} /></label>
      {legacyText.trim() && <button type="button" className="text-link" onClick={() => { setText(legacyText); setResult(parseCvText(legacyText)); }}>{tx(locale, "Use my earlier CV note", "예전에 적어 둔 CV 메모 쓰기")}</button>}
      <button type="button" className="button cv-primary" disabled={!text.trim()} onClick={() => setResult(parseCvText(text))}>{tx(locale, "Fill in records", "항목 채우기")}</button>
    </div>
    {error && <p role="alert" className="cv-status cv-status-error">{error}</p>}
    {result && <div className="cv-import-result">
      <p>{fresh.length ? tx(locale, `Found ${fresh.length} new record(s): `, `새 항목 ${fresh.length}개를 찾았어요: `) + counts.map(([category, count]) => `${cvHeadings[category][locale]} ${count}`).join(" · ") : tx(locale, "No new records were found.", "새로 추가할 항목을 찾지 못했어요.")}{result.entries.length > fresh.length && tx(locale, ` (${result.entries.length - fresh.length} already in your CV)`, ` (이미 있는 항목 ${result.entries.length - fresh.length}개 제외)`)}</p>
      {result.name && !hasName && <p>{tx(locale, "The name line will be filled in too.", "이름 줄도 함께 채워요.")}</p>}
      {result.unparsed.length > 0 && <details><summary>{tx(locale, `${result.unparsed.length} line(s) were not used`, `쓰지 않은 줄 ${result.unparsed.length}개`)}</summary><ul>{result.unparsed.map((line, index) => <li key={index}>{line}</li>)}</ul></details>}
      <div className="cv-import-actions"><button type="button" className="button cv-primary" disabled={!fresh.length} onClick={() => { onImport(fresh, result.name); setResult(null); setText(""); }}>{tx(locale, "Add to my CV", "CV에 추가")}</button><button type="button" className="text-link" onClick={() => setResult(null)}>{tx(locale, "Cancel", "취소")}</button></div>
    </div>}
  </section>;
}

function CategoryBlock({ locale, category, entries, language, editing, onEdit, onDelete, onSave, onCancel, onPick }: { locale: Locale; category: CvCategory; entries: CvEntry[]; language: "en" | "ko"; editing: CvEntry | null; onEdit: (entry: CvEntry) => void; onDelete: (id: string) => void; onSave: (entry: CvEntry) => void; onCancel: () => void; onPick: () => void }) {
  const list = entries.filter((entry) => cvCategoryOf(entry) === category).sort((a, b) => cvSortKey(b).localeCompare(cvSortKey(a)));
  const heading = cvHeadings[category];
  const editingHere = editing && cvCategoryOf(editing) === category;
  const isNew = editingHere && !entries.some((entry) => entry.id === editing.id);
  const selectedCount = list.filter((entry) => entry.selected).length;
  return <section className="cv-card cv-category">
    <div className="cv-category-head"><h2>{heading.ko} <span>| {heading.en}</span> <small>{list.length}</small></h2><button type="button" className="button button-outline" onClick={() => onEdit({ id: `cv-${Date.now().toString(36)}`, category, year: "", title: "" })}><Plus size={15} /> {tx(locale, "Add", "추가")}</button></div>
    {category === "group" && needsGroupSelection(entries) && <p className="cv-select-note">{tx(locale, `You have ${list.length} group shows. The CV prints up to ${groupSelectionLimit} as “Selected” (${selectedCount ? `${selectedCount} chosen` : "newest 15 for now"}).`, `단체전이 ${list.length}개예요. CV에는 ${groupSelectionLimit}개까지 “Selected”로 나가요 (${selectedCount ? `${selectedCount}개 고름` : "지금은 최근 15개"}).`)} <button type="button" className="text-link" onClick={onPick}>{tx(locale, "Choose", "고르기")}</button></p>}
    {isNew && <EntryForm locale={locale} entry={editing} onSave={onSave} onCancel={onCancel} />}
    <ul className="cv-entry-list">{list.map((entry) => editingHere && editing.id === entry.id
      ? <li key={entry.id}><EntryForm locale={locale} entry={editing} onSave={onSave} onCancel={onCancel} /></li>
      : <EntryRow key={entry.id} locale={locale} entry={entry} language={language} onEdit={() => onEdit(entry)} onDelete={() => onDelete(entry.id)} />)}</ul>
  </section>;
}

function EntryRow({ locale, entry, language, onEdit, onDelete }: { locale: Locale; entry: CvEntry; language: "en" | "ko"; onEdit: () => void; onDelete: () => void }) {
  const { errors, warnings } = validateCvEntry(entry);
  const date = [entry.year, entry.month, entry.day].filter(Boolean).join(".");
  return <li className={errors.length ? "cv-entry-row cv-entry-invalid" : "cv-entry-row"}>
    <span className="cv-entry-date">{date || "—"}</span>
    <span className="cv-entry-text">{formatCvLine(entry, { language }) || tx(locale, "(empty)", "(비어 있음)")}
      {errors.length > 0 && <em>{errors.map((field) => fieldError(locale, field)).join(" ")}</em>}
      {!errors.length && warnings.includes("month") && <em className="cv-entry-soft">{tx(locale, "Add the month so this sorts correctly within the year.", "월을 넣으면 같은 해 안에서 순서가 정확해져요.")}</em>}
    </span>
    <span className="cv-entry-tools"><button type="button" onClick={onEdit} aria-label={tx(locale, "Edit", "수정")}><Pencil size={15} /></button><button type="button" onClick={onDelete} aria-label={tx(locale, "Delete", "삭제")}><Trash2 size={15} /></button></span>
  </li>;
}

function EntryForm({ locale, entry, onSave, onCancel }: { locale: Locale; entry: CvEntry; onSave: (entry: CvEntry) => void; onCancel: () => void }) {
  const [draft, setDraft] = useState<CvEntry>(entry);
  const [tried, setTried] = useState(false);
  const category = cvCategoryOf(draft);
  const copy = fieldCopy[category];
  const { errors, warnings } = validateCvEntry(draft);
  const set = (values: Partial<CvEntry>) => setDraft((current) => ({ ...current, ...values }));
  const show = (field: CvField) => tried && errors.includes(field) ? <small className="cv-field-error">{fieldError(locale, field)}</small> : null;
  const titleField = <label>{tx(locale, copy.title[0], copy.title[1])}{category !== "residency" && <b> *</b>}<input value={draft.title || ""} onChange={(event) => set({ title: event.target.value })} placeholder={copy.title[2]} />{show("title")}</label>;
  const venueField = <label>{tx(locale, copy.venue[0], copy.venue[1])}{category === "residency" && <b> *</b>}<input value={draft.venue || ""} onChange={(event) => set({ venue: event.target.value })} placeholder={copy.venue[2]} />{show("venue")}</label>;
  // Exhibitions and residencies are written place first; fairs, awards and degrees name first.
  const placeFirst = category === "solo" || category === "group" || category === "residency";
  return <form className="cv-entry-form" onSubmit={(event) => { event.preventDefault(); setTried(true); if (!errors.length && (!draft.externalUrl || safeExternalUrl(draft.externalUrl))) onSave(draft); }}>
    <div className="cv-fields cv-fields-date">
      <label>{tx(locale, "Year", "연")}<b> *</b><input inputMode="numeric" maxLength={4} value={draft.year} onChange={(event) => set({ year: event.target.value.replace(/\D/g, "") })} placeholder="2026" autoFocus />{show("year")}</label>
      <label>{tx(locale, "Month (recommended)", "월 (권장)")}<select value={draft.month || ""} onChange={(event) => set({ month: event.target.value || undefined })}><option value="">—</option>{months.map((month) => <option key={month} value={month}>{Number(month)}</option>)}</select>{show("month")}</label>
      <label>{tx(locale, "Day (optional)", "일 (선택)")}<select value={draft.day || ""} onChange={(event) => set({ day: event.target.value || undefined })}><option value="">—</option>{days.map((day) => <option key={day} value={day}>{Number(day)}</option>)}</select>{show("day")}</label>
    </div>
    {warnings.includes("month") && <p className="cv-entry-soft">{tx(locale, "Adding the month keeps shows in the right order within a year.", "월을 넣으면 같은 해 안에서 순서가 정확해져요.")}</p>}
    <div className="cv-fields">{placeFirst ? <>{venueField}{titleField}</> : <>{titleField}{venueField}</>}</div>
    <div className="cv-fields">
      <label>{tx(locale, "City", "도시")}<input value={draft.city || ""} onChange={(event) => set({ city: event.target.value, location: undefined })} placeholder="Seoul" /></label>
      <label>{tx(locale, "Country", "국가")}<input value={draft.country || ""} onChange={(event) => set({ country: event.target.value, location: undefined })} placeholder="Korea" /></label>
    </div>
    <div className="cv-fields"><label>{tx(locale, "Link for your artist page (optional)", "작가 페이지용 링크 (선택)")}<input type="url" value={draft.externalUrl || ""} onChange={(event) => set({ externalUrl: event.target.value || undefined })} placeholder="https://" />{tried && draft.externalUrl && !safeExternalUrl(draft.externalUrl) && <small className="cv-field-error">{tx(locale, "Use an address starting with http:// or https://.", "http:// 또는 https://로 시작하는 주소를 넣어 주세요.")}</small>}</label></div>
    {!draft.city && !draft.country && draft.location && <p className="cv-entry-soft">{tx(locale, `Saved earlier as “${draft.location}”. Split it into city and country when you can.`, `예전에 “${draft.location}”로 저장됐어요. 도시와 국가로 나눠 주세요.`)}</p>}
    {category === "solo" && <div className="cv-solo-flags">
      <label className="cv-check"><input type="checkbox" checked={Boolean(draft.invitational)} onChange={(event) => set({ invitational: event.target.checked || undefined })} /> {tx(locale, "Invitational show — printed as “(Invitational)”", "초대전 — CV에 “(초대)/(Invitational)”로 표시")}</label>
      <span className="cv-placeholder-row"><span>{tx(locale, "Gallery confirmation", "갤러리 확인")}</span><button type="button" disabled>{tx(locale, "Coming soon", "준비 중")}</button></span>
    </div>}
    <div className="cv-form-actions"><button type="submit" className="button cv-primary">{tx(locale, "Done", "완료")}</button><button type="button" className="text-link" onClick={onCancel}><X size={14} /> {tx(locale, "Cancel", "취소")}</button></div>
  </form>;
}

function SettingsCard({ locale, settings, paid, onChange }: { locale: Locale; settings: CvSettings; paid: boolean; onChange: (values: Partial<CvSettings>) => void }) {
  const resolved = resolveCvSettings(settings, paid);
  return <section className="cv-card">
    <h2>{tx(locale, "Look", "출력 설정")}</h2>
    <div className="cv-fields">
      <label>{tx(locale, "Invitational mark", "초대 표기")}<select value={resolved.language} onChange={(event) => onChange({ language: event.target.value === "ko" ? "ko" : "en" })}><option value="en">(Invitational)</option><option value="ko">(초대)</option></select></label>
      <label>{tx(locale, "Font", "글꼴")}{!paid && <small> · {tx(locale, "members", "멤버십")}</small>}<select value={resolved.font} disabled={!paid} onChange={(event) => onChange({ font: event.target.value as CvSettings["font"] })}>{cvFonts.map((font) => <option key={font.id} value={font.id}>{font[locale]}</option>)}</select></label>
    </div>
    <label className="cv-check"><input type="checkbox" disabled={!paid} checked={resolved.hideFooter} onChange={(event) => onChange({ hideFooter: event.target.checked })} /> {tx(locale, "Leave out the U.A.U footer", "U.A.U 푸터 빼기")}{!paid && <small> · {tx(locale, "members", "멤버십")}</small>}</label>
    {!paid && <p className="cv-card-note">{tx(locale, "Members can change the font and leave out the footer.", "멤버는 글꼴을 바꾸고 푸터를 뺄 수 있어요.")} <Link className="text-link" href="/membership">{tx(locale, "Membership", "멤버십 보기")}</Link></p>}
  </section>;
}

function GroupPicker({ locale, entries, language, onDone, onClose }: { locale: Locale; entries: CvEntry[]; language: "en" | "ko"; onDone: (ids: Set<string>) => void; onClose: () => void }) {
  const group = entries.filter((entry) => cvCategoryOf(entry) === "group").sort((a, b) => cvSortKey(b).localeCompare(cvSortKey(a)));
  const [chosen, setChosen] = useState(() => new Set(group.filter((entry) => entry.selected).map((entry) => entry.id)));
  const toggle = (id: string) => setChosen((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id); else if (next.size < groupSelectionLimit) next.add(id);
    return next;
  });
  return <div className="cv-select">
    <div className="cv-select-head"><h2>{tx(locale, "Selected group exhibitions", "Selected 단체전 고르기")}</h2><button type="button" onClick={onClose} aria-label={tx(locale, "Close", "닫기")}><X size={18} /></button></div>
    <p>{tx(locale, `You have ${group.length} group shows. Choose up to ${groupSelectionLimit} for the CV; the rest stay saved. If you choose none, the newest ${groupSelectionLimit} are printed.`, `단체전이 ${group.length}개예요. CV에 넣을 전시를 ${groupSelectionLimit}개까지 골라 주세요. 나머지도 저장은 돼요. 고르지 않으면 최근 ${groupSelectionLimit}개가 나가요.`)}</p>
    <p className="cv-select-count">{chosen.size} / {groupSelectionLimit}</p>
    <ul>{group.map((entry) => <li key={entry.id}><label className="cv-check"><input type="checkbox" checked={chosen.has(entry.id)} disabled={!chosen.has(entry.id) && chosen.size >= groupSelectionLimit} onChange={() => toggle(entry.id)} /> <span className="cv-entry-date">{entry.year}</span> {formatCvLine(entry, { language })}</label></li>)}</ul>
    <div className="cv-form-actions"><button type="button" className="button cv-primary" onClick={() => onDone(chosen)}>{tx(locale, "Use these", "이대로 쓰기")}</button><button type="button" className="text-link" onClick={() => setChosen(new Set())}>{tx(locale, "Clear", "모두 해제")}</button></div>
  </div>;
}
