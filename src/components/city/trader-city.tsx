"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AmbientLight,
  BoxGeometry,
  Color,
  DirectionalLight,
  EdgesGeometry,
  Fog,
  GridHelper,
  HemisphereLight,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Raycaster,
  RingGeometry,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { City, Tower } from "@/lib/data/city";
import { short, usd } from "@/lib/utils/format";

/**
 * A 3D city of trades. Each tower is one trader (token city) or one token (wallet city).
 * The solid block is the profit or loss they took. The glass block on top is what the tokens
 * they sold were worth at the all-time high, minus what they got: the money left on the table.
 */

const GECKO = new Color("#8dc63f");
const GECKO_EDGE = new Color("#d9f99d");
const ROSE = new Color("#fb7185");
const ROSE_EDGE = new Color("#fecdd3");
const GROUND = "#0e0f11";
const SPACING = 1.3;
const FOOT = 0.86;
const MAX_H = 8;
const FOV = 38;
/** Where the camera sits relative to the city: front right, about 30 degrees up. */
const VIEW_DIR = new Vector3(1, 0.68, 1.15).normalize();
const GLOW = 0.22;
const GLOW_HOVER = 0.65;
const SOLID_EDGE = 0.5;
const GLASS_FILL = 0.16;
const GLASS_EDGE = 0.9;
const LABEL_H = 22;
const EASE_OUT = (t: number) => (t >= 1 ? 1 : 1 - 2 ** (-10 * t));

/** Square spiral from the centre, so the biggest towers stand in the middle. */
function spiral(n: number): Array<[number, number]> {
  const out: Array<[number, number]> = [[0, 0]];
  let x = 0;
  let z = 0;
  let step = 1;
  while (out.length < n) {
    for (const [dx, dz, len] of [
      [1, 0, step],
      [0, 1, step],
      [-1, 0, step + 1],
      [0, -1, step + 1],
    ] as const) {
      for (let i = 0; i < len && out.length < n; i++) {
        x += dx;
        z += dz;
        out.push([x, z]);
      }
    }
    step += 2;
  }
  return out;
}

interface Placed {
  t: Tower;
  x: number;
  z: number;
  solidH: number;
  ghostH: number;
}

function layout(towers: Tower[]): Placed[] {
  const max = Math.max(
    1,
    ...towers.map((t) => Math.max(0, t.realized) + t.missed + Math.max(0, -t.realized)),
  );
  // Square-root scale: a $440M miss still dwarfs an $11M profit, and $1k trades stay visible.
  const h = (v: number) => (v <= 0 ? 0 : MAX_H * Math.sqrt(v / max));
  const spots = spiral(towers.length);
  return towers.map((t, i) => {
    const solid = Math.max(0.12, h(Math.abs(t.realized)));
    const total = h(Math.max(0, t.realized) + t.missed);
    return {
      t,
      x: spots[i][0] * SPACING,
      z: spots[i][1] * SPACING,
      solidH: solid,
      ghostH: t.missed > 0 ? Math.max(0.08, total - solid) : 0,
    };
  });
}

/** Bounding box of the whole city, used to frame the camera and fence the zoom. */
function cityBounds(placed: Placed[]) {
  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minZ = Number.POSITIVE_INFINITY;
  let maxZ = Number.NEGATIVE_INFINITY;
  let top = 0;
  for (const p of placed) {
    minX = Math.min(minX, p.x - FOOT / 2);
    maxX = Math.max(maxX, p.x + FOOT / 2);
    minZ = Math.min(minZ, p.z - FOOT / 2);
    maxZ = Math.max(maxZ, p.z + FOOT / 2);
    top = Math.max(top, p.solidH + p.ghostH);
  }
  const center = new Vector3((minX + maxX) / 2, top / 2, (minZ + maxZ) / 2);
  const radius = 0.5 * Math.hypot(maxX - minX, maxZ - minZ, top);
  return { center, radius, top };
}

/** Distance at which a sphere of this radius fills the view, whichever side is tighter. */
function fitDistance(radius: number, aspect: number): number {
  const v = (FOV * Math.PI) / 180;
  const h = 2 * Math.atan(Math.tan(v / 2) * aspect);
  return Math.max(3, radius / Math.sin(Math.min(v, h) / 2));
}

function reducedMotion(): boolean {
  return (
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

interface Hover {
  i: number;
  x: number;
  y: number;
}

export default function TraderCity({
  city,
  focusId,
  height = 440,
  arrange = "stack",
}: {
  city: City;
  focusId?: string;
  height?: number;
  /** "side" puts the numbers beside the city (wide sheet), "stack" puts them under it. */
  arrange?: "side" | "stack";
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const pin = useRef<HTMLDivElement>(null);
  const labelEls = useRef<Array<HTMLDivElement | null>>([]);
  const highlight = useRef<(i: number | null) => void>(() => {});
  const resetView = useRef<() => void>(() => {});
  const [hover, setHover] = useState<Hover | null>(null);
  const [noGl, setNoGl] = useState(false);
  const [moved, setMoved] = useState(false);
  const placed = useMemo(() => layout(city.towers), [city.towers]);
  const focusIndex = focusId ? placed.findIndex((p) => p.t.id === focusId) : -1;
  const kind = city.kind;
  // Name tags on the biggest towers, so the city still reads when zoomed out.
  const labelled = useMemo(() => placed.slice(0, kind === "wallet" ? 6 : 4), [placed, kind]);
  const hrefFor = useCallback(
    (id: string) => (kind === "token" ? `/wallet/${id}` : `/token/${id}`),
    [kind],
  );

  useEffect(() => {
    const el = wrap.current;
    if (!el || placed.length === 0) return;
    const host = el;
    const still = reducedMotion();

    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
    } catch {
      setNoGl(true);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(el.clientWidth, el.clientHeight);
    renderer.domElement.style.display = "block";
    renderer.domElement.setAttribute("aria-hidden", "true");
    el.prepend(renderer.domElement);

    const scene = new Scene();
    const bounds = cityBounds(placed);
    const aspect0 = el.clientWidth / Math.max(1, el.clientHeight);
    let fit = fitDistance(bounds.radius, aspect0);
    const fence = () => ({ min: Math.max(2.5, fit * 0.3), max: fit * 1.8 });

    // Fog only softens the far floor. It starts past the furthest the camera may go, so the
    // towers themselves are never swallowed, however far out someone zooms.
    const fogNear = fit * 1.8 + bounds.radius * 1.2;
    scene.fog = new Fog(GROUND, fogNear, fogNear + bounds.radius * 5 + 12);

    const camera = new PerspectiveCamera(FOV, aspect0, 0.1, Math.max(200, fit * 10));
    const focus = focusIndex >= 0 ? placed[focusIndex] : null;
    const homeTarget = bounds.center.clone();
    if (focus) {
      homeTarget.lerp(new Vector3(focus.x, (focus.solidH + focus.ghostH) * 0.5, focus.z), 0.5);
    }
    const homePosition = () => homeTarget.clone().addScaledVector(VIEW_DIR, fit);
    camera.position.copy(homePosition());

    // Enough light that the dark-facing sides still read against the dark page.
    scene.add(new HemisphereLight("#f4f7ef", "#16181b", 1.3));
    scene.add(new AmbientLight("#ffffff", 0.8));
    const sun = new DirectionalLight("#ffffff", 2.2);
    sun.position.set(8, 16, 12);
    scene.add(sun);
    const rim = new DirectionalLight("#b7e07a", 0.6);
    rim.position.set(-10, 6, -8);
    scene.add(rim);

    const floor = Math.max(40, fit * 12);
    const groundGeo = new PlaneGeometry(floor, floor);
    const groundMat = new MeshStandardMaterial({ color: GROUND, roughness: 1 });
    const ground = new Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);
    const gridSize = Math.max(12, bounds.radius * 6);
    const grid = new GridHelper(gridSize, Math.round(gridSize / SPACING), "#3a3d42", "#222428");
    grid.position.set(bounds.center.x, 0.002, bounds.center.z);
    scene.add(grid);

    const box = new BoxGeometry(FOOT, 1, FOOT);
    box.translate(0, 0.5, 0);
    const edges = new EdgesGeometry(box);
    const disposables: Array<{ dispose: () => void }> = [
      groundGeo,
      groundMat,
      box,
      edges,
      grid.geometry,
    ];

    const solids: Array<{ mesh: Mesh; line: LineSegments }> = [];
    const ghosts: Array<{ mesh: Mesh; line: LineSegments } | null> = [];
    const pickables: Mesh[] = [];

    placed.forEach((p, i) => {
      const up = p.t.realized >= 0;
      const color = up ? GECKO : ROSE;
      const mat = new MeshStandardMaterial({
        color,
        roughness: 0.5,
        metalness: 0.05,
        emissive: color,
        emissiveIntensity: GLOW,
      });
      const sMat = new LineBasicMaterial({
        color: up ? GECKO_EDGE : ROSE_EDGE,
        transparent: true,
        opacity: SOLID_EDGE,
      });
      disposables.push(mat, sMat);
      const solid = new Mesh(box, mat);
      const sLine = new LineSegments(edges, sMat);
      for (const o of [solid, sLine]) {
        o.position.set(p.x, 0, p.z);
        o.scale.y = still ? p.solidH : 0.001;
        scene.add(o);
      }
      solid.userData.i = i;
      solids.push({ mesh: solid, line: sLine });
      pickables.push(solid);

      if (p.ghostH > 0) {
        const gMat = new MeshBasicMaterial({
          color: ROSE,
          transparent: true,
          opacity: GLASS_FILL,
          depthWrite: false,
        });
        const lMat = new LineBasicMaterial({
          color: ROSE_EDGE,
          transparent: true,
          opacity: GLASS_EDGE,
        });
        disposables.push(gMat, lMat);
        const mesh = new Mesh(box, gMat);
        const line = new LineSegments(edges, lMat);
        for (const o of [mesh, line]) {
          o.position.set(p.x, p.solidH, p.z);
          o.scale.y = still ? p.ghostH : 0.001;
          o.visible = still;
          scene.add(o);
        }
        mesh.userData.i = i;
        pickables.push(mesh);
        ghosts.push({ mesh, line });
      } else {
        ghosts.push(null);
      }
    });

    let ring: Mesh | null = null;
    if (focus) {
      const rGeo = new RingGeometry(0.75, 0.95, 48);
      const rMat = new MeshBasicMaterial({ color: GECKO, transparent: true, opacity: 0.9 });
      disposables.push(rGeo, rMat);
      ring = new Mesh(rGeo, rMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(focus.x, 0.01, focus.z);
      scene.add(ring);
    }

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(homeTarget);
    controls.enableDamping = true;
    controls.enablePan = false;
    controls.minDistance = fence().min;
    controls.maxDistance = fence().max;
    controls.minPolarAngle = 0.15;
    controls.maxPolarAngle = Math.PI / 2.15;
    controls.autoRotate = !still;
    controls.autoRotateSpeed = 0.45;
    let touched = false;
    controls.addEventListener("start", () => {
      controls.autoRotate = false;
      if (!touched) {
        touched = true;
        setMoved(true);
      }
    });
    controls.update();

    // Glide back to the framed view. Instant when reduced motion is on.
    let glide: { from: Vector3; to: Vector3; fromT: Vector3; t0: number } | null = null;
    resetView.current = () => {
      const to = homePosition();
      if (still) {
        camera.position.copy(to);
        controls.target.copy(homeTarget);
        controls.update();
      } else {
        glide = {
          from: camera.position.clone(),
          to,
          fromT: controls.target.clone(),
          t0: performance.now(),
        };
        if (!raf) raf = requestAnimationFrame(frame);
      }
      touched = false;
      setMoved(false);
    };

    // Hover highlight, shared by the pointer and the list beside the city.
    let hovered: number | null = null;
    const paint = (i: number, on: boolean) => {
      const s = solids[i];
      (s.mesh.material as MeshStandardMaterial).emissiveIntensity = on ? GLOW_HOVER : GLOW;
      (s.line.material as LineBasicMaterial).opacity = on ? 1 : SOLID_EDGE;
      const g = ghosts[i];
      if (g) {
        (g.mesh.material as MeshBasicMaterial).opacity = on ? 0.34 : GLASS_FILL;
        (g.line.material as LineBasicMaterial).opacity = on ? 1 : GLASS_EDGE;
      }
    };
    const setHighlight = (i: number | null) => {
      if (hovered === i) return;
      if (hovered !== null) paint(hovered, false);
      hovered = i;
      if (i !== null) paint(i, true);
      el.style.cursor = i === null ? "grab" : "pointer";
    };
    highlight.current = setHighlight;

    const ray = new Raycaster();
    const ndc = new Vector2();
    let pointer: { x: number; y: number } | null = null;
    let down: { x: number; y: number } | null = null;
    const pick = (): number | null => {
      if (!pointer) return null;
      ndc.set((pointer.x / el.clientWidth) * 2 - 1, -(pointer.y / el.clientHeight) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const hit = ray.intersectObjects(pickables, false)[0];
      return hit ? (hit.object.userData.i as number) : null;
    };
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      pointer = { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const onLeave = () => {
      pointer = null;
      lastKey = "";
      setHighlight(null);
      setHover(null);
    };
    const onDown = (e: PointerEvent) => {
      down = { x: e.clientX, y: e.clientY };
    };
    const onUp = (e: PointerEvent) => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) return;
      const i = pick();
      if (i !== null) window.location.assign(hrefFor(placed[i].t.id));
    };
    renderer.domElement.addEventListener("pointermove", onMove);
    renderer.domElement.addEventListener("pointerleave", onLeave);
    renderer.domElement.addEventListener("pointerdown", onDown);
    renderer.domElement.addEventListener("pointerup", onUp);

    const resize = new ResizeObserver(() => {
      const w = el.clientWidth;
      const hh = el.clientHeight;
      if (!w || !hh) return;
      renderer.setSize(w, hh);
      camera.aspect = w / hh;
      camera.updateProjectionMatrix();
      fit = fitDistance(bounds.radius, camera.aspect);
      controls.minDistance = fence().min;
      controls.maxDistance = fence().max;
      if (!touched && !glide) {
        camera.position.copy(homePosition());
        controls.update();
      }
    });
    resize.observe(el);

    // Only draw while on screen.
    let visible = true;
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible && !raf) raf = requestAnimationFrame(frame);
    });
    io.observe(el);

    // Name tags: project each tower top to the screen, drop any tag that would overlap a
    // bigger tower's tag or the hovered one, so they stay legible at any zoom.
    const tagPos = new Vector3();
    const tagWidths: number[] = [];
    // Where the "This trade" pin sits, so name tags keep clear of it.
    let pinBox: [number, number, number, number] | null = null;
    const placeTags = () => {
      const W = host.clientWidth;
      const H = host.clientHeight;
      // On a phone-sized city only the two biggest towers get a tag, or they crowd the view.
      const maxTags = W < 520 ? 2 : labelled.length;
      const taken: Array<[number, number, number, number]> = pinBox ? [pinBox] : [];
      for (let k = 0; k < labelled.length; k++) {
        const node = labelEls.current[k];
        if (!node) continue;
        const p = labelled[k];
        if (k === hovered || k === focusIndex || taken.length - (pinBox ? 1 : 0) >= maxTags) {
          node.style.opacity = "0";
          continue;
        }
        const g = ghosts[k];
        const topY = solids[k].mesh.scale.y + (g?.mesh.visible ? g.mesh.scale.y : 0);
        tagPos.set(p.x, topY + 0.15, p.z).project(camera);
        const x = (tagPos.x * 0.5 + 0.5) * W;
        const y = (-tagPos.y * 0.5 + 0.5) * H;
        if (!tagWidths[k]) tagWidths[k] = node.offsetWidth || 90;
        const w = tagWidths[k];
        const box4: [number, number, number, number] = [x - w / 2, y - LABEL_H - 4, w, LABEL_H];
        const clash =
          tagPos.z > 1 ||
          box4[0] < 2 ||
          box4[0] + w > W - 2 ||
          box4[1] < 2 ||
          taken.some(
            ([ax, ay, aw, ah]) =>
              box4[0] < ax + aw + 4 &&
              ax < box4[0] + w + 4 &&
              box4[1] < ay + ah + 6 &&
              ay < box4[1] + LABEL_H + 6,
          );
        node.style.transform = `translate(${box4[0]}px, ${box4[1]}px)`;
        node.style.opacity = clash ? "0" : "1";
        if (!clash) taken.push(box4);
      }
    };

    const start = performance.now();
    const pinPos = new Vector3();
    let raf = 0;
    let lastPick = -1;
    let lastKey = "";
    function frame(now: number) {
      raf = 0;
      if (!visible || document.hidden) return;
      if (!still) {
        const t = now - start;
        placed.forEach((p, i) => {
          const delay = Math.min(i * 28, 900);
          const k = EASE_OUT(Math.max(0, (t - delay) / 700));
          const sy = Math.max(0.001, p.solidH * k);
          solids[i].mesh.scale.y = sy;
          solids[i].line.scale.y = sy;
          const g = ghosts[i];
          if (g) {
            const kg = EASE_OUT(Math.max(0, (t - delay - 450) / 800));
            for (const o of [g.mesh, g.line]) {
              o.visible = kg > 0;
              o.position.y = sy;
              o.scale.y = Math.max(0.001, p.ghostH * kg);
            }
          }
        });
        if (ring) (ring.material as MeshBasicMaterial).opacity = 0.55 + 0.35 * Math.sin(t / 420);
      }
      if (glide) {
        const k = EASE_OUT(Math.min(1, (now - glide.t0) / 450));
        camera.position.lerpVectors(glide.from, glide.to, k);
        controls.target.lerpVectors(glide.fromT, homeTarget, k);
        if (k >= 1) glide = null;
      }
      controls.update();
      if (pointer && now - lastPick > 40) {
        lastPick = now;
        const i = pick();
        setHighlight(i);
        const key = i === null ? "" : `${i}:${Math.round(pointer.x)}:${Math.round(pointer.y)}`;
        if (key !== lastKey) {
          lastKey = key;
          setHover(i === null ? null : { i, x: pointer.x, y: pointer.y });
        }
      }
      if (focus && pin.current) {
        const i = focusIndex;
        pinPos
          .set(focus.x, solids[i].mesh.scale.y + (ghosts[i]?.mesh.scale.y ?? 0) + 0.3, focus.z)
          .project(camera);
        const x = (pinPos.x * 0.5 + 0.5) * host.clientWidth;
        const y = (-pinPos.y * 0.5 + 0.5) * host.clientHeight;
        pin.current.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
        pin.current.style.opacity = pinPos.z < 1 ? "1" : "0";
        const pw = pin.current.offsetWidth;
        const ph = pin.current.offsetHeight;
        pinBox = pinPos.z < 1 ? [x - pw / 2, y - ph, pw, ph] : null;
      }
      placeTags();
      renderer.render(scene, camera);
      raf = requestAnimationFrame(frame);
    }
    const onVis = () => {
      if (!document.hidden && !raf) raf = requestAnimationFrame(frame);
    };
    document.addEventListener("visibilitychange", onVis);
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", onVis);
      io.disconnect();
      resize.disconnect();
      controls.dispose();
      for (const d of disposables) d.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      highlight.current = () => {};
      resetView.current = () => {};
    };
  }, [placed, labelled, focusIndex, hrefFor]);

  const took = city.towers.reduce((s, t) => s + t.realized, 0);
  const missed = city.towers.reduce((s, t) => s + t.missed, 0);
  const top = placed.slice(0, 5);
  const who = (t: Tower) => t.name ?? short(t.id);
  const unit = city.kind === "token" ? "trader" : "token";
  const tagValue = (t: Tower) =>
    t.missed > 0 ? `${usd(t.missed)} missed` : usd(t.realized, { sign: true });

  if (placed.length === 0) {
    return <p className="text-sm text-zinc-400">No {unit}s to draw yet.</p>;
  }

  if (noGl) {
    return (
      <ol className="divide-y divide-zinc-800 rounded-2xl border border-zinc-800">
        {top.map((p) => (
          <li key={p.t.id} className="flex justify-between gap-3 p-3 text-sm">
            <Link href={hrefFor(p.t.id)} className="font-mono hover:text-gecko">
              {who(p.t)}
            </Link>
            <span className="tabular-nums text-zinc-400">
              {usd(p.t.realized, { sign: true })} taken, {usd(p.t.missed)} missed
            </span>
          </li>
        ))}
      </ol>
    );
  }

  const h = hover ? placed[hover.i] : null;

  return (
    <div
      className={
        arrange === "side" ? "grid gap-4 md:grid-cols-[minmax(0,1fr)_15rem]" : "grid gap-4"
      }
    >
      <div
        ref={wrap}
        role="img"
        aria-label={`3D view of ${placed.length} ${unit}s. Together they took ${usd(took, { sign: true })} and missed ${usd(missed)} at the all-time high.`}
        className="city-canvas relative overflow-hidden rounded-2xl border border-zinc-800 bg-[radial-gradient(ellipse_at_50%_35%,#16181a,#09090b_70%)]"
        style={{ height, cursor: "grab", touchAction: "none" }}
      >
        {labelled.map((p, k) => (
          <div
            key={p.t.id}
            ref={(node) => {
              labelEls.current[k] = node;
            }}
            aria-hidden="true"
            className="pointer-events-none absolute left-0 top-0 flex h-[22px] items-center gap-1.5 whitespace-nowrap rounded-full border border-zinc-700/80 bg-zinc-950/85 px-2 text-[11px] leading-none opacity-0 shadow-[0_2px_8px_rgb(0_0_0/0.45)]"
          >
            <span className="font-mono text-zinc-100">{who(p.t)}</span>
            <span
              className={`tabular-nums ${p.t.missed > 0 || p.t.realized < 0 ? "text-rose-300" : "text-gecko"}`}
            >
              {tagValue(p.t)}
            </span>
          </div>
        ))}
        {focusIndex >= 0 ? (
          <div
            ref={pin}
            className="pointer-events-none absolute left-0 top-0 rounded-full bg-gecko px-2 py-0.5 text-xs font-medium text-zinc-950 shadow-[0_4px_12px_rgb(0_0_0/0.5)]"
          >
            This trade
          </div>
        ) : null}
        {h && hover ? (
          <div
            className="city-tip pointer-events-none absolute z-10 w-56 rounded-xl border border-zinc-700 bg-zinc-900/95 p-3 text-xs shadow-[0_8px_24px_rgb(0_0_0/0.5)]"
            style={{
              left: Math.min(hover.x + 14, (wrap.current?.clientWidth ?? 600) - 236),
              top: Math.max(8, hover.y - 96),
            }}
          >
            <p className="mb-1.5 font-mono text-sm text-zinc-100">{who(h.t)}</p>
            <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 tabular-nums">
              <dt className="text-zinc-400">Took home</dt>
              <dd className={h.t.realized >= 0 ? "text-gecko" : "text-rose-300"}>
                {usd(h.t.realized, { sign: true })}
              </dd>
              {h.t.missed > 0 ? (
                <>
                  <dt className="text-zinc-400">Missed at the top</dt>
                  <dd className="text-rose-300">{usd(h.t.missed)}</dd>
                </>
              ) : null}
              {Math.abs(h.t.open) >= 1 ? (
                <>
                  <dt className="text-zinc-400">Still open</dt>
                  <dd className="text-zinc-200">{usd(h.t.open, { sign: true })}</dd>
                </>
              ) : null}
              <dt className="text-zinc-400">Put in</dt>
              <dd className="text-zinc-200">{usd(h.t.bought)}</dd>
            </dl>
            <p className="mt-2 text-zinc-500">
              Click to open the {city.kind === "token" ? "wallet" : "token"}
            </p>
          </div>
        ) : null}
        <p className="pointer-events-none absolute bottom-3 left-3 text-xs text-zinc-400">
          <span className="on-mouse">Drag to turn, scroll to zoom</span>
          <span className="on-touch">Drag to turn, pinch to zoom</span>
        </p>
        {moved ? (
          <button
            type="button"
            onClick={() => resetView.current()}
            className="absolute bottom-2.5 right-2.5 rounded-full border border-zinc-700 bg-zinc-900/90 px-3 py-1 text-xs text-zinc-200 transition-colors hover:border-zinc-500 hover:text-white focus-visible:outline-2 focus-visible:outline-gecko"
          >
            Reset view
          </button>
        ) : null}
      </div>

      <aside
        className={
          arrange === "side"
            ? "space-y-4 text-sm"
            : "grid gap-x-6 gap-y-4 text-sm sm:grid-cols-[auto_auto_minmax(0,1fr)]"
        }
      >
        <dl className={arrange === "side" ? "grid grid-cols-2 gap-3 md:grid-cols-1" : "space-y-3"}>
          <div>
            <dt className="text-xs text-zinc-500">
              Took home, all {placed.length} {unit}s
            </dt>
            <dd
              className={`text-lg font-semibold tabular-nums ${took >= 0 ? "text-gecko" : "text-rose-300"}`}
            >
              {usd(took, { sign: true })}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-zinc-500">Missed at the all-time high</dt>
            <dd
              className={`text-lg font-semibold tabular-nums ${missed > 0 ? "text-rose-300" : "text-zinc-300"}`}
            >
              {usd(missed)}
            </dd>
          </div>
        </dl>
        <div className="space-y-1.5 text-xs text-zinc-400">
          <p className="flex items-center gap-2">
            <span className="size-3 shrink-0 rounded-sm bg-gecko" /> Solid: profit taken
          </p>
          <p className="flex items-center gap-2">
            <span className="size-3 shrink-0 rounded-sm bg-rose-400" /> Solid: loss taken
          </p>
          <p className="flex items-center gap-2">
            <span className="size-3 shrink-0 rounded-sm border border-rose-200 bg-rose-400/20" />{" "}
            Glass: what the sold tokens were worth at the top
          </p>
        </div>
        <div>
          <p className="mb-1 text-xs text-zinc-500">Tallest towers</p>
          <ol className="space-y-0.5">
            {top.map((p, i) => (
              <li key={p.t.id}>
                <Link
                  href={hrefFor(p.t.id)}
                  onPointerEnter={() => highlight.current(i)}
                  onPointerLeave={() => highlight.current(null)}
                  onFocus={() => highlight.current(i)}
                  onBlur={() => highlight.current(null)}
                  className="flex justify-between gap-2 rounded-md px-1.5 py-1 hover:bg-zinc-800/70 focus-visible:bg-zinc-800/70 focus-visible:outline-none"
                >
                  <span className="truncate font-mono text-zinc-200">{who(p.t)}</span>
                  {p.t.missed > 0 ? (
                    <span className="shrink-0 tabular-nums text-rose-300">
                      {usd(p.t.missed)} missed
                    </span>
                  ) : (
                    <span
                      className={`shrink-0 tabular-nums ${p.t.realized >= 0 ? "text-gecko" : "text-rose-300"}`}
                    >
                      {usd(p.t.realized, { sign: true })}
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ol>
        </div>
      </aside>
    </div>
  );
}
