import { docSegment, eventId, feedbackAccess, kstTime, readApplication, readFeedback, readGuestTable, serverTime, supportCollections as c, supportLimits as lim, SupportError, supportRoles, val, type Data, type Flat, type SupportStore } from "./model";

// Runs in the browser. firestore.rules repeat every condition below and have the
// final say; the checks here choose the message to show. Documents that a
// transaction does not write are read outside it, because the rules look at them
// again when the write is committed.

const fail = (code: string): never => { throw new SupportError(code); };
const checkText = (value: unknown, max: number, optional = false) => {
  const s = val(value).trim();
  if ((!optional && !s) || s.length > max || /[\u0000-\u0008\u000b-\u001f\u007f]/.test(s)) fail("fields");
  return s;
};
function isEventId(value: unknown) { return eventId(value) ? value : fail("fields"); }
function child(collection: string, value: unknown) { return docSegment(value) ? collection + "/" + value : fail("fields"); }
function newEventId() { return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, "0")).join(""); }
const staffNote = (uid: string): Flat => ({ by: uid, at: serverTime });

type Reader = Pick<SupportStore, "read">;
const artistDoc = (store: Reader, uid: string) => store.read(child("users", uid));
function canOperate(data: Data | null) {
  return data?.active === true && supportRoles.some(role => role === data.role);
}
async function operator(store: Reader, uid: string) {
  if (!canOperate(await store.read(child("admins", uid)))) fail("staff");
}
async function eligibility(store: Reader, uid: string, profile: Data | null, now: Date) {
  const slug = profile?.publicSlug;
  // A page that belongs to someone else, or no longer exists, is refused by the rules.
  const page = docSegment(slug) ? await store.read(child("public_profiles", slug)).catch(error => {
    if (error instanceof SupportError && error.code === "denied") return null;
    throw error;
  }) : null;
  return feedbackAccess(profile, page?.ownerUid === uid ? page.membership : undefined, now);
}
// Stored exactly as on the account, which is what the rules compare it with.
function userName(profile: Data) { return val(profile.artistName).trim() ? val(profile.artistName) : val(profile.displayName); }

export async function readArtistSupport(store: SupportStore, view: string, uid: string, tableId?: unknown, now = new Date()) {
  if (view === "tables") {
    const rows = await store.list(c.tables, { limit: 100, equal: { field: "published", value: true } });
    return { events: rows.filter(({ id, data }) => eventId(id) && data.published === true && Date.parse(val(data.startsAt)) >= now.getTime())
      .map(({ id, data }) => readGuestTable(id, data, now)).sort((a, b) => a.startsAt.localeCompare(b.startsAt)).slice(0, 30) };
  }
  if (!docSegment(uid)) fail("signin");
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
  return fail("view");
}

export async function writeArtistSupport(store: SupportStore, action: string, uid: string, input: Data, now = new Date()) {
  if (!docSegment(uid)) fail("signin");
  if (action === "feedback") {
    const question = checkText(input.question, lim.question);
    const works = checkText(input.works, lim.works);
    const mode = ["written", "in_person"].includes(val(input.mode)) ? val(input.mode) : fail("fields");
    const profile = (await artistDoc(store, uid)) ?? {};
    const access = await eligibility(store, uid, profile, now);
    if (access.state !== "eligible") return fail(access.state);
    const id = uid + "__" + access.term + "__" + access.slot;
    const path = child(c.feedback, id);
    return store.transaction(async tx => {
      if (await tx.read(path)) fail("used");
      tx.write({ path, values: { uid, artistName: userName(profile), term: access.term, slot: access.slot, mode, question, works,
        status: "received", createdAt: serverTime, updatedAt: serverTime } });
      return { id };
    });
  }
  if (action === "apply") {
    const id = isEventId(input.eventId);
    const story = checkText(input.story, lim.story), question = checkText(input.question, lim.question);
    const user = await artistDoc(store, uid);
    if (!user || user.accountType !== "artist") return fail("not_artist");
    // An unpublished session is refused rather than missing.
    const event = (await store.read(child(c.tables, id)).catch(error => error instanceof SupportError && error.code === "denied" ? null : Promise.reject(error))) ?? fail("closed");
    if (!readGuestTable(id, event, now).isOpen) return fail("closed");
    const path = child(c.applications, id + "__" + uid);
    return store.transaction(async tx => {
      if (await tx.read(path)) fail("applied");
      tx.write({ path, values: { uid, artistName: userName(user), eventId: id, eventTitle: val(event.title), story, question, status: "received", createdAt: serverTime, updatedAt: serverTime } });
      return { id };
    });
  }
  if (action === "answer") {
    const id = input.id;
    const path = child(c.feedback, id);
    const reply = checkText(input.reply, lim.reply);
    await operator(store, uid);
    return store.transaction(async tx => {
      const entry = await tx.read(path);
      if (!entry || entry.status !== "received") fail("not_pending");
      tx.write({ path, merge: true, values: { reply, status: "answered", updatedAt: serverTime } });
      tx.write({ path: child(c.staff, id), values: staffNote(uid) });
      return { id };
    });
  }
  if (action === "save_table") {
    const exists = Boolean(input.id);
    const id = exists ? isEventId(input.id) : newEventId();
    const path = child(c.tables, id);
    const title = checkText(input.title, lim.title), guest = checkText(input.guest, lim.guest);
    const intro = checkText(input.intro, lim.intro, true), place = checkText(input.place, lim.place);
    const opensAt = new Date(kstTime(input.opensAt) ?? fail("dates"));
    const closesAt = new Date(kstTime(input.closesAt) ?? fail("dates"));
    const startsAt = new Date(kstTime(input.startsAt) ?? fail("dates"));
    if (!(opensAt < closesAt && closesAt < startsAt)) fail("dates");
    const seats = typeof input.seats === "number" ? input.seats : 0;
    if (!Number.isInteger(seats) || seats < 1 || seats > 50) fail("fields");
    await operator(store, uid);
    return store.transaction(async tx => {
      const note = child(c.staff, id);
      if (exists) {
        if (!await tx.read(path)) fail("missing");
        if (seats < Number((await tx.read(note))?.selectedCount ?? 0)) fail("capacity");
      }
      const values: Flat = { title, guest, intro, place, opensAt, closesAt, startsAt, seats, updatedAt: serverTime };
      tx.write(exists ? { path, merge: true, values } : { path, values: {
        ...values, createdAt: serverTime, published: false, closed: false,
      } });
      tx.write(exists ? { path: note, merge: true, values: staffNote(uid) } : { path: note, values: { ...staffNote(uid), selectedCount: 0 } });
      return { id };
    });
  }
  if (action === "table_state") {
    const id = isEventId(input.id);
    const state = ["publish", "close", "hide"].includes(val(input.state)) ? val(input.state) : fail("fields");
    const path = child(c.tables, id);
    await operator(store, uid);
    return store.transaction(async tx => {
      const before = (await tx.read(path)) ?? fail("missing");
      if (state === "publish" && !(Date.parse(val(before.closesAt)) > now.getTime())) fail("dates");
      tx.write({ path, merge: true, values: { ...(state === "hide" ? { published: false } :
        state === "close" ? { closed: true } : { published: true, closed: false }), updatedAt: serverTime } });
      tx.write({ path: child(c.staff, id), merge: true, values: staffNote(uid) });
      return { id };
    });
  }
  if (action === "decision") {
    const id = input.id;
    const path = child(c.applications, id);
    const status = ["selected", "not_selected"].includes(val(input.status)) ? val(input.status) : fail("fields");
    const reply = checkText(input.reply, lim.decision, true);
    await operator(store, uid);
    return store.transaction(async tx => {
      const entry = (await tx.read(path)) ?? fail("missing");
      const event = isEventId(entry.eventId);
      const table = (await store.read(child(c.tables, event))) ?? fail("missing");
      const tally = (await tx.read(child(c.staff, event))) ?? fail("missing");
      const selectedCount = Number(tally.selectedCount ?? 0);
      const next = selectedCount + Number(status === "selected") - Number(entry.status === "selected");
      if (next > Number(table.seats)) fail("capacity");
      tx.write({ path, merge: true, values: { status, reply, updatedAt: serverTime } });
      tx.write({ path: child(c.staff, id), values: staffNote(uid) });
      tx.write({ path: child(c.staff, event), merge: true, values: { ...staffNote(uid), selectedCount: next } });
      return { id };
    });
  }
  return fail("action");
}
