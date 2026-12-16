"use client";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { Backdrop, Orbit, Stage3D, useLite } from "./Stage3D";
import type { Mv, P } from "@/games/draughts";

const PIECE_LOOKS: Record<string, [THREE.MeshPhysicalMaterialParameters, THREE.MeshPhysicalMaterialParameters]> = {
  wood: [{ color: "#f3e6cc", roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.15 }, { color: "#2a1a10", roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1 }],
  glass: [{ color: "#ffb07a", transmission: 0.95, thickness: 0.5, roughness: 0.05, ior: 1.5, attenuationColor: new THREE.Color("#ff6a00"), attenuationDistance: 0.6 }, { color: "#a8fff4", transmission: 0.95, thickness: 0.5, roughness: 0.05, ior: 1.5, attenuationColor: new THREE.Color("#0fa89a"), attenuationDistance: 0.6 }],
  metal: [{ color: "#ffc93c", metalness: 1, roughness: 0.2 }, { color: "#c9ced8", metalness: 1, roughness: 0.18 }],
  naija: [{ color: "#0f8a4c", roughness: 0.25, clearcoat: 1 }, { color: "#f7f7f2", roughness: 0.25, clearcoat: 1 }],
};
const BOARDS: Record<string, { light: string; dark: string; frame: string; metal?: number }> = {
  walnut: { light: "#e8c890", dark: "#5a3418", frame: "#2e1608" },
  marble: { light: "#f2f0ec", dark: "#3a3550", frame: "#c9ced8", metal: 0.6 },
  neon: { light: "#22133f", dark: "#0b0618", frame: "#6b4bd1" },
};

const veinTex = (() => {
  let t: THREE.CanvasTexture | null = null;
  return () => {
    if (t) return t;
    const cv = document.createElement("canvas"); cv.width = cv.height = 256; const g = cv.getContext("2d")!;
    g.fillStyle = "#fff"; g.fillRect(0, 0, 256, 256); g.strokeStyle = "rgba(90,90,110,.35)";
    for (let i = 0; i < 14; i++) { g.lineWidth = Math.random() * 2 + 0.5; g.beginPath(); let x = Math.random() * 256, y = 0; g.moveTo(x, y); while (y < 256) { x += (Math.random() - 0.5) * 30; y += 10 + Math.random() * 20; g.lineTo(x, y); } g.stroke(); }
    t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
  };
})();

/** Light and dark squares as two instanced sets (one colour each), so tapping any square still maps to its index. */
function TileSet({ N, look, dark, onSquare }: { N: number; look: string; dark: boolean; onSquare?: (i: number) => void }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const bd = BOARDS[look] ?? BOARDS.walnut;
  const idx = useMemo(() => Array.from({ length: N * N }, (_, i) => i).filter((i) => ((((i / N) | 0) + (i % N)) % 2 === 1) === dark), [N, dark]);
  const mat = useMemo(() => new THREE.MeshPhysicalMaterial({ color: dark ? bd.dark : bd.light, roughness: look === "marble" ? 0.15 : 0.5, clearcoat: look === "marble" ? 1 : 0.3, map: look === "marble" ? veinTex() : null }), [look, dark, bd]);
  useLayoutEffect(() => {
    const m = ref.current; if (!m) return; const o = new THREE.Object3D();
    idx.forEach((i, k) => { o.position.set(i % N - (N - 1) / 2, 0, ((i / N) | 0) - (N - 1) / 2); o.updateMatrix(); m.setMatrixAt(k, o.matrix); });
    m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere();
  }, [N, idx]);
  return (
    <instancedMesh key={N + look + dark} ref={ref} args={[undefined, undefined, idx.length]} material={mat} receiveShadow
      onClick={(e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); if (e.delta > 8 || e.instanceId === undefined) return; onSquare?.(idx[e.instanceId]); }}>
      <boxGeometry args={[1, 0.2, 1]} />
    </instancedMesh>
  );
}
function Tiles(p: { N: number; look: string; onSquare?: (i: number) => void }) {
  return <><TileSet {...p} dark={false} /><TileSet {...p} dark /></>;
}

function NeonGrid({ N }: { N: number }) {
  const geo = useMemo(() => {
    const pts: number[] = [], h = N / 2;
    for (let k = 0; k <= N; k++) { const v = k - h; pts.push(-h, 0.11, v, h, 0.11, v, v, 0.11, -h, v, 0.11, h); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3)); return g;
  }, [N]);
  return <lineSegments geometry={geo}><lineBasicMaterial color="#b07bff" toneMapped={false} /></lineSegments>;
}

const sq = (i: number, N: number) => new THREE.Vector3(i % N - (N - 1) / 2, 0.1, ((i / N) | 0) - (N - 1) / 2);

function Piece({ p, i, N, mat, live, sel, onTap }: { p: P; i: number; N: number; mat: THREE.Material; live: boolean; sel: boolean; onTap: () => void }) {
  const ref = useRef<THREE.Group>(null);
  const anim = useRef({ from: sq(i, N), to: sq(i, N), t: 1, hop: 0.3 });
  useEffect(() => {
    const a = anim.current, nt = sq(i, N);
    if (!a.to.equals(nt)) { a.from = ref.current ? ref.current.position.clone() : a.to.clone(); a.from.y = 0.1; a.to = nt; a.t = 0; a.hop = a.from.distanceTo(nt) > 1.6 ? 0.9 : 0.35; }
  }, [i, N]);
  useFrame((st, dt) => {
    const g = ref.current; if (!g) return; const a = anim.current;
    a.t = Math.min(1, a.t + dt / 0.38); const e = 1 - Math.pow(1 - a.t, 3);
    g.position.lerpVectors(a.from, a.to, e);
    g.position.y = 0.1 + Math.sin(a.t * Math.PI) * a.hop + (sel ? 0.25 + Math.sin(st.clock.elapsedTime * 5) * 0.05 : 0);
  });
  const r = 0.4;
  return (
    <group ref={ref} position={sq(i, N)} onClick={(e) => { e.stopPropagation(); if (e.delta > 8) return; onTap(); }}>
      <mesh castShadow material={mat} position={[0, 0.09, 0]}><cylinderGeometry args={[r, r * 1.02, 0.16, 40]} /></mesh>
      <mesh material={mat} position={[0, 0.17, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[r * 0.7, 0.025, 10, 40]} /></mesh>
      {p.k && (
        <group position={[0, 0.17, 0]}>
          <mesh castShadow material={mat} position={[0, 0.09, 0]}><cylinderGeometry args={[r * 0.98, r, 0.16, 40]} /></mesh>
          <mesh position={[0, 0.24, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[r * 0.42, 0.05, 10, 32]} /><meshStandardMaterial color="#ffc93c" metalness={1} roughness={0.2} /></mesh>
          {[0, 1, 2, 3, 4].map((k) => <mesh key={k} position={[Math.cos((k / 5) * Math.PI * 2) * r * 0.42, 0.33, Math.sin((k / 5) * Math.PI * 2) * r * 0.42]}><coneGeometry args={[0.05, 0.14, 8]} /><meshStandardMaterial color="#ffc93c" metalness={1} roughness={0.2} /></mesh>)}
        </group>
      )}
      {live && !sel && <mesh position={[0, 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[r * 1.05, r * 1.2, 32]} /><meshBasicMaterial color="#ffc93c" toneMapped={false} transparent opacity={0.8} /></mesh>}
    </group>
  );
}

/** A captured piece sinks into the board and fades. */
function Sinking({ pos, mat }: { pos: THREE.Vector3; mat: THREE.Material }) {
  const ref = useRef<THREE.Group>(null), t = useRef(0);
  const m = useMemo(() => { const c = (mat as THREE.MeshPhysicalMaterial).clone(); c.transparent = true; return c; }, [mat]);
  useFrame((_, dt) => { t.current += dt; if (!ref.current) return; ref.current.position.y = 0.1 + t.current * 1.4; ref.current.rotation.x = t.current * 4; m.opacity = Math.max(0, 1 - t.current * 2.2); });
  return <group ref={ref} position={pos}><mesh material={m}><cylinderGeometry args={[0.4, 0.4, 0.16, 32]} /></mesh></group>;
}

function Target({ i, N, onTap }: { i: number; N: number; onTap: () => void }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((s) => { if (ref.current) ref.current.scale.setScalar(1 + Math.sin(s.clock.elapsedTime * 6) * 0.12); });
  const p = sq(i, N);
  return (
    <mesh ref={ref} position={[p.x, 0.12, p.z]} rotation={[-Math.PI / 2, 0, 0]} onClick={(e) => { e.stopPropagation(); if (e.delta > 8) return; onTap(); }}>
      <circleGeometry args={[0.3, 32]} /><meshBasicMaterial color="#ffc93c" toneMapped={false} transparent opacity={0.85} />
    </mesh>
  );
}

export interface Draughts3DProps { N: number; b: (P | null)[]; flip: boolean; sel: number | null; targets: number[]; movable: number[]; last: Mv | null; pieces: string; board: string; onSquare?: (i: number) => void; preview?: boolean }

function Scene({ N, b, flip, sel, targets, movable, pieces, board, onSquare }: Draughts3DProps) {
  const lite = useLite();
  const mats = useMemo(() => (PIECE_LOOKS[pieces] ?? PIECE_LOOKS.wood).map((p) => {
    const q = { ...p }; if (lite && q.transmission) { delete q.transmission; (q as any).transparent = true; (q as any).opacity = 0.85; }
    return new THREE.MeshPhysicalMaterial(q);
  }), [pieces, lite]);
  const [gone, setGone] = useState<{ key: string; pos: THREE.Vector3; o: number }[]>([]);
  const prev = useRef<Map<number, { i: number; o: number }>>(new Map());
  useEffect(() => {
    const now = new Map<number, { i: number; o: number }>(); b.forEach((p, i) => p && now.set(p.id, { i, o: p.o }));
    const lost: { key: string; pos: THREE.Vector3; o: number }[] = [];
    prev.current.forEach((v, id) => { if (!now.has(id)) lost.push({ key: id + "-" + Date.now(), pos: sq(v.i, N), o: v.o }); });
    prev.current = now;
    if (lost.length) { setGone((g) => [...g, ...lost]); setTimeout(() => setGone((g) => g.filter((x) => !lost.includes(x))), 700); }
  }, [b, N]);
  const look = BOARDS[board] ?? BOARDS.walnut;
  return (
    <group rotation={[0, flip ? Math.PI : 0, 0]}>
      <Backdrop kind={board === "neon" ? "space" : "studio"} />
      <mesh position={[0, -0.12, 0]} receiveShadow castShadow><boxGeometry args={[N + 1.2, 0.3, N + 1.2]} /><meshPhysicalMaterial color={look.frame} roughness={0.3} metalness={look.metal ?? 0.1} clearcoat={1} /></mesh>
      <Tiles N={N} look={board} onSquare={onSquare} />
      {board === "neon" && <NeonGrid N={N} />}
      {b.map((p, i) => p && <Piece key={p.id} p={p} i={i} N={N} mat={mats[p.o]} live={movable.includes(i)} sel={sel === i} onTap={() => onSquare?.(i)} />)}
      {gone.map((g) => <Sinking key={g.key} pos={g.pos} mat={mats[g.o]} />)}
      {targets.map((t) => <Target key={t} i={t} N={N} onTap={() => onSquare?.(t)} />)}
    </group>
  );
}

export default function Draughts3D(p: Draughts3DProps) {
  const h = p.N / 2 + 0.8;
  return (
    <Stage3D camera={{ position: p.preview ? [p.N * 0.6, p.N * 0.9, p.N * 0.8] : [0, p.N * 1.05, p.N * 0.62], fov: 40 }} className={p.preview ? "preview" : ""}>
      <Scene {...p} />
      <Orbit target={[0, 0, 0.2]} minPolar={0.15} maxPolar={1.1} minAz={p.preview ? -Infinity : -0.6} maxAz={p.preview ? Infinity : 0.6} minDist={4} maxDist={p.N * 2.4} auto={!!p.preview} fit={[h, h * 0.78]} />
    </Stage3D>
  );
}
