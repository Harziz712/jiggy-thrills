"use client";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { clone, pick, shuffle, SEAT_COLORS, type BoardProps, type GameDef } from "@/lib/types";

interface P { id: number; o: number; k: boolean }
interface S { b: (P | null)[]; turn: number; chain: number; last: [number, number] | null; won: number; quiet: number; msg: string }
interface M { f: number; t: number }

const rc = (i: number) => [(i / 8) | 0, i % 8];
const at = (r: number, c: number) => (r >= 0 && r < 8 && c >= 0 && c < 8 ? r * 8 + c : -1);
const dirs = (p: P) => (p.k ? [-1, 1] : p.o === 0 ? [-1] : [1]);

function pieceMoves(b: (P | null)[], i: number, capOnly: boolean): { t: number; cap: number }[] {
  const p = b[i]; if (!p) return [];
  const [r, c] = rc(i); const out: { t: number; cap: number }[] = [];
  for (const dr of dirs(p)) for (const dc of [-1, 1]) {
    const a = at(r + dr, c + dc); if (a < 0) continue;
    if (!b[a]) { if (!capOnly) out.push({ t: a, cap: -1 }); }
    else if (b[a]!.o !== p.o) { const j = at(r + 2 * dr, c + 2 * dc); if (j >= 0 && !b[j]) out.push({ t: j, cap: a }); }
  }
  return capOnly ? out : out;
}
function allMoves(s: S, who: number): M[] {
  if (s.chain >= 0) return pieceMoves(s.b, s.chain, true).filter((m) => m.cap >= 0).map((m) => ({ f: s.chain, t: m.t }));
  const caps: M[] = [], plain: M[] = [];
  s.b.forEach((p, i) => { if (p?.o === who) for (const m of pieceMoves(s.b, i, false)) (m.cap >= 0 ? caps : plain).push({ f: i, t: m.t }); });
  return caps.length ? caps : plain; // capturing is compulsory
}
function step(s: S, m: M): S {
  const n = clone(s); const p = n.b[m.f]!; const [r0, c0] = rc(m.f), [r1, c1] = rc(m.t);
  n.b[m.t] = p; n.b[m.f] = null; n.last = [m.f, m.t];
  let captured = false;
  if (Math.abs(r1 - r0) === 2) { n.b[at((r0 + r1) / 2, (c0 + c1) / 2)] = null; captured = true; }
  const crowned = !p.k && ((p.o === 0 && r1 === 0) || (p.o === 1 && r1 === 7));
  if (crowned) p.k = true;
  n.quiet = captured ? 0 : s.quiet + 1;
  n.msg = crowned ? "Crowned a king!" : captured ? "Captured!" : "";
  if (captured && !crowned && pieceMoves(n.b, m.t, true).some((x) => x.cap >= 0)) { n.chain = m.t; n.msg = "Keep jumping!"; return n; }
  n.chain = -1; n.turn = 1 - s.turn;
  if (!allMoves(n, n.turn).length) { n.won = s.turn; n.msg = "No moves left!"; }
  else if (n.quiet >= 60) { n.won = 2; n.msg = "60 moves without a capture. Draw."; }
  return n;
}
function evalS(s: S, me: number) {
  let v = 0;
  s.b.forEach((p, i) => { if (!p) return; const [r] = rc(i); const val = p.k ? 1.7 : 1 + (p.o === 0 ? 7 - r : r) * 0.04; v += p.o === me ? val : -val; });
  return v;
}
function search(s: S, d: number, a: number, b: number, me: number): number {
  if (s.won === me) return 1000 + d; if (s.won === 1 - me) return -1000 - d; if (s.won === 2) return 0;
  if (!d) return evalS(s, me);
  const moves = allMoves(s, s.turn); const maxi = s.turn === me;
  let best = maxi ? -1e9 : 1e9;
  for (const m of moves) {
    const n = step(s, m); const v = search(n, n.turn === s.turn ? d : d - 1, a, b, me);
    if (maxi) { best = Math.max(best, v); a = Math.max(a, v); } else { best = Math.min(best, v); b = Math.min(b, v); }
    if (a >= b) break;
  }
  return best;
}

export const Draughts: GameDef<S, M> = {
  id: "draughts", name: "Draughts", tag: "Jump, chain captures, crown your kings.", min: 2, max: 2, accent: "#ff9aab",
  rules: ["Move a piece one square diagonally forward onto a dark square.", "Jump over a rival piece to capture it. If you can capture, you must, and keep jumping while you can.", "Reach the far side to become a king. Kings move and jump backwards too.", "Win by capturing or blocking all your rival's pieces."],
  init() {
    const b: (P | null)[] = Array(64).fill(null); let id = 0;
    for (let i = 0; i < 64; i++) { const [r, c] = rc(i); if ((r + c) % 2 === 1) { if (r < 3) b[i] = { id: id++, o: 1, k: false }; else if (r > 4) b[i] = { id: id++, o: 0, k: false }; } }
    return { b, turn: 0, chain: -1, last: null, won: -1, quiet: 0, msg: "" };
  },
  actors: (s) => (s.won >= 0 ? [] : [s.turn]),
  apply(s, m) { if (!allMoves(s, s.turn).some((x) => x.f === m.f && x.t === m.t)) return null; return step(s, m); },
  bot(s, by, diff) {
    const moves = shuffle(allMoves(s, by));
    if (diff === "chill") return pick(moves);
    const d = diff === "sharp" ? 3 : 5; let best = -1e9, mv = moves[0];
    for (const m of moves) { const n = step(s, m); const v = search(n, n.turn === by ? d : d - 1, -1e9, 1e9, by); if (v > best) { best = v; mv = m; } }
    return mv;
  },
  botDelay: () => 750,
  outcome: (s) => (s.won >= 0 ? { winners: s.won === 2 ? [] : [s.won] } : null),
  score: (s, i) => String(s.b.filter((p) => p?.o === i).length),
  Board: DraughtsBoard,
};

function DraughtsBoard({ state: s, players, mine, act }: BoardProps<S, M>) {
  const flip = mine.includes(1) && !mine.includes(0);
  const my = s.won < 0 && mine.includes(s.turn) && !players[s.turn]?.bot;
  const moves = my ? allMoves(s, s.turn) : [];
  const [sel, setSel] = useState<number | null>(null);
  useEffect(() => { setSel(s.chain >= 0 && my ? s.chain : null); }, [s.turn, s.chain, my]);
  const pos = (i: number) => { let [r, c] = rc(i); if (flip) { r = 7 - r; c = 7 - c; } return { left: `${c * 12.5}%`, top: `${r * 12.5}%` }; };
  const from = new Set(moves.map((m) => m.f));
  const targets = sel !== null ? moves.filter((m) => m.f === sel).map((m) => m.t) : [];
  return (
    <div className="draughts">
      {Array.from({ length: 64 }, (_, i) => {
        const [r, c] = rc(i); const dark = (r + c) % 2 === 1; const tgt = targets.includes(i);
        return (
          <button key={i} className={"sq" + (dark ? " dk" : "") + (tgt ? " tgt" : "") + (s.last?.includes(i) ? " last" : "")} style={pos(i)}
            disabled={!tgt} onClick={() => sel !== null && act({ f: sel, t: i }, s.turn)} aria-label={tgt ? "Move here" : undefined} tabIndex={tgt ? 0 : -1} />
        );
      })}
      {s.b.map((p, i) => p && (
        <motion.button key={p.id} className={"pc" + (p.k ? " king" : "") + (sel === i ? " sel" : "") + (from.has(i) ? " live" : "")}
          style={{ background: SEAT_COLORS[p.o] }} disabled={!from.has(i)} aria-label={`${players[p.o].name} ${p.k ? "king" : "piece"}`}
          initial={false} animate={pos(i)} transition={{ type: "spring", stiffness: 260, damping: 24 }}
          onClick={() => setSel(i)}>{p.k ? "♛" : ""}</motion.button>
      ))}
    </div>
  );
}
