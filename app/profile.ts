"use client";

import { firestoreValues } from "./firestore-values";
import { CaptionDraftError, omitPrivateWorkCaptions, preservePrivateWorkCaptions, revisePrivateWorkCaption, type CaptionTarget } from "./artist/work-caption-draft";
import { useEffect, useState } from "react";
import { collection, doc, getDocs, onSnapshot, query, runTransaction, serverTimestamp, setDoc, where, type Timestamp } from "firebase/firestore";
import { db } from "./firebase-client";

export type UauAccountType = "artist" | "curator" | "gallery" | "collector" | "director" | "institution";
export type UauAccessStatus = "open" | "pending" | "approved" | "rejected";
export type RecommendationDigest = "realtime" | "weekly" | "monthly" | "off";
export type ArtistSiteTemplate = "gallery" | "editorial" | "archive";
export type ArtistSiteSection = "works" | "exhibitions" | "cv" | "about" | "studioArchive" | "inspiration";
export type ArtistSiteAccent = "blue" | "ink" | "clay";

export type ArtistVerificationStatus = "pending" | "approved" | "rejected";
export type ArtistFoundingStatus = "founding" | "regular";

export type ArtistSiteWork = {
  id: string;
  title: string;
  /** Only in users/{uid}. Explicitly confirmed by the owner; never publish this draft. */
  captionDraft?: string;
  year?: string;
  medium?: string;
  imageUrl?: string;
  dimensions?: string;
  displayImageUrl?: string;
  thumbnailImageUrl?: string;
  displayImageWidth?: number;
  thumbnailImageWidth?: number;
  /** Height, width and depth as typed in the profile wizard, e.g. "53". */
  sizeHeight?: string;
  sizeWidth?: string;
  sizeDepth?: string;
  sizeUnit?: "cm" | "mm";
  frame?: "framed" | "unframed" | "none";
  series?: string;
  saleStatus?: "available" | "sold" | "not-for-sale";
  /** KRW. Private: kept on users/{uid} and removed from the public copy. */
  salePrice?: number;
  /** The artist wants UNFRAME to sell this work. Private, like salePrice. */
  saleRequested?: boolean;
};

export type ArtistSiteExhibition = {
  id: string;
  year: string;
  /** "MM"; recommended so records sort within a year. */
  month?: string;
  /** "DD"; optional. */
  day?: string;
  category?: "education" | "solo" | "group" | "art-fair" | "award" | "residency";
  /** Full "YYYY-MM-DD", kept only when year, month and day are all known. */
  eventDate?: string;
  title: string;
  venue?: string;
  city?: string;
  country?: string;
  /** Older free-text "City, Country". */
  location?: string;
  externalUrl?: string;
  /** Solo show by invitation; printed as "(Invitational)" / "(초대)". */
  invitational?: boolean;
  /** Group show chosen for "Selected Group Exhibitions" when there are more than 15. */
  selected?: boolean;
  /** Reserved for gallery confirmation; nothing sets it yet. */
  galleryConfirmation?: "requested" | "confirmed";
  /** Gallery the artist says invited them; `invitational` waits for an admin. */
  invitedBy?: string;
  /** Gallery the artist showed with at an art fair. */
  gallery?: string;
  /** "YYYY-MM-DD", from the wizard's calendar. */
  endDate?: string;
  /** Id from the art fair list, once the fair is a known one. */
  fairId?: string;
  /** The fair name was not in the list; admins see it as an add request. */
  fairRequested?: boolean;
};

export type ArtistCvSettings = import("./artist/cv-document").CvSettings;

export type ArtistSiteArchiveEntry = { id: string; title: string; note: string; imageUrl?: string; videoUrl?: string };
export type ArtistInspiration = { id: string; title: string; creator?: string; kind?: string; url?: string; note?: string };

export type UauUserProfile = {
  uid: string;
  email?: string;
  displayName?: string;
  artistName?: string;
  accountType?: UauAccountType;
  /** A role change the owner asked for; an admin decides in /admin/access. */
  requestedAccountType?: UauAccountType;
  accessStatus?: UauAccessStatus;
  intentWords?: string[];
  collectorPreferences?: {
    media?: string[];
    materials?: string[];
    themes?: string[];
    regions?: string[];
  };
  recommendationDigest?: RecommendationDigest;
  recommendationOptIn?: boolean;
  country?: string;
  basedInCity?: string;
  bio?: string;
  artistStatement?: string;
  artistCv?: string;
  artistAudioUrl?: string;
  siteArchive?: ArtistSiteArchiveEntry[];
  siteInspirations?: ArtistInspiration[];
  collaborationOpen?: boolean;
  contactPurposes?: string[];
  practice?: string;
  websiteUrl?: string;
  profileImageUrl?: string;
  siteCoverImageUrl?: string;
  onboardingCompleted?: boolean;
  publicSlug?: string;
  siteTemplate?: ArtistSiteTemplate;
  siteSections?: ArtistSiteSection[];
  siteAccent?: ArtistSiteAccent;
  movingBanner?: import("./moving-banner").MovingBannerConfig;
  sitePublished?: boolean;
  uauArtistId?: string;
  foundingNumber?: number;
  foundingStatus?: ArtistFoundingStatus;
  verificationStatus?: ArtistVerificationStatus;
  invitationNumber?: number;
  invitationAcceptedAt?: Timestamp | null;
  verifiedAt?: Timestamp | null;
  approvedAt?: Timestamp | null;
  connectedAt?: Timestamp | null;
  siteWorks?: ArtistSiteWork[];
  siteExhibitions?: ArtistSiteExhibition[];
  /** Private CV page settings (name lines, birth year, font, footer). */
  cvSettings?: ArtistCvSettings;
  /** Private details from the profile wizard (real name, phone, review request). */
  artistIntake?: import("./artist/artist-intake").ArtistIntake;
  showExhibitions?: boolean;
  showCV?: boolean;
  showAbout?: boolean;
  language?: "en" | "ko";
  currency?: string;
  timezone?: string;
  updatedAt?: Timestamp | null;
};

export type ArtistMembership = {
  id: string;
  name?: string;
  verified?: boolean;
  applicationStatus?: "pending" | "approved" | "rejected";
  published?: boolean;
};

export type UauMembership = {
  id: string;
  active?: boolean;
  status?: "active" | "paused" | "cancelled";
  plan?: string;
};

export type PublicProfile = {
  slug: string;
  ownerUid: string;
  displayName: string;
  artistName?: string;
  accountType?: UauAccountType;
  country?: string;
  basedInCity?: string;
  practice?: string;
  bio?: string;
  websiteUrl?: string;
  /** Instagram handle, only when the artist marked it public. */
  instagram?: string;
  profileImageUrl?: string;
  siteCoverImageUrl?: string;
  siteTemplate: ArtistSiteTemplate;
  siteSections?: ArtistSiteSection[];
  siteAccent?: ArtistSiteAccent;
  movingBanner?: import("./moving-banner").MovingBannerConfig;
  showExhibitions: boolean;
  showCV: boolean;
  showAbout: boolean;
  published: boolean;
  isDemonstration?: boolean;
  membership?: import("./membership-seal").PaidMembership;
  uauArtistId?: string;
  foundingNumber?: number;
  foundingStatus?: ArtistFoundingStatus;
  verificationStatus?: ArtistVerificationStatus;
  invitationNumber?: number;
  verifiedAt?: Timestamp | null;
  siteWorks?: ArtistSiteWork[];
  siteExhibitions?: ArtistSiteExhibition[];
  artistStatement?: string;
  artistCv?: string;
  artistAudioUrl?: string;
  siteArchive?: ArtistSiteArchiveEntry[];
  siteInspirations?: ArtistInspiration[];
  collaborationOpen?: boolean;
  contactPurposes?: string[];
  /** Four activity marks, written by UNFRAME's activity calculation. */
  activityMarks?: { work?: boolean; steady?: boolean; meet?: boolean; community?: boolean; updatedAt?: string };
  /** Months ("YYYY-MM") UNFRAME chose this artist as editor pick. */
  editorPicks?: string[];
};

export const accountTypes: Array<{ value: UauAccountType; en: string; ko: string }> = [
  { value: "artist", en: "Artist", ko: "아티스트" },
  { value: "curator", en: "Curator", ko: "큐레이터" },
  { value: "gallery", en: "Gallery / project space", ko: "갤러리 / 프로젝트 스페이스" },
  { value: "collector", en: "Collector", ko: "컬렉터" },
  { value: "director", en: "Director / producer", ko: "디렉터 / 프로듀서" },
  { value: "institution", en: "Institution", ko: "기관" },
];

export function roleRequiresApproval(role?: UauAccountType | "") {
  return role === "curator" || role === "gallery" || role === "director" || role === "institution";
}

export function useUserProfile(uid?: string | null) {
  const [profile, setProfile] = useState<UauUserProfile | null>(null);
  const [loading, setLoading] = useState(Boolean(uid));

  useEffect(() => {
    if (!uid || !db) {
      setProfile(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    return onSnapshot(
      doc(db, "users", uid),
      (snapshot) => {
        setProfile(snapshot.exists() ? ({ uid, ...snapshot.data() } as UauUserProfile) : { uid });
        setLoading(false);
      },
      () => setLoading(false),
    );
  }, [uid]);

  return { profile, loading };
}

export function useArtistMembership(uid?: string | null) {
  const [artist, setArtist] = useState<ArtistMembership | null>(null);
  const [loading, setLoading] = useState(Boolean(uid));

  useEffect(() => {
    if (!uid || !db) {
      setArtist(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    const artistQuery = query(collection(db, "artists"), where("ownerUid", "==", uid));
    return onSnapshot(
      artistQuery,
      (snapshot) => {
        const first = snapshot.docs[0];
        setArtist(first ? ({ id: first.id, ...first.data() } as ArtistMembership) : null);
        setLoading(false);
      },
      () => setLoading(false),
    );
  }, [uid]);

  return { artist, loading };
}

export function useMembership(uid?: string | null) {
  const [membership, setMembership] = useState<UauMembership | null>(null);
  const [loading, setLoading] = useState(Boolean(uid));

  useEffect(() => {
    if (!uid || !db) {
      setMembership(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    const membershipQuery = query(collection(db, "memberships"), where("ownerUid", "==", uid));
    return onSnapshot(
      membershipQuery,
      (snapshot) => {
        const first = snapshot.docs[0];
        setMembership(first ? ({ id: first.id, ...first.data() } as UauMembership) : null);
        setLoading(false);
      },
      () => setLoading(false),
    );
  }, [uid]);

  return { membership, loading };
}

export async function saveUserProfile(uid: string, values: Partial<Omit<UauUserProfile, "uid">>) {
  if (!db) throw new Error("Firebase is not configured.");
  await setDoc(doc(db, "users", uid), firestoreValues({ ...values, updatedAt: serverTimestamp() }), { merge: true });
}

// Only this explicit, owner-confirmed action edits private per-work descriptions.
// It cannot change balances, artwork metadata, visibility, or the public copy.
export async function savePrivateWorkCaption(uid: string, target: CaptionTarget, caption: string) {
  if (!db) throw new Error("Firebase is not configured.");
  const firestore = db;
  const userRef = doc(firestore, "users", uid);
  await runTransaction(firestore, async (transaction) => {
    const snapshot = await transaction.get(userRef);
    const profile = snapshot.data();
    if (!profile || profile.accountType !== "artist") throw new CaptionDraftError("not-artist");
    const works = revisePrivateWorkCaption(Array.isArray(profile.siteWorks) ? profile.siteWorks as ArtistSiteWork[] : [], target, caption);
    transaction.update(userRef, { siteWorks: works, updatedAt: serverTimestamp() });
  });
}

export async function savePublicProfile(uid: string, slug: string, values: Omit<PublicProfile, "slug" | "ownerUid">) {
  if (!db) throw new Error("Firebase is not configured.");
  await setDoc(
    doc(db, "public_profiles", slug),
    firestoreValues({ ...withoutMembership(values), slug, ownerUid: uid, updatedAt: serverTimestamp() }),
    { merge: true },
  );
}

// Membership, activity marks and editor picks are set by the team. Editor forms may hold
// a stale copy, so never write them back.
export function withoutMembership<T extends object>(values: T): T {
  const copy = { ...values } as T & { membership?: unknown; activityMarks?: unknown; editorPicks?: unknown; siteWorks?: ArtistSiteWork[] };
  delete copy.membership;
  delete copy.activityMarks;
  delete copy.editorPicks;
  if (Array.isArray(copy.siteWorks)) copy.siteWorks = omitPrivateWorkCaptions(copy.siteWorks);
  return copy;
}

export async function saveProfileAndPublicSite(uid: string, slug: string, profileValues: Partial<Omit<UauUserProfile, "uid">>, publicValues: Omit<PublicProfile, "slug" | "ownerUid">) {
  if (!db) throw new Error("Firebase is not configured.");
  const firestore = db;
  const userRef = doc(firestore, "users", uid);
  const publicRef = doc(firestore, "public_profiles", slug);
  await runTransaction(firestore, async (transaction) => {
    const userSnapshot = await transaction.get(userRef);
    const previousSlug = userSnapshot.exists() && typeof userSnapshot.data().publicSlug === "string" ? userSnapshot.data().publicSlug as string : "";
    const previousRef = previousSlug && previousSlug !== slug ? doc(firestore, "public_profiles", previousSlug) : null;
    const currentPublic = await transaction.get(publicRef);
    const previousPublic = previousRef ? await transaction.get(previousRef) : null;
    if (currentPublic.exists() && currentPublic.data().ownerUid !== uid) throw new Error("This page address is already in use.");
    const works = profileValues.siteWorks && preservePrivateWorkCaptions(profileValues.siteWorks, userSnapshot.data()?.siteWorks);
    transaction.set(userRef, firestoreValues({ ...profileValues, ...(works ? { siteWorks: works } : {}), publicSlug: slug, updatedAt: serverTimestamp() }), { merge: true });
    transaction.set(publicRef, firestoreValues({ ...withoutMembership(publicValues), slug, ownerUid: uid, updatedAt: serverTimestamp() }), { merge: true });
    if (previousRef && previousPublic?.exists() && previousPublic.data().ownerUid === uid) transaction.delete(previousRef);
  });
}

// Saves CV records and settings. Records also go to the public page (the
// exhibitions row reads them); settings such as the birth year stay private.
export async function saveArtistCv(uid: string, publicSlug: string | undefined, entries: ArtistSiteExhibition[], settings: ArtistCvSettings) {
  if (!db) throw new Error("Firebase is not configured.");
  const firestore = db;
  const userRef = doc(firestore, "users", uid);
  const publicRef = publicSlug ? doc(firestore, "public_profiles", publicSlug) : null;
  await runTransaction(firestore, async (transaction) => {
    const current = publicRef ? await transaction.get(publicRef) : null;
    transaction.set(userRef, firestoreValues({ siteExhibitions: entries, cvSettings: settings, updatedAt: serverTimestamp() }), { merge: true });
    if (publicRef && current?.exists() && current.data().ownerUid === uid) transaction.set(publicRef, firestoreValues({ siteExhibitions: entries, updatedAt: serverTimestamp() }), { merge: true });
  });
}

// Saves one page of the profile wizard. Private details stay on users/{uid};
// the public page, if the artist already has one, gets only the public copy.
// The wizard never creates or publishes a public page by itself.
export async function saveArtistIntake(uid: string, publicSlug: string | undefined, profileValues: Partial<Omit<UauUserProfile, "uid">>, publicValues: Partial<Omit<PublicProfile, "slug" | "ownerUid">>) {
  if (!db) throw new Error("Firebase is not configured.");
  const firestore = db;
  const userRef = doc(firestore, "users", uid);
  const publicRef = publicSlug ? doc(firestore, "public_profiles", publicSlug) : null;
  await runTransaction(firestore, async (transaction) => {
    const current = publicRef ? await transaction.get(publicRef) : null;
    const userSnapshot = profileValues.siteWorks ? await transaction.get(userRef) : null;
    const works = profileValues.siteWorks && preservePrivateWorkCaptions(profileValues.siteWorks, userSnapshot?.data()?.siteWorks);
    transaction.set(userRef, firestoreValues({ ...profileValues, ...(works ? { siteWorks: works } : {}), updatedAt: serverTimestamp() }), { merge: true });
    if (publicRef && current?.exists() && current.data().ownerUid === uid && Object.keys(publicValues).length) transaction.set(publicRef, firestoreValues({ ...withoutMembership(publicValues), updatedAt: serverTimestamp() }), { merge: true });
  });
}

export async function createArtistApplication(uid: string, values: {
  name: string;
  artistName?: string;
  country: string;
  basedInCity: string;
  practice: string;
  bio?: string;
}) {
  if (!db) throw new Error("Firebase is not configured.");
  const owned = query(collection(db, "artists"), where("ownerUid", "==", uid));
  if (!(await getDocs(owned)).empty) return;

  try {
    await setDoc(doc(db, "artists", `crew-${uid}`), {
      ownerUid: uid,
      name: values.name,
      artistName: values.artistName || values.name,
      country: values.country,
      basedInCity: values.basedInCity,
      practice: values.practice,
      bio: values.bio || "",
      verified: false,
      applicationStatus: "pending",
      published: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if ((await getDocs(owned)).empty) throw error;
  }
}
