"use client";
import { forwardRef, useMemo } from "react";
import * as THREE from "three";

export type MarbleSet = "swirl" | "chrome" | "neon" | "agate" | "ankara";

export const MARBLE_SETS: Record<MarbleSet, { label: string; hint: string; colors: [string[], string[]] }> = {
  swirl: { label: "Swirl glass", hint: "Clear glass with a ribbon inside", colors: [["#ff7a1a", "#ffd27a", "#fff1e0"], ["#0fb3a3", "#b6fff6", "#e8fffd"]] },
  chrome: { label: "Chrome", hint: "Mirror-polished metal", colors: [["#ffb347", "#c46a10"], ["#7fe8de", "#1b8f86"]] },
  neon: { label: "Neon", hint: "Glows in the dark", colors: [["#ff2fd0", "#ff9af0"], ["#2ff3ff", "#b6fbff"]] },
  agate: { label: "Agate stone", hint: "Polished banded stone", colors: [["#7a2e0e", "#e27a3a", "#f6d3a8"], ["#1b3d6e", "#5fa8e8", "#e6f2ff"]] },
  ankara: { label: "Ankara", hint: "Bold wax-print pattern", colors: [["#ff7a1a", "#6b4bd1", "#ffc93c"], ["#3fd6c6", "#ff3b5c", "#ffe27a"]] },
};

const texCache = new Map<string, THREE.CanvasTexture>();
function canvasTex(key: string, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const hit = texCache.get(key); if (hit) return hit;
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  draw(cv.getContext("2d")!);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.wrapS = THREE.RepeatWrapping;
  texCache.set(key, t); return t;
}
const swirlTex = (c: string[]) => canvasTex("sw" + c.join(), 256, 128, (g) => {
  g.fillStyle = c[2]; g.fillRect(0, 0, 256, 128);
  for (let band = 0; band < 3; band++) {
    g.beginPath(); g.lineWidth = 16 - band * 4; g.strokeStyle = c[band % 2];
    for (let x = 0; x <= 256; x += 4) { const y = 64 + Math.sin((x / 256) * Math.PI * 4 + band * 1.7) * (34 - band * 8); x ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke();
  }
});
const agateTex = (c: string[]) => canvasTex("ag" + c.join(), 256, 128, (g) => {
  const img = g.createImageData(256, 128), cols = c.map((x) => new THREE.Color(x));
  for (let y = 0; y < 128; y++) for (let x = 0; x < 256; x++) {
    const d = Math.hypot(x - 90, (y - 60) * 1.6) + Math.sin(x * 0.09) * 6 + Math.cos(y * 0.13) * 5;
    const k = (Math.sin(d * 0.32) + 1) / 2, i = k < 0.33 ? 0 : k < 0.7 ? 1 : 2, col = cols[i], o = (y * 256 + x) * 4;
    img.data[o] = col.r * 255; img.data[o + 1] = col.g * 255; img.data[o + 2] = col.b * 255; img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
});
const ankaraTex = (c: string[]) => canvasTex("an" + c.join(), 256, 128, (g) => {
  g.fillStyle = c[0]; g.fillRect(0, 0, 256, 128);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++) {
    const cx = x * 32 + (y % 2) * 16 + 16, cy = y * 32 + 16;
    g.fillStyle = c[1]; g.beginPath(); g.arc(cx, cy, 12, 0, Math.PI * 2); g.fill();
    g.fillStyle = c[2]; g.beginPath(); g.arc(cx, cy, 5, 0, Math.PI * 2); g.fill();
    g.strokeStyle = c[2]; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, 15, 0, Math.PI); g.stroke();
  }
});

/** Materials for one player's marbles in a set; shared between all their marbles. */
export function useMarbleMaterials(set: MarbleSet, p: number, lite: boolean) {
  return useMemo(() => {
    const c = MARBLE_SETS[set].colors[p];
    switch (set) {
      case "swirl": {
        const shell = lite
          ? new THREE.MeshStandardMaterial({ color: c[2], transparent: true, opacity: 0.35, roughness: 0.05 })
          : new THREE.MeshPhysicalMaterial({ color: c[2], transmission: 1, thickness: 0.6, roughness: 0.02, ior: 1.5, clearcoat: 1, attenuationColor: new THREE.Color(c[1]), attenuationDistance: 2.5 });
        const core = new THREE.MeshStandardMaterial({ map: swirlTex(c), roughness: 0.3 });
        return { shell, core, coreScale: 0.62 };
      }
      case "chrome": return { shell: new THREE.MeshStandardMaterial({ color: c[0], metalness: 1, roughness: 0.08, envMapIntensity: 1.4 }), core: null, coreScale: 0 };
      case "neon": {
        const core = new THREE.MeshStandardMaterial({ color: c[0], emissive: new THREE.Color(c[0]), emissiveIntensity: 2.4, toneMapped: false });
        const shell = new THREE.MeshPhysicalMaterial({ color: c[1], transparent: true, opacity: 0.25, roughness: 0, clearcoat: 1 });
        return { shell, core, coreScale: 0.78 };
      }
      case "agate": return { shell: lite ? new THREE.MeshStandardMaterial({ map: agateTex(c), roughness: 0.2 }) : new THREE.MeshPhysicalMaterial({ map: agateTex(c), roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.05 }), core: null, coreScale: 0 };
      case "ankara": return { shell: lite ? new THREE.MeshStandardMaterial({ map: ankaraTex(c), roughness: 0.35 }) : new THREE.MeshPhysicalMaterial({ map: ankaraTex(c), roughness: 0.3, sheen: 1, sheenColor: new THREE.Color(c[2]), clearcoat: 0.4 }), core: null, coreScale: 0 };
    }
  }, [set, p, lite]);
}

/** One marble. Glass sets render a coloured core inside a clear shell. */
export const Marble = forwardRef<THREE.Group, { mats: ReturnType<typeof useMarbleMaterials>; r: number; position?: [number, number, number]; ghost?: boolean; castShadow?: boolean }>(
  function Marble({ mats, r, position, ghost, castShadow = true }, ref) {
    return (
      <group ref={ref} position={position}>
        {mats.core && <mesh scale={mats.coreScale} castShadow={castShadow && !ghost} material={mats.core}><sphereGeometry args={[r, 32, 24]} /></mesh>}
        <mesh castShadow={castShadow && !ghost} material={ghost ? undefined : mats.shell}>
          <sphereGeometry args={[r, 40, 28]} />
          {ghost && <meshStandardMaterial color={(mats.shell as any).color ?? "#fff"} transparent opacity={0.35} />}
        </mesh>
      </group>
    );
  }
);
