"use client";

import type { FieldChoice, FieldKey, WorkChoice } from "../../join-import/model";
import type { T } from "../../components/work-fields";

const labels: Record<FieldKey, [string, string]> = {
  legalNameKo: ["이름 (국문)", "Name (Korean)"], legalNameEn: ["이름 (영문)", "Name (English)"], stageName: ["활동명", "Stage name"],
  birthYear: ["태어난 해", "Birth year"], phone: ["휴대폰", "Phone"], instagram: ["인스타그램", "Instagram"], website: ["웹사이트", "Website"], statement: ["작가노트", "Artist statement"],
};

/** What join had, with a tick box each. Anything the profile already has can't be ticked. */
export function ImportChoices({ t, fields, works, picked, onToggle, disabled }: { t: T; fields: FieldChoice[]; works: WorkChoice[]; picked: Set<string>; onToggle: (id: string) => void; disabled: boolean }) {
  const taken = <small className="ji-taken">{t("U.A.U에 이미 있어서 그대로 둘게요", "Already in U.A.U, so it stays as it is")}</small>;
  return <>
    {fields.length > 0 && <fieldset className="ji-group" disabled={disabled}><legend>{t("기본 정보와 작가노트", "Details and statement")}</legend>
      <ul>{fields.map((item) => <li key={item.key} className={item.taken ? "is-taken" : ""}><label>
        <input type="checkbox" checked={!item.taken && picked.has(item.key)} disabled={item.taken} onChange={() => onToggle(item.key)} />
        <span className="ji-label">{t(...labels[item.key])}</span><span className={`ji-value${item.key === "statement" ? " is-long" : ""}`}>{item.key === "instagram" ? `@${item.value}` : item.value}{item.taken && taken}</span>
      </label></li>)}</ul></fieldset>}
    {works.length > 0 && <fieldset className="ji-group" disabled={disabled}><legend>{t(`작품 ${works.length}점`, `${works.length} works`)}</legend>
      <ul className="ji-works">{works.map(({ id, work, taken: has }) => <li key={id} className={has ? "is-taken" : ""}><label>
        <input type="checkbox" checked={!has && picked.has(id)} disabled={has} onChange={() => onToggle(id)} />
        {work.previewUrl ? <img src={work.previewUrl} alt="" loading="lazy" /> : <span className="ji-nophoto">{t("사진 없음", "No photo")}</span>}
        <span><b>{work.title}</b><small>{[work.year, work.material, work.size].filter(Boolean).join(" · ")}</small>{has && taken}</span>
      </label></li>)}</ul></fieldset>}
  </>;
}
