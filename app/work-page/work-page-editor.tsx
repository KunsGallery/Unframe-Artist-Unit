"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { doc, onSnapshot, serverTimestamp, setDoc } from "firebase/firestore";
import { ArrowLeft, Check } from "lucide-react";
import { useAuth } from "../auth-provider";
import { db } from "../firebase-client";
import { useLanguage } from "../i18n-provider";
import { tx } from "../i18n-shared";
import type { ArtistSiteWork } from "../profile";
import type { DraftBody } from "../server/work-page-draft";
import { saleDecisionId, saleState, type SaleDecision } from "../work-sale";
import { composeScenes, cropPoint, loadImage } from "./mockups";
import { cleanCopy, cleanSettings, fitsHeldScene, isFlatWork, maxDrafts, missingCopy, pageFacts, pageSheets, photoMatchesSize, shippingLabels, type PageCopy, type PageImages, type PageSettings, type Pair, type ShippingMethod, type StoreProduct } from "./model";
import { previewDocument } from "./render";
import { StoreProductPanel } from "./store-product-panel";

type Loaded = { work: ArtistSiteWork | null; artist: string; decision?: SaleDecision };
type Scenes = Omit<PageImages, "crops">;
type Part = "hero" | "artist" | "work" | "closer" | "rooms" | "collect" | "sale" | "store";
const parts: { key: Part; en: string; ko: string }[] = [
  { key: "hero", en: "Opening", ko: "첫 화면" },
  { key: "artist", en: "Artist", ko: "작가 소개" },
  { key: "work", en: "The work", ko: "작품 설명" },
  { key: "closer", en: "Closer", ko: "가까이 보기" },
  { key: "rooms", en: "Rooms", ko: "공간" },
  { key: "collect", en: "Collecting", ko: "소장 이유 · 마무리" },
  { key: "sale", en: "Sale details", ko: "판매 정보" },
  { key: "store", en: "Store product", ko: "스토어 상품" },
];
const isPart = (value: string | null): value is Part => parts.some((item) => item.key === value);

export function WorkPageEditor({ ownerUid: given, workId, admin = false }: { ownerUid?: string; workId: string; admin?: boolean }) {
  const { user, loading } = useAuth();
  const { locale } = useLanguage();
  const ownerUid = admin ? given || "" : user?.uid || "";
  const id = ownerUid && workId ? saleDecisionId(ownerUid, workId) : "";
  const back = admin ? "/admin#work-sales" : "/dashboard/works";

  const [source, setSource] = useState<{ user?: Record<string, unknown> | null; decision?: SaleDecision | null }>({});
  const [copy, setCopy] = useState<PageCopy>(() => cleanCopy(null));
  const [settings, setSettings] = useState<PageSettings>(() => cleanSettings(null));
  const [status, setStatus] = useState<"draft" | "ready">("draft");
  const [drafts, setDrafts] = useState(0);
  const [product, setProduct] = useState<StoreProduct | null>(null);
  const [role, setRole] = useState("");
  const [pageLoaded, setPageLoaded] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [art, setArt] = useState<HTMLImageElement | null>(null);
  const [scenes, setScenes] = useState<Scenes | null>(null);
  const [crops, setCrops] = useState<string[]>([]);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [photoFailed, setPhotoFailed] = useState(false);
  const [spot, setSpot] = useState(0);
  const [scale, setScale] = useState(0.5);
  const [frameReady, setFrameReady] = useState(false);
  const [part, setPart] = useState<Part>("hero");
  const partRef = useRef<Part>("hero");
  const frame = useRef<HTMLIFrameElement>(null), stage = useRef<HTMLDivElement | null>(null), observer = useRef<ResizeObserver>(), edited = useRef(false);

  useEffect(() => {
    if (!db || !id) return;
    const failed = () => setMessage({ ok: false, text: tx(locale, "This page could not be opened.", "이 페이지를 열지 못했습니다.") });
    const stops = [
      onSnapshot(doc(db, "users", ownerUid), (snapshot) => setSource((current) => ({ ...current, user: snapshot.data() || null })), failed),
      onSnapshot(doc(db, "work_sales", id), (snapshot) => setSource((current) => ({ ...current, decision: snapshot.data() as SaleDecision || null })), () => setSource((current) => ({ ...current, decision: null }))),
      onSnapshot(doc(db, "work_pages", id), (snapshot) => {
        const data = snapshot.data();
        setDrafts(Number(data?.drafts) || 0);
        // Someone else's save must not wipe words being typed here.
        if (!edited.current) { setCopy(cleanCopy(data?.copy)); setSettings(cleanSettings(data?.settings)); setStatus(data?.status === "ready" ? "ready" : "draft"); }
        setPageLoaded(true);
      }, failed),
      onSnapshot(doc(db, "store_products", id), (snapshot) => setProduct(snapshot.data() as StoreProduct || null), () => setProduct(null)),
    ];
    return () => stops.forEach((stop) => stop());
  }, [id, ownerUid, locale]);

  useEffect(() => {
    if (!db || !admin || !user) return;
    return onSnapshot(doc(db, "admins", user.uid), (snapshot) => setRole(snapshot.data()?.active === true ? String(snapshot.data()?.role || "") : ""), () => setRole(""));
  }, [admin, user]);

  const loaded = useMemo<Loaded | null>(() => {
    if (source.user === undefined || source.decision === undefined) return null;
    const works = Array.isArray(source.user?.siteWorks) ? source.user.siteWorks as ArtistSiteWork[] : [];
    return { work: works.find((item) => item.id === workId) || null, artist: String(source.user?.artistName || source.user?.displayName || ""), decision: source.decision || undefined };
  }, [source, workId]);
  const confirmed = Boolean(loaded?.work && saleState(loaded.work, loaded.decision) === "confirmed");
  const factsKey = loaded?.work ? JSON.stringify(pageFacts(loaded.work, loaded.artist)) : "null";
  const facts = useMemo(() => JSON.parse(factsKey) as ReturnType<typeof pageFacts>, [factsKey]);
  const photoUrl = loaded?.work?.imageUrl || "";
  const token = useCallback(async () => user ? user.getIdToken() : "", [user]);

  useEffect(() => {
    if (!confirmed || !photoUrl || !user) return;
    let live = true, address = "";
    setArt(null); setPhotoFailed(false);
    (async () => {
      const response = await fetch("/api/work-page/photo", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${await user.getIdToken()}` }, body: JSON.stringify({ ownerUid, workId }) });
      if (!response.ok) throw new Error("photo");
      address = URL.createObjectURL(await response.blob());
      const image = await loadImage(address);
      if (live) setArt(image);
    })().catch(() => { if (live) setPhotoFailed(true); });
    return () => { live = false; if (address) URL.revokeObjectURL(address); };
  }, [confirmed, photoUrl, user, ownerUid, workId]);

  useEffect(() => {
    if (!art || !facts) return;
    let live = true;
    setScenes(null);
    composeScenes(art, facts).then((result) => { if (live) setScenes(result); }, () => { if (live) setPhotoFailed(true); });
    return () => { live = false; };
  }, [art, facts]);

  const pointKey = JSON.stringify(copy.points.map(({ x, y, size }) => [x, y, size]));
  useEffect(() => {
    if (!art) return;
    setCrops((JSON.parse(pointKey) as number[][]).map(([x, y, size]) => cropPoint(art, { x, y, size, title: "", text: "" })));
  }, [art, pointKey]);

  const show = useCallback((target: Part, move: boolean) => {
    const page = frame.current?.contentDocument, view = page?.defaultView;
    if (!page?.body || !view) return;
    page.querySelectorAll(".is-focus").forEach((element) => element.classList.remove("is-focus"));
    const found = Array.from(page.querySelectorAll<HTMLElement>(`[data-part="${target}"]`));
    found.forEach((element) => element.classList.add("is-focus"));
    if (!move || !found[0]) return;
    const place = () => view.scrollTo({ top: Math.max(0, found[0].getBoundingClientRect().top + view.scrollY - 24) });
    place(); window.setTimeout(place, 500); // pictures above may still be settling
  }, []);
  // Opening a tab lifts the page title away so the tab, the preview and the save bar fit on one screen.
  const openPart = (key: Part) => {
    setPart(key);
    const bar = document.querySelector<HTMLElement>(".store-page-parts"), header = document.querySelector<HTMLElement>(".site-header");
    if (!bar) return;
    const top = bar.getBoundingClientRect().top + window.scrollY - (header && getComputedStyle(header).position === "sticky" ? header.offsetHeight : 0);
    if (window.scrollY < top - 2) window.scrollTo({ top, behavior: "smooth" });
  };
  const images = useMemo<PageImages | null>(() => scenes && crops.length === 3 ? { ...scenes, crops } : null, [scenes, crops]);
  useEffect(() => {
    if (!facts || !images || !frameReady) return;
    const timer = window.setTimeout(() => {
      const page = frame.current?.contentDocument;
      if (page?.body) { page.body.innerHTML = pageSheets(facts, copy, settings, images).join(""); show(partRef.current, false); }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [facts, copy, settings, images, frameReady, show]);

  // Choosing a tab brings its part of the page into view; clicking a part of the page opens its tab.
  useEffect(() => { partRef.current = part; show(part, true); }, [part, show]);
  useEffect(() => {
    const page = frame.current?.contentDocument;
    if (!frameReady || !page) return;
    const open = (event: Event) => { const name = (event.target as Element | null)?.closest?.("[data-part]")?.getAttribute("data-part") || null; if (isPart(name)) openPart(name); };
    page.addEventListener("click", open);
    return () => page.removeEventListener("click", open);
  }, [frameReady]);

  const measure = useCallback((element: HTMLDivElement | null) => {
    observer.current?.disconnect();
    stage.current = element;
    if (!element) return;
    observer.current = new ResizeObserver(() => setScale(element.clientWidth / 860));
    observer.current.observe(element);
  }, []);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const touch = () => { edited.current = true; setDirty(true); setStatus("draft"); setMessage(null); };
  const change = (patch: Partial<PageCopy>) => { setCopy((current) => ({ ...current, ...patch })); touch(); };
  const changeSettings = (patch: Partial<PageSettings>) => { setSettings((current) => ({ ...current, ...patch })); touch(); };

  async function save(next: "draft" | "ready", nextCopy = copy, nextDrafts = drafts) {
    if (!db || !user || !id) return false;
    try {
      await setDoc(doc(db, "work_pages", id), { ownerUid, workId, status: next, drafts: nextDrafts, copy: cleanCopy(nextCopy), settings: cleanSettings(settings), updatedAt: serverTimestamp(), updatedBy: user.uid });
      edited.current = false; setDirty(false); setStatus(next);
      return true;
    } catch { setMessage({ ok: false, text: tx(locale, "Not saved. Please try again.", "저장하지 못했습니다. 다시 시도해 주세요.") }); return false; }
  }
  async function submit(next: "draft" | "ready") {
    const missing = next === "ready" ? missingCopy(cleanCopy(copy)) : [];
    if (missing.length) { setMessage({ ok: false, text: tx(locale, `Still empty: ${missing.join(", ")}`, `아직 비어 있는 칸이 있어요: ${missing.join(", ")}`) }); return; }
    setBusy("save");
    if (await save(next)) setMessage({ ok: true, text: next === "ready" ? tx(locale, "Checked. UNFRAME will add it to the store.", "확인 완료! 이제 UNFRAME이 스토어에 올려요.") : tx(locale, "Saved.", "저장했습니다.") });
    setBusy("");
  }

  async function draft() {
    const written = copy.hero[0] || copy.workBody;
    if (written && !window.confirm(tx(locale, "Replace the current text with a new draft?", "지금 적힌 글을 새 시안으로 바꿀까요?"))) return;
    setBusy("draft"); setMessage(null);
    edited.current = true;
    try {
      const response = await fetch("/api/work-page/draft", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${await token()}` }, body: JSON.stringify({ ownerUid, workId }) });
      const body = await response.json() as DraftBody;
      const used = body.drafts ?? drafts;
      setDrafts(used);
      if (body.copy) {
        setCopy(body.copy); setDirty(true);
        if (await save("draft", body.copy, used)) setMessage({ ok: true, text: tx(locale, "Draft ready. Check that every sentence is true.", "시안을 채웠어요. 사실과 다른 문장이 없는지 꼭 읽어 주세요.") });
      } else {
        edited.current = dirty;
        const reasons: Partial<Record<NonNullable<DraftBody["error"]>, string>> = {
          limit: tx(locale, "All drafts for this work are used. You can still edit the text.", "이 작품의 자동 채우기를 모두 썼어요. 글은 직접 고칠 수 있어요."),
          unavailable: tx(locale, "AI drafts are not switched on. You can write the text yourself.", "자동 채우기가 아직 켜져 있지 않아요. 직접 쓰실 수는 있어요."),
          photo: tx(locale, "The photo could not be read. Upload it again.", "작품 사진을 읽지 못했어요. 사진을 다시 올려 주세요."),
          not_confirmed: tx(locale, "UNFRAME has to confirm the sale first.", "UNFRAME의 판매 확인이 먼저 필요해요."),
        };
        setMessage({ ok: false, text: body.error && reasons[body.error] || tx(locale, "No draft this time. Please try again.", "시안을 채우지 못했어요. 다시 시도해 주세요.") });
      }
    } catch { edited.current = dirty; setMessage({ ok: false, text: tx(locale, "No draft this time. Please try again.", "시안을 채우지 못했어요. 다시 시도해 주세요.") }); }
    setBusy("");
  }

  function pick(event: MouseEvent<HTMLButtonElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    if (!event.detail) return; // keyboard: use the sliders
    const x = (event.clientX - box.left) / box.width, y = (event.clientY - box.top) / box.height;
    change({ points: copy.points.map((point, index) => index === spot ? { ...point, x, y } : point) });
  }

  const shell = (content: React.ReactNode) => <main className="store-page"><div className="page-wrap"><Link className="back-link" href={back}><ArrowLeft size={14} /> {admin ? tx(locale, "Work sale requests", "작품 판매 신청") : tx(locale, "My works", "내 작품")}</Link>{content}</div></main>;
  if (loading) return shell(<p>{tx(locale, "Loading…", "불러오는 중…")}</p>);
  if (!user) return shell(<><h1>{tx(locale, "Sign in first.", "먼저 로그인해 주세요.")}</h1><Link className="button button-blue" href="/login">{tx(locale, "Sign in", "로그인")}</Link></>);
  if (!id) return shell(<h1>{tx(locale, "Choose a work first.", "작품을 먼저 골라 주세요.")}</h1>);
  if (!loaded || (confirmed && !pageLoaded)) return shell(<p role="status">{message?.text || tx(locale, "Loading…", "불러오는 중…")}</p>);
  if (!loaded.work || !confirmed) return shell(<><h1>{loaded.work?.title || tx(locale, "Work not found", "작품을 찾지 못했습니다")}</h1><p>{tx(locale, "A store page opens after UNFRAME confirms the sale. If the price, title or photo changed, it needs a new check.", "상세페이지는 UNFRAME이 판매를 확인한 뒤에 열려요. 가격·제목·사진을 바꿨다면 다시 확인이 필요해요.")}</p></>);
  if (!facts) return shell(<><h1>{loaded.work.title}</h1><p>{tx(locale, "Add the height, width and a photo to this work first. Every scene is drawn to its real size.", "이 작품의 세로·가로 크기와 사진을 먼저 넣어 주세요. 공간 사진을 실제 크기에 맞춰 만들어요.")}</p>{!admin && <Link className="button button-blue" href={`/dashboard/works?edit=${encodeURIComponent(workId)}`}>{tx(locale, "Add the size", "크기 넣으러 가기")}</Link>}</>);

  const working = Boolean(busy);
  const two = (label: string, value: Pair, key: "hero" | "artistHeading" | "workHeading" | "closerHeading" | "collectHeading" | "closing") => <fieldset className="store-page-pair"><legend>{label}</legend>{([0, 1] as const).map((index) => <input key={index} value={value[index]} maxLength={40} aria-label={`${label} ${index + 1}`} onChange={(event) => change({ [key]: index ? [value[0], event.target.value] : [event.target.value, value[1]] })} />)}</fieldset>;
  const area = (label: string, value: string, max: number, onChange: (value: string) => void, hint?: string) => <label>{label}<textarea value={value} maxLength={max} rows={Math.min(5, Math.max(2, Math.ceil(max / 90)))} onChange={(event) => onChange(event.target.value)} />{hint && <small>{hint}</small>}</label>;
  const point = copy.points[spot], setPoint = (patch: Partial<typeof point>) => change({ points: copy.points.map((item, index) => index === spot ? { ...item, ...patch } : item) });

  const store = admin && role === "super_admin";
  const tabs = parts.filter((item) => item.key !== "store" || store);
  const panel: Record<Part, React.ReactNode> = {
    hero: <>
      {two(tx(locale, "Headline, two lines", "제목 (두 줄)"), copy.hero, "hero")}
      {area(tx(locale, "Artist note", "작가의 말"), copy.quote, 160, (quote) => change({ quote }), tx(locale, "Your own sentence. Leave it empty to hide this part.", "작가가 직접 쓴 문장만 넣어 주세요. 비워 두면 이 부분이 빠져요."))}
    </>,
    artist: <>
      {two(tx(locale, "Heading, two lines", "제목 (두 줄)"), copy.artistHeading, "artistHeading")}
      {area(tx(locale, "About the artist", "작가 소개"), copy.artistBody, 600, (artistBody) => change({ artistBody }), tx(locale, "Leave it empty to hide this part.", "비워 두면 이 부분이 빠져요."))}
    </>,
    work: <>
      {two(tx(locale, "Heading, two lines", "제목 (두 줄)"), copy.workHeading, "workHeading")}
      {area(tx(locale, "Description", "설명"), copy.workBody, 600, (workBody) => change({ workBody }))}
      <fieldset><legend>{tx(locale, "Colours", "작품의 색")}</legend><div className="store-page-colors">{copy.palette.map((item, index) => <div className="store-page-color" key={index}><input type="color" value={item.color} aria-label={tx(locale, `Colour ${index + 1}`, `색 ${index + 1}`)} onChange={(event) => change({ palette: copy.palette.map((entry, at) => at === index ? { ...entry, color: event.target.value } : entry) })} /><input value={item.name} maxLength={14} aria-label={tx(locale, `Colour name ${index + 1}`, `색 이름 ${index + 1}`)} onChange={(event) => change({ palette: copy.palette.map((entry, at) => at === index ? { ...entry, name: event.target.value } : entry) })} /></div>)}</div>
        <div className="store-page-color"><input type="color" value={copy.accent} aria-label={tx(locale, "Accent colour", "강조색")} onChange={(event) => change({ accent: event.target.value })} /><span>{tx(locale, "Accent colour of the page", "페이지 강조색")}</span></div></fieldset>
    </>,
    closer: <>
      {two(tx(locale, "Heading, two lines", "제목 (두 줄)"), copy.closerHeading, "closerHeading")}
      <div className="store-page-closer">
        <div>
          <div className="store-page-tabs" role="group" aria-label={tx(locale, "Detail", "확대할 부분")}>{[0, 1, 2].map((index) => <button type="button" key={index} aria-pressed={spot === index} onClick={() => setSpot(index)}>{index + 1}</button>)}</div>
          {art && <button type="button" className="store-page-picker" onClick={pick} aria-label={tx(locale, "Click the part to enlarge", "확대할 부분을 누르세요")}><img src={art.src} alt="" /><i style={{ left: `${point.x * 100}%`, top: `${point.y * 100}%`, width: `${point.size * Math.min(1, art.naturalHeight / art.naturalWidth) * 100}%` }} /></button>}
        </div>
        <div className="store-page-sliders">
          <small>{tx(locale, "Click the photo, or move the sliders.", "사진에서 확대할 부분을 누르거나 아래 막대를 움직이세요.")}</small>
          <label>{tx(locale, "Left to right", "좌우 위치")}<input type="range" min={0} max={1} step={0.01} value={point.x} onChange={(event) => setPoint({ x: Number(event.target.value) })} /></label>
          <label>{tx(locale, "Top to bottom", "위아래 위치")}<input type="range" min={0} max={1} step={0.01} value={point.y} onChange={(event) => setPoint({ y: Number(event.target.value) })} /></label>
          <label>{tx(locale, "Area", "범위")}<input type="range" min={0.2} max={0.8} step={0.01} value={point.size} onChange={(event) => setPoint({ size: Number(event.target.value) })} /></label>
        </div>
      </div>
      <label>{tx(locale, `Title of part ${spot + 1}`, `${spot + 1}번 제목`)}<input value={point.title} maxLength={24} onChange={(event) => setPoint({ title: event.target.value })} /></label>
      {area(tx(locale, `Text of part ${spot + 1}`, `${spot + 1}번 설명`), point.text, 180, (text) => setPoint({ text }))}
    </>,
    rooms: <>
      <p className="store-page-hint">{tx(locale, "These photos are drawn from the work's size. Only the captions are yours to write.", "공간 사진은 작품 크기에 맞춰 자동으로 만들어져요. 여기서는 사진 아래 설명만 쓰면 돼요.")}</p>
      {scenes && !scenes.rooms.length && <p className="store-page-hint">{tx(locale, "This work is larger than our room photos, so that part is left out.", "공간 사진에 걸기에는 큰 작품이라 그 부분은 빠져요.")}</p>}
      {!fitsHeldScene(facts) && <p className="store-page-hint">{tx(locale, "The held and leaning photos only fit upright works of about 53 × 34 cm, so that part is left out.", "손으로 든 사진과 기대어 둔 사진은 53 × 34 cm 안팎의 세로형 작품에만 맞아서, 이 작품에는 빠져요.")}</p>}
      {scenes?.rooms.map((room, index) => <div key={room.title}>{area(room.title, copy.roomTexts[index], 120, (value) => change({ roomTexts: copy.roomTexts.map((item, at) => at === index ? value : item) }))}</div>)}
    </>,
    collect: <>
      {two(tx(locale, "Reason to own it, two lines", "소장 이유 제목 (두 줄)"), copy.collectHeading, "collectHeading")}
      {copy.collectItems.map((item, index) => <fieldset key={index} className="store-page-reason"><legend>{tx(locale, `Reason ${index + 1}`, `소장 이유 ${index + 1}`)}</legend><input value={item.title} maxLength={20} aria-label={tx(locale, "Title", "제목")} onChange={(event) => change({ collectItems: copy.collectItems.map((entry, at) => at === index ? { ...entry, title: event.target.value } : entry) })} /><textarea value={item.text} maxLength={120} rows={2} aria-label={tx(locale, "Text", "설명")} onChange={(event) => change({ collectItems: copy.collectItems.map((entry, at) => at === index ? { ...entry, text: event.target.value } : entry) })} /></fieldset>)}
      {two(tx(locale, "Last words, two lines", "마지막 문장 (두 줄)"), copy.closing, "closing")}
    </>,
    sale: <>
      <label>{tx(locale, "Kind of work", "작품 구분")}<select value={settings.kind} onChange={(event) => changeSettings({ kind: event.target.value as PageSettings["kind"] })}><option value="original">{tx(locale, "Original (one of a kind)", "원작 (한 점뿐인 작품)")}</option><option value="edition">{tx(locale, "Edition (print, photograph)", "에디션 (판화·사진 등)")}</option></select></label>
      <label>{tx(locale, "Made in", "제작한 나라")}<input value={settings.country} maxLength={30} onChange={(event) => changeSettings({ country: event.target.value })} /></label>
      <label>{tx(locale, "Shipping", "배송 방법")}<select value={settings.shippingMethod} onChange={(event) => changeSettings({ shippingMethod: event.target.value as ShippingMethod })}>{(Object.keys(shippingLabels) as ShippingMethod[]).map((key) => <option key={key} value={key}>{tx(locale, shippingLabels[key].en, shippingLabels[key].ko)}</option>)}</select></label>
      <label>{tx(locale, "Shipping cost (KRW, paid by the buyer)", "배송비 (원, 구매자 부담)")}<input inputMode="numeric" value={settings.shippingCost ? settings.shippingCost.toLocaleString("en-US") : ""} placeholder={tx(locale, "Empty means free", "비워 두면 무료")} onChange={(event) => changeSettings({ shippingCost: Math.min(10_000_000, Number(event.target.value.replace(/\D/g, "")) || 0) })} /></label>
    </>,
    store: store ? <StoreProductPanel id={id} ownerUid={ownerUid} workId={workId} price={loaded.decision?.price || 0} settings={settings} images={images} ready={status === "ready" && !dirty} product={product} frame={frame} token={token} locale={locale} /> : null,
  };
  const current = tabs.find((item) => item.key === part) || tabs[0];

  return shell(<>
    <header className="store-page-head">
      <div><h1>{facts.title}</h1><p>{tx(locale, "Store detail page", "스토어 상세페이지")} · {status === "ready" ? tx(locale, "Checked", "확인 완료") : tx(locale, "Draft", "작성 중")}{product?.status === "created" ? ` · ${tx(locale, "In the store", "스토어 등록됨")}` : ""}</p></div>
    </header>
    {art && isFlatWork(facts) && !photoMatchesSize(facts, art.naturalWidth, art.naturalHeight) && <p role="alert" className="store-page-warning">{tx(locale, `The photo's shape does not match ${facts.height} × ${facts.width} cm, so the work looks stretched. Use a photo cropped to the work, or check that height and width are not swapped.`, `사진 비율이 입력한 크기(세로 ${facts.height} × 가로 ${facts.width} cm)와 달라서 작품이 늘어나 보여요. 작품만 딱 맞게 자른 사진인지, 세로와 가로가 바뀌지 않았는지 확인해 주세요.`)}</p>}
    <div className="store-page-parts">
      <button type="button" className={`store-page-orb${busy === "draft" ? " is-busy" : ""}`} disabled={working || drafts >= maxDrafts} onClick={() => void draft()} title={tx(locale, "AI reads the photo, your bio and your statement, then fills every tab.", "AI가 작품 사진과 소개글·작가 노트를 읽고 모든 탭을 채워요.")}>
        <span className="store-page-orb-bubble" aria-hidden="true" />
        <span>{busy === "draft" ? tx(locale, "Filling… about 20 s", "채우는 중… 20초쯤") : tx(locale, "Fill the draft", "시안 자동으로 채우기")}</span>
        <small aria-label={tx(locale, `${Math.max(0, maxDrafts - drafts)} of ${maxDrafts} left`, `${maxDrafts}번 중 ${Math.max(0, maxDrafts - drafts)}번 남음`)}>{Math.max(0, maxDrafts - drafts)}/{maxDrafts}</small>
      </button>
      <div className="store-page-tablist" role="tablist" aria-label={tx(locale, "Parts of the page", "상세페이지 부분")}>
        {tabs.map((item) => <button type="button" role="tab" key={item.key} id={`store-tab-${item.key}`} aria-selected={current.key === item.key} aria-controls="store-page-panel" onClick={() => openPart(item.key)}>{tx(locale, item.en, item.ko)}</button>)}
      </div>
    </div>
    <div className="store-page-columns">
      <section className="store-page-form store-page-block" role="tabpanel" id="store-page-panel" aria-labelledby={`store-tab-${current.key}`}>
        {current.key !== "store" && <h2>{tx(locale, current.en, current.ko)}</h2>}
        {panel[current.key]}
      </section>
      <div className="store-page-side">
        <div className="store-page-stage" ref={measure}><iframe ref={frame} title={tx(locale, "Page preview", "상세페이지 미리보기")} sandbox="allow-same-origin" srcDoc={previewDocument([], true)} onLoad={() => setFrameReady(true)} style={{ height: `${100 / scale}%`, transform: `scale(${scale})` }} />{!images && <p role="status">{photoFailed ? tx(locale, "The photo could not be opened. Check that it is a JPG, PNG or WebP under 4 MB.", "작품 사진을 열지 못했어요. 4MB 이하의 JPG·PNG·WebP인지 확인해 주세요.") : tx(locale, "Placing the work in the rooms…", "작품을 공간 사진에 걸어 보는 중…")}</p>}</div>
        <small className="store-page-tip">{tx(locale, "Click a part of the preview to edit it.", "미리보기에서 고칠 부분을 누르면 그 탭이 열려요.")}</small>
      </div>
    </div>
    <div className="store-page-actions">
      <span role="status" className={message ? message.ok ? "is-ok" : "is-error" : "is-note"}>{message?.text || (dirty ? tx(locale, "Not saved yet", "저장하지 않은 내용이 있어요") : "")}</span>
      <button type="button" className="button button-quiet" disabled={working} onClick={() => void submit("draft")}>{tx(locale, "Save", "저장")}</button>
      <button type="button" className="button button-blue" disabled={working || (status === "ready" && !dirty)} onClick={() => void submit("ready")}><Check size={14} /> {status === "ready" && !dirty ? tx(locale, "Checked", "확인 완료됨") : tx(locale, "It is all correct", "확인 완료")}</button>
    </div>
  </>);
}
