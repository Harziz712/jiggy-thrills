"use client";
import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { clone, pick, SEAT_COLORS, type BoardProps, type GameDef } from "@/lib/types";

const COL: [string, string, string][] = [["R", "#ff3b5c", "Red"], ["O", "#ff7a1a", "Orange"], ["Y", "#ffc93c", "Yellow"], ["G", "#3fd67a", "Green"], ["B", "#4aa3ff", "Blue"], ["P", "#b07bff", "Purple"]];
const LIM = 8;
interface H { p: number; code: number[]; f: [number, number] }
interface S { secret: number[]; hist: H[]; used: number[]; turn: number; done: boolean; cracked: number; n: number; msg: string }
interface M { code: number[] }

const fb = (a: number[], b: number[]): [number, number] => {
  let x = 0; const ca = Array(6).fill(0), cb = Array(6).fill(0);
  for (let i = 0; i < 4; i++) { if (a[i] === b[i]) x++; ca[a[i]]++; cb[b[i]]++; }
  let t = 0; for (let k = 0; k < 6; k++) t += Math.min(ca[k], cb[k]);
  return [x, t - x];
};
const ALL: number[][] = Array.from({ length: 1296 }, (_, n) => [n % 6, ((n / 6) | 0) % 6, ((n / 36) | 0) % 6, ((n / 216) | 0) % 6]);

export const Code: GameDef<S, M> = {
  id: "code", name: "Code Breaker", tag: "Crack the secret colour code before your rival does.", min: 2, max: 4, accent: "#4aa3ff",
  rules: ["A secret code of 4 colours is hidden. Colours can repeat.", "Take turns guessing. Gold dot: right colour, right spot. White dot: right colour, wrong spot.", "Everyone sees every clue, so use other players' guesses too.", `First to crack it wins. Each player gets ${LIM} guesses.`],
  init: (players) => ({ secret: [0, 0, 0, 0].map(() => Math.floor(Math.random() * 6)), hist: [], used: players.map(() => 0), turn: Math.floor(Math.random() * players.length), done: false, cracked: -1, n: players.length, msg: "" }),
  actors: (s) => (s.done ? [] : [s.turn]),
  apply(s, m) {
    if (!Array.isArray(m.code) || m.code.length !== 4 || m.code.some((v) => !(v >= 0 && v < 6))) return null;
    const n = clone(s); const f = fb(s.secret, m.code);
    n.hist.push({ p: s.turn, code: m.code, f }); n.used[s.turn]++;
    if (f[0] === 4) { n.done = true; n.cracked = s.turn; n.msg = "Cracked it!"; return n; }
    if (n.used.every((u) => u >= LIM)) { n.done = true; n.msg = "Nobody cracked it."; return n; }
    do { n.turn = (n.turn + 1) % s.n; } while (n.used[n.turn] >= LIM);
    n.msg = `${f[0]} gold, ${f[1]} white.`;
    return n;
  },
  bot(s, _by, diff) {
    const cands = ALL.filter((a) => s.hist.every((h) => { const f = fb(a, h.code); return f[0] === h.f[0] && f[1] === h.f[1]; }));
    if (diff === "chill" && Math.random() < 0.5) return { code: pick(ALL).slice() };
    if (diff === "ruthless" && !s.hist.length) return { code: [0, 0, 1, 1] };
    return { code: pick(cands).slice() };
  },
  botDelay: () => 1100,
  outcome: (s) => (s.done ? { winners: s.cracked >= 0 ? [s.cracked] : [], note: "The code was " + s.secret.map((k) => COL[k][2]).join(", ") } : null),
  score: (s, i) => `${LIM - s.used[i]} left`,
  Board: CodeBoard,
};

const Peg = ({ k }: { k: number }) => <span className="peg" style={{ background: COL[k][1] }}>{COL[k][0]}</span>;

function CodeBoard({ state: s, players, mine, act }: BoardProps<S, M>) {
  const [entry, setEntry] = useState<(number | null)[]>([null, null, null, null]);
  const can = !s.done && mine.includes(s.turn);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => { list.current?.scrollTo({ top: 1e5, behavior: "smooth" }); }, [s.hist.length]);
  const full = entry.every((v) => v !== null);
  return (
    <div className="cb">
      <div className="cb-hist" ref={list}>
        {s.hist.length === 0 && <p className="hint">No guesses yet. Gold dot means right colour, right spot. White dot means right colour, wrong spot.</p>}
        {s.hist.map((h, i) => (
          <motion.div key={i} className="cb-row" initial={{ x: -30, opacity: 0 }} animate={{ x: 0, opacity: 1 }}>
            <span className="w" style={{ color: SEAT_COLORS[h.p] }}>{players[h.p]?.name}</span>
            {h.code.map((k, j) => <Peg key={j} k={k} />)}
            <span className="fbk">
              {Array.from({ length: 4 }, (_, j) => <i key={j} className={j < h.f[0] ? "x" : j < h.f[0] + h.f[1] ? "n" : ""} />)}
            </span>
          </motion.div>
        ))}
        {s.done && (
          <div className="cb-row reveal"><span className="w">Code</span>{s.secret.map((k, j) => <Peg key={j} k={k} />)}</div>
        )}
      </div>
      {can && (
        <>
          <div className="cb-in">
            {entry.map((v, i) => (
              <button key={i} className="slot" style={v !== null ? { background: COL[v][1], borderStyle: "solid", borderColor: "#fff" } : undefined}
                onClick={() => setEntry((e) => e.map((x, j) => (j === i ? null : x)))} aria-label={v !== null ? `Remove ${COL[v][2]}` : "Empty slot"} />
            ))}
          </div>
          <div className="pal">
            {COL.map((k, i) => (
              <button key={i} style={{ background: k[1] }} aria-label={k[2]}
                onClick={() => setEntry((e) => { const j = e.indexOf(null); if (j < 0) return e; const n = e.slice(); n[j] = i; return n; })}>{k[0]}</button>
            ))}
          </div>
          <button className="btn gold wide" disabled={!full} onClick={() => { act({ code: entry as number[] }, s.turn); setEntry([null, null, null, null]); }}>Guess</button>
        </>
      )}
    </div>
  );
}
