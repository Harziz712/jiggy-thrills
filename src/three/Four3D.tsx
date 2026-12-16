"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Backdrop, Orbit, Stage3D, TableTop, useLite, type SceneKind } from "./Stage3D";
import { Marble, useMarbleMaterials, type MarbleSet } from "./marbles";
import { sfx } from "@/lib/sfx";

const R = 6, C = 7, RAD = 0.41;
const cx = (k: number) => (k - 3) * 1.0;
const cy = (r: number) => (R - 1 - r) * 1.0 + 0.95;
const TOP = 7.7;

const GLASS: Record<SceneKind, string> = { rooftop: "#efe8ff", beach: "#e8fbff", space: "#e0f2ff", studio: "#f0e8ff" };
const FRAME: Record<SceneKind, { color: string; metal: number; rough: number }> = {
  rooftop: { color: "#6b3a1a", metal: 0.1, rough: 0.45 },
  beach: { color: "#f2f2ea", metal: 0, rough: 0.6 },
  space: { color: "#c9ced8", metal: 1, rough: 0.25 },
  studio: { color: "#ffc93c", metal: 0.9, rough: 0.3 },
};

/** A clear plate with 42 round holes, extruded so it has real thickness and bevels. */
function HolePlate({ z, tint, lite }: { z: number; tint: string; lite: boolean }) {
  const geo = useMemo(() => {
    const sh = new THREE.Shape(); const x0 = -3.72, x1 = 3.72, y0 = 0.42, y1 = 6.55, rr = 0.25;
    sh.moveTo(x0 + rr, y0); sh.lineTo(x1 - rr, y0); sh.quadraticCurveTo(x1, y0, x1, y0 + rr); sh.lineTo(x1, y1 - rr); sh.quadraticCurveTo(x1, y1, x1 - rr, y1);
    sh.lineTo(x0 + rr, y1); sh.quadraticCurveTo(x0, y1, x0, y1 - rr); sh.lineTo(x0, y0 + rr); sh.quadraticCurveTo(x0, y0, x0 + rr, y0);
    for (let r = 0; r < R; r++) for (let k = 0; k < C; k++) { const h = new THREE.Path(); h.absarc(cx(k), cy(r), 0.44, 0, Math.PI * 2, true); sh.holes.push(h); }
    return new THREE.ExtrudeGeometry(sh, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2, curveSegments: 24 });
  }, []);
  const mat = useMemo(() => lite
    ? new THREE.MeshStandardMaterial({ color: tint, transparent: true, opacity: 0.2, roughness: 0.05, metalness: 0.3 })
    : new THREE.MeshPhysicalMaterial({ color: tint, transmission: 1, thickness: 0.18, roughness: 0.015, ior: 1.4, clearcoat: 1, clearcoatRoughness: 0.02, specularIntensity: 1, envMapIntensity: 1.3 }), [tint, lite]);
  return <mesh geometry={geo} material={mat} position={[0, 0, z]} castShadow={false} receiveShadow />;
}

function Frame({ kind }: { kind: SceneKind }) {
  const f = FRAME[kind];
  const mat = <meshStandardMaterial color={f.color} metalness={f.metal} roughness={f.rough} />;
  return (
    <group>
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[s * 3.95, 3.55, 0]} castShadow receiveShadow><boxGeometry args={[0.3, 7.1, 1.45]} />{mat}</mesh>
          <mesh position={[s * 3.95, 0.12, 0]} castShadow receiveShadow><boxGeometry args={[0.45, 0.24, 3.2]} />{mat}</mesh>
          <mesh position={[s * 3.95, 7.18, 0]} castShadow><sphereGeometry args={[0.24, 24, 16]} />{mat}</mesh>
        </group>
      ))}
      <mesh position={[0, 0.33, 0]} receiveShadow castShadow><boxGeometry args={[7.6, 0.16, 1.3]} />{mat}</mesh>
    </group>
  );
}

/** A marble that falls into its slot and bounces like glass. */
function Dropping({ mats, k, r, animate, glow }: { mats: any; k: number; r: number; animate: boolean; glow: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const st = useRef({ y: animate ? TOP : cy(r), vy: 0, hits: 0, done: !animate, t: 0 });
  useFrame((_, dt) => {
    const g = ref.current; if (!g) return;
    const s = st.current; dt = Math.min(dt, 1 / 30);
    if (!s.done) {
      s.vy -= 32 * dt; s.y += s.vy * dt; g.rotation.z -= s.vy * dt * 0.6;
      const floor = cy(r);
      if (s.y <= floor) {
        s.y = floor; const v = -s.vy;
        if (v > 1.2) { sfx.clack(Math.min(1, v / 14)); s.vy = v * 0.32; s.hits++; } else { s.vy = 0; s.done = true; }
      }
    }
    g.position.y = s.y;
    if (glow) { s.t += dt; const k2 = 1 + Math.sin(s.t * 6) * 0.07; g.scale.setScalar(k2); }
  });
  return <Marble ref={ref} mats={mats} r={RAD} position={[cx(k), st.current.y, 0]} />;
}

function Ghost({ mats, k }: { mats: any; k: number }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((s) => { if (ref.current) { ref.current.position.y = TOP + Math.sin(s.clock.elapsedTime * 4) * 0.12; ref.current.rotation.y += 0.03; } });
  return <Marble ref={ref} mats={mats} r={RAD} position={[cx(k), TOP, 0]} castShadow={false} />;
}

function WinLight({ cells }: { cells: number[] }) {
  const ref = useRef<THREE.PointLight>(null);
  const [x, y] = useMemo(() => { const xs = cells.map((i) => cx(i % C)), ys = cells.map((i) => cy((i / C) | 0)); return [xs.reduce((a, b) => a + b) / xs.length, ys.reduce((a, b) => a + b) / ys.length]; }, [cells]);
  useFrame((s) => { if (ref.current) ref.current.intensity = 14 + Math.sin(s.clock.elapsedTime * 6) * 8; });
  return <pointLight ref={ref} position={[x, y, 1.6]} color="#fff3c0" distance={8} />;
}

export interface Four3DProps { g: number[]; turn: number; last: number; win: number[] | null; can: boolean; set: MarbleSet; scene: SceneKind; onDrop?: (col: number) => void; preview?: boolean }

function Board({ g, turn, last, win, can, set, scene, onDrop, preview }: Four3DProps) {
  const lite = useLite();
  const m0 = useMarbleMaterials(set, 0, lite), m1 = useMarbleMaterials(set, 1, lite);
  const [hover, setHover] = useState<number | null>(null);
  const top = (k: number) => { for (let r = R - 1; r >= 0; r--) if (g[r * C + k] < 0) return r; return -1; };
  useEffect(() => { if (!can) setHover(null); }, [can]);
  return (
    <group>
      <Backdrop kind={scene} />
      <TableTop kind={scene} y={0} />
      <Frame kind={scene} />
      <HolePlate z={0.48} tint={GLASS[scene]} lite={lite} />
      <HolePlate z={-0.65} tint={GLASS[scene]} lite={lite} />
      {g.map((v, i) => v >= 0 && (
        <Dropping key={i + "-" + v} mats={v ? m1 : m0} k={i % C} r={(i / C) | 0} animate={i === last && !preview} glow={!!win?.includes(i)} />
      ))}
      {win && <WinLight cells={win} />}
      {can && hover !== null && top(hover) >= 0 && <Ghost mats={turn ? m1 : m0} k={hover} />}
      {!preview && Array.from({ length: C }, (_, k) => (
        <mesh key={k} position={[cx(k), 4.1, 0]}
          onPointerOver={(e) => { e.stopPropagation(); if (can) setHover(k); }}
          onPointerOut={() => setHover((h) => (h === k ? null : h))}
          onClick={(e) => { e.stopPropagation(); if (e.delta > 8 || !can || top(k) < 0) return; setHover(null); onDrop?.(k); }}>
          <boxGeometry args={[0.98, 8.4, 1.8]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

export default function Four3D(p: Four3DProps) {
  return (
    <Stage3D camera={{ position: p.preview ? [5, 5.5, 11] : [0, 4.4, 12.5], fov: 38 }} className={p.preview ? "preview" : ""}>
      <Board {...p} />
      <Orbit target={[0, 3.5, 0]} minPolar={0.9} maxPolar={1.62} minAz={p.preview ? -Infinity : -0.8} maxAz={p.preview ? Infinity : 0.8} minDist={8} maxDist={17} auto={!!p.preview} fit={[4.6, 4.2]} />
    </Stage3D>
  );
}
