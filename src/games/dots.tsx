"use client";
import { motion } from "framer-motion";
import { clone, pick, shuffle, SEAT_COLORS, type BoardProps, type GameDef } from "@/lib/types";

interface S { N: number; taken: number[]; own: number[]; turn: number; last: number; sc: number[]; n: number; msg: string }
interface M { l: number }
interface Ln { h: boolean; r: number; c: number }

const lines = (N: number): Ln[] => {
  const L: Ln[] = [];
  for (let r = 0; r <= N; r++) for (let c = 0; c < N; c++) L.push({ h: true, r, c });
  for (let r = 0; r < N; r++) for (let c = 0; c <= N; c++) L.push({ h: false, r, c });
  return L;
};
const idx = (N: number, h: boolean, r: number, c: number) => (h ? r * N + c : (N + 1) * N + r * (N + 1) + c);
const boxes = (N: number, l: Ln) => {
  const b: [number, number][] = [];
  if (l.h) { if (l.r > 0) b.push([l.r - 1, l.c]); if (l.r < N) b.push([l.r, l.c]); }
  else { if (l.c > 0) b.push([l.r, l.c - 1]); if (l.c < N) b.push([l.r, l.c]); }
  return b;
};
const sides = (N: number, t: number[], r: number, c: number) =>
  [idx(N, true, r, c), idx(N, true, r + 1, c), idx(N, false, r, c), idx(N, false, r, c + 1)].filter((i) => t[i] >= 0).length;

export const Dots: GameDef<S, M> = {
  id: "dots", name: "Dots & Boxes", tag: "Draw lines, close boxes, never hand over a chain.", min: 2, max: 4, accent: "#3fd6c6",
  rules: ["Take turns drawing one line between two dots.", "Close the fourth side of a box and it's yours, and you go again.", "Most boxes when the grid is full wins."],
  init(players) {
    const N = players.length > 2 ? 5 : 4;
    return { N, taken: Array(lines(N).length).fill(-1), own: Array(N * N).fill(-1), turn: Math.floor(Math.random() * players.length), last: -1, sc: players.map(() => 0), n: players.length, msg: "" };
  },
  actors: (s) => (s.own.every((o) => o >= 0) ? [] : [s.turn]),
  apply(s, m) {
    if (s.taken[m.l] !== -1 || m.l < 0 || m.l >= s.taken.length) return null;
    const n = clone(s); const L = lines(s.N); n.taken[m.l] = s.turn; n.last = m.l;
    let got = 0;
    for (const [r, c] of boxes(s.N, L[m.l])) if (sides(s.N, n.taken, r, c) === 4 && n.own[r * s.N + c] < 0) { n.own[r * s.N + c] = s.turn; n.sc[s.turn]++; got++; }
    n.msg = got ? `Closed ${got > 1 ? got + " boxes" : "a box"}. Go again!` : "";
    if (!got) n.turn = (s.turn + 1) % s.n;
    return n;
  },
  bot(s, _by, diff) {
    const N = s.N, L = lines(N), t = s.taken;
    const free = L.map((_, i) => i).filter((i) => t[i] < 0);
    const comp = free.filter((i) => boxes(N, L[i]).some(([r, c]) => sides(N, t, r, c) === 3));
    const safe = free.filter((i) => boxes(N, L[i]).every(([r, c]) => sides(N, t, r, c) < 2));
    if (diff === "chill") return { l: comp.length && Math.random() < 0.6 ? pick(comp) : pick(Math.random() < 0.5 && safe.length ? safe : free) };
    if (comp.length) return { l: pick(comp) };
    if (safe.length) return { l: pick(safe) };
    if (diff === "sharp") return { l: pick(free) };
    const give = (i: number) => {
      const tt = t.slice(); tt[i] = 9; let n = 0, again = true;
      while (again) {
        again = false;
        for (let j = 0; j < L.length; j++) if (tt[j] < 0 && boxes(N, L[j]).some(([r, c]) => sides(N, tt, r, c) === 3)) {
          tt[j] = 9; n += boxes(N, L[j]).filter(([r, c]) => sides(N, tt, r, c) === 4).length; again = true;
        }
      }
      return n;
    };
    let b = 1e9, l = free[0];
    for (const i of shuffle(free.slice())) { const g = give(i); if (g < b) { b = g; l = i; } }
    return { l };
  },
  botDelay: () => 600,
  outcome(s) {
    if (!s.own.every((o) => o >= 0)) return null;
    const m = Math.max(...s.sc), w = s.sc.map((v, i) => (v === m ? i : -1)).filter((i) => i >= 0);
    return { winners: w.length > 1 ? [] : w };
  },
  score: (s, i) => String(s.sc[i]),
  Board: DotsBoard,
};

function DotsBoard({ state: s, players, mine, act }: BoardProps<S, M>) {
  const N = s.N, L = lines(N), sp = 340 / N, x = (k: number) => 30 + k * sp;
  const can = mine.includes(s.turn) && !s.own.every((o) => o >= 0);
  return (
    <svg className="dots" viewBox="0 0 400 400" role="img" aria-label="Dots and boxes grid">
      {s.own.map((o, i) => {
        if (o < 0) return null;
        const r = (i / N) | 0, c = i % N;
        return (
          <motion.g key={"b" + i} initial={{ opacity: 0, scale: 0.4 }} animate={{ opacity: 1, scale: 1 }} style={{ transformOrigin: `${x(c) + sp / 2}px ${x(r) + sp / 2}px` }}>
            <rect x={x(c) + 5} y={x(r) + 5} width={sp - 10} height={sp - 10} rx={10} fill={SEAT_COLORS[o]} opacity={0.5} />
            <text x={x(c) + sp / 2} y={x(r) + sp / 2 + sp * 0.13} textAnchor="middle" fontSize={sp * 0.38} fill="#fff3e2" fontFamily="Lilita One, sans-serif">{players[o]?.name[0] ?? "?"}</text>
          </motion.g>
        );
      })}
      {L.map((l, i) => {
        const x1 = x(l.c), y1 = x(l.r), x2 = l.h ? x(l.c + 1) : x1, y2 = l.h ? y1 : x(l.r + 1);
        if (s.taken[i] >= 0)
          return <motion.line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={i === s.last ? "#fff" : SEAT_COLORS[s.taken[i]]} strokeWidth={8} strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.25 }} />;
        return (
          <g key={i}>
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#4a2a78" strokeWidth={3} strokeDasharray="2 9" strokeLinecap="round" />
            {can && (
              <rect className="hit" x={l.h ? x1 + 8 : x1 - 18} y={l.h ? y1 - 18 : y1 + 8} width={l.h ? sp - 16 : 36} height={l.h ? 36 : sp - 16} rx={10} onClick={() => act({ l: i }, s.turn)} />
            )}
          </g>
        );
      })}
      {Array.from({ length: (N + 1) * (N + 1) }, (_, i) => (
        <circle key={"d" + i} cx={x(i % (N + 1))} cy={x((i / (N + 1)) | 0)} r={7} fill="#ffc93c" pointerEvents="none" />
      ))}
    </svg>
  );
}
