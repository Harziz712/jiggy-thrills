"use client";
import { motion } from "framer-motion";
import { clone, pick, type BoardProps, type GameDef } from "@/lib/types";

export const QC = ["#ff3b5c", "#3fd67a", "#ffc93c", "#4aa3ff"];
const SAFE = [0, 8, 13, 21, 26, 34, 39, 47];
const PATH: [number, number][] = [
  [6, 1], [6, 2], [6, 3], [6, 4], [6, 5], [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6], [0, 7], [0, 8],
  [1, 8], [2, 8], [3, 8], [4, 8], [5, 8], [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14], [7, 14], [8, 14],
  [8, 13], [8, 12], [8, 11], [8, 10], [8, 9], [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8], [14, 7], [14, 6],
  [13, 6], [12, 6], [11, 6], [10, 6], [9, 6], [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0], [7, 0], [6, 0],
];
const HOME: [number, number][][] = [
  [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]], [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],
  [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]], [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]],
];
const BASE_OFF: [number, number][] = [[0, 0], [0, 9], [9, 9], [9, 0]];
const CENTER: [number, number][] = [[7, 6.3], [6.3, 7], [7, 7.7], [7.7, 7]]; // cell origins, +0.5 gives the centre

interface S { q: number[]; pos: number[][]; turn: number; die: number | null; phase: "roll" | "move" | "pass"; sixes: number; rolls: number; won: number; n: number; msg: string }
type M = { a: "roll" } | { a: "move"; t: number } | { a: "pass" };

const abs = (q: number, p: number) => (q * 13 + p) % 52;
const movable = (s: S, seat: number, d: number) =>
  s.pos[seat].map((p, t) => ((p < 0 && d === 6) || (p >= 0 && p + d <= 56) ? t : -1)).filter((t) => t >= 0);

/** Centre of where a seed sits, in board cells (0–15). */
function cellOf(q: number, p: number, t: number): [number, number] {
  if (p < 0) { const [r0, c0] = BASE_OFF[q]; return [r0 + 1.75 + (t >> 1) * 2.5, c0 + 1.75 + (t & 1) * 2.5]; }
  const [r, c] = p <= 50 ? PATH[abs(q, p)] : p <= 55 ? HOME[q][p - 51] : CENTER[q];
  return [r + 0.5, c + 0.5];
}

export const Ludo: GameDef<S, M> = {
  id: "ludo", name: "Ludo", tag: "Roll the 3D die, race your four seeds home, knock rivals back to base.", min: 2, max: 4, accent: "#3fd67a",
  rules: ["Roll the die. You need a 6 to bring a seed out of your base.", "Move any seed the number you rolled. Land on a rival to send them back to base (not on star or start squares).", "A 6, a capture or getting a seed home gives you another roll. Three 6s in a row and you lose the turn.", "You need the exact number to get home. First to bring all four seeds home wins."],
  init(players) {
    const q = players.length === 2 ? [0, 2] : players.length === 3 ? [0, 1, 2] : [0, 1, 2, 3];
    return { q, pos: players.map(() => [-1, -1, -1, -1]), turn: Math.floor(Math.random() * players.length), die: null, phase: "roll", sixes: 0, rolls: 0, won: -1, n: players.length, msg: "" };
  },
  actors: (s) => (s.won >= 0 || s.phase === "pass" ? [] : [s.turn]),
  apply(s, m) {
    const n = clone(s), me = s.turn;
    const next = () => { n.turn = (me + 1) % n.n; n.sixes = 0; n.phase = "roll"; n.die = null; };
    if (m.a === "pass") { if (s.phase !== "pass") return null; next(); return n; }
    if (m.a === "roll") {
      if (s.phase !== "roll") return null;
      const d = 1 + Math.floor(Math.random() * 6); n.die = d; n.rolls++;
      n.sixes = d === 6 ? s.sixes + 1 : 0;
      if (n.sixes === 3) { n.phase = "pass"; n.msg = "Three 6s! Turn lost."; return n; }
      if (!movable(n, me, d).length) { n.phase = "pass"; n.msg = `Rolled ${d}. No moves.`; return n; }
      n.phase = "move"; n.msg = `Rolled ${d}.`; return n;
    }
    if (s.phase !== "move" || !movable(s, me, s.die!).includes(m.t)) return null;
    const d = s.die!, p0 = s.pos[me][m.t], p = p0 < 0 ? 0 : p0 + d;
    n.pos[me][m.t] = p;
    let cap = false;
    if (p <= 50 && !SAFE.includes(abs(s.q[me], p))) {
      const cell = abs(s.q[me], p);
      n.pos.forEach((arr, o) => { if (o === me) return; arr.forEach((op, t) => { if (op >= 0 && op <= 50 && abs(s.q[o], op) === cell) { arr[t] = -1; cap = true; } }); });
    }
    if (n.pos[me].every((x) => x === 56)) { n.won = me; n.msg = "All seeds home!"; return n; }
    n.msg = cap ? "Knocked a rival back to base!" : p === 56 ? "Seed home!" : p0 < 0 ? "A seed comes out." : "";
    if (d === 6 || cap || p === 56) { n.phase = "roll"; n.die = null; if (d !== 6) n.sixes = 0; } else next();
    return n;
  },
  auto: (s) => (s.phase === "pass" ? { m: { a: "pass" }, delay: 1100 } : null),
  bot(s, by, diff) {
    if (s.phase === "roll") return { a: "roll" };
    const d = s.die!, opts = movable(s, by, d);
    if (diff === "chill") return { a: "move", t: pick(opts) };
    const q = s.q[by];
    const score = (t: number) => {
      const p0 = s.pos[by][t], p = p0 < 0 ? 0 : p0 + d; let v = p / 10;
      if (p0 < 0) v += 30;
      if (p === 56) v += 40;
      if (p <= 50) {
        const cell = abs(q, p);
        if (!SAFE.includes(cell)) s.pos.forEach((arr, o) => { if (o !== by) arr.forEach((op) => { if (op >= 0 && op <= 50 && abs(s.q[o], op) === cell) v += 50; }); });
        if (SAFE.includes(cell)) v += 12;
        if (diff === "ruthless" && !SAFE.includes(cell)) {
          s.pos.forEach((arr, o) => { if (o !== by) arr.forEach((op) => { if (op >= 0 && op <= 50) { const gap = (cell - abs(s.q[o], op) + 52) % 52; if (gap >= 1 && gap <= 6) v -= 20; } }); });
        }
      }
      if (p > 50) v += 15;
      return v + Math.random();
    };
    return { a: "move", t: opts.sort((a, b) => score(b) - score(a))[0] };
  },
  botDelay: (s) => (s.phase === "roll" ? 700 : 900),
  outcome: (s) => (s.won >= 0 ? { winners: [s.won] } : null),
  score: (s, i) => `${s.pos[i].filter((p) => p === 56).length}/4`,
  color: (s, i) => QC[s.q[i]],
  Board: LudoBoard,
};

const FACE: Record<number, [number, number]> = { 1: [0, 0], 6: [0, 180], 3: [0, -90], 4: [0, 90], 5: [-90, 0], 2: [90, 0] };
const PIPS: Record<number, number[]> = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
export function Die3D({ value, rolls, color }: { value: number | null; rolls: number; color: string }) {
  const [rx, ry] = FACE[value ?? 1];
  return (
    <div className="die-wrap">
      <motion.div className="die" key={rolls} initial={{ rotateX: rx + 540, rotateY: ry + 720, y: -40 }} animate={{ rotateX: rx, rotateY: ry, y: 0 }} transition={{ duration: 0.9, ease: [0.2, 0.8, 0.3, 1] }}>
        {[1, 6, 3, 4, 5, 2].map((f) => (
          <span key={f} className={"face f" + f} style={{ borderColor: color }}>
            {Array.from({ length: 9 }, (_, i) => <i key={i} className={PIPS[f].includes(i) ? "on" : ""} />)}
          </span>
        ))}
      </motion.div>
    </div>
  );
}

const cellKind = (() => {
  const k: string[] = Array(225).fill("");
  BASE_OFF.forEach(([r0, c0], q) => { for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) k[(r0 + r) * 15 + c0 + c] = "base q" + q; });
  PATH.forEach(([r, c], i) => { k[r * 15 + c] = "trk" + (SAFE.includes(i) ? " safe" : "") + (i % 13 === 0 ? " start q" + i / 13 : ""); });
  HOME.forEach((h, q) => h.forEach(([r, c]) => { k[r * 15 + c] = "hcol q" + q; }));
  for (let r = 6; r <= 8; r++) for (let c = 6; c <= 8; c++) k[r * 15 + c] = "ctr";
  return k;
})();

function LudoBoard({ state: s, players, mine, act }: BoardProps<S, M>) {
  const my = s.won < 0 && mine.includes(s.turn) && !players[s.turn]?.bot;
  const opts = my && s.phase === "move" ? movable(s, s.turn, s.die!) : [];
  const toks: { seat: number; t: number; r: number; c: number }[] = [];
  const stack: Record<string, number> = {};
  s.pos.forEach((arr, seat) => arr.forEach((p, t) => {
    const [r, c] = cellOf(s.q[seat], p, t); const key = p < 0 ? `b${seat}${t}` : `${r},${c}`;
    const k = (stack[key] = (stack[key] ?? -1) + 1);
    toks.push({ seat, t, r: r + (p >= 0 ? k * 0.12 : 0), c: c + (p >= 0 ? k * 0.12 : 0) });
  }));
  return (
    <div className="ludo">
      <div className="lboard">
        {cellKind.map((k, i) => <span key={i} className={"lc " + k} />)}
        {toks.map(({ seat, t, r, c }) => {
          const live = seat === s.turn && opts.includes(t);
          return (
            <motion.button key={seat + "-" + t} className={"ltok" + (live ? " live" : "")} disabled={!live}
              style={{ background: QC[s.q[seat]] }} aria-label={`${players[seat].name} seed ${t + 1}`}
              animate={{ left: `${(c / 15) * 100}%`, top: `${(r / 15) * 100}%` }} transition={{ type: "spring", stiffness: 200, damping: 20 }}
              onClick={() => act({ a: "move", t }, s.turn)} />
          );
        })}
      </div>
      <div className="ldock">
        <Die3D value={s.die} rolls={s.rolls} color={QC[s.q[s.turn]]} />
        <button className="btn gold" disabled={!my || s.phase !== "roll"} onClick={() => act({ a: "roll" }, s.turn)}>
          {s.phase === "move" && my ? "Tap a glowing seed" : "Roll"}
        </button>
      </div>
    </div>
  );
}
