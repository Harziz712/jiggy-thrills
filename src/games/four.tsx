"use client";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { motion } from "framer-motion";
import { clone, pick, SEAT_COLORS, optsWithDefaults, type BoardProps, type GameDef, type Opts } from "@/lib/types";
import { hasWebGL, sfx } from "@/lib/sfx";
import { MARBLE_SETS, type MarbleSet } from "@/three/marbles";
import type { SceneKind } from "@/three/Stage3D";

const Four3D = dynamic(() => import("@/three/Four3D"), { ssr: false, loading: () => <div className="stage3d loading">Setting up the board…</div> });

const R = 6, C = 7, ORD = [3, 2, 4, 1, 5, 0, 6];
interface S { g: number[]; turn: number; last: number; win: number[] | null; full: boolean; msg: string; o: Opts }
interface M { col: number }

const top = (g: number[], k: number) => { for (let r = R - 1; r >= 0; r--) if (g[r * C + k] < 0) return r; return -1; };
function line(g: number[], i: number): number[] | null {
  const p = g[i], r0 = (i / C) | 0, k0 = i % C;
  for (const [dr, dk] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
    const cells = [i];
    for (const s of [1, -1]) {
      let r = r0 + dr * s, k = k0 + dk * s;
      while (r >= 0 && r < R && k >= 0 && k < C && g[r * C + k] === p) { cells.push(r * C + k); r += dr * s; k += dk * s; }
    }
    if (cells.length >= 4) return cells;
  }
  return null;
}
function evalB(b: number[], me: number) {
  let sc = 0;
  for (let r = 0; r < R; r++) { if (b[r * C + 3] === me) sc += 3; else if (b[r * C + 3] === 1 - me) sc -= 3; }
  const W = (...ix: number[]) => {
    const v = ix.map((i) => b[i]); const m = v.filter((x) => x === me).length, o = v.filter((x) => x === 1 - me).length, e = 4 - m - o;
    if (m === 3 && e === 1) return 6; if (m === 2 && e === 2) return 2; if (o === 3 && e === 1) return -8; if (o === 2 && e === 2) return -1; return 0;
  };
  for (let r = 0; r < R; r++) for (let k = 0; k < C; k++) {
    const i = r * C + k;
    if (k <= 3) sc += W(i, i + 1, i + 2, i + 3);
    if (r <= 2) sc += W(i, i + 7, i + 14, i + 21);
    if (r <= 2 && k <= 3) sc += W(i, i + 8, i + 16, i + 24);
    if (r <= 2 && k >= 3) sc += W(i, i + 6, i + 12, i + 18);
  }
  return sc;
}
function ab(b: number[], d: number, a: number, be: number, p: number, me: number): number {
  const moves = ORD.filter((k) => top(b, k) >= 0);
  if (!moves.length) return 0;
  if (!d) return evalB(b, me);
  let best = p === me ? -1e9 : 1e9;
  for (const k of moves) {
    const i = top(b, k) * C + k; b[i] = p;
    const v = line(b, i) ? (p === me ? 1 : -1) * (1e6 + d) : ab(b, d - 1, a, be, 1 - p, me);
    b[i] = -1;
    if (p === me) { best = Math.max(best, v); a = Math.max(a, v); } else { best = Math.min(best, v); be = Math.min(be, v); }
    if (a >= be) break;
  }
  return best;
}

export const Four: GameDef<S, M> = {
  id: "four", name: "Four in a Row", tag: "Drop discs, line up four before your rival does.", min: 2, max: 2, accent: "#6b4bd1",
  options: [
    { key: "marbles", label: "Marbles", kind: "swatch", default: "swirl", choices: (Object.keys(MARBLE_SETS) as MarbleSet[]).map((k) => ({ v: k, label: MARBLE_SETS[k].label, hint: MARBLE_SETS[k].hint, swatch: [MARBLE_SETS[k].colors[0][0], MARBLE_SETS[k].colors[1][0]] })) },
    { key: "scene", label: "Where you play", kind: "pill", default: "rooftop", choices: [
      { v: "rooftop", label: "Lagos rooftop", hint: "Party lights and the city at night", swatch: ["#3a1450", "#ff7a3a"] },
      { v: "beach", label: "Sunset beach", hint: "Waves and a golden sun", swatch: ["#ff9a6a", "#2b4f8f"] },
      { v: "space", label: "Outer space", hint: "Stars and a ringed planet", swatch: ["#0b0b2e", "#b07bff"] },
    ] },
  ],
  Preview: FourPreview,
  rules: ["Tap a column to drop a disc. It falls to the lowest empty spot.", "Four of your discs in a line wins: across, up and down, or diagonal.", "Block your rival when they have three lined up.", "A full board with no four is a draw."],
  init: (_p, opts) => ({ g: Array(42).fill(-1), turn: Math.random() < 0.5 ? 0 : 1, last: -1, win: null, full: false, msg: "", o: optsWithDefaults(Four, opts) }),
  actors: (s) => (s.win || s.full ? [] : [s.turn]),
  apply(s, m) {
    const r = top(s.g, m.col); if (r < 0) return null;
    const n = clone(s); const i = r * C + m.col; n.g[i] = s.turn; n.last = i;
    const w = line(n.g, i);
    if (w) { n.win = w; n.msg = "Four in a row!"; return n; }
    if (n.g.every((v) => v >= 0)) { n.full = true; n.msg = "Board full."; return n; }
    n.turn = 1 - s.turn; n.msg = ""; return n;
  },
  bot(s, by, diff) {
    const g = s.g.slice(); const moves = ORD.filter((k) => top(g, k) >= 0);
    const winNow = (p: number) => moves.find((k) => { const i = top(g, k) * C + k; g[i] = p; const w = !!line(g, i); g[i] = -1; return w; });
    if (diff === "chill") {
      let k = winNow(by); if (k === undefined && Math.random() < 0.6) k = winNow(1 - by);
      return { col: k ?? pick(moves) };
    }
    const d = diff === "sharp" ? 3 : 6; let best = -1e10, col = moves[0];
    for (const k of moves) {
      const i = top(g, k) * C + k; g[i] = by;
      const v = line(g, i) ? 1e7 : ab(g, d, -1e10, 1e10, 1 - by, by) + (Math.random() - 0.5);
      g[i] = -1; if (v > best) { best = v; col = k; }
    }
    return { col };
  },
  botDelay: () => 650,
  outcome: (s) => (s.win ? { winners: [s.g[s.win[0]]] } : s.full ? { winners: [] } : null),
  score: (s, i) => (s.win && s.g[s.win[0]] === i ? "Winner" : "●"),
  color: (s, i) => MARBLE_SETS[(s.o?.marbles as MarbleSet) || "swirl"].colors[i][0],
  Board: FourBoard,
};

function FourBoard({ state: s, mine, act }: BoardProps<S, M>) {
  const can = !s.win && !s.full && mine.includes(s.turn);
  const [gl, setGl] = useState<boolean | null>(null);
  useEffect(() => setGl(hasWebGL()), []);
  useEffect(() => { if (can && s.last >= 0) sfx.turn(); }, [can, s.last]);
  if (gl === null) return <div className="stage3d loading" />;
  if (gl) return <Four3D g={s.g} turn={s.turn} last={s.last} win={s.win} can={can} set={(s.o?.marbles as MarbleSet) || "swirl"} scene={(s.o?.scene as SceneKind) || "rooftop"} onDrop={(col) => act({ col }, s.turn)} />;
  return <FourFlat state={s} can={can} act={act} />;
}

const SAMPLE = (() => { const g = Array(42).fill(-1); [[5, 3, 0], [5, 2, 1], [4, 3, 0], [5, 4, 1], [3, 3, 0], [4, 2, 1], [5, 1, 0], [4, 4, 1]].forEach(([r, k, p]) => (g[r * 7 + k] = p)); return g; })();
function FourPreview({ opts }: { opts: Opts }) {
  const [gl, setGl] = useState<boolean | null>(null);
  useEffect(() => setGl(hasWebGL()), []);
  if (!gl) return null;
  return <Four3D preview g={SAMPLE} turn={0} last={-1} win={null} can={false} set={(opts.marbles as MarbleSet) || "swirl"} scene={(opts.scene as SceneKind) || "rooftop"} />;
}

/** Flat fallback for phones without WebGL. */
function FourFlat({ state: s, can, act }: { state: S; can: boolean; act: BoardProps<S, M>["act"] }) {
  return (
    <div className="c4">
      {Array.from({ length: C }, (_, k) => (
        <button key={k} className="c4col" disabled={!can || top(s.g, k) < 0} onClick={() => act({ col: k }, s.turn)} aria-label={`Column ${k + 1}`}>
          {Array.from({ length: R }, (_, r) => {
            const i = r * C + k, v = s.g[i];
            return (
              <span key={r} className="hole">
                {v >= 0 && (
                  <motion.span className={"disc" + (s.win?.includes(i) ? " win" : "")} style={{ background: SEAT_COLORS[v] }}
                    initial={{ y: `${-(r + 1) * 115}%`, opacity: 0.6 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 420, damping: 22 }} />
                )}
              </span>
            );
          })}
        </button>
      ))}
    </div>
  );
}
