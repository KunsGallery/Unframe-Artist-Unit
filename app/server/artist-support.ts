import { randomUUID } from "node:crypto";
import { docSegment, eventId, feedbackAccess, kstTime, readApplication, readFeedback, readGuestTable, supportCollections as c, supportLimits as lim, supportRoles, val, type Data } from "../artist-support/model";
import type { SupportStore } from "./artist-support-store";

export class SupportInputError extends Error {
  constructor(public readonly status: number, public readonly code: string) { super(code); }
}
const fail = (status: number, code: string): never => { throw new SupportInputError(status, code); };
const checkText = (value: unknown, max: number, optional = false) => {
  const s = val(value).trim();
  if ((!optional && !s) || s.length > max || /[\u0000-\u0008\u000b-\u001f\u007f]/.test(s)) fail(400, "fields");
  return s;
};
function isEventId(value: unknown) { return eventId(value) ? value : fail(400, "fields"); }
function child(collection: string, value: unknown) { return docSegment(value) ? collection + "/" + value : fail(400, "fields"); }
function newEventId() { return randomUUID().replace(/-/g, ""); }

type Reader = Pick<SupportStore, "read">;
const artistDoc = (store: Reader, uid: string) => store.read(child("users", uid));
function canOperate(data: Data | null) {
  return data?.active === true && supportRoles.some(role => role === data.role);
}
async function operator(store: Reader, uid: string) {
  if (!canOperate(await store.read(child("admins", uid)))) fail(403, "staff");
}
async function eligibility(store: Reader, uid: string, profile: Data | null, now: Date) {
  const slug = profile?.publicSlug;
  const page = docSegment(slug) ? await store.read(child("public_profiles", slug)) : null;
  return feedbackAccess(profile, page?.ownerUid === uid ? page.membership : undefined, now);
}
function userName(profile: Data) { return (val(profile.artistName) || val(profile.displayName)).trim().slice(0, 120); }

export async function readArtistSupport(store: SupportStore, view: string, uid: string, tableId?: unknown, now = new Date()) {
  if (view === "tables") {
    const rows = await store.list(c.tables, { limit: 100, equal: { field: "published", value: true } });
    return { events: rows.filter(({ id, data }) => eventId(id) && data.published === true && Date.parse(val(data.startsAt)) >= now.getTime())
      .map(({ id, data }) => readGuestTable(id, data, now)).sort((a, b) => a.startsAt.localeCompare(b.startsAt)).slice(0, 30) };
  }
  if (!docSegment(uid)) fail(401, "signin");
  if (view === "feedback") {
    const profile = await artistDoc(store, uid);
    const access = await eligibility(store, uid, profile, now);
    const rows = await store.list(c.feedback, { limit: 100, equal: { field: "uid", value: uid } });
    return { access, requests: rows.filter(({ data }) => data.uid === uid).map(({ id, data }) => readFeedback(id, data)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)) };
  }
  if (view === "applications") {
    const artist = (await artistDoc(store, uid))?.accountType === "artist";
    const rows = await store.list(c.applications, { limit: 100, equal: { field: "uid", value: uid } });
    return { artist, applications: rows.filter(({ data }) => data.uid === uid)
      .map(({ id, data }) => ({ ...readApplication(id, data), eventTitle: val(data.eventTitle) }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)) };
  }
  if (view === "admin") {
    await operator(store, uid);
    const [feedback, tables] = await Promise.all([
      store.list(c.feedback, { limit: 100, equal: { field: "status", value: "received" } }),
      store.list(c.tables, { limit: 100, recent: true }),
    ]);
    return {
      requests: feedback.map(({ id, data }) => readFeedback(id, data, true)).sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
      events: tables.map(({ id, data }) => readGuestTable(id, data, now, true)),
    };
  }
  if (view === "review") {
    await operator(store, uid);
    const id = isEventId(tableId);
    const rows = await store.list(c.applications, { limit: 500, equal: { field: "eventId", value: id } });
    return { applications: rows.filter(({ data }) => data.eventId === id).map(({ id: app, data }) => readApplication(app, data, true)).sort((a, b) => a.createdAt.localeCompare(b.createdAt)), limited: rows.length === 500 };
  }
  return fail(400, "view");
}

export async function writeArtistSupport(store: SupportStore, action: string, uid: string, input: Data, now = new Date()) {
  if (!docSegment(uid)) fail(401, "signin");
  const instant = now.toISOString();
  if (action === "feedback") {
    const question = checkText(input.question, lim.question);
    const works = checkText(input.works, lim.works);
    const mode = ["written", "in_person"].includes(val(input.mode)) ? val(input.mode) : fail(400, "fields");
    return store.transaction(async tx => {
      const profile = (await artistDoc(tx, uid)) ?? {};
      const access = await eligibility(tx, uid, profile, now);
      if (access.state !== "eligible") return fail(403, access.state);
      const id = uid + "__" + access.term + "__" + access.slot;
      const path = child(c.feedback, id);
      if (await tx.read(path)) fail(409, "used");
      tx.write({ path, create: true, values: { uid, artistName: userName(profile), term: access.term, slot: access.slot, mode, question, works,
        status: "received", createdAt: instant, updatedAt: instant } });
      return { id };
    });
  }
  if (action === "apply") {
    const id = isEventId(input.eventId);
    const story = checkText(input.story, lim.story), question = checkText(input.question, lim.question);
    return store.transaction(async tx => {
      const user = await artistDoc(tx, uid);
      if (!user || user.accountType !== "artist") return fail(403, "not_artist");
      const event = (await tx.read(child(c.tables, id))) ?? fail(409, "closed");
      if (!readGuestTable(id, event, now).isOpen) return fail(409, "closed");
      const path = child(c.applications, id + "__" + uid);
      if (await tx.read(path)) fail(409, "applied");
      tx.write({ path, create: true, values: { uid, artistName: userName(user), eventId: id, eventTitle: val(event.title), story, question, status: "received", createdAt: instant, updatedAt: instant } });
      return { id };
    });
  }
  if (action === "answer") {
    const id = input.id;
    const path = child(c.feedback, id);
    const reply = checkText(input.reply, lim.reply);
    return store.transaction(async tx => {
      await operator(tx, uid);
      const entry = await tx.read(path);
      if (!entry || entry.status !== "received") fail(409, "not_pending");
      tx.write({ path, merge: true, values: { reply, status: "answered", respondedBy: uid, updatedAt: instant } });
      return { id };
    });
  }
  if (action === "save_table") {
    const exists = Boolean(input.id);
    const id = exists ? isEventId(input.id) : newEventId();
    const path = child(c.tables, id);
    const title = checkText(input.title, lim.title), guest = checkText(input.guest, lim.guest);
    const intro = checkText(input.intro, lim.intro, true), place = checkText(input.place, lim.place);
    const opensAt = kstTime(input.opensAt) ?? fail(400, "dates");
    const closesAt = kstTime(input.closesAt) ?? fail(400, "dates");
    const startsAt = kstTime(input.startsAt) ?? fail(400, "dates");
    if (!(opensAt < closesAt && closesAt < startsAt)) fail(400, "dates");
    const seats = typeof input.seats === "number" ? input.seats : 0;
    if (!Number.isInteger(seats) || seats < 1 || seats > 50) fail(400, "fields");
    return store.transaction(async tx => {
      await operator(tx, uid);
      const before = exists ? await tx.read(path) : null;
      if (exists && !before) fail(404, "missing");
      if (seats < Number(before?.selectedCount ?? 0)) fail(409, "capacity");
      const values = { title, guest, intro, place, opensAt, closesAt, startsAt, seats, updatedAt: instant, updatedBy: uid };
      tx.write(exists ? { path, merge: true, values } : { path, create: true, values: {
        ...values, createdAt: instant, published: false, closed: false, selectedCount: 0,
      } });
      return { id };
    });
  }
  if (action === "table_state") {
    const id = isEventId(input.id);
    const state = ["publish", "close", "hide"].includes(val(input.state)) ? val(input.state) : fail(400, "fields");
    const path = child(c.tables, id);
    return store.transaction(async tx => {
      await operator(tx, uid);
      const before = (await tx.read(path)) ?? fail(404, "missing");
      if (state === "publish" && !(val(before.closesAt) > instant && val(before.startsAt) > instant)) fail(409, "dates");
      tx.write({ path, merge: true, values: { ...(state === "hide" ? { published: false } :
        state === "close" ? { closed: true } : { published: true, closed: false }), updatedAt: instant, updatedBy: uid } });
      return { id };
    });
  }
  if (action === "decision") {
    const id = input.id;
    const path = child(c.applications, id);
    const status = ["selected", "not_selected"].includes(val(input.status)) ? val(input.status) : fail(400, "fields");
    const reply = checkText(input.reply, lim.decision, true);
    return store.transaction(async tx => {
      await operator(tx, uid);
      const entry = (await tx.read(path)) ?? fail(404, "missing");
      const tablePath = child(c.tables, isEventId(entry.eventId));
      const table = (await tx.read(tablePath)) ?? fail(404, "missing");
      const selectedCount = Math.max(0, Number(table.selectedCount ?? 0));
      const next = selectedCount + Number(status === "selected") - Number(entry.status === "selected");
      if (next > Number(table.seats)) fail(409, "capacity");
      tx.write({ path, merge: true, values: { status, reply, respondedBy: uid, updatedAt: instant } });
      if (next !== selectedCount) tx.write({ path: tablePath, merge: true, values: { selectedCount: next, updatedAt: instant } });
      return { id };
    });
  }
  return fail(400, "action");
}
