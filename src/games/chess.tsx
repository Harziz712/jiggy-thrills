"use client";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { AnimatePresence, motion } from "framer-motion";
import { clone, shuffle, optsWithDefaults, type BoardProps, type GameDef, type Opts } from "@/lib/types";
import { hasWebGL, sfx } from "@/lib/sfx";

/* ---------- engine: 64 squares, index = row*8+col, row 0 = rank 8. White uppercase (seat 0), black lowercase (seat 1) ---------- */
export interface CM { f: number; t: number; p?: string } // p = promotion piece (q r b n)
interface Pos { b: string[]; w: boolean; c: string; ep: number; half: number }
const isW = (x: string) => x !== "" && x === x.toUpperCase();
const side = (x: string) => (x === "" ? -1 : isW(x) ? 0 : 1);
const N8 = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const K8 = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const BD = [[-1, -1], [-1, 1], [1, -1], [1, 1]], RD = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const on = (r: number, c: number) => r >= 0 && r < 8 && c >= 0 && c < 8;

function attacked(b: string[], sq: number, byWhite: boolean): boolean {
  const r = sq >> 3, c = sq & 7, own = (x: string) => x !== "" && isW(x) === byWhite;
  const pr = byWhite ? r + 1 : r - 1;
  for (const dc of [-1, 1]) if (on(pr, c + dc) && b[pr * 8 + c + dc] === (byWhite ? "P" : "p")) return true;
  for (const [dr, dc] of N8) if (on(r + dr, c + dc) && b[(r + dr) * 8 + c + dc] === (byWhite ? "N" : "n")) return true;
  for (const [dr, dc] of K8) if (on(r + dr, c + dc) && b[(r + dr) * 8 + c + dc] === (byWhite ? "K" : "k")) return true;
  for (const [dirs, set] of [[BD, "BQ"], [RD, "RQ"]] as [number[][], string][]) for (const [dr, dc] of dirs) {
    let rr = r + dr, cc = c + dc;
    while (on(rr, cc)) { const x = b[rr * 8 + cc]; if (x) { if (own(x) && set.includes(x.toUpperCase())) return true; break; } rr += dr; cc += dc; }
  }
  return false;
}
const kingSq = (b: string[], white: boolean) => b.indexOf(white ? "K" : "k");
export const inCheck = (p: Pos) => attacked(p.b, kingSq(p.b, p.w), !p.w);

function pseudo(p: Pos): CM[] {
  const out: CM[] = [], b = p.b;
  for (let i = 0; i < 64; i++) {
    const x = b[i]; if (!x || isW(x) !== p.w) continue;
    const r = i >> 3, c = i & 7, U = x.toUpperCase();
    const push = (t: number) => { if (U === "P" && (t >> 3 === 0 || t >> 3 === 7)) for (const q of "qrbn") out.push({ f: i, t, p: q }); else out.push({ f: i, t }); };
    if (U === "P") {
      const d = p.w ? -1 : 1, start = p.w ? 6 : 1;
      if (on(r + d, c) && !b[(r + d) * 8 + c]) { push((r + d) * 8 + c); if (r === start && !b[(r + 2 * d) * 8 + c]) out.push({ f: i, t: (r + 2 * d) * 8 + c }); }
      for (const dc of [-1, 1]) if (on(r + d, c + dc)) { const t = (r + d) * 8 + c + dc; if ((b[t] && isW(b[t]) !== p.w) || t === p.ep) push(t); }
    } else if (U === "N" || U === "K") {
      for (const [dr, dc] of U === "N" ? N8 : K8) if (on(r + dr, c + dc)) { const t = (r + dr) * 8 + c + dc; if (!b[t] || isW(b[t]) !== p.w) out.push({ f: i, t }); }
      if (U === "K") {
        const home = p.w ? 60 : 4, enemyW = !p.w;
        if (i === home && !attacked(b, home, enemyW)) {
          if (p.c.includes(p.w ? "K" : "k") && !b[home + 1] && !b[home + 2] && !attacked(b, home + 1, enemyW) && !attacked(b, home + 2, enemyW)) out.push({ f: i, t: home + 2 });
          if (p.c.includes(p.w ? "Q" : "q") && !b[home - 1] && !b[home - 2] && !b[home - 3] && !attacked(b, home - 1, enemyW) && !attacked(b, home - 2, enemyW)) out.push({ f: i, t: home - 2 });
        }
      }
    } else {
      const dirs = U === "B" ? BD : U === "R" ? RD : [...BD, ...RD];
      for (const [dr, dc] of dirs) { let rr = r + dr, cc = c + dc; while (on(rr, cc)) { const t = rr * 8 + cc; if (b[t]) { if (isW(b[t]) !== p.w) out.push({ f: i, t }); break; } out.push({ f: i, t }); rr += dr; cc += dc; } }
    }
  }
  return out;
}
export function make(p: Pos, m: CM): Pos {
  const b = p.b.slice(), x = b[m.f], U = x.toUpperCase();
  let ep = -1, c = p.c, half = p.half + 1;
  if (U === "P" || b[m.t]) half = 0;
  if (U === "P" && m.t === p.ep) b[m.t + (p.w ? 8 : -8)] = "";
  if (U === "P" && Math.abs(m.t - m.f) === 16) ep = (m.f + m.t) / 2;
  if (U === "K" && Math.abs(m.t - m.f) === 2) { const kside = m.t > m.f, rf = kside ? m.f + 3 : m.f - 4, rt = kside ? m.f + 1 : m.f - 1; b[rt] = b[rf]; b[rf] = ""; }
  b[m.t] = m.p ? (p.w ? m.p.toUpperCase() : m.p) : x; b[m.f] = "";
  if (U === "K") c = c.replace(p.w ? /[KQ]/g : /[kq]/g, "");
  for (const [sq, ch] of [[63, "K"], [56, "Q"], [7, "k"], [0, "q"]] as [number, string][]) if (m.f === sq || m.t === sq) c = c.replace(ch, "");
  return { b, w: !p.w, c, ep, half };
}
export function legal(p: Pos): CM[] { return pseudo(p).filter((m) => { const n = make(p, m); return !attacked(n.b, kingSq(n.b, p.w), n.w); }); }
const key = (p: Pos) => p.b.map((x) => x || ".").join("") + (p.w ? "w" : "b") + p.c + p.ep;
function insufficient(b: string[]) {
  const rest = b.filter((x) => x && x.toUpperCase() !== "K");
  return rest.length === 0 || (rest.length === 1 && "BN".includes(rest[0].toUpperCase()));
}

/* ---------- bot: alpha-beta with piece-square tables and capture search ---------- */
const VAL: Record<string, number> = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 0 };
const PST: Record<string, number[]> = {
  P: [0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 10,10,20,30,30,20,10,10, 5,5,10,25,25,10,5,5, 0,0,0,20,20,0,0,0, 5,-5,-10,0,0,-10,-5,5, 5,10,10,-20,-20,10,10,5, 0,0,0,0,0,0,0,0],
  N: [-50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,0,0,0,-20,-40, -30,0,10,15,15,10,0,-30, -30,5,15,20,20,15,5,-30, -30,0,15,20,20,15,0,-30, -30,5,10,15,15,10,5,-30, -40,-20,0,5,5,0,-20,-40, -50,-40,-30,-30,-30,-30,-40,-50],
  B: [-20,-10,-10,-10,-10,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,10,10,5,0,-10, -10,5,5,10,10,5,5,-10, -10,0,10,10,10,10,0,-10, -10,10,10,10,10,10,10,-10, -10,5,0,0,0,0,5,-10, -20,-10,-10,-10,-10,-10,-10,-20],
  R: [0,0,0,0,0,0,0,0, 5,10,10,10,10,10,10,5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, 0,0,0,5,5,0,0,0],
  Q: [-20,-10,-10,-5,-5,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,5,5,5,0,-10, -5,0,5,5,5,5,0,-5, 0,0,5,5,5,5,0,-5, -10,5,5,5,5,5,0,-10, -10,0,5,0,0,0,0,-10, -20,-10,-10,-5,-5,-10,-10,-20],
  K: [-30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -20,-30,-30,-40,-40,-30,-30,-20, -10,-20,-20,-20,-20,-20,-20,-10, 20,20,0,0,0,0,20,20, 20,30,10,0,0,10,30,20],
};
function evalPos(p: Pos) { // from side to move
  let s = 0;
  for (let i = 0; i < 64; i++) { const x = p.b[i]; if (!x) continue; const U = x.toUpperCase(), w = isW(x); const v = VAL[U] + PST[U][w ? i : (7 - (i >> 3)) * 8 + (i & 7)]; s += w ? v : -v; }
  return p.w ? s : -s;
}
const order = (p: Pos, ms: CM[]) => ms.sort((a, b) => (p.b[b.t] ? VAL[p.b[b.t].toUpperCase()] * 10 - VAL[p.b[b.f].toUpperCase()] : 0) + (b.p ? 800 : 0) - ((p.b[a.t] ? VAL[p.b[a.t].toUpperCase()] * 10 - VAL[p.b[a.f].toUpperCase()] : 0) + (a.p ? 800 : 0)));
function quiesce(p: Pos, a: number, b: number, d: number): number {
  const stand = evalPos(p); if (stand >= b) return b; if (a < stand) a = stand; if (d <= 0) return a;
  for (const m of order(p, legal(p).filter((m) => p.b[m.t] || m.p))) { const v = -quiesce(make(p, m), -b, -a, d - 1); if (v >= b) return b; if (v > a) a = v; }
  return a;
}
function negamax(p: Pos, d: number, a: number, b: number): number {
  const ms = legal(p);
  if (!ms.length) return inCheck(p) ? -100000 - d : 0;
  if (d === 0) return quiesce(p, a, b, 3);
  for (const m of order(p, ms)) { const v = -negamax(make(p, m), d - 1, -b, -a); if (v >= b) return b; if (v > a) a = v; }
  return a;
}

/* ---------- game ---------- */
interface S { b: string[]; ids: number[]; w: boolean; c: string; ep: number; half: number; keys: string[]; last: CM | null; result: number; why: string; msg: string; o: Opts; caps: string[][] }
const pos = (s: S): Pos => ({ b: s.b, w: s.w, c: s.c, ep: s.ep, half: s.half });
export const START = "rnbqkbnrpppppppp" + ".".repeat(32) + "PPPPPPPPRNBQKBNR";

export const Chess: GameDef<S, CM> = {
  id: "chess", name: "Chess", tag: "The classic, carved in glass, marble or gold. Full rules and a bot that thinks ahead.", min: 2, max: 2, accent: "#c9ced8",
  options: [
    { key: "set", label: "Pieces", kind: "swatch", default: "glass", choices: [
      { v: "glass", label: "Crystal glass", swatch: ["#f4f7ff", "#6b4bd1"] }, { v: "marble", label: "Marble", swatch: ["#f2f0ec", "#2b2b33"] },
      { v: "wood", label: "Boxwood & ebony", swatch: ["#f0d9a8", "#2a1a10"] }, { v: "royal", label: "Gold & silver", swatch: ["#ffc93c", "#c9ced8"] },
    ] },
    { key: "board", label: "Board", kind: "swatch", default: "walnut", choices: [
      { v: "walnut", label: "Walnut", swatch: ["#e8c890", "#5a3418"] }, { v: "marble", label: "Marble", swatch: ["#f2f0ec", "#3a3550"] }, { v: "neon", label: "Neon grid", swatch: ["#120a24", "#6b4bd1"] },
    ] },
  ],
  Preview: ChessPreview,
  rules: ["White moves first. Tap a piece to see where it can go, then tap a glowing square.", "Castling, en passant and promotion are all in. When a pawn reaches the far side, pick what it becomes.", "Checkmate the king to win. Stalemate, three repeats, 50 moves without a capture or pawn move, or too little material is a draw."],
  init: (_p, opts) => ({ b: START.split("").map((x) => (x === "." ? "" : x)), ids: START.split("").map((x, i) => (x === "." ? -1 : i)), w: true, c: "KQkq", ep: -1, half: 0, keys: [], last: null, result: -1, why: "", msg: "", o: optsWithDefaults(Chess, opts), caps: [[], []] }),
  actors: (s) => (s.result >= 0 ? [] : [s.w ? 0 : 1]),
  apply(s, m) {
    const p = pos(s), mv = legal(p).find((x) => x.f === m.f && x.t === m.t && (x.p ?? "") === (m.p ?? (x.p ? "q" : "")));
    if (!mv) return null;
    const n = clone(s), np = make(p, mv), ids = s.ids.slice(), x = s.b[mv.f].toUpperCase();
    const captured = s.b[mv.t] || (x === "P" && mv.t === s.ep ? (s.w ? "p" : "P") : "");
    if (captured) n.caps[s.w ? 0 : 1].push(captured);
    if (x === "P" && mv.t === s.ep) ids[mv.t + (s.w ? 8 : -8)] = -1;
    if (x === "K" && Math.abs(mv.t - mv.f) === 2) { const k = mv.t > mv.f, rf = k ? mv.f + 3 : mv.f - 4, rt = k ? mv.f + 1 : mv.f - 1; ids[rt] = ids[rf]; ids[rf] = -1; }
    ids[mv.t] = ids[mv.f]; ids[mv.f] = -1;
    Object.assign(n, { b: np.b, w: np.w, c: np.c, ep: np.ep, half: np.half, ids, last: mv });
    n.keys = [...s.keys, key(np)].slice(-120);
    const replies = legal(np), check = inCheck(np);
    n.msg = check ? "Check!" : x === "K" && Math.abs(mv.t - mv.f) === 2 ? "Castled." : mv.p ? "Promoted!" : captured ? "Captured!" : "";
    if (!replies.length) { n.result = check ? (s.w ? 0 : 1) : 2; n.why = check ? "Checkmate!" : "Stalemate."; n.msg = n.why; }
    else if (np.half >= 100) { n.result = 2; n.why = "50 moves without a capture or pawn move."; }
    else if (n.keys.filter((k) => k === key(np)).length >= 3) { n.result = 2; n.why = "Same position three times."; }
    else if (insufficient(np.b)) { n.result = 2; n.why = "Not enough pieces left to checkmate."; }
    return n;
  },
  bot(s, _by, diff) {
    const p = pos(s), ms = shuffle(legal(p));
    if (diff === "chill") { // greedy with mistakes
      const scored = ms.map((m) => ({ m, v: -evalPos(make(p, m)) + Math.random() * 120 }));
      return scored.sort((a, b) => b.v - a.v)[0].m;
    }
    const d = diff === "sharp" ? 2 : 4; let best = -1e9, mv = ms[0];
    for (const m of order(p, ms)) { const v = -negamax(make(p, m), d - 1, -1e9, -best); if (v > best) { best = v; mv = m; } }
    return mv;
  },
  botDelay: () => 700,
  outcome: (s) => (s.result >= 0 ? { winners: s.result === 2 ? [] : [s.result], note: s.why } : null),
  score: (s, i) => { const v = s.caps[i].reduce((a, x) => a + VAL[x.toUpperCase()] / 100, 0); return i === 0 ? `White · +${v}` : `Black · +${v}`; },
  color: (_s, i) => (i === 0 ? "#f4f7ff" : "#6b4bd1"),
  Board: ChessBoard,
};

const Board3D = dynamic(() => import("@/three/Chess3D"), { ssr: false, loading: () => <div className="stage3d loading">Setting up the board…</div> });
function ChessPreview({ opts }: { opts: Opts }) {
  const [gl, setGl] = useState<boolean | null>(null);
  useEffect(() => setGl(hasWebGL()), []);
  const s = Chess.init([], opts);
  if (!gl) return null;
  return <Board3D preview b={s.b} ids={s.ids} flip={false} sel={null} targets={[]} last={null} check={-1} set={opts.set || "glass"} board={opts.board || "walnut"} />;
}

const GLYPH: Record<string, string> = { K: "♔", Q: "♕", R: "♖", B: "♗", N: "♘", P: "♙", k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟" };

function ChessBoard({ state: s, players, mine, act }: BoardProps<S, CM>) {
  const turnSeat = s.w ? 0 : 1;
  const my = s.result < 0 && mine.includes(turnSeat) && !players[turnSeat]?.bot;
  const flip = mine.includes(1) && !mine.includes(0);
  const moves = my ? legal(pos(s)) : [];
  const [sel, setSel] = useState<number | null>(null);
  const [promo, setPromo] = useState<{ f: number; t: number } | null>(null);
  const [gl, setGl] = useState<boolean | null>(null);
  useEffect(() => setGl(hasWebGL()), []);
  useEffect(() => { setSel(null); setPromo(null); }, [s.w]);
  useEffect(() => { if (!s.last) return; if (s.msg.startsWith("Check")) sfx.bad(); else if (s.msg.startsWith("Capt")) sfx.clack(1); else sfx.tap(); }, [s.last]); // eslint-disable-line react-hooks/exhaustive-deps
  const from = new Set(moves.map((m) => m.f));
  const targets = sel !== null ? [...new Set(moves.filter((m) => m.f === sel).map((m) => m.t))] : [];
  const onSquare = (i: number) => {
    if (sel !== null && targets.includes(i)) {
      if (moves.some((m) => m.f === sel && m.t === i && m.p)) { setPromo({ f: sel, t: i }); return; }
      act({ f: sel, t: i }, turnSeat); setSel(null); return;
    }
    setSel(from.has(i) ? i : null);
  };
  const check = inCheck(pos(s)) ? s.b.indexOf(s.w ? "K" : "k") : -1;
  return (
    <div className="chess">
      {gl ? <Board3D b={s.b} ids={s.ids} flip={flip} sel={sel} targets={targets} last={s.last} check={check} set={s.o?.set || "glass"} board={s.o?.board || "walnut"} onSquare={onSquare} />
        : gl === false ? (
          <div className="chess-flat">
            {Array.from({ length: 64 }, (_, k) => {
              const i = flip ? 63 - k : k, dark = ((i >> 3) + (i & 7)) % 2 === 1;
              return <button key={i} className={(dark ? "dk" : "") + (targets.includes(i) ? " tgt" : "") + (sel === i ? " sel" : "") + (check === i ? " chk" : "")} onClick={() => onSquare(i)}>{s.b[i] ? GLYPH[s.b[i]] : ""}</button>;
            })}
          </div>
        ) : <div className="stage3d loading" />}
      <div className="caps">
        {[1, 0].map((i) => <span key={i}>{players[i]?.name}: {s.caps[i].map((x, k) => <i key={k}>{GLYPH[x]}</i>)}</span>)}
      </div>
      <AnimatePresence>
        {promo && (
          <motion.div className="picker" initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }}>
            <p>Promote to</p>
            <div className="row">{"qrbn".split("").map((q) => <button key={q} className="btn promo" onClick={() => { act({ ...promo, p: q }, turnSeat); setPromo(null); setSel(null); }}>{GLYPH[s.w ? q.toUpperCase() : q]}</button>)}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
