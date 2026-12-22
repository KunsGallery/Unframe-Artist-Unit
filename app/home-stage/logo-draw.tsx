"use client";

import { useEffect, useRef } from "react";
import s from "./home-stage.module.css";

/** The u.a.u symbol, drawn as lines once it is 40% on screen. */
export function LogoDraw({ again }: { again: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const host = ref.current;
    if (!host) return;
    const seen = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { host.classList.add(s.drawnLogo); seen.disconnect(); } }, { threshold: 0.4 });
    seen.observe(host);
    return () => seen.disconnect();
  }, []);
  const redraw = () => {
    const host = ref.current;
    if (!host) return;
    host.classList.remove(s.drawnLogo);
    void host.offsetWidth; // Settle the empty state so the lines start over.
    requestAnimationFrame(() => requestAnimationFrame(() => host.classList.add(s.drawnLogo)));
  };
  return <div className={s.lg2} ref={ref}>
    <svg viewBox="0 0 400 270" role="img" aria-label="UNFRAME ART UNION u.a.u">
      <defs><path id="home-logo-arc" d="M 22 118 Q 200 -40 378 118" /></defs>
      <text><textPath href="#home-logo-arc" startOffset="50%" textAnchor="middle">UNFRAME ART UNION</textPath></text>
      <g className={s.sym}><path pathLength="1" d="M40 250 V160 A40 40 0 0 1 120 160 V250" /><path pathLength="1" d="M150 128 L200 250 L250 128" /><path pathLength="1" d="M163 160 H237" /><path pathLength="1" d="M280 250 V160 A40 40 0 0 1 360 160 V250" /><circle cx="135" cy="128" r="8" /><circle cx="265" cy="128" r="8" /></g>
    </svg>
    <button type="button" className={s.again} onClick={redraw}>{again}</button>
  </div>;
}
