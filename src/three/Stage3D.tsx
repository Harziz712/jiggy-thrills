"use client";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { isLite } from "@/lib/sfx";

export type SceneKind = "rooftop" | "beach" | "space" | "studio";

/** Studio reflections generated in-browser (no HDR download), so glass and chrome look real. */
function Env({ intensity = 1 }: { intensity?: number }) {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl);
    const tex = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = tex;
    (scene as any).environmentIntensity = intensity;
    return () => { scene.environment = null; tex.dispose(); pm.dispose(); };
  }, [gl, scene, intensity]);
  return null;
}

/** Drag to tilt and spin the table, within comfortable limits. */
export function Orbit({ target = [0, 0, 0], minPolar = 0.6, maxPolar = 1.45, minAz = -0.8, maxAz = 0.8, minDist = 6, maxDist = 16, auto = false, fit }: {
  target?: [number, number, number]; minPolar?: number; maxPolar?: number; minAz?: number; maxAz?: number; minDist?: number; maxDist?: number; auto?: boolean;
  /** half width / half height of what must stay in view; the camera backs off on narrow screens */
  fit?: [number, number];
}) {
  const { camera, gl, size } = useThree();
  if (fit) {
    const t = Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360), aspect = size.width / Math.max(1, size.height);
    const need = Math.max(fit[1] / t, fit[0] / (t * aspect));
    minDist = Math.min(minDist, need * 0.75); maxDist = Math.max(maxDist, need * 1.35);
  }
  useEffect(() => {
    if (!fit) return;
    const t = Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360), aspect = size.width / Math.max(1, size.height);
    const need = Math.max(fit[1] / t, fit[0] / (t * aspect));
    const tg = new THREE.Vector3(...target), dir = camera.position.clone().sub(tg).normalize();
    camera.position.copy(tg.add(dir.multiplyScalar(need)));
  }, [size.width, size.height]); // eslint-disable-line react-hooks/exhaustive-deps
  const ctl = useRef<OrbitControls | null>(null);
  useEffect(() => {
    const c = new OrbitControls(camera, gl.domElement);
    c.target.set(...target); c.enableDamping = true; c.dampingFactor = 0.08; c.enablePan = false;
    c.minPolarAngle = minPolar; c.maxPolarAngle = maxPolar; c.minAzimuthAngle = minAz; c.maxAzimuthAngle = maxAz;
    c.minDistance = minDist; c.maxDistance = maxDist; c.autoRotate = auto; c.autoRotateSpeed = 0.8;
    c.rotateSpeed = 0.6; c.zoomSpeed = 0.6;
    // keep single taps for game moves: the board still gets the click when the finger barely moves
    c.update(); ctl.current = c;
    return () => c.dispose();
  }, [camera, gl, target[0], target[1], target[2], minPolar, maxPolar, minAz, maxAz, minDist, maxDist, auto]); // eslint-disable-line react-hooks/exhaustive-deps
  useFrame(() => ctl.current?.update());
  return null;
}

const SKY: Record<SceneKind, [string, string, string]> = {
  rooftop: ["#0b0420", "#3a1450", "#ff7a3a"],
  beach: ["#2b4f8f", "#ff9a6a", "#ffd58a"],
  space: ["#02010a", "#0b0b2e", "#2a0f45"],
  studio: ["#1d0d33", "#2b1650", "#3d1d66"],
};

function SkyDome({ kind }: { kind: SceneKind }) {
  const mat = useMemo(() => {
    const [a, b, c] = SKY[kind].map((x) => new THREE.Color(x));
    return new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: { top: { value: a }, mid: { value: b }, bot: { value: c } },
      vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
      fragmentShader: "uniform vec3 top; uniform vec3 mid; uniform vec3 bot; varying vec3 vP; void main(){ float h = vP.y; vec3 c = h > 0.0 ? mix(mid, top, smoothstep(0.0, 0.6, h)) : mix(mid, bot, smoothstep(0.0, -0.35, h)); gl_FragColor = vec4(c, 1.0); }",
    });
  }, [kind]);
  return <mesh material={mat}><sphereGeometry args={[80, 32, 16]} /></mesh>;
}

function Points({ n, spread, y, z, size, colors, twinkle = false }: { n: number; spread: [number, number]; y: [number, number]; z: [number, number]; size: number; colors: string[]; twinkle?: boolean }) {
  const ref = useRef<THREE.Points>(null);
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), c = new Float32Array(n * 3), col = new THREE.Color();
    for (let i = 0; i < n; i++) {
      p[i * 3] = (Math.random() - 0.5) * spread[0]; p[i * 3 + 1] = y[0] + Math.random() * (y[1] - y[0]); p[i * 3 + 2] = z[0] + Math.random() * (z[1] - z[0]);
      col.set(colors[i % colors.length]); c.set([col.r, col.g, col.b], i * 3);
    }
    g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("color", new THREE.BufferAttribute(c, 3));
    return g;
  }, [n, spread, y, z, colors]);
  useFrame((st) => { if (twinkle && ref.current) (ref.current.material as THREE.PointsMaterial).opacity = 0.75 + Math.sin(st.clock.elapsedTime * 2) * 0.15; });
  return <points ref={ref} geometry={geo}><pointsMaterial size={size} vertexColors transparent opacity={0.9} sizeAttenuation depthWrite={false} toneMapped={false} /></points>;
}

/** Catenary of glowing bulbs, like party lights strung over a rooftop. */
function StringLights({ y = 9, z = -2, w = 16, colors = ["#ffc93c", "#ff6fb5", "#3fd6c6", "#ff7a1a"] }) {
  const bulbs = useMemo(() => Array.from({ length: 22 }, (_, i) => { const t = i / 21, x = (t - 0.5) * w; return [x, y - Math.sin(t * Math.PI) * 1.6, z] as [number, number, number]; }), [y, z, w]);
  const curve = useMemo(() => new THREE.CatmullRomCurve3(bulbs.map((b) => new THREE.Vector3(b[0], b[1] + 0.18, b[2]))), [bulbs]);
  return (
    <group>
      <mesh><tubeGeometry args={[curve, 60, 0.02, 6, false]} /><meshBasicMaterial color="#120818" /></mesh>
      {bulbs.map((b, i) => (
        <mesh key={i} position={b}><sphereGeometry args={[0.11, 12, 12]} /><meshBasicMaterial color={colors[i % colors.length]} toneMapped={false} /></mesh>
      ))}
    </group>
  );
}

function Water() {
  const ref = useRef<THREE.Mesh>(null);
  const geo = useMemo(() => new THREE.PlaneGeometry(120, 60, 60, 30), []);
  const base = useMemo(() => Float32Array.from(geo.attributes.position.array as Float32Array), [geo]);
  useFrame((st) => {
    const p = geo.attributes.position as THREE.BufferAttribute, t = st.clock.elapsedTime;
    for (let i = 0; i < p.count; i++) { const x = base[i * 3], y = base[i * 3 + 1]; p.setZ(i, Math.sin(x * 0.25 + t) * 0.15 + Math.cos(y * 0.3 + t * 0.8) * 0.12); }
    p.needsUpdate = true; geo.computeVertexNormals();
  });
  return <mesh ref={ref} geometry={geo} rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.2, -38]}><meshStandardMaterial color="#1b5d8f" metalness={0.6} roughness={0.15} /></mesh>;
}

/** The world behind a game: sky, lights and a few props per theme. */
export function Backdrop({ kind }: { kind: SceneKind }) {
  return (
    <group>
      <SkyDome kind={kind} />
      {kind === "rooftop" && (
        <>
          <Points n={700} spread={[90, 0]} y={[-3, 5]} z={[-60, -35]} size={0.35} colors={["#ffd27a", "#ffb04a", "#fff3e2", "#ff8a5a", "#9ad7ff"]} twinkle />
          <StringLights />
          <pointLight position={[0, 8, 0]} intensity={18} color="#ff9a5a" distance={30} />
        </>
      )}
      {kind === "beach" && (
        <>
          <mesh position={[8, 4, -60]}><circleGeometry args={[6, 48]} /><meshBasicMaterial color="#ffe7a0" toneMapped={false} /></mesh>
          <Water />
          <Points n={40} spread={[60, 0]} y={[10, 22]} z={[-40, -30]} size={0.5} colors={["#fff3e2"]} />
        </>
      )}
      {kind === "space" && (
        <>
          <Points n={1800} spread={[150, 0]} y={[-40, 60]} z={[-75, -20]} size={0.25} colors={["#ffffff", "#b6c8ff", "#ffd9b0", "#ff9ad5"]} twinkle />
          <group position={[-14, 12, -45]} rotation={[0.3, 0, 0.35]}>
            <mesh><sphereGeometry args={[5, 48, 48]} /><meshStandardMaterial color="#b07bff" roughness={0.7} emissive="#2a0f45" /></mesh>
            <mesh rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[8, 0.6, 2, 96]} /><meshStandardMaterial color="#ffc93c" roughness={0.5} emissive="#5a3a00" /></mesh>
          </group>
          <pointLight position={[0, 6, 4]} intensity={10} color="#9ad7ff" distance={30} />
        </>
      )}
    </group>
  );
}

/** A table top under the game, with soft contact shadows. */
export function TableTop({ kind, y = 0, size = 30 }: { kind: SceneKind; y?: number; size?: number }) {
  const look: Record<SceneKind, { color: string; rough: number; metal: number }> = {
    rooftop: { color: "#5a3418", rough: 0.55, metal: 0.05 },
    beach: { color: "#e8c890", rough: 0.9, metal: 0 },
    space: { color: "#14122a", rough: 0.12, metal: 0.6 },
    studio: { color: "#2b1650", rough: 0.4, metal: 0.1 },
  };
  const l = look[kind];
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, y, 0]} receiveShadow>
      <circleGeometry args={[size / 2, 64]} />
      <meshStandardMaterial color={l.color} roughness={l.rough} metalness={l.metal} />
    </mesh>
  );
}

/** Canvas with reflections, shadows and tone mapping; drops to Lite on weaker phones. */
export function Stage3D({ children, camera, className, height }: { children: ReactNode; camera: { position: [number, number, number]; fov?: number }; className?: string; height?: string }) {
  const [lite, setLite] = useState(true);
  useEffect(() => setLite(isLite()), []);
  return (
    <div className={"stage3d " + (className ?? "")} style={height ? { height } : undefined}>
      <Canvas
        shadows={!lite}
        dpr={lite ? 1 : [1, 1.8]}
        camera={{ position: camera.position, fov: camera.fov ?? 40 }}
        gl={{ antialias: !lite, alpha: false, powerPreference: "high-performance" }}
        onCreated={({ gl, scene, camera }) => { gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.05; if (process.env.NEXT_PUBLIC_DEBUG3D) { (window as any).__jt3d = scene; (window as any).__jt3dcam = camera; } }}
      >
        <Env intensity={lite ? 0.8 : 1} />
        <ambientLight intensity={0.35} />
        <directionalLight position={[5, 12, 8]} intensity={1.6} castShadow={!lite} shadow-mapSize={[1024, 1024]} shadow-camera-left={-10} shadow-camera-right={10} shadow-camera-top={10} shadow-camera-bottom={-10} />
        {children}
      </Canvas>
    </div>
  );
}

export const useLite = () => { const [l, s] = useState(true); useEffect(() => s(isLite()), []); return l; };
