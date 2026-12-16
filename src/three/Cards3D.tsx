"use client";
import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Backdrop, Orbit, Stage3D, useLite } from "./Stage3D";
import { CARDS, type Shape } from "@/games/cards";
import { sfx } from "@/lib/sfx";

const CW = 0.95, CH = 1.38, CT = 0.018;
const cache = new Map<string, THREE.Texture>();
function tex(key: string, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, w = 256, h = 372) {
  const hit = cache.get(key); if (hit) return hit;
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h; draw(cv.getContext("2d")!, w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; cache.set(key, t); return t;
}
function rr(g: CanvasRenderingContext2D, w: number, h: number, r: number) { g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, r); }
function shapePath(g: CanvasRenderingContext2D, s: Shape | "jiggy", x: number, y: number, k: number) {
  g.beginPath();
  if (s === "circle") g.arc(x, y, 38 * k, 0, Math.PI * 2);
  else if (s === "triangle") { g.moveTo(x, y - 42 * k); g.lineTo(x + 44 * k, y + 34 * k); g.lineTo(x - 44 * k, y + 34 * k); g.closePath(); }
  else if (s === "square") g.rect(x - 34 * k, y - 34 * k, 68 * k, 68 * k);
  else if (s === "cross") { const a = 13 * k, b = 40 * k; g.moveTo(x - a, y - b); g.lineTo(x + a, y - b); g.lineTo(x + a, y - a); g.lineTo(x + b, y - a); g.lineTo(x + b, y + a); g.lineTo(x + a, y + a); g.lineTo(x + a, y + b); g.lineTo(x - a, y + b); g.lineTo(x - a, y + a); g.lineTo(x - b, y + a); g.lineTo(x - b, y - a); g.lineTo(x - a, y - a); g.closePath(); }
  else if (s === "star") { for (let i = 0; i < 10; i++) { const r = i % 2 ? 18 * k : 44 * k, t = (i * Math.PI) / 5 - Math.PI / 2; i ? g.lineTo(x + Math.cos(t) * r, y + Math.sin(t) * r) : g.moveTo(x + Math.cos(t) * r, y + Math.sin(t) * r); } g.closePath(); }
}
export const faceTex = (id: number) => tex("f" + id, (g, w, h) => {
  const c = CARDS[id] ?? CARDS[0], wild = c.s === "jiggy";
  rr(g, w, h, 22);
  if (wild) { const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, "#c4161c"); gr.addColorStop(1, "#6b4bd1"); g.fillStyle = gr; } else g.fillStyle = "#fff8ee";
  g.fill(); g.lineWidth = 6; g.strokeStyle = wild ? "#ffc93c" : "#c4161c"; g.stroke();
  const ink = wild ? "#ffffff" : "#c4161c";
  g.fillStyle = ink; g.font = "bold 54px 'Lilita One', Impact, sans-serif"; g.textAlign = "left"; g.textBaseline = "top"; g.fillText(String(c.n), 20, 16);
  g.save(); g.translate(w - 20, h - 16); g.rotate(Math.PI); g.fillText(String(c.n), 0, 0); g.restore();
  if (wild) { g.textAlign = "center"; g.textBaseline = "middle"; g.font = "bold 110px 'Lilita One', Impact, sans-serif"; g.fillText("J!", w / 2, h / 2); }
  else { shapePath(g, c.s, w / 2, h / 2, 1.5); g.fill(); shapePath(g, c.s, 34, 100, 0.35); g.fill(); }
});
export const backTex = () => tex("back", (g, w, h) => {
  rr(g, w, h, 22); g.fillStyle = "#a10f14"; g.fill();
  g.save(); g.clip();
  for (let y = -h; y < h * 2; y += 22) { g.fillStyle = y % 44 ? "#c4161c" : "#8a0c10"; g.save(); g.translate(w / 2, h / 2); g.rotate(Math.PI / 4); g.fillRect(-w, y - h, w * 2, 11); g.restore(); }
  g.restore(); g.lineWidth = 10; g.strokeStyle = "#fff3e2"; rr(g, w, h, 22); g.stroke();
  g.beginPath(); g.ellipse(w / 2, h / 2, 70, 90, 0, 0, Math.PI * 2); g.fillStyle = "#22103a"; g.fill(); g.lineWidth = 6; g.strokeStyle = "#ffc93c"; g.stroke();
  g.fillStyle = "#ffc93c"; g.font = "bold 96px 'Lilita One', Impact, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("J", w / 2, h / 2 + 6);
});
const ankaraCloth = () => tex("ankara-cloth", (g, w, h) => {
  g.fillStyle = "#ff7a1a"; g.fillRect(0, 0, w, h);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const cx = x * 64 + (y % 2) * 32 + 32, cy = y * 64 + 32;
    g.fillStyle = "#6b4bd1"; g.beginPath(); g.arc(cx, cy, 24, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#ffc93c"; g.beginPath(); g.arc(cx, cy, 10, 0, Math.PI * 2); g.fill();
    g.strokeStyle = "#22103a"; g.lineWidth = 4; g.beginPath(); g.arc(cx, cy, 30, 0.2, Math.PI - 0.2); g.stroke();
  }
}, 512, 512);

function useCardMats(id: number | null) {
  return useMemo(() => {
    const edge = new THREE.MeshStandardMaterial({ color: "#f2e6d0", roughness: 0.6 });
    const back = new THREE.MeshPhysicalMaterial({ map: backTex(), roughness: 0.35, clearcoat: 0.6 });
    const face = id === null ? back : new THREE.MeshPhysicalMaterial({ map: faceTex(id), roughness: 0.35, clearcoat: 0.6 });
    // box faces: +x, -x, +y (top), -y (bottom), +z, -z
    return [edge, edge, face, back, edge, edge];
  }, [id]);
}
const cardGeo = new THREE.BoxGeometry(CW, CT, CH);

function CardMesh({ id, position, rotation }: { id: number | null; position: [number, number, number]; rotation?: [number, number, number] }) {
  const mats = useCardMats(id);
  return <mesh geometry={cardGeo} material={mats} position={position} rotation={rotation} castShadow receiveShadow />;
}

/** Card that flies from a seat (or the market) to a spot, flipping on the way. */
function Flyer({ id, from, to, toRotY, flip, delay = 0, onLand }: { id: number | null; from: THREE.Vector3; to: THREE.Vector3; toRotY: number; flip: boolean; delay?: number; onLand?: () => void }) {
  const ref = useRef<THREE.Mesh>(null);
  const t = useRef(-delay);
  const mats = useCardMats(id);
  useFrame((_, dt) => {
    const m = ref.current; if (!m) return;
    if (t.current >= 1) return;
    t.current = Math.min(1, t.current + dt / 0.5);
    const k = Math.max(0, t.current), e = 1 - Math.pow(1 - k, 3);
    m.position.lerpVectors(from, to, e); m.position.y += Math.sin(k * Math.PI) * 1.2;
    m.rotation.set(flip ? Math.PI * (1 - e) : 0, toRotY * e, 0);
    m.visible = t.current > 0;
    if (t.current >= 1) onLand?.();
  });
  return <mesh ref={ref} geometry={cardGeo} material={mats} position={from} castShadow visible={false} />;
}

const jit = (i: number) => { const x = Math.sin(i * 12.9898) * 43758.5453; return x - Math.floor(x); };

export interface Cards3DProps { pile: number[]; market: number; hands: number[]; turn: number; viewer: number; lastBy: number; lastDraw: { by: number; k: number; seq: number } | null; table: string; preview?: boolean }

function seatPos(rel: number, n: number): [number, number, number] {
  if (rel === 0) return [0, 0.05, 3.6];
  if (n === 2) return [0, 0.05, -3.2];
  if (n === 3) return rel === 1 ? [-3.1, 0.05, -1.4] : [3.1, 0.05, -1.4];
  return rel === 1 ? [-3.6, 0.05, 0.2] : rel === 2 ? [0, 0.05, -3.2] : [3.6, 0.05, 0.2];
}

function Table({ kind }: { kind: string }) {
  const lite = useLite();
  const cloth = useMemo(() => {
    if (kind === "wood") return new THREE.MeshPhysicalMaterial({ color: "#6a3216", roughness: 0.35, clearcoat: lite ? 0 : 0.8, clearcoatRoughness: 0.15 });
    if (kind === "ankara") { const t = ankaraCloth(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3); return new THREE.MeshPhysicalMaterial({ map: t, roughness: 0.85, sheen: 1, sheenColor: new THREE.Color("#ffc93c"), sheenRoughness: 0.5 }); }
    return new THREE.MeshPhysicalMaterial({ color: "#0f6a45", roughness: 0.95, sheen: 1, sheenColor: new THREE.Color("#5bd69a"), sheenRoughness: 0.6 });
  }, [kind, lite]);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow material={cloth}><circleGeometry args={[5.4, 72]} /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06, 0]}><torusGeometry args={[5.45, 0.22, 16, 96]} /><meshPhysicalMaterial color="#3a1a08" roughness={0.3} clearcoat={1} /></mesh>
      <mesh position={[0, -0.6, 0]}><cylinderGeometry args={[5.5, 5.2, 1.1, 64]} /><meshStandardMaterial color="#24100a" roughness={0.6} /></mesh>
    </group>
  );
}

function TurnRing({ pos }: { pos: [number, number, number] }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((s) => { if (ref.current) { const k = 1 + Math.sin(s.clock.elapsedTime * 4) * 0.06; ref.current.scale.set(k, k, k); } });
  return <mesh ref={ref} rotation={[-Math.PI / 2, 0, 0]} position={[pos[0], 0.03, pos[2]]}><ringGeometry args={[1.05, 1.22, 48]} /><meshBasicMaterial color="#ffc93c" toneMapped={false} transparent opacity={0.85} /></mesh>;
}

function Scene({ pile, market, hands, turn, viewer, lastBy, lastDraw, table }: Cards3DProps) {
  const n = hands.length;
  const rel = (i: number) => (i - viewer + n) % n;
  const PILE = new THREE.Vector3(0.75, 0.04, 0.1), MARKET: [number, number, number] = [-1.1, 0, 0.1];
  const shown = pile.slice(-7);
  const topIdx = pile.length - 1;
  return (
    <group>
      <Backdrop kind="studio" />
      <pointLight position={[0, 6, 0]} intensity={30} color="#ffe2b0" distance={14} castShadow />
      <Table kind={table} />
      {/* market: a stack whose height shows how many are left */}
      {Array.from({ length: Math.min(18, Math.ceil(market / 3)) }, (_, i) => (
        <CardMesh key={"m" + i} id={null} position={[MARKET[0] + (jit(i) - 0.5) * 0.04, 0.02 + i * CT * 1.6, MARKET[2]]} rotation={[0, (jit(i + 9) - 0.5) * 0.08, 0]} />
      ))}
      {/* pile: last few cards, slightly scattered; the newest flies in */}
      {shown.map((id, k) => {
        const idx = pile.length - shown.length + k;
        const p: [number, number, number] = [PILE.x + (jit(idx) - 0.5) * 0.3, 0.02 + k * CT * 1.2, PILE.z + (jit(idx + 3) - 0.5) * 0.3];
        const ry = (jit(idx + 7) - 0.5) * 0.9;
        if (idx === topIdx && lastBy >= 0) {
          const sp = seatPos(rel(lastBy), n);
          return <Flyer key={"fly" + idx} id={id} from={new THREE.Vector3(sp[0], 0.6, sp[2])} to={new THREE.Vector3(...p)} toRotY={ry} flip={rel(lastBy) !== 0} onLand={() => sfx.card()} />;
        }
        return <CardMesh key={"p" + idx} id={id} position={p} rotation={[0, ry, 0]} />;
      })}
      {/* cards drawn from market fly to the player who drew */}
      {lastDraw && Array.from({ length: Math.min(lastDraw.k, 6) }, (_, i) => {
        const sp = seatPos(rel(lastDraw.by), n);
        return <Flyer key={"d" + lastDraw.seq + "-" + i} id={null} from={new THREE.Vector3(MARKET[0], 0.4, MARKET[2])} to={new THREE.Vector3(sp[0] + (i - 1) * 0.2, 0.1, sp[2])} toRotY={0} flip={false} delay={i * 0.12} onLand={i === 0 ? () => sfx.card() : undefined} />;
      })}
      {/* rivals' hands: fanned card backs facing the middle */}
      {hands.map((count, i) => {
        if (rel(i) === 0) return null;
        const [x, , z] = seatPos(rel(i), n), face = Math.atan2(-x, -z), k = Math.min(count, 10);
        return (
          <group key={"h" + i} position={[x, 0.75, z]} rotation={[0, face, 0]}>
            {Array.from({ length: k }, (_, j) => {
              const a = (j - (k - 1) / 2) * 0.13;
              return <CardMesh key={j} id={null} position={[Math.sin(a) * 1.2, Math.cos(a) * 0.15 - 0.15, j * 0.012]} rotation={[-Math.PI / 2 + 0.35, 0, -a]} />;
            })}
          </group>
        );
      })}
      <TurnRing pos={seatPos(rel(turn), n)} />
    </group>
  );
}

export default function Cards3D(p: Cards3DProps) {
  return (
    <Stage3D camera={{ position: p.preview ? [4, 7, 6] : [0, 8.2, 6.8], fov: 40 }} className={p.preview ? "preview" : "cards3d"}>
      <Scene {...p} />
      <Orbit target={[0, 0, 0.3]} minPolar={0.3} maxPolar={1.15} minAz={p.preview ? -Infinity : -0.7} maxAz={p.preview ? Infinity : 0.7} minDist={7} maxDist={14} auto={!!p.preview} fit={[5.2, 4.2]} />
    </Stage3D>
  );
}
