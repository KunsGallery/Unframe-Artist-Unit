"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { formatWorkSize, withWorkSize } from "../artist/artist-intake";
import { tx, type Locale } from "../i18n-shared";
import type { ArtistSiteWork, RoomScene as SavedRoomScene } from "../profile";
import { RoomScene } from "./room-scene";
import { hang, isTall, matchPhoto, roomImage, roomKinds, roomPicture, rooms, roomsFor, roomStyles, savedScene, wallSize, type RoomKind, type RoomStyle, type WorkSize } from "./rooms";
import { formatSize, sceneFormats, type SceneExport, type SceneFormat, type SceneQuality } from "./scene-formats";

const sourceOf = (work: ArtistSiteWork) => work.displayImageUrl || work.imageUrl || "";

/** The hanging size, once the photo has loaded and its shape agrees with the stated size. */
function useHangingSize(work: ArtistSiteWork) {
  const src = sourceOf(work);
  const size = wallSize(withWorkSize(work));
  const [photo, setPhoto] = useState({ src: "", ratio: 0 });
  const known = Boolean(size);
  useEffect(() => {
    if (!src || !known) return;
    let active = true;
    const image = new Image();
    image.onload = () => { if (active && image.naturalHeight) setPhoto({ src, ratio: image.naturalWidth / image.naturalHeight }); };
    image.src = src;
    return () => { active = false; };
  }, [src, known]);
  const loaded = Boolean(size) && photo.src === src && photo.ratio > 0;
  return { src, size: loaded && size ? matchPhoto(size, photo.ratio) : null, mismatch: loaded && size ? !matchPhoto(size, photo.ratio) : false };
}

/**
 * "공간에 걸어 보기". With onPin it is the artist's editor, which can keep one scene.
 * paid is the artist's membership: it opens the member rooms and the social sizes,
 * for the artist and for visitors looking at the artist's works.
 */
export function RoomPreview({ work, artist, locale, paid = false, onPin }: { work: ArtistSiteWork; artist: string; locale: Locale; paid?: boolean; onPin?: (scene: SavedRoomScene | null) => void }) {
  const { src, size, mismatch } = useHangingSize(work);
  const [open, setOpen] = useState(false);
  const pinned = savedScene(work.roomScene);
  const fits = size ? roomsFor(paid).some((room) => hang(room, size)) : false;

  if (onPin && mismatch) return <p className="room-preview-hint">{tx(locale, "The photo has a different shape from the size, so it cannot be shown in a room. Crop the photo to the work, or check the size.", "사진 비율이 작품 크기와 달라서 공간에 걸어 볼 수 없어요. 작품만 보이게 사진을 자르거나 크기를 확인해 주세요.")}</p>;
  if (onPin && size && !fits && rooms.some((room) => hang(room, size))) return <p className="room-preview-hint">{tx(locale, "This work fits only the larger member rooms.", "이 작품은 멤버 전용인 큰 공간에만 걸 수 있어요.")} <Link className="text-link" href="/membership">{tx(locale, "See membership", "멤버십 보기")}</Link></p>;
  if (onPin && size && !fits) return <p className="room-preview-hint">{tx(locale, "This work is larger than the rooms we have.", "준비된 공간보다 큰 작품이라 걸어 볼 수 없어요.")}</p>;
  if (!size || !fits) return null;
  return <div className="room-preview-start">
    <button type="button" className="button button-outline" onClick={() => setOpen(true)}>{tx(locale, "See it in a room", "공간에 걸어 보기")}</button>
    {onPin && pinned && <p>{tx(locale, "A scene is on the work page.", "작품 페이지에 장면이 붙어 있어요.")} <button type="button" className="text-link" onClick={() => onPin(null)}>{tx(locale, "Remove", "떼기")}</button></p>}
    {open && <RoomDialog work={work} artist={artist} src={src} size={size} start={pinned} locale={locale} paid={paid} onPin={onPin} onClose={() => setOpen(false)} />}
  </div>;
}

function RoomDialog({ work, artist, src, size, start, locale, paid, onPin, onClose }: { work: ArtistSiteWork; artist: string; src: string; size: WorkSize; start: SavedRoomScene | null; locale: Locale; paid: boolean; onPin?: (scene: SavedRoomScene) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  // The artist sees the member rooms locked, as a reason to join; visitors see only what opens.
  const choices = (onPin ? rooms : roomsFor(paid)).map((room) => ({ room, locked: Boolean(room.paid && !paid), fits: Boolean(hang(room, size)), hanging: room.paid && !paid ? null : hang(room, size) }));
  // "fits" shows the rooms the work hangs in; a kind shows that kind, with the ones that are too small greyed out.
  // Close upright walls first, as most works are seen best up close; whole rooms for scale.
  const [tall, setTall] = useState(() => choices.some((item) => item.fits && isTall(item.room)));
  const [kind, setKind] = useState<RoomKind | "fits">("fits");
  const [style, setStyle] = useState<RoomStyle | "">("");
  const ofShape = choices.filter((item) => isTall(item.room) === tall);
  const shown = ofShape.filter((item) => (kind === "fits" ? item.fits : item.room.kind === kind) && (!style || item.room.style === style));
  const kindsHere = roomKinds.filter((item) => ofShape.some((choice) => choice.room.kind === item.id));
  const stylesHere = roomStyles.filter((item) => ofShape.some((choice) => choice.room.style === item.id && (kind === "fits" ? choice.fits : choice.room.kind === kind)));
  const pickShape = (value: boolean) => { setTall(value); setKind("fits"); setStyle(""); };
  const [roomId, setRoomId] = useState(() => (choices.find((item) => item.hanging && item.room.id === start?.room) || choices.find((item) => item.hanging))!.room.id);
  const [center, setCenter] = useState<number | undefined>(start?.center);
  const [state, setState] = useState<"" | "saving" | "failed">("");
  const [format, setFormat] = useState<SceneFormat>("original");
  const [quality, setQuality] = useState<SceneQuality>("standard");
  const [what, setWhat] = useState<SceneExport>("mockup");
  const hanging = hang(rooms.find((room) => room.id === roomId)!, size, center)!;
  const label = formatWorkSize(withWorkSize(work));

  useEffect(() => { dialog.current?.showModal(); }, []);

  async function save() {
    setState("saving");
    try {
      const { sceneFile } = await import("./save-scene");
      const blob = await sceneFile(hanging, size, src, [work.title, artist, label].filter(Boolean).join(" · "), tx(locale, "Simulated placement · uau.unframe.kr", "가상 배치 이미지 · uau.unframe.kr"), paid ? format : "original", paid ? quality : "standard", what);
      const link = document.createElement("a"), url = URL.createObjectURL(blob);
      link.href = url; link.download = `${work.title.replace(/[\\/:*?"<>|]/g, " ").trim() || "work"}${what === "artwork" ? "" : `-${roomId}`}${format === "original" || !paid ? "" : `-${format.replace(":", "x")}`}.jpg`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      setState("");
    } catch { setState("failed"); }
  }

  return <dialog ref={dialog} className="room-dialog" aria-labelledby="room-dialog-title" onClose={onClose} onClick={(event) => { if (event.target === dialog.current) dialog.current?.close(); }}>
    <div className={`room-dialog-body${isTall(hanging.room) ? " is-tall" : ""}`}>
      <header><h2 id="room-dialog-title">{tx(locale, "See it in a room", "공간에 걸어 보기")}</h2><button type="button" className="room-dialog-close" aria-label={tx(locale, "Close", "닫기")} onClick={() => dialog.current?.close()}><X size={20} /></button></header>
      <RoomScene hanging={hanging} size={size} src={src} alt={tx(locale, `${work.title} on the wall: ${hanging.room.en}`, `${hanging.room.ko}에 건 ${work.title}`)} />
      <div className="room-dialog-controls">
      <p className="room-dialog-note">{label}. {tx(locale, "Shown to scale with the room. Simulated placement.", "방과 같은 비율로 맞춘 가상 배치 이미지예요.")}</p>
      <div className="room-filters">
        <div role="tablist" className="room-shapes" aria-label={tx(locale, "View", "보기")}>
          <button type="button" role="tab" aria-selected={tall} onClick={() => pickShape(true)}>{tx(locale, "Close walls", "가까운 벽")}</button>
          <button type="button" role="tab" aria-selected={!tall} onClick={() => pickShape(false)}>{tx(locale, "Whole rooms", "공간 전체")}</button>
        </div>
        <div role="group" aria-label={tx(locale, "Kind of room", "공간 종류")}>
          <button type="button" aria-pressed={kind === "fits"} onClick={() => setKind("fits")}>{tx(locale, "Rooms that fit the work", "작품에 맞는 공간")}</button>
          {kindsHere.map((item) => <button key={item.id} type="button" aria-pressed={kind === item.id} onClick={() => { setKind(item.id); if (style && !choices.some((choice) => choice.room.kind === item.id && choice.room.style === style)) setStyle(""); }}>{tx(locale, item.en, item.ko)}</button>)}
        </div>
        {stylesHere.length > 1 && <div role="group" aria-label={tx(locale, "Style", "스타일")}>
          <button type="button" aria-pressed={!style} onClick={() => setStyle("")}>{tx(locale, "All styles", "모든 스타일")}</button>
          {stylesHere.map((item) => <button key={item.id} type="button" aria-pressed={style === item.id} onClick={() => setStyle(item.id)}>{tx(locale, item.en, item.ko)}</button>)}
        </div>}
      </div>
      <fieldset className="room-choices"><legend>{tx(locale, `Room (${shown.length})`, `공간 (${shown.length}곳)`)}</legend>{shown.length === 0 && <p className="room-choices-empty">{tx(locale, "No room matches. Try another kind or style.", "조건에 맞는 공간이 없어요. 다른 종류나 스타일을 골라 보세요.")}</p>}{shown.map(({ room, locked, hanging: possible }) => <label key={room.id} className={possible ? "" : "is-off"}>
        <input type="radio" name="room" value={room.id} checked={room.id === roomId} disabled={!possible} onChange={() => { setRoomId(room.id); setCenter(undefined); }} />
        <img src={roomImage(room)} alt="" width={roomPicture(room).width} height={roomPicture(room).height} loading="lazy" /><span>{tx(locale, room.en, room.ko)}{locked ? <small>{tx(locale, "Members", "멤버 전용")}</small> : !possible && <small>{tx(locale, "Too small", "작품이 더 커요")}</small>}</span>
      </label>)}</fieldset>
      {hanging.max - hanging.min >= 2 && <label className="room-height"><span>{tx(locale, "Height", "거는 높이")}</span><input type="range" min={Math.ceil(hanging.min)} max={Math.floor(hanging.max)} step={1} value={Math.round(hanging.center)} aria-valuetext={tx(locale, `Centre ${Math.round(hanging.center)} cm from the floor`, `작품 중심이 바닥에서 ${Math.round(hanging.center)}cm`)} onChange={(event) => setCenter(Number(event.target.value))} /><output>{tx(locale, `Centre at ${Math.round(hanging.center)} cm`, `중심 ${Math.round(hanging.center)}cm`)}</output></label>}
      <fieldset className="room-formats"><legend>{tx(locale, "Save as", "저장할 것")}</legend>
        {([["mockup", "Mock-up", "목업"], ["artwork", "Work only", "작품만"]] as const).map(([id, en, ko]) => <label key={id}><input type="radio" name="scene-what" value={id} checked={what === id} onChange={() => setWhat(id)} /><span>{tx(locale, en, ko)}</span></label>)}
      </fieldset>
      {(paid || onPin) && <fieldset className="room-formats"><legend>{tx(locale, "Image size", "저장 비율")}</legend>{sceneFormats.map((item) => {
        const off = item.id !== "original" && !paid;
        return <label key={item.id} className={off ? "is-off" : ""}><input type="radio" name="scene-format" value={item.id} checked={format === item.id} disabled={off} onChange={() => setFormat(item.id)} /><span>{tx(locale, item.en, item.ko)}</span></label>;
      })}{!paid && <Link className="text-link" href="/membership">{tx(locale, `Members get all ${rooms.length} rooms, every size and high quality`, `멤버는 공간 ${rooms.length}곳 전체와 모든 비율·고화질 저장까지`)}</Link>}</fieldset>}
      {paid && <label className="room-quality"><span>{tx(locale, "Quality", "화질")}</span><select value={quality} onChange={(event) => setQuality(event.target.value as SceneQuality)}>
        {(["standard", "high"] as const).map((id) => { const px = formatSize(format, id, roomPicture(hanging.room)); return <option key={id} value={id}>{tx(locale, id === "high" ? "High" : "Standard", id === "high" ? "고화질" : "표준")}{what === "mockup" ? ` (${px.width} × ${px.height})` : ""}</option>; })}
      </select></label>}
      <div className="room-dialog-actions">
        {onPin && <button type="button" className="button button-blue" onClick={() => { onPin({ room: roomId, center: Math.round(hanging.center) }); dialog.current?.close(); }}>{tx(locale, "Put on the work page", "작품 페이지에 붙이기")}</button>}
        <button type="button" className="button button-outline" disabled={state === "saving"} onClick={() => void save()}>{state === "saving" ? tx(locale, "Saving…", "저장하는 중…") : tx(locale, "Save image", "이미지 저장")}</button>
        {state === "failed" && <p role="alert">{tx(locale, "The image was not saved. Please try again.", "이미지를 저장하지 못했어요. 다시 시도해 주세요.")}</p>}
      </div>
      </div>
    </div>
  </dialog>;
}

/** The scene the artist chose, shown on the public work page. */
export function PinnedRoom({ work, locale }: { work: ArtistSiteWork; locale: Locale }) {
  const { src, size } = useHangingSize(savedScene(work.roomScene) ? work : { ...work, sizeHeight: "", sizeWidth: "", dimensions: "" });
  const scene = savedScene(work.roomScene);
  const hanging = scene && size ? hang(rooms.find((room) => room.id === scene.room)!, size, scene.center) : null;
  if (!hanging || !size) return null;
  return <section className="pinned-room"><h2>{tx(locale, "In a room", "공간에 건 모습")}</h2>
    <figure><RoomScene hanging={hanging} size={size} src={src} alt={tx(locale, `${work.title} on the wall: ${hanging.room.en}`, `${hanging.room.ko}에 건 ${work.title}`)} />
      <figcaption>{tx(locale, "Simulated placement, shown to scale with the room.", "가상 배치 이미지예요. 작품 크기를 방과 같은 비율로 맞췄어요.")}</figcaption></figure></section>;
}
