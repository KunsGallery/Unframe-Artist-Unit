"use client";

import { createElement, useEffect, useRef, type ReactNode } from "react";
import type { Texture } from "three";
import s from "./home-stage.module.css";

/**
 * Hovering a small news photo turns it into a thick panel that leans toward the
 * pointer. One canvas moves between photos. Three.js loads on the first hover;
 * touch screens, reduced motion and browsers without WebGL keep the photo.
 */
export function TiltArea({ children }: { children: ReactNode }) {
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const allowed = window.matchMedia("(hover: hover) and (pointer: fine)");
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    let tilt: Tilt | null = null;
    let loading = false;
    let failed = false;
    let gone = false;
    let over: HTMLElement | null = null;
    const thumbOf = (event: PointerEvent) => (event.target as Element).closest?.<HTMLElement>("[data-tilt]") ?? null;

    const enter = (event: PointerEvent) => {
      const thumb = thumbOf(event);
      if (!thumb || thumb === over || failed || event.pointerType !== "mouse" || !allowed.matches || still.matches) return;
      over = thumb;
      if (tilt) { tilt.start(thumb); return; }
      if (loading) return;
      loading = true;
      import("three").then((three) => {
        if (gone) return;
        tilt = createTilt(three);
        if (over) tilt.start(over);
      }).catch(() => { failed = true; });
    };
    const move = (event: PointerEvent) => {
      const thumb = thumbOf(event);
      if (!thumb || thumb !== over) return;
      const box = thumb.getBoundingClientRect();
      tilt?.aim(((event.clientX - box.left) / box.width - 0.5) * 2, -((event.clientY - box.top) / box.height - 0.5) * 2);
    };
    const leave = (event: PointerEvent) => {
      if (!over || over.contains(event.relatedTarget as Node | null)) return;
      over = null;
      tilt?.release();
    };
    list.addEventListener("pointerover", enter);
    list.addEventListener("pointermove", move);
    list.addEventListener("pointerout", leave);
    return () => {
      gone = true;
      list.removeEventListener("pointerover", enter);
      list.removeEventListener("pointermove", move);
      list.removeEventListener("pointerout", leave);
      tilt?.dispose();
    };
  }, []);
  return createElement("div", { ref: listRef }, children);
}

type Tilt = ReturnType<typeof createTilt>;

function createTilt(T: typeof import("three")) {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(ratio);
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(30, 1, 0.1, 20);
  camera.position.set(0, 0, 1.12 / Math.tan(Math.PI / 12));
  scene.add(new T.AmbientLight(0xffffff, 0.55));
  const light = new T.DirectionalLight(0xffffff, 0.55);
  light.position.set(-2, 2, 3);
  const glow = new T.PointLight(0x8aa0ff, 0.3, 10);
  glow.position.set(2, -1, 2);
  scene.add(light, glow);
  const front = new T.MeshStandardMaterial({ roughness: 0.45, metalness: 0.05 });
  const side = new T.MeshStandardMaterial({ color: 0x2a2a27, roughness: 0.8 });
  const panel = new T.Mesh(new T.BoxGeometry(1.6, 2, 0.08), [side, side, side, side, front, side]);
  scene.add(panel);

  const loader = new T.TextureLoader();
  const textures = new Map<string, Texture>();
  const want = new T.Vector2();
  const current = new T.Vector2();
  let host: HTMLElement | null = null;
  let leaving = false;
  let frame = 0;

  // Crop to 4:5 like the photo's object-fit: cover.
  const cover = (texture: Texture) => {
    const aspect = texture.image.width / texture.image.height;
    if (aspect > 0.8) { texture.repeat.set(0.8 / aspect, 1); texture.offset.set((1 - 0.8 / aspect) / 2, 0); }
    else { texture.repeat.set(1, aspect / 0.8); texture.offset.set(0, (1 - aspect / 0.8) / 2); }
  };
  const drop = () => { cancelAnimationFrame(frame); frame = 0; host?.classList.remove(s.tilting); host = null; };
  const draw = () => {
    if (!host?.isConnected) { drop(); return; }
    const { clientWidth: width, clientHeight: height } = canvas;
    if (canvas.width !== Math.floor(width * ratio) || canvas.height !== Math.floor(height * ratio)) { renderer.setSize(width, height, false); camera.aspect = width / height; camera.updateProjectionMatrix(); }
    current.lerp(want, 0.12);
    panel.rotation.set(-current.y * 0.35, current.x * 0.45, 0);
    light.position.x = -2 + current.x * 2;
    renderer.render(scene, camera);
    if (leaving && current.length() < 0.01) { drop(); return; }
    frame = requestAnimationFrame(draw);
  };
  const show = (thumb: HTMLElement, texture: Texture) => {
    if (host !== thumb) return;
    front.map = texture;
    front.needsUpdate = true;
    thumb.classList.add(s.tilting);
    cancelAnimationFrame(frame);
    draw();
  };
  return {
    start(thumb: HTMLElement) {
      if (host !== thumb) drop();
      host = thumb;
      leaving = false;
      thumb.appendChild(canvas);
      const src = thumb.dataset.tilt!;
      const ready = textures.get(src);
      if (ready) { show(thumb, ready); return; }
      // An image host without CORS refuses the texture; the plain photo stays.
      loader.load(src, (texture) => { texture.minFilter = T.LinearFilter; texture.generateMipmaps = false; cover(texture); textures.set(src, texture); show(thumb, texture); });
    },
    aim(x: number, y: number) { want.set(x, y); },
    release() { want.set(0, 0); leaving = true; if (!frame) drop(); },
    dispose() {
      drop();
      canvas.remove();
      textures.forEach((texture) => texture.dispose());
      panel.geometry.dispose(); front.dispose(); side.dispose();
      renderer.dispose();
    },
  };
}
