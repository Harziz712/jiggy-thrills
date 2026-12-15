"use client";
import { motion } from "framer-motion";
import { clone, pick, shuffle, type BoardProps, type GameDef } from "@/lib/types";

interface S { s: number[]; st: number[]; turn: number; last: number; quiet: number; ended: boolean; msg: string }
interface M { pit: number }

const side = (i: number) => (i < 6 ? 0 : 1);
function legal(s: number[], p: number) {
  const own = [0, 1, 2, 3, 4, 5].map((k) => p * 6 + k).filter((i) => s[i] > 0);
  let o = 0; for (let i = 0; i < 12; i++) if (side(i) !== p) o += s[i];
  return o > 0 ? own : own.filter((i) => s[i] > p * 6 + 5 - i);
}
function sow(s0: number[], st0: number[], i: number, p: number) {
  const s = s0.slice(), st = st0.slice(); let n = s[i], j = i; s[i] = 0;
  while (n) { j = (j + 1) % 12; if (j === i) continue; s[j]++; n--; }
  let k = j, cap = 0; const take: number[] = [];
  while (side(k) !== p && (s[k] === 2 || s[k] === 3)) { take.push(k); cap += s[k]; k = (k + 11) % 12; }
  let left = 0; for (let x = 0; x < 12; x++) if (side(x) !== p && !take.includes(x)) left += s[x];
  if (cap && left === 0) cap = 0; else take.forEach((x) => (s[x] = 0));
  st[p] += cap; return { s, st, last: j, cap };
}
function mm(s: number[], st: number[], p: number, d: number, b: number): number {
  const L = legal(s, p);
  if (!d || !L.length || st[0] > 24 || st[1] > 24) {
    const a = st.slice(); if (!L.length) for (let i = 0; i < 12; i++) a[side(i)] += s[i];
    return a[b] - a[1 - b];
  }
  let best = p === b ? -1e9 : 1e9;
  for (const i of L) { const r = sow(s, st, i, p); const v = mm(r.s, r.st, 1 - p, d - 1, b); best = p === b ? Math.max(best, v) : Math.min(best, v); }
  return best;
}

export const Ayo: GameDef<S, M> = {
  id: "ayo", name: "Ayo", tag: "The classic Yoruba seed game. Sow, capture, outsmart.", min: 2, max: 2, accent: "#a8601e",
  rules: ["You own the 6 pits on your side. Tap one to sow its seeds one by one, counter-clockwise.", "If your last seed lands in a rival pit and makes 2 or 3, you capture them, plus any 2s and 3s right behind it on their side.", "If your rival has no seeds, you must give them some if you can.", "More than 24 seeds wins. If nobody can move, each player keeps the seeds on their side."],
  init: () => ({ s: Array(12).fill(4), st: [0, 0], turn: Math.random() < 0.5 ? 0 : 1, last: -1, quiet: 0, ended: false, msg: "" }),
  actors: (s) => (s.ended ? [] : [s.turn]),
  apply(s, m) {
    if (!legal(s.s, s.turn).includes(m.pit)) return null;
    const n = clone(s); const r = sow(s.s, s.st, m.pit, s.turn);
    n.s = r.s; n.st = r.st; n.last = r.last; n.quiet = r.cap ? 0 : s.quiet + 1;
    n.msg = r.cap ? `Captured ${r.cap}!` : "";
    if (n.st[s.turn] > 24) { n.ended = true; return n; }
    n.turn = 1 - s.turn;
    if (!legal(n.s, n.turn).length || n.quiet >= 40) {
      for (let k = 0; k < 12; k++) { n.st[side(k)] += n.s[k]; n.s[k] = 0; }
      n.ended = true; n.msg = n.quiet >= 40 ? "Board is stuck. Everyone keeps their own seeds." : "No moves left. Everyone keeps their own seeds.";
    }
    return n;
  },
  bot(s, by, diff) {
    const L = legal(s.s, by);
    if (diff === "chill") return { pit: Math.random() < 0.5 ? pick(L) : L.reduce((a, i) => (sow(s.s, s.st, i, by).cap > sow(s.s, s.st, a, by).cap ? i : a), L[0]) };
    const d = diff === "sharp" ? 2 : 6; let best = -1e9, pit = L[0];
    for (const i of shuffle(L.slice())) { const r = sow(s.s, s.st, i, by); const v = mm(r.s, r.st, 1 - by, d - 1, by); if (v > best) { best = v; pit = i; } }
    return { pit };
  },
  botDelay: () => 900,
  outcome: (s) => (s.ended ? { winners: s.st[0] === s.st[1] ? [] : [s.st[0] > s.st[1] ? 0 : 1] } : null),
  score: (s, i) => String(s.st[i]),
  Board: AyoBoard,
};

function AyoBoard({ state: s, players, mine, act }: BoardProps<S, M>) {
  const flip = mine.includes(1) && !mine.includes(0); // show my own row at the bottom
  const L = !s.ended && mine.includes(s.turn) ? legal(s.s, s.turn) : [];
  const topRow = flip ? [0, 1, 2, 3, 4, 5].reverse() : [11, 10, 9, 8, 7, 6];
  const botRow = flip ? [6, 7, 8, 9, 10, 11] : [0, 1, 2, 3, 4, 5];
  const Pit = ({ i }: { i: number }) => (
    <button className={"pit" + (i === s.last ? " last" : "") + (L.includes(i) ? " live" : "")} disabled={!L.includes(i)} onClick={() => act({ pit: i }, s.turn)} aria-label={`Pit with ${s.s[i]} seeds`}>
      <b>{s.s[i]}</b>
      <span className="seeds">
        {Array.from({ length: Math.min(s.s[i], 15) }, (_, k) => (
          <motion.i key={k} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: k * 0.02 }} />
        ))}
      </span>
    </button>
  );
  return (
    <div className="ayo">
      <div className="rlab">{players[flip ? 0 : 1].name}&apos;s side</div>
      <div className="arow">{topRow.map((i) => <Pit key={i} i={i} />)}</div>
      <div className="arow">{botRow.map((i) => <Pit key={i} i={i} />)}</div>
      <div className="rlab">{players[flip ? 1 : 0].name}&apos;s side</div>
    </div>
  );
}
