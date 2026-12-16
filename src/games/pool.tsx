"use client";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { clone, optsWithDefaults, type BoardProps, type GameDef, type Opts } from "@/lib/types";
import { hasWebGL, sfx } from "@/lib/sfx";

/* ---------- deterministic table physics (same result on every phone) ---------- */
export const HL = 4.5, HW = 2.25, R = 0.13, MAXV = 15;
export const POCKETS: [number, number, number][] = [[-HL, -HW, 0.3], [0, -HW - 0.05, 0.25], [HL, -HW, 0.3], [-HL, HW, 0.3], [0, HW + 0.05, 0.25], [HL, HW, 0.3]];
export interface Ball { n: number; x: number; z: number; in: boolean }
export interface SimOut { balls: Ball[]; potted: number[]; first: number; frames: Float32Array[]; cushions: number }

export function simulate(start: Ball[], vx: number, vz: number, record = false): SimOut {
  const b = start.map((x) => ({ ...x, vx: 0, vz: 0 }));
  const cue = b.find((x) => x.n === 0)!; cue.vx = vx; cue.vz = vz;
  const dt = 1 / 240, fr = 1.1, potted: number[] = []; let first = -1, cushions = 0;
  const frames: Float32Array[] = [];
  for (let step = 0; step < 240 * 25; step++) {
    let moving = false;
    for (const p of b) {
      if (p.in) continue;
      const sp = Math.sqrt(p.vx * p.vx + p.vz * p.vz);
      if (sp > 0) { const ns = Math.max(0, sp - fr * dt); p.vx *= ns / sp; p.vz *= ns / sp; if (ns > 0) moving = true; }
      p.x += p.vx * dt; p.z += p.vz * dt;
      for (const [px, pz, pr] of POCKETS) { const dx = p.x - px, dz = p.z - pz; if (dx * dx + dz * dz < pr * pr) { p.in = true; p.vx = p.vz = 0; potted.push(p.n); break; } }
      if (p.in) continue;
      const nearPocket = POCKETS.some(([px, pz, pr]) => Math.abs(p.x - px) < pr * 1.3 && Math.abs(p.z - pz) < pr * 1.3);
      if (!nearPocket) {
        if (p.x < -HL + R) { p.x = -HL + R; p.vx = -p.vx * 0.82; cushions++; } else if (p.x > HL - R) { p.x = HL - R; p.vx = -p.vx * 0.82; cushions++; }
        if (p.z < -HW + R) { p.z = -HW + R; p.vz = -p.vz * 0.82; cushions++; } else if (p.z > HW - R) { p.z = HW - R; p.vz = -p.vz * 0.82; cushions++; }
      } else if (Math.abs(p.x) > HL + 0.4 || Math.abs(p.z) > HW + 0.4) { p.in = true; potted.push(p.n); }
    }
    for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) {
      const p = b[i], q = b[j]; if (p.in || q.in) continue;
      const dx = q.x - p.x, dz = q.z - p.z, d2 = dx * dx + dz * dz;
      if (d2 < 4 * R * R && d2 > 1e-12) {
        const d = Math.sqrt(d2), nx = dx / d, nz = dz / d, rel = (p.vx - q.vx) * nx + (p.vz - q.vz) * nz;
        const overlap = 2 * R - d; p.x -= nx * overlap / 2; p.z -= nz * overlap / 2; q.x += nx * overlap / 2; q.z += nz * overlap / 2;
        if (rel > 0) { const k = rel * 0.96; p.vx -= k * nx; p.vz -= k * nz; q.vx += k * nx; q.vz += k * nz; }
        if (first < 0 && (p.n === 0 || q.n === 0)) first = p.n === 0 ? q.n : p.n;
      }
    }
    if (record && step % 4 === 0) { const f = new Float32Array(b.length * 3); b.forEach((p, k) => { f[k * 3] = p.x; f[k * 3 + 1] = p.z; f[k * 3 + 2] = p.in ? 1 : 0; }); frames.push(f); }
    if (!moving) break;
  }
  return { balls: b.map(({ n, x, z, in: i }) => ({ n, x, z, in: i })), potted, first, frames, cushions };
}

export function rack(): Ball[] {
  const order = [1, 9, 2, 10, 8, 3, 11, 4, 12, 5, 13, 6, 14, 7, 15], balls: Ball[] = [{ n: 0, x: -HL / 2, z: 0, in: false }];
  let k = 0;
  for (let row = 0; row < 5; row++) for (let j = 0; j <= row; j++) balls.push({ n: order[k++], x: HL / 2 + row * R * 1.74, z: (j - row / 2) * R * 2.02, in: false });
  return balls;
}
const group = (n: number) => (n >= 1 && n <= 7 ? "solid" : n >= 9 ? "stripe" : n === 8 ? "eight" : "cue");

/* ---------- game ---------- */
interface S { balls: Ball[]; turn: number; groups: (string | null)[]; shot: { seq: number; vx: number; vz: number; pre: Ball[] } | null; won: number; msg: string; o: Opts }
type M = { a: "shoot"; ang: number; pow: number };

const clearedOwn = (s: S, p: number) => !!s.groups[p] && s.balls.filter((b) => !b.in && group(b.n) === s.groups[p]).length === 0;

export const Pool: GameDef<S, M> = {
  id: "pool", name: "Pool", tag: "8-ball on a 3D table with real ball physics. Aim, set your power, sink your group, then the 8.", min: 2, max: 2, accent: "#1f7a4d",
  options: [
    { key: "cloth", label: "Cloth", kind: "swatch", default: "green", choices: [
      { v: "green", label: "Tournament green", swatch: ["#0f6a45", "#3a1a08"] }, { v: "blue", label: "Electric blue", swatch: ["#1b5fa8", "#c9ced8"] }, { v: "wine", label: "Owambe wine", swatch: ["#7a1f45", "#ffc93c"] },
    ] },
    { key: "guide", label: "Aiming guide", default: "long", choices: [{ v: "long", label: "Full guide", hint: "Shows where the cue ball hits first" }, { v: "short", label: "Short line", hint: "For sharp shooters" }] },
  ],
  Preview: PoolPreview,
  rules: ["Drag on the table to aim, set your power, then Shoot.", "Sink a ball first to claim solids (1–7) or stripes (9–15).", "Keep shooting while you sink your own balls. Miss, or foul, and it's your rival's turn.", "Fouls: sinking the white, hitting nothing, or hitting the other group first.", "Clear your group, then sink the 8 to win. Sink the 8 too early and you lose."],
  init: (_p, opts) => ({ balls: rack(), turn: Math.random() < 0.5 ? 0 : 1, groups: [null, null], shot: null, won: -1, msg: "Break!", o: optsWithDefaults(Pool, opts) }),
  actors: (s) => (s.won >= 0 ? [] : [s.turn]),
  apply(s, m) {
    if (m.a !== "shoot" || !(m.pow > 0 && m.pow <= 1) || !Number.isFinite(m.ang)) return null;
    const vx = Math.cos(m.ang) * m.pow * MAXV, vz = Math.sin(m.ang) * m.pow * MAXV;
    const out = simulate(s.balls, vx, vz);
    const n = clone(s), me = s.turn, opp = 1 - me;
    n.msg = "";
    n.shot = { seq: (s.shot?.seq ?? 0) + 1, vx, vz, pre: s.balls };
    n.balls = out.balls;
    const pot = out.potted.filter((x) => x !== 0), mine = s.groups[me];
    const cleared = clearedOwn(s, me);
    let foul = "";
    if (out.potted.includes(0)) foul = "Scratch! The white went in.";
    else if (out.first < 0) foul = "Foul: you didn't hit a ball.";
    else if (mine && group(out.first) !== mine && !(cleared && out.first === 8)) foul = "Foul: you hit the wrong group first.";
    else if (!mine && out.first === 8) foul = "Foul: you hit the 8 first.";
    if (pot.includes(8)) {
      n.won = cleared && !foul ? me : opp; n.msg = n.won === me ? "The 8 goes in. Game!" : "The 8 went in too early!";
      return n;
    }
    if (out.potted.includes(0)) { const c = n.balls.find((b) => b.n === 0)!; c.in = false; c.x = -HL / 2; c.z = 0; while (n.balls.some((b) => b.n !== 0 && !b.in && Math.hypot(b.x - c.x, b.z - c.z) < 2.2 * R)) c.z += 2.2 * R; }
    if (!mine && !foul && pot.length) { const g = group(pot[0]); n.groups[me] = g; n.groups[opp] = g === "solid" ? "stripe" : "solid"; }
    const ownPotted = pot.filter((x) => group(x) === n.groups[me]).length;
    if (foul) { n.turn = opp; n.msg = foul; }
    else if (ownPotted) { n.msg = (!mine ? `You're on ${n.groups[me]}s! ` : `Sunk ${ownPotted}! `) + "Shoot again."; }
    else { n.turn = opp; n.msg = pot.length ? "Only their balls went in." : "Nothing went in."; }
    return n;
  },
  bot(s, by, diff) {
    const cue = s.balls.find((b) => b.n === 0)!, mine = s.groups[by], cleared = clearedOwn(s, by);
    const targets = s.balls.filter((b) => !b.in && b.n !== 0 && (cleared ? b.n === 8 : mine ? group(b.n) === mine : b.n !== 8));
    const cands: { ang: number; pow: number }[] = [];
    for (const t of targets) for (const [px, pz] of POCKETS) {
      const dx = px - t.x, dz = pz - t.z, d = Math.hypot(dx, dz), gx = t.x - (dx / d) * 2 * R, gz = t.z - (dz / d) * 2 * R;
      const ang = Math.atan2(gz - cue.z, gx - cue.x);
      for (const pow of diff === "ruthless" ? [0.4, 0.6, 0.85] : [0.55, 0.85]) cands.push({ ang, pow });
    }
    for (let k = 0; k < 8; k++) cands.push({ ang: Math.random() * Math.PI * 2, pow: 0.5 + Math.random() * 0.4 });
    const noise = { chill: 0.06, sharp: 0.02, ruthless: 0.004 }[diff], limit = { chill: 12, sharp: 40, ruthless: 120 }[diff];
    let best = { ang: cands[0]?.ang ?? 0, pow: 0.7 }, bestV = -1e9;
    for (const c of cands.slice(0, limit)) {
      const ang = c.ang + (Math.random() - 0.5) * noise, vx = Math.cos(ang) * c.pow * MAXV, vz = Math.sin(ang) * c.pow * MAXV;
      const o = simulate(s.balls, vx, vz); let v = 0;
      const pot = o.potted.filter((x) => x !== 0);
      if (o.potted.includes(0)) v -= 300;
      if (o.first < 0) v -= 200;
      if (pot.includes(8)) v += cleared && !o.potted.includes(0) ? 5000 : -5000;
      for (const x of pot) v += (mine ? group(x) === mine : x !== 8) ? 120 : -60;
      if (mine && o.first >= 0 && group(o.first) !== mine && !(cleared && o.first === 8)) v -= 150;
      v += Math.random() * 10;
      if (v > bestV) { bestV = v; best = { ang, pow: c.pow }; }
    }
    return { a: "shoot", ang: best.ang, pow: best.pow };
  },
  botDelay: (s) => 1600 + (s.shot ? 2600 : 0),
  outcome: (s) => (s.won >= 0 ? { winners: [s.won] } : null),
  score: (s, i) => (s.groups[i] ? `${s.groups[i]}s · ${7 - s.balls.filter((b) => !b.in && group(b.n) === s.groups[i]).length}/7` : "Open table"),
  Board: PoolBoard,
};

const Table3D = dynamic(() => import("@/three/Pool3D"), { ssr: false, loading: () => <div className="stage3d loading">Racking the balls…</div> });
function PoolPreview({ opts }: { opts: Opts }) {
  const [gl, setGl] = useState<boolean | null>(null);
  useEffect(() => setGl(hasWebGL()), []);
  if (!gl) return null;
  return <Table3D preview balls={rack()} shot={null} cloth={opts.cloth || "green"} aim={null} pow={0} guide="long" />;
}

function PoolBoard({ state: s, players, mine, act }: BoardProps<S, M>) {
  const my = s.won < 0 && mine.includes(s.turn) && !players[s.turn]?.bot;
  const [ang, setAng] = useState(0);
  const [pow, setPow] = useState(0.6);
  const [rolling, setRolling] = useState(false);
  const [gl, setGl] = useState<boolean | null>(null);
  useEffect(() => setGl(hasWebGL()), []);
  useEffect(() => { if (!s.shot) return; sfx.clack(1); setRolling(true); }, [s.shot?.seq]); // eslint-disable-line react-hooks/exhaustive-deps
  // aim at the nearest object ball by default
  useEffect(() => {
    const c = s.balls.find((b) => b.n === 0); const t = s.balls.filter((b) => !b.in && b.n !== 0).sort((a, b) => Math.hypot(a.x - c!.x, a.z - c!.z) - Math.hypot(b.x - c!.x, b.z - c!.z))[0];
    if (c && t) setAng(Math.atan2(t.z - c.z, t.x - c.x));
  }, [s.turn, s.shot?.seq]); // eslint-disable-line react-hooks/exhaustive-deps
  const canShoot = my && !rolling;
  return (
    <div className="pool">
      {gl ? <Table3D balls={s.balls} shot={s.shot} cloth={s.o?.cloth || "green"} aim={canShoot ? ang : null} pow={pow} guide={s.o?.guide || "long"} onAim={canShoot ? setAng : undefined} onDone={() => setRolling(false)} />
        : gl === false ? <p className="hint">Pool needs 3D graphics, which this browser doesn&apos;t support.</p> : <div className="stage3d loading" />}
      <div className="pool-ctl">
        <label className="pow">Power <input type="range" min={0.1} max={1} step={0.01} value={pow} disabled={!canShoot} onChange={(e) => setPow(+e.target.value)} /><b>{Math.round(pow * 100)}%</b></label>
        <div className="row">
          <button className="btn" disabled={!canShoot} onClick={() => setAng((a) => a - 0.02)} aria-label="Aim left">⟲</button>
          <button className="btn gold" disabled={!canShoot} onClick={() => act({ a: "shoot", ang, pow }, s.turn)}>{my ? (rolling ? "Rolling…" : "Shoot") : `${players[s.turn]?.name} is aiming`}</button>
          <button className="btn" disabled={!canShoot} onClick={() => setAng((a) => a + 0.02)} aria-label="Aim right">⟳</button>
        </div>
        <p className="hint">{canShoot ? "Drag on the table to aim. Fine-tune with ⟲ ⟳." : ""}</p>
      </div>
    </div>
  );
}
