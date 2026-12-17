import { activityMarkSlots, type ActivityMarks } from "../community/activity-model";
import { tx, type Locale } from "../i18n-shared";

const vermilion = "#B23A22";
const paper = "#F4F0E8";

/** The four-cell activity line. Same place and look for every artist, with no numbers or ranking. */
export function ActivityLine({ marks, locale, size = 12, labels = false, className = "" }: { marks?: Partial<ActivityMarks> | null; locale: Locale; size?: number; labels?: boolean; className?: string }) {
  if (!marks) return null;
  const filled = activityMarkSlots.filter((slot) => marks[slot.id]);
  const label = filled.length === 0
    ? tx(locale, "Activity: none yet", "활동: 아직 비어 있어요")
    : filled.length === 4
      ? tx(locale, "Activity: all four filled", "활동: 네 칸이 모두 찼어요")
      : tx(locale, `Activity: ${filled.map((slot) => slot.en).join(", ")}`, `활동: ${filled.map((slot) => slot.ko).join(", ")}`);
  return <span className={`activity-line ${className}`.trim()} role="img" aria-label={label} title={label}>
    <span className="activity-line-cells">{activityMarkSlots.map((slot) => <span key={slot.id} className={marks[slot.id] ? "is-on" : ""} style={{ width: size, height: size }} title={tx(locale, `${slot.en}: ${slot.ruleEn}`, `${slot.ko}: ${slot.ruleKo}`)} />)}</span>
    {labels && <span className="activity-line-labels">{activityMarkSlots.map((slot) => <span key={slot.id}>{tx(locale, slot.en, slot.ko)}</span>)}</span>}
  </span>;
}

/** Round vermilion editor-pick stamp. Never placed beside a name. */
export function EditorPickStamp({ month, size = 56, locale }: { month?: string; size?: number; locale: Locale }) {
  const label = month ? tx(locale, `U.A.U editor pick, ${month.replace("-", ".")}`, `U.A.U 에디터 픽 ${month.replace("-", ".")}`) : tx(locale, "U.A.U editor pick", "U.A.U 에디터 픽");
  const big = size >= 36 && month;
  return <svg className="editor-pick-stamp" width={size} height={size} viewBox="0 0 48 48" role="img" aria-label={label}>
    <title>{label}</title>
    <circle cx="24" cy="24" r="22.5" fill={vermilion} />
    {big ? <>
      <circle cx="24" cy="24" r="19" fill="none" stroke={paper} strokeWidth="1" />
      <text x="24" y="24" textAnchor="middle" fontSize="9.5" fill={paper} fontFamily="'Libre Baskerville', Georgia, serif">PICK</text>
      <path d="M14 27.5h20" stroke={paper} strokeWidth=".7" />
      <text x="24" y="34.5" textAnchor="middle" fontSize="5.6" fill={paper} fontFamily="'Noto Sans KR', sans-serif">{month.replace("-", " · ")}</text>
    </> : <>
      <circle cx="24" cy="24" r="19" fill="none" stroke={paper} strokeWidth="2.4" />
      <text x="24" y="32.5" textAnchor="middle" fontSize="22" fontWeight="900" fill={paper} fontFamily="'Noto Serif KR', serif">P</text>
    </>}
  </svg>;
}
