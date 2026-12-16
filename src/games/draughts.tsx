"use client";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { motion } from "framer-motion";
import { clone, shuffle, SEAT_COLORS, optsWithDefaults, type BoardProps, type GameDef, type Opts } from "@/lib/types";
import { hasWebGL, sfx } from "@/lib/sfx";

/* ---------- fast engine on number codes: 0 empty, 1 man p0, 2 king p0, 3 man p1, 4 king p1 ---------- */
export interface Mv { f: number; t: number; c: number } // c = captured square or -1
const owner = (v: number) => (v === 0 ? -1 : v <= 2 ? 0 : 1);
const isKing = (v: number) => v === 2 || v === 4;
const DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];

interface Ctx { N: number; flying: boolean }
function pieceMoves(b: Int8Array, i: number, x: Ctx, capOnly: boolean): Mv[] {
  const v = b[i], o = owner(v), N = x.N, r = (i / N) | 0, c = i % N, out: Mv[] = [];
  const fwd = o === 0 ? -1 : 1, king = isKing(v);
  for (const [dr, dc] of DIRS) {
    if (king && x.flying) {
      let rr = r + dr, cc = c + dc;
      while (rr >= 0 && rr < N && cc >= 0 && cc < N && b[rr * N + cc] === 0) { if (!capOnly) out.push({ f: i, t: rr * N + cc, c: -1 }); rr += dr; cc += dc; }
      if (rr >= 0 && rr < N && cc >= 0 && cc < N && owner(b[rr * N + cc]) === 1 - o) {
        const cap = rr * N + cc; let lr = rr + dr, lc = cc + dc;
        while (lr >= 0 && lr < N && lc >= 0 && lc < N && b[lr * N + lc] === 0) { out.push({ f: i, t: lr * N + lc, c: cap }); lr += dr; lc += dc; }
      }
      continue;
    }
    const r1 = r + dr, c1 = c + dc; if (r1 < 0 || r1 >= N || c1 < 0 || c1 >= N) continue;
    const a = r1 * N + c1;
    if (b[a] === 0) { if (!capOnly && (king || dr === fwd)) out.push({ f: i, t: a, c: -1 }); }
    else if (owner(b[a]) === 1 - o && (king || x.flying || dr === fwd)) {
      const r2 = r + 2 * dr, c2 = c + 2 * dc;
      if (r2 >= 0 && r2 < N && c2 >= 0 && c2 < N && b[r2 * N + c2] === 0) out.push({ f: i, t: r2 * N + c2, c: a });
    }
  }
  return out;
}
const crownRow = (o: number, N: number) => (o === 0 ? 0 : N - 1);
function applyCodes(b: Int8Array, m: Mv): Int8Array {
  const n = b.slice(); n[m.t] = n[m.f]; n[m.f] = 0; if (m.c >= 0) n[m.c] = 0; return n;
}
/** Longest capture run starting with this capture (for the "take the most" rule). */
function chainLen(b: Int8Array, m: Mv, x: Ctx, depth = 0): number {
  if (depth > 12) return 1;
  const n = applyCodes(b, m); let best = 0;
  for (const k of pieceMoves(n, m.t, x, true)) if (k.c >= 0) best = Math.max(best, chainLen(n, k, x, depth + 1));
  return 1 + best;
}
function legal(b: Int8Array, who: number, chain: number, x: Ctx): Mv[] {
  let caps: Mv[] = [];
  const plain: Mv[] = [];
  const from = chain >= 0 ? [chain] : Array.from({ length: b.length }, (_, i) => i).filter((i) => owner(b[i]) === who);
  for (const i of from) for (const m of pieceMoves(b, i, x, chain >= 0)) (m.c >= 0 ? caps : plain).push(m);
  if (!caps.length) return chain >= 0 ? [] : plain;
  if (x.flying) { const lens = caps.map((m) => chainLen(b, m, x)); const mx = Math.max(...lens); caps = caps.filter((_, k) => lens[k] === mx); }
  return caps;
}
function evalB(b: Int8Array, me: number, N: number) {
  let v = 0;
  for (let i = 0; i < b.length; i++) { const p = b[i]; if (!p) continue; const r = (i / N) | 0, o = owner(p); const adv = o === 0 ? N - 1 - r : r; const val = isKing(p) ? 3 : 1 + (adv / N) * 0.4; v += o === me ? val : -val; }
  return v;
}
interface SS { b: Int8Array; turn: number; chain: number }
function stepCodes(s: SS, m: Mv, x: Ctx): SS {
  const b = applyCodes(s.b, m), o = owner(b[m.t]);
  if (m.c >= 0 && legal(b, s.turn, m.t, x).length) return { b, turn: s.turn, chain: m.t };
  const r = (m.t / x.N) | 0; if (!isKing(b[m.t]) && r === crownRow(o, x.N)) b[m.t] += 1;
  return { b, turn: 1 - s.turn, chain: -1 };
}
function search(s: SS, d: number, a: number, be: number, me: number, x: Ctx): number {
  const ms = legal(s.b, s.turn, s.chain, x);
  if (!ms.length) return s.turn === me ? -1000 - d : 1000 + d;
  if (d <= 0 && s.chain < 0) return evalB(s.b, me, x.N);
  const maxi = s.turn === me; let best = maxi ? -1e9 : 1e9;
  for (const m of ms) {
    const n = stepCodes(s, m, x), v = search(n, n.turn === s.turn ? d : d - 1, a, be, me, x);
    if (maxi) { best = Math.max(best, v); a = Math.max(a, v); } else { best = Math.min(best, v); be = Math.min(be, v); }
    if (a >= be) break;
  }
  return best;
}

/* ---------- game state with piece ids (for animation) ---------- */
export interface P { id: number; o: number; k: boolean }
interface S { N: number; flying: boolean; b: (P | null)[]; turn: number; chain: number; last: Mv | null; won: number; quiet: number; msg: string; o: Opts; caps: number[] }
interface M { f: number; t: number }

const codes = (s: S) => Int8Array.from(s.b.map((p) => (!p ? 0 : p.o * 2 + (p.k ? 2 : 1))));
const ctx = (s: S): Ctx => ({ N: s.N, flying: s.flying });
export const legalMoves = (s: S) => legal(codes(s), s.turn, s.chain, ctx(s));

export const Draughts: GameDef<S, M> = {
  id: "draughts", name: "Draughts", tag: "Jump, chain captures, crown kings. Board sizes from 8×8 up to a giant 16×16.", min: 2, max: 2, accent: "#ff9aab",
  options: [
    { key: "size", label: "Board size", default: "8", choices: [
      { v: "8", label: "8×8", hint: "Classic, 12 pieces each" }, { v: "10", label: "10×10", hint: "International, 20 pieces each" },
      { v: "12", label: "12×12", hint: "Big board, 30 pieces each" }, { v: "16", label: "16×16", hint: "Giant board, 48 pieces each. Pinch to zoom" },
    ] },
    { key: "rules", label: "Rules", default: "auto", choices: [
      { v: "auto", label: "Best for the size", hint: "Classic on 8×8, flying kings on bigger boards" },
      { v: "english", label: "Classic", hint: "Kings move one step; men capture forwards only" },
      { v: "flying", label: "Flying kings", hint: "Kings fly any distance; men capture backwards; take the most pieces" },
    ] },
    { key: "pieces", label: "Pieces", kind: "swatch", default: "wood", choices: [
      { v: "wood", label: "Ivory & ebony", swatch: ["#f3e6cc", "#2a1a10"] }, { v: "glass", label: "Glass", swatch: ["#ff7a1a", "#3fd6c6"] },
      { v: "metal", label: "Gold & silver", swatch: ["#ffc93c", "#c9ced8"] }, { v: "naija", label: "Green & white", swatch: ["#0f8a4c", "#f7f7f2"] },
    ] },
    { key: "board", label: "Board", kind: "swatch", default: "walnut", choices: [
      { v: "walnut", label: "Walnut", swatch: ["#e8c890", "#5a3418"] }, { v: "marble", label: "Marble", swatch: ["#f2f0ec", "#3a3550"] }, { v: "neon", label: "Neon grid", swatch: ["#120a24", "#6b4bd1"] },
    ] },
  ],
  Preview: DraughtsPreview,
  rules: ["Move a piece one square diagonally forward onto a dark square.", "Jump over a rival piece to capture it. If you can capture, you must, and keep jumping while you can.", "Reach the far side to become a king.", "Classic rules: kings move one square at a time; men capture forwards only.", "Flying kings (10×10 and up by default): kings fly any distance, men can capture backwards, and you must take the most pieces possible.", "Win by capturing or blocking all your rival's pieces."],
  init(_p, opts) {
    const o = optsWithDefaults(Draughts, opts), N = +o.size, rows = N === 8 ? 3 : N === 10 ? 4 : N === 12 ? 5 : 6;
    const flying = o.rules === "flying" || (o.rules === "auto" && N > 8);
    const b: (P | null)[] = Array(N * N).fill(null); let id = 0;
    for (let i = 0; i < N * N; i++) { const r = (i / N) | 0, c = i % N; if ((r + c) % 2 === 1) { if (r < rows) b[i] = { id: id++, o: 1, k: false }; else if (r >= N - rows) b[i] = { id: id++, o: 0, k: false }; } }
    return { N, flying, b, turn: 0, chain: -1, last: null, won: -1, quiet: 0, msg: "", o, caps: [0, 0] };
  },
  actors: (s) => (s.won >= 0 ? [] : [s.turn]),
  apply(s, m) {
    const ms = legalMoves(s), mv = ms.find((x) => x.f === m.f && x.t === m.t); if (!mv) return null;
    const n = clone(s); const p = n.b[mv.f]!;
    n.b[mv.t] = p; n.b[mv.f] = null; if (mv.c >= 0) { n.b[mv.c] = null; n.caps[s.turn]++; }
    n.last = mv; n.quiet = mv.c >= 0 ? 0 : s.quiet + 1;
    if (mv.c >= 0 && legal(codes(n), s.turn, mv.t, ctx(n)).length) { n.chain = mv.t; n.msg = "Keep jumping!"; return n; }
    n.chain = -1;
    const r = (mv.t / s.N) | 0;
    if (!p.k && r === (p.o === 0 ? 0 : s.N - 1)) { p.k = true; n.msg = "Crowned a king!"; } else n.msg = mv.c >= 0 ? "Captured!" : "";
    n.turn = 1 - s.turn;
    if (!legalMoves(n).length) { n.won = s.turn; n.msg = "No moves left!"; }
    else if (n.quiet >= (s.N >= 12 ? 80 : 50)) { n.won = 2; n.msg = "Too long without a capture. Draw."; }
    return n;
  },
  bot(s, by, diff) {
    const ms = shuffle(legalMoves(s));
    if (diff === "chill") { const m = ms.find((x) => x.c >= 0) ?? ms[0]; return { f: m.f, t: m.t }; }
    const x = ctx(s), b = codes(s), big = s.N >= 12;
    const d = diff === "sharp" ? (big ? 1 : 2) : s.N >= 16 ? 2 : big ? 3 : s.N === 10 ? 4 : 5;
    let best = -1e9, mv = ms[0];
    for (const m of ms) { const n = stepCodes({ b, turn: by, chain: s.chain }, m, x); const v = search(n, n.turn === by ? d : d - 1, -1e9, 1e9, by, x); if (v > best) { best = v; mv = m; } }
    return { f: mv.f, t: mv.t };
  },
  botDelay: (s) => (s.chain >= 0 ? 450 : 750),
  outcome: (s) => (s.won >= 0 ? { winners: s.won === 2 ? [] : [s.won] } : null),
  score: (s, i) => `${s.b.filter((p) => p?.o === i).length} left`,
  Board: DraughtsBoard,
};

const Board3D = dynamic(() => import("@/three/Draughts3D"), { ssr: false, loading: () => <div className="stage3d loading">Setting up the board…</div> });

function DraughtsPreview({ opts }: { opts: Opts }) {
  const [gl, setGl] = useState<boolean | null>(null);
  useEffect(() => setGl(hasWebGL()), []);
  const s = Draughts.init([{ id: "a", name: "a" }, { id: "b", name: "b" }], opts);
  if (!gl) return null;
  return <Board3D preview N={s.N} b={s.b} flip={false} sel={null} targets={[]} movable={[]} last={null} pieces={s.o.pieces} board={s.o.board} />;
}

function DraughtsBoard({ state: s, players, mine, act }: BoardProps<S, M>) {
  const flip = mine.includes(1) && !mine.includes(0);
  const my = s.won < 0 && mine.includes(s.turn) && !players[s.turn]?.bot;
  const moves = my ? legalMoves(s) : [];
  const [sel, setSel] = useState<number | null>(null);
  const [gl, setGl] = useState<boolean | null>(null);
  useEffect(() => setGl(hasWebGL()), []);
  useEffect(() => { setSel(s.chain >= 0 && my ? s.chain : null); }, [s.turn, s.chain, my]);
  useEffect(() => { if (s.last) { if (s.last.c >= 0) sfx.clack(1); else sfx.tap(); } }, [s.last]);
  const from = [...new Set(moves.map((m) => m.f))];
  const targets = sel !== null ? moves.filter((m) => m.f === sel).map((m) => m.t) : [];
  const onSquare = (i: number) => {
    if (sel !== null && targets.includes(i)) { act({ f: sel, t: i }, s.turn); return; }
    if (from.includes(i)) setSel(i);
  };
  if (gl) return <Board3D N={s.N} b={s.b} flip={flip} sel={sel} targets={targets} movable={from} last={s.last} pieces={s.o?.pieces || "wood"} board={s.o?.board || "walnut"} onSquare={onSquare} />;
  if (gl === null) return <div className="stage3d loading" />;
  const N = s.N, pct = 100 / N;
  const pos = (i: number) => { let r = (i / N) | 0, c = i % N; if (flip) { r = N - 1 - r; c = N - 1 - c; } return { left: `${c * pct}%`, top: `${r * pct}%`, width: `${pct}%`, height: `${pct}%` }; };
  return (
    <div className="draughts">
      {Array.from({ length: N * N }, (_, i) => {
        const r = (i / N) | 0, c = i % N, dark = (r + c) % 2 === 1, tgt = targets.includes(i);
        return <button key={i} className={"sq" + (dark ? " dk" : "") + (tgt ? " tgt" : "")} style={pos(i)} disabled={!tgt} onClick={() => onSquare(i)} tabIndex={tgt ? 0 : -1} aria-label={tgt ? "Move here" : undefined} />;
      })}
      {s.b.map((p, i) => p && (
        <motion.button key={p.id} className={"pc" + (p.k ? " king" : "") + (sel === i ? " sel" : "") + (from.includes(i) ? " live" : "")}
          style={{ background: SEAT_COLORS[p.o], borderWidth: N > 10 ? 2 : 6 }} disabled={!from.includes(i)}
          initial={false} animate={pos(i)} transition={{ type: "spring", stiffness: 260, damping: 24 }} onClick={() => onSquare(i)}>{p.k ? "♛" : ""}</motion.button>
      ))}
    </div>
  );
}
