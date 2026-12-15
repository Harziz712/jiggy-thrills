"use client";
import { useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";

/** Floating game pieces: dice, discs, a calabash bowl, cards and a crown of light. */
function Piece({ kind, pos, color, speed = 1, scale = 1 }: { kind: string; pos: [number, number, number]; color: string; speed?: number; scale?: number }) {
  const ref = useRef<THREE.Group>(null);
  const seed = useMemo(() => Math.random() * 10, []);
  useFrame((st) => {
    const t = st.clock.elapsedTime * speed + seed;
    if (!ref.current) return;
    ref.current.position.y = pos[1] + Math.sin(t) * 0.25;
    ref.current.rotation.x = t * 0.4;
    ref.current.rotation.y = t * 0.55;
  });
  const mat = <meshStandardMaterial color={color} roughness={0.35} metalness={0.15} />;
  return (
    <group ref={ref} position={pos} scale={scale}>
      {kind === "die" && (
        <>
          <mesh><boxGeometry args={[1, 1, 1]} />{mat}</mesh>
          {[[0, 0, 0.51], [0.25, 0.25, -0.51], [-0.25, -0.25, -0.51], [0.51, 0.25, 0.25], [0.51, -0.25, -0.25], [0.51, 0, 0]].map((p, i) => (
            <mesh key={i} position={p as [number, number, number]}><sphereGeometry args={[0.09, 12, 12]} /><meshStandardMaterial color="#22103a" /></mesh>
          ))}
        </>
      )}
      {kind === "disc" && <mesh rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.6, 0.6, 0.22, 40]} />{mat}</mesh>}
      {kind === "ring" && <mesh><torusGeometry args={[0.55, 0.16, 20, 60]} />{mat}</mesh>}
      {kind === "bowl" && <mesh rotation={[Math.PI, 0, 0]}><sphereGeometry args={[0.75, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2]} /><meshStandardMaterial color={color} side={THREE.DoubleSide} roughness={0.6} /></mesh>}
      {kind === "card" && <mesh><boxGeometry args={[0.8, 1.15, 0.04]} />{mat}</mesh>}
      {kind === "gem" && <mesh><octahedronGeometry args={[0.55]} />{mat}</mesh>}
    </group>
  );
}

function Rig() {
  useFrame((st) => {
    st.camera.position.x += (st.pointer.x * 0.8 - st.camera.position.x) * 0.04;
    st.camera.position.y += (st.pointer.y * 0.5 - st.camera.position.y) * 0.04;
    st.camera.lookAt(0, 0, 0);
  });
  return null;
}

export default function Hero3D() {
  return (
    <Canvas camera={{ position: [0, 0, 7], fov: 50 }} dpr={[1, 1.75]} gl={{ antialias: true, alpha: true }}>
      <ambientLight intensity={0.6} />
      <directionalLight position={[4, 5, 5]} intensity={1.6} color="#fff1d6" />
      <pointLight position={[-4, -2, 3]} intensity={30} color="#ff6fb5" />
      <pointLight position={[4, -3, 2]} intensity={25} color="#3fd6c6" />
      <Piece kind="die" pos={[-2.6, 0.6, 0]} color="#fff3e2" scale={0.9} />
      <Piece kind="disc" pos={[2.5, 1.1, -0.5]} color="#ff7a1a" speed={0.8} />
      <Piece kind="disc" pos={[1.4, -1.4, 0.6]} color="#3fd6c6" speed={1.1} scale={0.8} />
      <Piece kind="bowl" pos={[-1.2, -1.5, 0.4]} color="#c98636" speed={0.7} />
      <Piece kind="card" pos={[0.2, 1.7, -1]} color="#ffc93c" speed={0.9} />
      <Piece kind="ring" pos={[3.3, -0.6, -1.5]} color="#b07bff" speed={1.2} scale={0.8} />
      <Piece kind="gem" pos={[-3.4, -1.2, -1.4]} color="#ff3b5c" speed={1} scale={0.8} />
      <Piece kind="die" pos={[0, -0.2, -2.4]} color="#ff6fb5" speed={0.6} scale={0.7} />
      <Rig />
    </Canvas>
  );
}
