"use client";
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Backdrop, Orbit, Stage3D, useLite } from "./Stage3D";
import { LADDERS, SNAKES } from "@/games/snakes";
import { SEAT_COLORS } from "@/lib/types";

const THEMES: Record<string, { a: string; b: string; ink: string; frame: string; snake: string[]; sky: "rooftop" | "beach" | "space" | "studio" }> = {
  jungle: { a: "#f6e7b8", b: "#b9e3a0", ink: "#2d4a1a", frame: "#5a3418", snake: ["#3fd67a", "#ffc93c", "#ff7a1a", "#b07bff"], sky: "beach" },
  candy: { a: "#ffe3f1", b: "#d8f7ff", ink: "#6b1f4f", frame: "#ff6fb5", snake: ["#ff3b5c", "#6b4bd1", "#3fd6c6", "#ffc93c"], sky: "studio" },
  night: { a: "#2b1650", b: "#3a1f60", ink: "#ffc93c", frame: "#120818", snake: ["#ff7a1a", "#3fd6c6", "#ff6fb5", "#ffc93c"], sky: "rooftop" },
};
export const cellXZ = (n: number): [number, number] => {
  const k = Math.max(1, Math.min(100, n)) - 1, row = (k / 10) | 0, col = row % 2 ? 9 - (k % 10) : k % 10;
  return [col - 4.5, 4.5 - row];
};

function boardTex(t: (typeof THEMES)["jungle"]) {
  const cv = document.createElement("canvas"); cv.width = cv.height = 1024; const g = cv.getContext("2d")!;
  for (let n = 1; n <= 100; n++) {
    const [x, z] = cellXZ(n), px = (x + 5) * 102.4, py = (z + 5) * 102.4;
    g.fillStyle = (n + (((n - 1) / 10) | 0)) % 2 ? t.a : t.b; g.fillRect(px - 51.2, py - 51.2, 102.4, 102.4);
    g.fillStyle = t.ink; g.globalAlpha = 0.85; g.font = "bold 30px 'Lilita One', Impact, sans-serif"; g.textAlign = "left"; g.textBaseline = "top"; g.fillText(String(n), px - 46, py - 46); g.globalAlpha = 1;
  }
  const [x1, z1] = cellXZ(100); g.fillStyle = "#ffc93c"; g.font = "bold 44px 'Lilita One', Impact, sans-serif"; g.textAlign = "center"; g.fillText("★", (x1 + 5) * 102.4, (z1 + 5) * 102.4);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; return tex;
}

function Ladder({ from, to }: { from: number; to: number }) {
  const [x1, z1] = cellXZ(from), [x2, z2] = cellXZ(to);
  const a = new THREE.Vector3(x1, 0.25, z1), b = new THREE.Vector3(x2, 0.25, z2), len = a.distanceTo(b), mid = a.clone().add(b).multiplyScalar(0.5);
  const ang = Math.atan2(x2 - x1, z2 - z1), rungs = Math.max(2, Math.round(len * 2.2));
  return (
    <group position={mid} rotation={[0, ang, 0]}>
      {[-0.22, 0.22].map((s) => <mesh key={s} position={[s, 0.05, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow><cylinderGeometry args={[0.05, 0.05, len, 10]} /><meshPhysicalMaterial color="#c98636" roughness={0.4} clearcoat={0.6} /></mesh>)}
      {Array.from({ length: rungs }, (_, k) => <mesh key={k} position={[0, 0.05, -len / 2 + ((k + 0.5) * len) / rungs]} rotation={[0, 0, Math.PI / 2]} castShadow><cylinderGeometry args={[0.035, 0.035, 0.44, 8]} /><meshStandardMaterial color="#e0a24a" roughness={0.5} /></mesh>)}
    </group>
  );
}

function stripes(c1: string, c2: string) {
  const cv = document.createElement("canvas"); cv.width = 64; cv.height = 16; const g = cv.getContext("2d")!;
  g.fillStyle = c1; g.fillRect(0, 0, 64, 16); g.fillStyle = c2; for (let x = 0; x < 64; x += 16) g.fillRect(x, 0, 7, 16);
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(10, 1); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function Snake({ head, tail, color, k }: { head: number; tail: number; color: string; k: number }) {
  const [x1, z1] = cellXZ(head), [x2, z2] = cellXZ(tail);
  const curve = useMemo(() => {
    const pts: THREE.Vector3[] = [], A = new THREE.Vector3(x1, 0.22, z1), B = new THREE.Vector3(x2, 0.22, z2), d = B.clone().sub(A), perp = new THREE.Vector3(-d.z, 0, d.x).normalize();
    for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(A.clone().add(d.clone().multiplyScalar(t)).add(perp.clone().multiplyScalar(Math.sin(t * Math.PI * 3 + k) * 0.45 * (1 - t * 0.4)))); }
    return new THREE.CatmullRomCurve3(pts);
  }, [x1, z1, x2, z2, k]);
  const mat = useMemo(() => new THREE.MeshPhysicalMaterial({ map: stripes(color, "#1a0c2e"), roughness: 0.3, clearcoat: 1 }), [color]);
  const ref = useRef<THREE.Group>(null);
  useFrame((s) => { if (ref.current) ref.current.rotation.y = Math.sin(s.clock.elapsedTime * 2 + k) * 0.25; });
  return (
    <group>
      <mesh material={mat} castShadow><tubeGeometry args={[curve, 80, 0.13, 12, false]} /></mesh>
      <group ref={ref} position={[x1, 0.28, z1]}>
        <mesh material={mat} scale={[1.2, 0.8, 1.5]} castShadow><sphereGeometry args={[0.2, 20, 14]} /></mesh>
        {[-0.09, 0.09].map((s) => <mesh key={s} position={[s, 0.12, 0.16]}><sphereGeometry args={[0.05, 10, 8]} /><meshStandardMaterial color="#fff" /></mesh>)}
        {[-0.09, 0.09].map((s) => <mesh key={"p" + s} position={[s, 0.14, 0.2]}><sphereGeometry args={[0.025, 8, 6]} /><meshBasicMaterial color="#000" /></mesh>)}
      </group>
    </group>
  );
}

/** Glass pawn that walks along the rolled path square by square, then rides the ladder or snake. */
function Pawn({ seat, square, path, active, rolls, offset }: { seat: number; square: number; path: number[]; active: boolean; rolls: number; offset: [number, number] }) {
  const ref = useRef<THREE.Group>(null);
  const lite = useLite();
  const mat = useMemo(() => lite ? new THREE.MeshStandardMaterial({ color: SEAT_COLORS[seat], roughness: 0.2 }) : new THREE.MeshPhysicalMaterial({ color: SEAT_COLORS[seat], transmission: 0.6, thickness: 0.4, roughness: 0.08, clearcoat: 1, attenuationColor: new THREE.Color(SEAT_COLORS[seat]), attenuationDistance: 0.4 }), [seat, lite]);
  const profile = useMemo(() => [[0, 0], [0.24, 0], [0.24, 0.05], [0.12, 0.12], [0.08, 0.32], [0.14, 0.38], [0.04, 0.42], [0.12, 0.5], [0.13, 0.58], [0.08, 0.66], [0, 0.68]].map(([x, y]) => new THREE.Vector2(x, y)), []);
  const plan = useRef<{ pts: THREE.Vector3[]; t: number; slide: boolean[] }>({ pts: [], t: 0, slide: [] });
  const at = (n: number) => { const [x, z] = n <= 0 ? [-5.6, 4.5 - seat * 0.6] : cellXZ(n); return new THREE.Vector3(x + offset[0], 0.12, z + offset[1]); };
  useEffect(() => {
    if (!active || !path.length) { plan.current = { pts: [at(square)], t: 0, slide: [] }; return; }
    const pts = [ref.current ? ref.current.position.clone() : at(square)], slide: boolean[] = [];
    for (const p of path) { pts.push(at(Math.abs(p))); slide.push(p < 0); }
    plan.current = { pts, t: 0, slide };
  }, [rolls]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!active) plan.current = { pts: [at(square)], t: 0, slide: [] }; }, [square, offset[0], offset[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  useFrame((_, dt) => {
    const g = ref.current, p = plan.current; if (!g || !p.pts.length) return;
    if (p.pts.length === 1) { g.position.lerp(p.pts[0], 0.2); return; }
    const seg = Math.floor(p.t), slide = p.slide[seg];
    p.t = Math.min(p.pts.length - 1, p.t + dt * (slide ? 1.6 : 5.5));
    const i = Math.min(Math.floor(p.t), p.pts.length - 2), f = p.t - i;
    g.position.lerpVectors(p.pts[i], p.pts[i + 1], f);
    g.position.y = 0.12 + (p.slide[i] ? Math.sin(f * Math.PI) * 0.6 : Math.sin(f * Math.PI) * 0.35);
  });
  return <group ref={ref} position={at(square)}><mesh material={mat} castShadow><latheGeometry args={[profile, 32]} /></mesh></group>;
}

export interface Snakes3DProps { pos: number[]; path: number[]; mover: number; rolls: number; theme: string; preview?: boolean }

function Scene({ pos, path, mover, rolls, theme }: Snakes3DProps) {
  const t = THEMES[theme] ?? THEMES.jungle;
  const tex = useMemo(() => boardTex(t), [t]);
  const offs: [number, number][] = [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]];
  return (
    <group>
      <Backdrop kind={t.sky} />
      <mesh position={[0, -0.15, 0]} receiveShadow castShadow><boxGeometry args={[10.8, 0.3, 10.8]} /><meshPhysicalMaterial color={t.frame} roughness={0.35} clearcoat={1} /></mesh>
      <mesh position={[0, 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[10, 10]} /><meshPhysicalMaterial map={tex} roughness={0.55} clearcoat={0.4} /></mesh>
      {Object.entries(LADDERS).map(([a, b]) => <Ladder key={a} from={+a} to={b} />)}
      {Object.entries(SNAKES).map(([a, b], k) => <Snake key={a} head={+a} tail={b} color={t.snake[k % t.snake.length]} k={k} />)}
      {pos.map((p, i) => <Pawn key={i} seat={i} square={p} path={i === mover ? path : []} active={i === mover} rolls={rolls} offset={offs[i]} />)}
    </group>
  );
}

export default function Snakes3D(p: Snakes3DProps) {
  return (
    <Stage3D camera={{ position: p.preview ? [7, 10, 9] : [0, 12, 8], fov: 42 }} className={p.preview ? "preview" : ""}>
      <Scene {...p} />
      <Orbit target={[0, 0, 0.3]} minPolar={0.15} maxPolar={1.1} minAz={p.preview ? -Infinity : -0.7} maxAz={p.preview ? Infinity : 0.7} minDist={6} maxDist={22} auto={!!p.preview} fit={[6.4, 5.6]} />
    </Stage3D>
  );
}
