// Firestore reads and writes for the fair desk. Takes the Firestore instance so
// the rules test can run the same code the browser runs.
import { addDoc, collection, deleteDoc, doc, getDoc, getDocs, query, runTransaction, serverTimestamp, setDoc, updateDoc, where, writeBatch, type Firestore, type Timestamp } from "firebase/firestore";
import { contactKey, inquiryDailyCap, kstDayNumber, applicationStatuses, exhibitStatuses, paymentStatuses, publicExhibitor, readyToPublish, withSoldMarks, type FairApplication, type FairDesk, type FairInquiry, type FairNotice, type PublicExhibitor, type SaleEntry } from "./model";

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
    deadlines: Array.isArray(data.deadlines) ? data.deadlines.map((item: Record<string, unknown>) => ({ id: text(item?.id), kind: item?.kind === "exhibits" ? "exhibits" as const : "custom" as const, label: text(item?.label), due: text(item?.due) })) : [],
    floorPlan: { imageUrl: text((data.floorPlan as Record<string, unknown> | undefined)?.imageUrl), aspect: Number((data.floorPlan as Record<string, unknown> | undefined)?.aspect) || 0.62 },
    booths: Array.isArray(data.booths) ? data.booths.map((item: Record<string, unknown>) => ({ id: text(item?.id), number: text(item?.number), x: Number(item?.x) || 0, y: Number(item?.y) || 0, w: Number(item?.w) || 6, h: Number(item?.h) || 6 })) : [],
    schedule: Array.isArray(data.schedule) ? data.schedule.map((item: Record<string, unknown>) => ({ id: text(item?.id), label: text(item?.label), date: text(item?.date), time: text(item?.time) })) : [],
  };
}

const isoTime = (value: unknown) => (value && typeof (value as Timestamp).toDate === "function" ? (value as Timestamp).toDate().toISOString() : "");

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
    loadInSlot: text(data.loadInSlot),
    doneDeadlines: Array.isArray(data.doneDeadlines) ? data.doneDeadlines.filter((item): item is string => typeof item === "string") : [],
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
      await setDoc(doc(db, "fair_applications", appId(app.fairId, app.uid)), { ...appData(app), status: "received", paymentStatus: "unpaid", boothNumber: "", exhibitStatus: "none", revisionNote: "", artists: [], works: [], loadInSlot: "", doneDeadlines: [], createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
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

    async markDeadlines(app: FairApplication, doneDeadlines: string[]) {
      await updateDoc(doc(db, "fair_applications", appId(app.fairId, app.uid)), { doneDeadlines, updatedAt: serverTimestamp() });
    },

    async applications(fairId: string) {
      const snapshot = await getDocs(query(collection(db, "fair_applications"), where("fairId", "==", fairId)));
      return snapshot.docs.map(item => asApplication(item.data()));
    },

    async decide(app: FairApplication, patch: Partial<Pick<FairApplication, "status" | "paymentStatus" | "boothNumber" | "exhibitStatus" | "revisionNote" | "loadInSlot">>) {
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
      // Keep "sold" marks a gallery set on its own public booth; the committee can't see the sale itself.
      const soldBefore = new Map(existing.docs.map(item => [item.id, new Set(((item.data().works || []) as PublicExhibitor["works"]).filter(work => work.status === "sold").map(work => work.id))]));
      ready.forEach(app => {
        const id = appId(desk.id, app.uid);
        const sold = soldBefore.get(id) ?? new Set<string>();
        const copy = publicExhibitor(app);
        copy.works = copy.works.map(work => sold.has(work.id) ? { ...work, status: "sold", priceLabel: "" } : work);
        batch.set(doc(db, "fair_exhibitors", id), { ...copy, updatedAt: serverTimestamp() });
      });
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

    // ---- Notices: the committee writes, confirmed galleries read ----
    async notices(fairId: string) {
      const snapshot = await getDocs(query(collection(db, "fair_notices"), where("fairId", "==", fairId)));
      return snapshot.docs.map(item => ({ id: item.id, fairId, title: String(item.data().title || ""), body: String(item.data().body || ""), createdAt: isoTime(item.data().createdAt) }) as FairNotice)
        .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
    },

    async postNotice(fairId: string, title: string, body: string) {
      await addDoc(collection(db, "fair_notices"), { fairId, title, body, createdAt: serverTimestamp() });
    },

    async deleteNotice(id: string) {
      await deleteDoc(doc(db, "fair_notices", id));
    },

    // ---- Inquiries from QR pages: anyone sends, only the gallery reads ----
    /** One message per contact per work, up to the booth's daily limit. Returns "sent", "duplicate" or "full". */
    async sendInquiry(input: Omit<FairInquiry, "id" | "createdAt" | "contactKey">): Promise<"sent" | "duplicate" | "full"> {
      const key = contactKey(input.contact);
      const id = `${input.fairId}__${input.galleryUid}__${input.workId}__${key}`;
      const counterRef = doc(db, "fair_inquiry_counts", `${input.fairId}__${input.galleryUid}`);
      const inquiryRef = doc(db, "fair_inquiries", id);
      try {
        return await runTransaction(db, async transaction => {
          const counter = await transaction.get(counterRef);
          const today = kstDayNumber();
          const count = counter.exists() && counter.data().day === today ? Number(counter.data().count) || 0 : 0;
          if (count >= inquiryDailyCap) return "full" as const;
          transaction.set(inquiryRef, { ...input, contactKey: key, createdAt: serverTimestamp() });
          transaction.set(counterRef, { day: today, count: count + 1, last: id });
          return "sent" as const;
        });
      } catch (error) {
        // The same contact already asked about this work: the existing message can't be overwritten.
        if ((error as { code?: string })?.code === "permission-denied") return "duplicate";
        throw error;
      }
    },

    async myInquiries(fairId: string, uid: string) {
      const snapshot = await getDocs(query(collection(db, "fair_inquiries"), where("galleryUid", "==", uid), where("fairId", "==", fairId)));
      return snapshot.docs.map(item => ({ id: item.id, ...(item.data() as Omit<FairInquiry, "id" | "createdAt">), createdAt: isoTime(item.data().createdAt) }) as FairInquiry)
        .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
    },

    // ---- Private sale records: only the gallery reads and writes ----
    async mySales(fairId: string, uid: string): Promise<SaleEntry[]> {
      const snapshot = await getDoc(doc(db, "fair_sales", appId(fairId, uid)));
      return snapshot.exists() && Array.isArray(snapshot.data().entries) ? snapshot.data().entries as SaleEntry[] : [];
    },

    async saveSales(fairId: string, uid: string, entries: SaleEntry[]) {
      await setDoc(doc(db, "fair_sales", appId(fairId, uid)), { fairId, uid, entries, updatedAt: serverTimestamp() });
    },

    /** The gallery refreshes its own public booth: works as submitted, sold ones marked sold without an amount. */
    async refreshMyBooth(app: FairApplication, entries: SaleEntry[]) {
      const works = withSoldMarks(publicExhibitor(app).works, entries);
      await updateDoc(doc(db, "fair_exhibitors", appId(app.fairId, app.uid)), { works, updatedAt: serverTimestamp() });
    },

    async exhibitor(fairId: string, uid: string) {
      const snapshot = await getDoc(doc(db, "fair_exhibitors", appId(fairId, uid)));
      return snapshot.exists() ? snapshot.data() as PublicExhibitor : null;
    },
  };
}
