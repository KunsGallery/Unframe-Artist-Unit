"use client";

import { useEffect, useState } from "react";
import { ImagePlus } from "lucide-react";
import { auth } from "../../firebase-client";
import { tx, type Locale } from "../../i18n-shared";
import { MAX_ROOM_IMAGE_BYTES, privateImageKey } from "../../viewing/viewing-room-model";

export function PrivateRoomUpload({ assetKey, artistSlug, locale, available, disabled, onAttach, onUploading }: {
  assetKey?: string; artistSlug?: string; locale: Locale; available: boolean;
  disabled: boolean; onAttach: (key: string) => void; onUploading: (working: boolean) => void;
}) {
  const [preview, setPreview] = useState("");
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState("");
  const [previewFailed, setPreviewFailed] = useState(false);

  useEffect(() => {
    setPreview(""); setPreviewFailed(false);
    if (!assetKey || !auth?.currentUser) return;
    const activeUser = auth.currentUser;
    const cancel = new AbortController();
    let objectUrl = "";
    void activeUser.getIdToken().then(token => fetch("/api/viewing-room/image?" + new URLSearchParams({ own: assetKey }), {
      headers: { Authorization: `Bearer ${token}` }, cache: "no-store", referrerPolicy: "no-referrer", signal: cancel.signal,
    })).then(async response => {
      if (!response.ok) throw new Error();
      const blob = await response.blob();
      if (cancel.signal.aborted || auth?.currentUser?.uid !== activeUser.uid) return;
      objectUrl = URL.createObjectURL(blob);
      setPreview(objectUrl);
    }).catch(() => { if (!cancel.signal.aborted) setPreviewFailed(true); });
    return () => { cancel.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [assetKey]);

  async function upload(file?: File) {
    if (!file || !artistSlug || disabled || working || !available || !auth?.currentUser) return;
    setMessage("");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size <= 0 || file.size > MAX_ROOM_IMAGE_BYTES) {
      setMessage(tx(locale, "Choose a JPG, PNG or WebP under 3 MB.", "3MB 이내의 JPG, PNG, WebP 이미지를 골라주세요."));
      return;
    }
    const activeUser = auth.currentUser;
    setWorking(true); onUploading(true);
    try {
      const token = await activeUser.getIdToken();
      const result = await fetch("/api/viewing-room/upload?" + new URLSearchParams({ artist: artistSlug }), {
        method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": file.type },
        cache: "no-store", referrerPolicy: "no-referrer", body: file, signal: AbortSignal.timeout(12000),
      });
      const payload = result.ok ? await result.json() as { key?: string } : {};
      if (!privateImageKey(payload.key) || !payload.key) throw new Error();
      if (auth?.currentUser?.uid === activeUser.uid) onAttach(payload.key);
    } catch {
      setMessage(tx(locale, "Couldn't upload privately. No public upload was made.", "비공개 업로드를 완료하지 못했어요. 공개 주소로는 올리지 않았습니다."));
    } finally { setWorking(false); onUploading(false); }
  }

  return <div className="viewing-private-upload">
    {preview && <img src={preview} alt={tx(locale, "Private image preview", "비공개 이미지 미리보기")} />}
    {assetKey && !preview && <small>{previewFailed ? tx(locale, "Private preview unavailable. The file was not made public.", "비공개 미리보기를 불러오지 못했어요. 공개 이미지로 바뀌지는 않았습니다.") : tx(locale, "Loading private image…", "비공개 이미지를 불러오는 중…")}</small>}
    <label className="viewing-private-picker"><ImagePlus size={15} aria-hidden="true" /> {working ? tx(locale, "Uploading privately…", "비공개 업로드 중…") : tx(locale, "Upload a private image", "비공개 이미지 올리기")}
      <input type="file" accept="image/jpeg,image/png,image/webp" disabled={disabled || working || !available || !artistSlug}
        onChange={event => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ""; void upload(file); }} />
    </label>
    <small>{tx(locale, "JPG, PNG or WebP · up to 3 MB", "JPG, PNG, WebP · 최대 3MB")}</small>
    {message && <p className="admin-alert is-error" role="alert">{message}</p>}
  </div>;
}
