"use client";

import { useState } from "react";
import { formatWorkSize, frameLabels, previousSizes, previousValues, workProblems, type WorkFrame } from "../artist/artist-intake";
import type { Locale } from "../i18n-shared";
import type { ArtistSiteWork } from "../profile";
import { R2ImageUploader } from "./r2-image-uploader";
import { WorkSaleFields, type WorkSaleContext } from "./work-sale-fields";
import "../dashboard/start/start-wizard.css";

// The one form for an artwork, shared by 내 작품 and 프로필 채우기.
export type T = (ko: string, en: string) => string;

export const emptyWork = (): ArtistSiteWork => ({ id: Math.random().toString(36).slice(2, 10), title: "", year: "", medium: "", series: "", sizeHeight: "", sizeWidth: "", sizeDepth: "", sizeUnit: "cm", saleStatus: "available" });

const problemLabels: Record<string, [string, string]> = { title: ["제목", "title"], image: ["사진", "photo"], year: ["제작 연도(4자리)", "year (4 digits)"], medium: ["재료", "medium"], height: ["세로", "height"], width: ["가로", "width"], depth: ["깊이(숫자)", "depth (a number)"], frame: ["액자", "frame"] };

/** "아직 필요해요: 세로, 가로" */
export function workProblemText(problems: string[], t: T) {
  return problems.length ? t("아직 필요해요: ", "Still needed: ") + problems.map((key) => problemLabels[key] ? t(...problemLabels[key]) : key).join(", ") : "";
}

export function Field({ id, label, value, onChange, placeholder, required, inputMode, list }: { id: string; label: string; value: string; onChange: (value: string) => void; placeholder?: string; required?: boolean; inputMode?: "numeric" | "tel" | "decimal"; list?: string }) {
  return <div className="start-field"><label htmlFor={id}>{label}{required && <em> *</em>}</label><input id={id} value={value} inputMode={inputMode} list={list} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} /></div>;
}

export function Suggest({ items, onPick }: { items: { key: string; label: string; meta?: string }[]; onPick: (key: string) => void }) {
  if (!items.length) return null;
  return <ul className="start-suggest" role="listbox">{items.map((item) => <li key={item.key}><button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => onPick(item.key)}>{item.label}{item.meta && <small>{item.meta}</small>}</button></li>)}</ul>;
}

export function WorkFields({ t, draft, works, uid, sale, locale, onChange: set }: { t: T; draft: ArtistSiteWork; works: ArtistSiteWork[]; uid: string; sale: WorkSaleContext; locale: Locale; onChange: (patch: Partial<ArtistSiteWork>) => void }) {
  const [focus, setFocus] = useState<"" | "medium" | "series" | "size">("");
  const problems = workProblems(draft);
  const hint = (key: "medium" | "series") => focus === key ? previousValues(works.filter((work) => work.id !== draft.id), key, draft[key] || "").map((item) => ({ key: item.value, label: item.value, meta: t(`내 작품 ${item.count}점`, `${item.count} of my works`) })) : [];
  const sizes = focus === "size" ? previousSizes(works.filter((work) => work.id !== draft.id), draft.sizeHeight || "") : [];

  return <>
      <div className="wide"><R2ImageUploader value={draft.imageUrl} assetType="work" entityId={uid} label={t("작품 이미지", "Work image")} description={t("작품 전체가 보이는 고화질 사진", "A high-resolution photo of the whole work")} onChange={(url, variants) => set({ imageUrl: url, displayImageUrl: variants?.displayImageUrl || "", thumbnailImageUrl: variants?.thumbnailImageUrl || "", displayImageWidth: variants?.displayImageWidth || 0, thumbnailImageWidth: variants?.thumbnailImageWidth || 0 })} /></div>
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
  </>;
}
