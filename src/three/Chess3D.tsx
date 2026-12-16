"use client";
import { useEffect, useMemo, useRef } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { Backdrop, Orbit, Stage3D, useLite } from "./Stage3D";
import type { CM } from "@/games/chess";

const SETS: Record<string, [THREE.MeshPhysicalMaterialParameters, THREE.MeshPhysicalMaterialParameters]> = {
  glass: [{ color: "#f4f7ff", transmission: 0.95, thickness: 0.8, roughness: 0.04, ior: 1.5 }, { color: "#b7a2ff", transmission: 0.9, thickness: 0.8, roughness: 0.06, ior: 1.5, attenuationColor: new THREE.Color("#3a1f8a"), attenuationDistance: 0.5 }],
  marble: [{ color: "#f2f0ec", roughness: 0.18, clearcoat: 1 }, { color: "#2b2b33", roughness: 0.18, clearcoat: 1 }],
  wood: [{ color: "#f0d9a8", roughness: 0.4, clearcoat: 0.8 }, { color: "#2a1a10", roughness: 0.35, clearcoat: 0.8 }],
  royal: [{ color: "#ffc93c", metalness: 1, roughness: 0.18 }, { color: "#c9ced8", metalness: 1, roughness: 0.15 }],
};
const BOARDS: Record<string, { light: string; dark: string; frame: string }> = {
  walnut: { light: "#e8c890", dark: "#5a3418", frame: "#2e1608" },
  marble: { light: "#f2f0ec", dark: "#3a3550", frame: "#c9ced8" },
  neon: { light: "#22133f", dark: "#0b0618", frame: "#6b4bd1" },
};

const V = (pts: number[][]) => pts.map(([x, y]) => new THREE.Vector2(x, y));
const BASE = [[0, 0], [0.36, 0], [0.36, 0.06], [0.3, 0.1], [0.32, 0.14], [0.24, 0.18]];
const PROFILES: Record<string, number[][]> = {
  P: [...BASE, [0.14, 0.3], [0.1, 0.46], [0.17, 0.5], [0.1, 0.54], [0.15, 0.6], [0.16, 0.68], [0.12, 0.76], [0, 0.79]],
  R: [...BASE, [0.2, 0.3], [0.18, 0.62], [0.26, 0.66], [0.26, 0.82], [0.18, 0.82], [0.18, 0.76], [0, 0.76]],
  B: [...BASE, [0.15, 0.32], [0.11, 0.6], [0.2, 0.64], [0.1, 0.68], [0.17, 0.8], [0.14, 0.94], [0.06, 1.02], [0.08, 1.06], [0, 1.1]],
  Q: [...BASE, [0.17, 0.34], [0.12, 0.74], [0.24, 0.8], [0.13, 0.85], [0.2, 1.02], [0.24, 1.08], [0.12, 1.1], [0, 1.14]],
  K: [...BASE, [0.18, 0.34], [0.13, 0.8], [0.25, 0.86], [0.14, 0.9], [0.2, 1.08], [0.16, 1.14], [0, 1.15]],
  N: [...BASE, [0.2, 0.26], [0, 0.26]],
};
const geoCache = new Map<string, THREE.BufferGeometry>();
function geo(U: string) {
  const hit = geoCache.get(U); if (hit) return hit;
  let g: THREE.BufferGeometry = new THREE.LatheGeometry(V(PROFILES[U]), 40);
  if (U === "N") {
    const s = new THREE.Shape();
    s.moveTo(-0.18, 0); s.lineTo(0.2, 0); s.lineTo(0.18, 0.28); s.quadraticCurveTo(0.24, 0.5, 0.08, 0.66); s.lineTo(0.1, 0.74); s.lineTo(0.02, 0.7);
    s.quadraticCurveTo(-0.14, 0.66, -0.3, 0.48); s.quadraticCurveTo(-0.34, 0.4, -0.26, 0.36); s.lineTo(-0.06, 0.4); s.quadraticCurveTo(-0.2, 0.2, -0.18, 0);
    const head = new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 3, curveSegments: 16 });
    head.translate(0, 0.24, -0.1); head.rotateY(Math.PI / 2);
    const lathe = g.toNonIndexed(); const h2 = head.toNonIndexed();
    const merged = new THREE.BufferGeometry(); const pa = lathe.getAttribute("position"), pb = h2.getAttribute("position"), na = lathe.getAttribute("normal"), nb = h2.getAttribute("normal");
    merged.setAttribute("position", new THREE.Float32BufferAttribute([...(pa.array as Float32Array), ...(pb.array as Float32Array)], 3));
    merged.setAttribute("normal", new THREE.Float32BufferAttribute([...(na.array as Float32Array), ...(nb.array as Float32Array)], 3));
    g = merged;
  }
  geoCache.set(U, g); return g;
}

const sq = (i: number) => new THREE.Vector3((i & 7) - 3.5, 0.1, (i >> 3) - 3.5);

function Piece({ x, i, mat, sel, onTap }: { x: string; i: number; mat: THREE.Material; sel: boolean; onTap: () => void }) {
  const ref = useRef<THREE.Group>(null);
  const a = useRef({ from: sq(i), to: sq(i), t: 1, hop: 0.4 });
  useEffect(() => { const s = a.current, nt = sq(i); if (!s.to.equals(nt)) { s.from = ref.current ? ref.current.position.clone() : s.to.clone(); s.from.y = 0.1; s.to = nt; s.t = 0; s.hop = x.toUpperCase() === "N" ? 1.1 : 0.4; } }, [i, x]);
  useFrame((st, dt) => {
    const g = ref.current; if (!g) return; const s = a.current;
    s.t = Math.min(1, s.t + dt / 0.45); const e = 1 - Math.pow(1 - s.t, 3);
    g.position.lerpVectors(s.from, s.to, e);
    g.position.y = 0.1 + Math.sin(s.t * Math.PI) * s.hop + (sel ? 0.3 + Math.sin(st.clock.elapsedTime * 5) * 0.05 : 0);
  });
  const U = x.toUpperCase(), white = x === U;
  return (
    <group ref={ref} position={sq(i)} rotation={[0, white ? Math.PI : 0, 0]} onClick={(e) => { e.stopPropagation(); if (e.delta > 8) return; onTap(); }}>
      <mesh geometry={geo(U)} material={mat} castShadow />
      {U === "K" && <>
        <mesh material={mat} position={[0, 1.27, 0]} castShadow><boxGeometry args={[0.07, 0.26, 0.07]} /></mesh>
        <mesh material={mat} position={[0, 1.3, 0]} castShadow><boxGeometry args={[0.2, 0.07, 0.07]} /></mesh>
      </>}
      {U === "Q" && Array.from({ length: 8 }, (_, k) => <mesh key={k} material={mat} position={[Math.cos((k / 8) * Math.PI * 2) * 0.21, 1.1, Math.sin((k / 8) * Math.PI * 2) * 0.21]}><sphereGeometry args={[0.04, 10, 8]} /></mesh>)}
      {U === "R" && Array.from({ length: 4 }, (_, k) => <mesh key={k} material={mat} position={[Math.cos((k / 4) * Math.PI * 2 + 0.78) * 0.2, 0.86, Math.sin((k / 4) * Math.PI * 2 + 0.78) * 0.2]}><boxGeometry args={[0.1, 0.09, 0.1]} /></mesh>)}
    </group>
  );
}

function Squares({ look, onSquare }: { look: string; onSquare?: (i: number) => void }) {
  const b = BOARDS[look] ?? BOARDS.walnut;
  return (
    <group>
      {[false, true].map((dark) => <TileSet key={String(dark)} dark={dark} color={dark ? b.dark : b.light} look={look} onSquare={onSquare} />)}
    </group>
  );
}
function TileSet({ dark, color, look, onSquare }: { dark: boolean; color: string; look: string; onSquare?: (i: number) => void }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const idx = useMemo(() => Array.from({ length: 64 }, (_, i) => i).filter((i) => (((i >> 3) + (i & 7)) % 2 === 1) === dark), [dark]);
  useEffect(() => {
    const m = ref.current; if (!m) return; const o = new THREE.Object3D();
    idx.forEach((i, k) => { o.position.set((i & 7) - 3.5, 0, (i >> 3) - 3.5); o.updateMatrix(); m.setMatrixAt(k, o.matrix); });
    m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere();
  }, [idx]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, 32]} receiveShadow onClick={(e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); if (e.delta > 8 || e.instanceId === undefined) return; onSquare?.(idx[e.instanceId]); }}>
      <boxGeometry args={[1, 0.2, 1]} /><meshPhysicalMaterial color={color} roughness={look === "marble" ? 0.12 : 0.45} clearcoat={look === "marble" ? 1 : 0.3} />
    </instancedMesh>
  );
}

function Glow({ i, color, size = 0.32 }: { i: number; color: string; size?: number }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((s) => { if (ref.current) ref.current.scale.setScalar(1 + Math.sin(s.clock.elapsedTime * 6) * 0.1); });
  const p = sq(i);
  return <mesh ref={ref} position={[p.x, 0.115, p.z]} rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[size, 32]} /><meshBasicMaterial color={color} toneMapped={false} transparent opacity={0.8} /></mesh>;
}

export interface Chess3DProps { b: string[]; ids: number[]; flip: boolean; sel: number | null; targets: number[]; last: CM | null; check: number; set: string; board: string; onSquare?: (i: number) => void; preview?: boolean }

function Scene({ b, ids, flip, sel, targets, last, check, set, board, onSquare }: Chess3DProps) {
  const lite = useLite();
  const mats = useMemo(() => (SETS[set] ?? SETS.glass).map((p) => {
    const q: any = { ...p }; if (lite && q.transmission) { delete q.transmission; q.transparent = true; q.opacity = 0.9; q.roughness = 0.1; }
    return new THREE.MeshPhysicalMaterial(q);
  }), [set, lite]);
  const look = BOARDS[board] ?? BOARDS.walnut;
  return (
    <group rotation={[0, flip ? Math.PI : 0, 0]}>
      <Backdrop kind={board === "neon" ? "space" : "studio"} />
      <mesh position={[0, -0.14, 0]} receiveShadow castShadow><boxGeometry args={[9.2, 0.3, 9.2]} /><meshPhysicalMaterial color={look.frame} roughness={0.3} clearcoat={1} metalness={board === "marble" ? 0.5 : 0.1} /></mesh>
      <Squares look={board} onSquare={onSquare} />
      {last && [last.f, last.t].map((i) => <Glow key={"l" + i} i={i} color="#3fd6c6" size={0.46} />)}
      {check >= 0 && <Glow i={check} color="#ff3b5c" size={0.5} />}
      {b.map((x, i) => x && <Piece key={ids[i] >= 0 ? ids[i] : "x" + i} x={x} i={i} mat={mats[x === x.toUpperCase() ? 0 : 1]} sel={sel === i} onTap={() => onSquare?.(i)} />)}
      {targets.map((t) => <group key={"t" + t} onClick={(e) => { e.stopPropagation(); if (e.delta > 8) return; onSquare?.(t); }}><Glow i={t} color="#ffc93c" size={0.24} /></group>)}
    </group>
  );
}

export default function Chess3D(p: Chess3DProps) {
  return (
    <Stage3D camera={{ position: p.preview ? [6, 7, 7] : [0, 9, 7.2], fov: 40 }} className={p.preview ? "preview" : ""}>
      <Scene {...p} />
      <Orbit target={[0, 0.3, 0.3]} minPolar={0.15} maxPolar={1.15} minAz={p.preview ? -Infinity : -0.7} maxAz={p.preview ? Infinity : 0.7} minDist={5} maxDist={20} auto={!!p.preview} fit={[5.2, 4.6]} />
    </Stage3D>
  );
}
