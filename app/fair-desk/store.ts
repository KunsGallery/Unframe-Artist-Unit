// Firestore reads and writes for the fair desk. Takes the Firestore instance so
// the rules test can run the same code the browser runs.
import { collection, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where, writeBatch, type Firestore } from "firebase/firestore";
import { applicationStatuses, exhibitStatuses, paymentStatuses, publicExhibitor, readyToPublish, type FairApplication, type FairDesk, type PublicExhibitor } from "./model";

const appId = (fairId: string, uid: string) => `${fairId}__${uid}`;

function deskData(desk: FairDesk) {
  const { id: _id, ...rest } = desk;
  return rest;
}

function appData(app: FairApplication) {
  const { id: _id, ...rest } = app;
  return rest;
}

function asDesk(id: string, data: Record<string, unknown>): FairDesk {
  const text = (value: unknown) => (typeof value === "string" ? value : "");
  const pair = (value: unknown) => ({ ko: text((value as Record<string, unknown> | undefined)?.ko), en: text((value as Record<string, unknown> | undefined)?.en) });
  return {
    id, ownerUid: text(data.ownerUid),
    staffEmails: Array.isArray(data.staffEmails) ? data.staffEmails.filter((item): item is string => typeof item === "string") : [],
    title: pair(data.title), city: text(data.city), venue: text(data.venue),
    startDate: text(data.startDate), endDate: text(data.endDate), applyCloses: text(data.applyCloses),
    notice: pair(data.notice),
    boothTypes: Array.isArray(data.boothTypes) ? data.boothTypes.map((item: Record<string, unknown>) => ({ id: text(item?.id), name: text(item?.name), size: text(item?.size), fee: text(item?.fee) })) : [],
    contactEmail: text(data.contactEmail), rulesUrl: text(data.rulesUrl),
    published: data.published === true, applicationsOpen: data.applicationsOpen === true, exhibitorsPublished: data.exhibitorsPublished === true,
  };
}

function asApplication(data: Record<string, unknown>): FairApplication {
  const text = (value: unknown) => (typeof value === "string" ? value : "");
  const g = (data.gallery || {}) as Record<string, unknown>;
  const pick = <T extends string>(value: unknown, list: readonly T[], fallback: T) => (list.includes(value as T) ? (value as T) : fallback);
  return {
    id: text(data.uid), fairId: text(data.fairId), uid: text(data.uid),
    gallery: { nameKo: text(g.nameKo), nameEn: text(g.nameEn), city: text(g.city), address: text(g.address), website: text(g.website), instagram: text(g.instagram), contactName: text(g.contactName), contactEmail: text(g.contactEmail), contactPhone: text(g.contactPhone) },
    boothTypeId: text(data.boothTypeId), history: text(data.history), message: text(data.message),
    status: pick(data.status, applicationStatuses, "received"),
    paymentStatus: pick(data.paymentStatus, paymentStatuses, "unpaid"),
    boothNumber: text(data.boothNumber),
    exhibitStatus: pick(data.exhibitStatus, exhibitStatuses, "none"),
    revisionNote: text(data.revisionNote),
    artists: Array.isArray(data.artists) ? (data.artists as FairApplication["artists"]) : [],
    works: Array.isArray(data.works) ? (data.works as FairApplication["works"]) : [],
  };
}

export function fairStore(db: Firestore) {
  return {
    async desk(id: string) {
      const snapshot = await getDoc(doc(db, "fair_desks", id));
      return snapshot.exists() ? asDesk(snapshot.id, snapshot.data()) : null;
    },

    async myDesks(uid: string, email?: string | null) {
      const found = new Map<string, FairDesk>();
      const owned = await getDocs(query(collection(db, "fair_desks"), where("ownerUid", "==", uid)));
      owned.forEach(item => found.set(item.id, asDesk(item.id, item.data())));
      if (email) {
        const staffed = await getDocs(query(collection(db, "fair_desks"), where("staffEmails", "array-contains", email.toLowerCase())));
        staffed.forEach(item => found.set(item.id, asDesk(item.id, item.data())));
      }
      return Array.from(found.values()).sort((a, b) => (b.startDate || "").localeCompare(a.startDate || ""));
    },

    async createDesk(desk: FairDesk) {
      await setDoc(doc(db, "fair_desks", desk.id), { ...deskData(desk), published: false, applicationsOpen: false, exhibitorsPublished: false, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    },

    async saveDesk(desk: FairDesk) {
      await updateDoc(doc(db, "fair_desks", desk.id), { ...deskData(desk), updatedAt: serverTimestamp() });
    },

    async myApplication(fairId: string, uid: string) {
      const snapshot = await getDoc(doc(db, "fair_applications", appId(fairId, uid)));
      return snapshot.exists() ? asApplication(snapshot.data()) : null;
    },

    async myApplications(uid: string) {
      const snapshot = await getDocs(query(collection(db, "fair_applications"), where("uid", "==", uid)));
      return snapshot.docs.map(item => asApplication(item.data()));
    },

    async apply(app: FairApplication) {
      await setDoc(doc(db, "fair_applications", appId(app.fairId, app.uid)), { ...appData(app), status: "received", paymentStatus: "unpaid", boothNumber: "", exhibitStatus: "none", revisionNote: "", artists: [], works: [], createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    },

    async saveDetails(app: FairApplication) {
      await updateDoc(doc(db, "fair_applications", appId(app.fairId, app.uid)), { gallery: app.gallery, boothTypeId: app.boothTypeId, history: app.history, message: app.message, updatedAt: serverTimestamp() });
    },

    async withdraw(app: FairApplication) {
      await updateDoc(doc(db, "fair_applications", appId(app.fairId, app.uid)), { status: "withdrawn", updatedAt: serverTimestamp() });
    },

    async saveExhibits(app: FairApplication, submit: boolean) {
      await updateDoc(doc(db, "fair_applications", appId(app.fairId, app.uid)), { artists: app.artists, works: app.works, exhibitStatus: submit ? "submitted" : "draft", updatedAt: serverTimestamp() });
    },

    async applications(fairId: string) {
      const snapshot = await getDocs(query(collection(db, "fair_applications"), where("fairId", "==", fairId)));
      return snapshot.docs.map(item => asApplication(item.data()));
    },

    async decide(app: FairApplication, patch: Partial<Pick<FairApplication, "status" | "paymentStatus" | "boothNumber" | "exhibitStatus" | "revisionNote">>) {
      await updateDoc(doc(db, "fair_applications", appId(app.fairId, app.uid)), { ...patch, updatedAt: serverTimestamp() });
    },

    async note(fairId: string, uid: string) {
      const snapshot = await getDoc(doc(db, "fair_notes", appId(fairId, uid)));
      return snapshot.exists() && typeof snapshot.data().note === "string" ? String(snapshot.data().note) : "";
    },

    async saveNote(fairId: string, uid: string, note: string) {
      await setDoc(doc(db, "fair_notes", appId(fairId, uid)), { note, updatedAt: serverTimestamp() });
    },

    /** Writes the public copy of every ready booth, removes the rest, then opens the page. */
    async publish(desk: FairDesk, apps: FairApplication[]) {
      const existing = await getDocs(query(collection(db, "fair_exhibitors"), where("fairId", "==", desk.id)));
      const batch = writeBatch(db);
      const ready = apps.filter(readyToPublish);
      const readyIds = new Set(ready.map(app => appId(desk.id, app.uid)));
      existing.docs.forEach(item => { if (!readyIds.has(item.id)) batch.delete(item.ref); });
      ready.forEach(app => batch.set(doc(db, "fair_exhibitors", appId(desk.id, app.uid)), { ...publicExhibitor(app), updatedAt: serverTimestamp() }));
      batch.update(doc(db, "fair_desks", desk.id), { exhibitorsPublished: true, updatedAt: serverTimestamp() });
      await batch.commit();
      return ready.length;
    },

    async unpublish(desk: FairDesk) {
      await updateDoc(doc(db, "fair_desks", desk.id), { exhibitorsPublished: false, updatedAt: serverTimestamp() });
    },

    async exhibitors(fairId: string) {
      const snapshot = await getDocs(query(collection(db, "fair_exhibitors"), where("fairId", "==", fairId), where("published", "==", true)));
      return snapshot.docs.map(item => item.data() as PublicExhibitor).sort((a, b) => a.boothNumber.localeCompare(b.boothNumber, undefined, { numeric: true }) || a.gallery.nameEn.localeCompare(b.gallery.nameEn));
    },
  };
}
