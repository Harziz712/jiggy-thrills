"use client";
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { Backdrop, Stage3D, useLite } from "./Stage3D";
import { HL, HW, POCKETS, R, simulate, type Ball } from "@/games/pool";
import { sfx } from "@/lib/sfx";

const COLORS = ["#ffffff", "#ffc93c", "#1b5fa8", "#e0262b", "#5a2a9a", "#ff7a1a", "#0f8a4c", "#7a1a12", "#111111"];
const CLOTH: Record<string, { cloth: string; rail: string; sheen: string }> = {
  green: { cloth: "#0f6a45", rail: "#4a220c", sheen: "#5bd69a" },
  blue: { cloth: "#1b5fa8", rail: "#c9ced8", sheen: "#8ac4ff" },
  wine: { cloth: "#7a1f45", rail: "#2a1408", sheen: "#ff9ac4" },
};
const texCache = new Map<number, THREE.Texture>();
function ballTex(n: number) {
  const hit = texCache.get(n); if (hit) return hit;
  const cv = document.createElement("canvas"); cv.width = 256; cv.height = 128; const g = cv.getContext("2d")!;
  const base = n === 0 ? "#fff8ee" : COLORS[n > 8 ? n - 8 : n];
  if (n > 8) { g.fillStyle = "#fff8ee"; g.fillRect(0, 0, 256, 128); g.fillStyle = base; g.fillRect(0, 34, 256, 60); } else { g.fillStyle = base; g.fillRect(0, 0, 256, 128); }
  if (n > 0) for (const cx of [64, 192]) { g.fillStyle = "#fff8ee"; g.beginPath(); g.ellipse(cx, 64, 22, 26, 0, 0, Math.PI * 2); g.fill(); g.fillStyle = "#111"; g.font = "bold 28px Nunito, Arial, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(String(n), cx, 66); }
  if (n === 0) { g.fillStyle = "#e0262b"; g.beginPath(); g.arc(64, 64, 6, 0, Math.PI * 2); g.fill(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; texCache.set(n, t); return t;
}

function useBallMats(lite: boolean) {
  return useMemo(() => Array.from({ length: 16 }, (_, n) => lite ? new THREE.MeshStandardMaterial({ map: ballTex(n), roughness: 0.15 }) : new THREE.MeshPhysicalMaterial({ map: ballTex(n), roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.03 })), [lite]);
}
const sphere = new THREE.SphereGeometry(R, 32, 24);

function Table({ cloth }: { cloth: string }) {
  const c = CLOTH[cloth] ?? CLOTH.green, lite = useLite();
  const railMat = <meshPhysicalMaterial color={c.rail} roughness={0.3} clearcoat={lite ? 0 : 1} metalness={cloth === "blue" ? 0.6 : 0.05} />;
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[HL * 2 + 0.2, HW * 2 + 0.2]} />
        <meshPhysicalMaterial color={c.cloth} roughness={0.95} sheen={1} sheenColor={new THREE.Color(c.sheen)} sheenRoughness={0.5} />
      </mesh>
      {/* cushions */}
      {[[-HL / 2, -HW - 0.08, HL - 0.5, 0], [HL / 2, -HW - 0.08, HL - 0.5, 0], [-HL / 2, HW + 0.08, HL - 0.5, 0], [HL / 2, HW + 0.08, HL - 0.5, 0], [-HL - 0.08, 0, HW * 2 - 0.55, 1], [HL + 0.08, 0, HW * 2 - 0.55, 1]].map(([x, z, len, rot], k) => (
        <mesh key={k} position={[x, 0.08, z]} rotation={[0, rot ? Math.PI / 2 : 0, 0]} castShadow><boxGeometry args={[len, 0.16, 0.16]} /><meshStandardMaterial color={c.cloth} roughness={0.8} /></mesh>
      ))}
      {/* rails */}
      {[[0, -HW - 0.36, HL * 2 + 1.1, 0.42], [0, HW + 0.36, HL * 2 + 1.1, 0.42], [-HL - 0.36, 0, 0.42, HW * 2 + 0.3], [HL + 0.36, 0, 0.42, HW * 2 + 0.3]].map(([x, z, w, d], k) => (
        <mesh key={"r" + k} position={[x, 0.1, z]} castShadow receiveShadow><boxGeometry args={[w, 0.24, d]} />{railMat}</mesh>
      ))}
      {[[-HL / 2, -HW - 0.36], [HL / 2, -HW - 0.36], [-HL / 2, HW + 0.36], [HL / 2, HW + 0.36], [-HL - 0.36, 0], [HL + 0.36, 0]].map(([x, z], k) => (
        <mesh key={"d" + k} position={[x, 0.225, z]}><cylinderGeometry args={[0.05, 0.05, 0.02, 16]} /><meshStandardMaterial color="#f2e6d0" metalness={0.6} roughness={0.2} /></mesh>
      ))}
      {POCKETS.map(([x, z, r], k) => (
        <group key={"p" + k} position={[x, 0.005, z]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[r, 32]} /><meshBasicMaterial color="#050308" /></mesh>
          <mesh position={[0, 0.12, 0]} rotation={[-Math.PI / 2, 0, 0]}><torusGeometry args={[r + 0.03, 0.05, 10, 32]} /><meshStandardMaterial color="#c9ced8" metalness={1} roughness={0.2} /></mesh>
        </group>
      ))}
      <mesh position={[0, -0.45, 0]} castShadow><boxGeometry args={[HL * 2 + 1.0, 0.7, HW * 2 + 1.0]} />{railMat}</mesh>
      {[[-HL, -HW], [HL, -HW], [-HL, HW], [HL, HW]].map(([x, z], k) => <mesh key={"l" + k} position={[x * 0.9, -1.6, z * 0.8]}><cylinderGeometry args={[0.25, 0.18, 1.8, 16]} />{railMat}</mesh>)}
    </group>
  );
}

/** Where the cue ball first meets another ball (or a cushion) along the aim. */
function firstContact(balls: Ball[], ang: number) {
  const c = balls.find((b) => b.n === 0)!, dx = Math.cos(ang), dz = Math.sin(ang);
  let best = Infinity;
  for (const b of balls) {
    if (b.in || b.n === 0) continue;
    const ox = b.x - c.x, oz = b.z - c.z, t = ox * dx + oz * dz; if (t <= 0) continue;
    const perp2 = ox * ox + oz * oz - t * t, rr = 4 * R * R; if (perp2 > rr) continue;
    const hit = t - Math.sqrt(rr - perp2); if (hit < best) best = hit;
  }
  if (best === Infinity) { const tx = dx > 0 ? (HL - R - c.x) / dx : dx < 0 ? (-HL + R - c.x) / dx : Infinity, tz = dz > 0 ? (HW - R - c.z) / dz : dz < 0 ? (-HW + R - c.z) / dz : Infinity; best = Math.min(tx, tz); }
  return { c, dx, dz, d: best };
}

export interface Pool3DProps { balls: Ball[]; shot: { seq: number; vx: number; vz: number; pre: Ball[] } | null; cloth: string; aim: number | null; pow: number; guide: string; onAim?: (a: number) => void; onDone?: () => void; preview?: boolean }

function Scene({ balls, shot, cloth, aim, pow, guide, onAim, onDone, preview }: Pool3DProps) {
  const lite = useLite();
  const mats = useBallMats(lite);
  const { size, camera } = useThree();
  const portrait = size.width < size.height;
  const group = useRef<THREE.Group>(null);
  const meshes = useRef<(THREE.Mesh | null)[]>([]);
  const anim = useRef<{ frames: Float32Array[]; i: number; order: number[]; seq: number }>({ frames: [], i: 0, order: [], seq: -1 });
  const pressed = useRef(false);

  useEffect(() => { camera.lookAt(0, 0, 0); }, [camera, portrait]);
  // play back a shot by re-running the same physics locally
  useEffect(() => {
    if (!shot || shot.seq === anim.current.seq) return;
    const sim = simulate(shot.pre, shot.vx, shot.vz, true);
    anim.current = { frames: sim.frames, i: 0, order: shot.pre.map((b) => b.n), seq: shot.seq };
    shot.pre.forEach((b) => { const m = meshes.current[b.n]; if (m) { m.visible = !b.in; m.position.set(b.x, R, b.z); } });
  }, [shot]);
  useEffect(() => {
    if (anim.current.i < anim.current.frames.length) return;
    balls.forEach((b) => { const m = meshes.current[b.n]; if (m) { m.visible = !b.in; m.position.set(b.x, R, b.z); } });
  }, [balls]);

  useFrame(() => {
    const a = anim.current; if (a.i >= a.frames.length) return;
    const f = a.frames[a.i], prev = a.frames[Math.max(0, a.i - 1)];
    a.order.forEach((n, k) => {
      const m = meshes.current[n]; if (!m) return;
      const x = f[k * 3], z = f[k * 3 + 1], gone = f[k * 3 + 2] > 0;
      const dx = x - prev[k * 3], dz = z - prev[k * 3 + 1], dist = Math.hypot(dx, dz);
      if (dist > 1e-5) { const axis = new THREE.Vector3(dz, 0, -dx).normalize(); m.rotateOnWorldAxis(axis, dist / R); }
      if (gone && m.visible && prev[k * 3 + 2] === 0) sfx.coin();
      m.visible = !gone; m.position.set(x, R, z);
    });
    a.i++;
    if (a.i >= a.frames.length) { balls.forEach((b) => { const m = meshes.current[b.n]; if (m) { m.visible = !b.in; m.position.set(b.x, R, b.z); } }); onDone?.(); }
  });

  const toAngle = (e: ThreeEvent<PointerEvent>) => {
    if (!onAim || !group.current) return;
    const p = group.current.worldToLocal(e.point.clone()), c = balls.find((b) => b.n === 0)!;
    onAim(Math.atan2(p.z - c.z, p.x - c.x));
  };
  const fc = aim !== null && (anim.current.i >= anim.current.frames.length) ? firstContact(balls, aim) : null;
  const lineLen = fc ? (guide === "short" ? Math.min(fc.d, 1.2) : fc.d) : 0;
  return (
    <group ref={group} rotation={[0, portrait ? Math.PI / 2 : 0, 0]}>
      <Backdrop kind="studio" />
      <pointLight position={[0, 5, 0]} intensity={40} color="#fff2d6" distance={14} castShadow={!lite} />
      <Table cloth={cloth} />
      {Array.from({ length: 16 }, (_, n) => {
        const b = balls.find((x) => x.n === n)!;
        return <mesh key={n} ref={(m) => { meshes.current[n] = m; }} geometry={sphere} material={mats[n]} position={[b.x, R, b.z]} visible={!b.in} castShadow />;
      })}
      {fc && (
        <group>
          <mesh position={[fc.c.x + fc.dx * lineLen / 2, R * 0.5, fc.c.z + fc.dz * lineLen / 2]} rotation={[0, -Math.atan2(fc.dz, fc.dx), 0]}>
            <boxGeometry args={[lineLen, 0.01, 0.025]} /><meshBasicMaterial color="#ffffff" transparent opacity={0.7} toneMapped={false} />
          </mesh>
          {guide !== "short" && <mesh position={[fc.c.x + fc.dx * fc.d, R, fc.c.z + fc.dz * fc.d]}><sphereGeometry args={[R, 20, 14]} /><meshBasicMaterial color="#ffffff" transparent opacity={0.3} /></mesh>}
          <group position={[fc.c.x, R + 0.05, fc.c.z]} rotation={[0, -Math.atan2(fc.dz, fc.dx), 0]}>
            <mesh position={[-(R + 0.15 + pow * 0.9) - 2.4, 0.12, 0]} rotation={[0, 0, Math.PI / 2 - 0.05]} castShadow>
              <cylinderGeometry args={[0.035, 0.06, 4.8, 16]} /><meshPhysicalMaterial color="#c98636" roughness={0.3} clearcoat={1} />
            </mesh>
          </group>
        </group>
      )}
      {!preview && onAim && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.3, 0]}
          onPointerDown={(e) => { e.stopPropagation(); pressed.current = true; toAngle(e); }} onPointerUp={() => (pressed.current = false)} onPointerLeave={() => (pressed.current = false)}
          onPointerMove={(e) => { if (pressed.current) toAngle(e); }}>
          <planeGeometry args={[HL * 2 + 2, HW * 2 + 2]} /><meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
}

function Cam({ preview }: { preview?: boolean }) {
  const { camera, size } = useThree();
  useFrame((s) => {
    const portrait = size.width < size.height, aspect = size.width / size.height, fov = ((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360;
    const halfW = portrait ? HW + 0.8 : HL + 0.8, halfH = portrait ? HL + 0.8 : HW + 0.8;
    const d = Math.max(halfH / Math.tan(fov), halfW / (Math.tan(fov) * aspect)) * 1.02;
    const a = preview ? s.clock.elapsedTime * 0.25 : 0;
    camera.position.set(Math.sin(a) * d * 0.35, d * 0.94, Math.cos(a) * d * 0.35 + 0.01); camera.lookAt(0, 0, 0);
  });
  return null;
}

export default function Pool3D(p: Pool3DProps) {
  return (
    <Stage3D camera={{ position: [0, 10, 3], fov: 40 }} className={p.preview ? "preview" : "pool3d"}>
      <Scene {...p} />
      <Cam preview={p.preview} />
    </Stage3D>
  );
}
