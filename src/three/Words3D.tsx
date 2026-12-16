"use client";
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { Backdrop, Stage3D, useLite } from "./Stage3D";
import { sfx } from "@/lib/sfx";

const STYLES: Record<string, { body: THREE.MeshPhysicalMaterialParameters; face: string; ink: string; glow?: boolean; tray: string }> = {
  maple: { body: { color: "#f0d9a8", roughness: 0.45, clearcoat: 0.6 }, face: "#f6e6c2", ink: "#3a1f0c", tray: "#5a3418" },
  ice: { body: { color: "#d8f7ff", transmission: 0.85, thickness: 0.6, roughness: 0.15, ior: 1.3 }, face: "#eefcff", ink: "#1b3d6e", tray: "#1b3d6e" },
  neon: { body: { color: "#1a0c2e", roughness: 0.3, clearcoat: 1 }, face: "#1a0c2e", ink: "#ff2fd0", glow: true, tray: "#0b0618" },
};
const faceCache = new Map<string, THREE.Texture>();
function faceTex(ch: string, style: string) {
  const k = ch + style, hit = faceCache.get(k); if (hit) return hit;
  const st = STYLES[style] ?? STYLES.maple, cv = document.createElement("canvas"); cv.width = cv.height = 128; const g = cv.getContext("2d")!;
  g.fillStyle = st.face; g.fillRect(0, 0, 128, 128);
  g.fillStyle = st.ink; g.font = "bold 84px 'Lilita One', Impact, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
  if (st.glow) { g.shadowColor = st.ink; g.shadowBlur = 18; }
  g.fillText(ch.toUpperCase(), 64, 70);
  if ("mwnz".includes(ch)) { g.fillRect(40, 108, 48, 5); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; faceCache.set(k, t); return t;
}
const cubeGeo = new RoundedBoxGeometry(0.9, 0.9, 0.9, 4, 0.14);

function Cube({ i, n, ch, style, sel, order, round, onDown, onEnter }: { i: number; n: number; ch: string; style: string; sel: boolean; order: number; round: number; onDown: () => void; onEnter: () => void }) {
  const lite = useLite();
  const st = STYLES[style] ?? STYLES.maple;
  const mats = useMemo(() => {
    const p: any = { ...st.body }; if (lite && p.transmission) { delete p.transmission; p.transparent = true; p.opacity = 0.9; }
    const body = new THREE.MeshPhysicalMaterial(p);
    const top = new THREE.MeshPhysicalMaterial({ map: faceTex(ch, style), roughness: 0.4, clearcoat: 0.5, emissive: st.glow ? new THREE.Color(st.ink) : undefined, emissiveIntensity: st.glow ? 0.25 : 0, emissiveMap: st.glow ? faceTex(ch, style) : null });
    return [body, body, top, body, body, body];
  }, [ch, style, lite, st]);
  const ref = useRef<THREE.Group>(null);
  const home = useMemo(() => new THREE.Vector3((i % n) - (n - 1) / 2, 0.45, ((i / n) | 0) - (n - 1) / 2), [i, n]);
  const spin = useRef({ t: 0, rx: 0, rz: 0, y: 0 });
  useEffect(() => { spin.current = { t: 0, rx: (Math.random() - 0.5) * 12, rz: (Math.random() - 0.5) * 12, y: 3 + Math.random() * 3 }; if (i === 0) sfx.dice(); }, [round, i]);
  useFrame((s, dt) => {
    const g = ref.current; if (!g) return; const sp = spin.current;
    sp.t = Math.min(1, sp.t + dt / (0.7 + (i % 5) * 0.06)); const e = 1 - Math.pow(1 - sp.t, 3), bounce = Math.abs(Math.sin(sp.t * Math.PI * 2.5)) * (1 - sp.t) * 0.6;
    g.position.set(home.x, home.y + (1 - e) * sp.y + bounce + (sel ? 0.28 : 0), home.z);
    g.rotation.set(sp.rx * (1 - e), 0, sp.rz * (1 - e));
    const k = sel ? 1.06 + Math.sin(s.clock.elapsedTime * 6) * 0.02 : 1; g.scale.setScalar(k);
  });
  return (
    <group ref={ref} position={home}>
      <mesh geometry={cubeGeo} material={mats} castShadow receiveShadow
        onPointerDown={(e) => { e.stopPropagation(); (e.target as any)?.releasePointerCapture?.(e.pointerId); onDown(); }}
        onPointerEnter={(e) => { e.stopPropagation(); onEnter(); }} />
      {sel && <mesh position={[0, 0.47, 0]} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[0.36, 0.44, 32]} /><meshBasicMaterial color="#ffc93c" toneMapped={false} /></mesh>}
      {sel && order === 0 && <pointLight position={[0, 1, 0]} intensity={4} distance={2} color="#ffc93c" />}
    </group>
  );
}

function PathLine({ path, n }: { path: number[]; n: number }) {
  const curve = useMemo(() => path.length < 2 ? null : new THREE.CatmullRomCurve3(path.map((i) => new THREE.Vector3((i % n) - (n - 1) / 2, 1.25, ((i / n) | 0) - (n - 1) / 2)), false, "catmullrom", 0.1), [path, n]);
  if (!curve) return null;
  return <mesh><tubeGeometry args={[curve, path.length * 12, 0.06, 8, false]} /><meshBasicMaterial color="#ffc93c" toneMapped={false} transparent opacity={0.85} /></mesh>;
}

function Cam({ n }: { n: number }) {
  const { camera, size } = useThree();
  useEffect(() => {
    const fov = ((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360, aspect = size.width / size.height, h = n / 2 + 0.9;
    const d = Math.max(h / Math.tan(fov), h / (Math.tan(fov) * aspect));
    camera.position.set(0, d * 0.97, d * 0.28); camera.lookAt(0, 0, 0.1);
  }, [camera, size, n]);
  return null;
}

export interface Words3DProps { n: number; grid: string[]; path: number[]; round: number; cubes: string; onTap?: (i: number) => void; preview?: boolean }

export default function Words3D({ n, grid, path, round, cubes, onTap, preview }: Words3DProps) {
  const dragging = useRef(false);
  useEffect(() => { const up = () => (dragging.current = false); window.addEventListener("pointerup", up); return () => window.removeEventListener("pointerup", up); }, []);
  const st = STYLES[cubes] ?? STYLES.maple;
  return (
    <Stage3D camera={{ position: [0, 8, 2], fov: 40 }} className={"words3d" + (preview ? " preview" : "")}>
      <Backdrop kind={cubes === "neon" ? "space" : "studio"} />
      <Cam n={n} />
      <mesh position={[0, -0.1, 0]} receiveShadow><boxGeometry args={[n + 0.8, 0.2, n + 0.8]} /><meshPhysicalMaterial color={st.tray} roughness={0.4} clearcoat={1} /></mesh>
      {[[0, -(n / 2 + 0.45), n + 1, 0.12], [0, n / 2 + 0.45, n + 1, 0.12], [-(n / 2 + 0.45), 0, 0.12, n + 1], [n / 2 + 0.45, 0, 0.12, n + 1]].map(([x, z, w, d], k) => (
        <mesh key={k} position={[x, 0.2, z]} castShadow><boxGeometry args={[w, 0.5, d]} /><meshPhysicalMaterial color={st.tray} roughness={0.3} clearcoat={1} /></mesh>
      ))}
      {grid.map((ch, i) => (
        <Cube key={i + "-" + round} i={i} n={n} ch={ch} style={cubes} sel={path.includes(i)} order={path.indexOf(i)} round={round}
          onDown={() => { if (preview) return; dragging.current = true; onTap?.(i); }}
          onEnter={() => { if (dragging.current && !path.includes(i)) onTap?.(i); }} />
      ))}
      <PathLine path={path} n={n} />
    </Stage3D>
  );
}
