// Lucian UX/UI Prompt #416 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#416
"use client";

import { useId, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { tx, type Locale } from "../i18n-shared";

const steps = [
  {
    id: "exhibition",
    label: { ko: "전시", en: "Exhibition" },
    title: { ko: "두 작가가 참여한 《표면의 기록》", en: "Two artists in Surface Notes" },
    description: {
      ko: "작가 A는 천에 남은 자국을, 작가 B는 오래된 벽을 찍은 사진을 전시합니다. 전시 기록에는 참여 작가와 각자가 선보인 작업을 남깁니다.",
      en: "Artist A shows fabric marked by use. Artist B shows photographs of old walls. The exhibition record lists both artists and what they showed.",
    },
    records: [
      { label: { ko: "참여 작가", en: "Artists" }, value: { ko: "작가 A · 섬유 / 작가 B · 사진", en: "Artist A · Textiles / Artist B · Photography" } },
      { label: { ko: "출품작", en: "Works shown" }, value: { ko: "《닳은 자리》 — 천에 남은 자국 / 《벽의 표면》 — 오래된 벽 사진", en: "Worn Places · Marks on fabric / Wall Surfaces · Photographs of old walls" } },
    ],
  },
  {
    id: "encounter",
    label: { ko: "만남", en: "Encounter" },
    title: { ko: "전시 철거 날 나눈 이야기", en: "A conversation during takedown" },
    description: {
      ko: "전시를 철거하면서 두 작가는 평소 무엇을 채집하는지 이야기를 나눕니다. 각자 작업실에서 모아 둔 재료와 사진을 다음에 함께 보기로 합니다.",
      en: "While taking down the exhibition, the artists talk about what they collect. They decide to meet again and look through material samples and photographs from their studios.",
    },
    records: [
      { label: { ko: "만난 곳", en: "Where they met" }, value: { ko: "《표면의 기록》 전시장 · 전시 철거 날", en: "Surface Notes exhibition space · During takedown" } },
      { label: { ko: "나눈 이야기", en: "What they discussed" }, value: { ko: "천 조각과 벽 사진을 왜 모으는지 이야기하고, 작업실에서 서로의 자료를 보기로 했습니다.", en: "They talked about why they collect fabric scraps and wall photographs and planned to look at each other’s materials in the studio." } },
    ],
  },
  {
    id: "collaboration",
    label: { ko: "그 이후", en: "What follows" },
    title: { ko: "사진과 천을 엮은 작은 책", en: "A small book of photographs and fabric" },
    description: {
      ko: "두 사람은 사진과 천 조각을 엮어 소책자 《채집 노트》를 만듭니다. 공동 작업 기록에서 처음 만난 전시와 두 작가를 다시 찾아볼 수 있습니다.",
      en: "The artists make a booklet, Field Notes, from photographs and fabric scraps. The project record points back to both artists and the exhibition where they met.",
    },
    records: [
      { label: { ko: "공동 작업", en: "Joint project" }, value: { ko: "《채집 노트》 — 벽 사진과 천 조각을 묶은 소책자", en: "Field Notes · A booklet combining wall photographs and fabric scraps" } },
      { label: { ko: "관련 전시", en: "Related exhibition" }, value: { ko: "《표면의 기록》 — 두 작가가 처음 함께한 전시", en: "Surface Notes · Their first exhibition together" } },
    ],
  },
];

export function ConnectionExample({ locale }: { locale: Locale }) {
  const id = useId();
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);
  const [{ selected, previous }, setSelection] = useState({ selected: 0, previous: 0 });
  const forward = selected >= previous;

  function select(index: number) {
    if (index !== selected) setSelection({ selected: index, previous: selected });
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const last = steps.length - 1;
    const targets: Record<string, number> = {
      ArrowLeft: selected === 0 ? last : selected - 1,
      ArrowRight: selected === last ? 0 : selected + 1,
      Home: 0,
      End: last,
    };
    const next = targets[event.key];
    if (typeof next !== "number") return;
    event.preventDefault();
    select(next);
    tabs.current[next]?.focus();
  }

  return (
    <section id="connection-example" className="connection-example" aria-labelledby={`${id}-title`}>
      <div className="connection-example-heading">
        <div>
          <span className="connection-example-label">{tx(locale, "Fictional example", "가상의 예시")}</span>
          <h2 id={`${id}-title`}>{tx(locale, "From an exhibition to a joint project", "한 전시에서 시작된 공동 작업")}</h2>
        </div>
        <p>{tx(locale, "See what the two artists exhibited, how they met, and what they made together.", "두 작가가 어떤 작품을 전시했고, 어떻게 만나 무엇을 함께 만들었는지 살펴보세요.")}</p>
      </div>
      <div className="ux u416">
        <div
          className="u416-tl"
          role="tablist"
          aria-label={tx(locale, "Stages of the example", "가상 사례의 단계")}
          onKeyDown={handleKeyDown}
          style={{ "--selected": selected, "--tl": forward ? ".62s" : ".38s", "--tr": forward ? ".38s" : ".62s" } as CSSProperties}
        >
          <span className="u416-th" aria-hidden="true" />
          {steps.map((step, index) => (
            <button
              key={step.id}
              ref={(node) => { tabs.current[index] = node; }}
              className="u416-tab"
              type="button"
              role="tab"
              id={`${id}-tab-${step.id}`}
              aria-controls={`${id}-panel-${step.id}`}
              aria-selected={selected === index}
              tabIndex={selected === index ? 0 : -1}
              onClick={() => select(index)}
            >
              {step.label[locale]}
            </button>
          ))}
        </div>
        <div className="u416-pv">
          {steps.map((step, index) => {
            const active = selected === index;
            return (
              <div
                key={step.id}
                className={active ? "u416-pn is-on" : "u416-pn"}
                role="tabpanel"
                id={`${id}-panel-${step.id}`}
                aria-labelledby={`${id}-tab-${step.id}`}
                aria-hidden={!active}
                tabIndex={active ? 0 : -1}
                style={{ "--d": index < selected ? -1 : 1 } as CSSProperties}
              >
                <h3>{step.title[locale]}</h3>
                <p>{step.description[locale]}</p>
                <dl className="connection-example-records">
                  {step.records.map(({ label, value }) => (
                    <div key={label.en}>
                      <dt>{label[locale]}</dt>
                      <dd>{value[locale]}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
