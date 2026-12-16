"use client";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { clone, SEAT_COLORS, optsWithDefaults, type BoardProps, type GameDef, type Opts } from "@/lib/types";
import { hasWebGL, sfx } from "@/lib/sfx";
import { Die3D } from "./ludo";

export const LADDERS: Record<number, number> = { 3: 22, 8: 30, 20: 41, 27: 56, 36: 57, 50: 69, 63: 81, 71: 92, 79: 98 };
export const SNAKES: Record<number, number> = { 17: 4, 33: 12, 46: 25, 54: 34, 62: 18, 74: 53, 87: 57, 93: 68, 97: 78, 99: 41 };

interface S { pos: number[]; turn: number; die: number | null; rolls: number; path: number[]; mover: number; won: number; n: number; msg: string; o: Opts; sixes: number }
type M = { a: "roll" };

export const Snakes: GameDef<S, M> = {
  id: "snakes", name: "Snakes & Ladders", tag: "Roll, climb the ladders, dodge the snakes. First to 100 wins.", min: 2, max: 4, accent: "#3fd67a",
  options: [
    { key: "end", label: "Reaching 100", default: "bounce", choices: [{ v: "bounce", label: "Bounce back", hint: "Roll too high and you bounce back from 100" }, { v: "exact", label: "Exact roll", hint: "Roll too high and you stay put" }, { v: "any", label: "Any roll", hint: "Reach or pass 100 to win" }] },
    { key: "six", label: "Roll again on a 6", kind: "toggle", default: "on", choices: [{ v: "on", label: "On", hint: "A 6 gives you another roll (three 6s and you lose the turn)" }, { v: "off", label: "Off" }] },
    { key: "theme", label: "Board", kind: "swatch", default: "jungle", choices: [
      { v: "jungle", label: "Jungle", swatch: ["#3fd67a", "#ffc93c"] }, { v: "candy", label: "Candy", swatch: ["#ff6fb5", "#b6fff6"] }, { v: "night", label: "Night market", swatch: ["#2b1650", "#ff7a1a"] },
    ] },
  ],
  Preview: SnakesPreview,
  rules: ["Roll the die and move your pawn that many squares.", "Land at the foot of a ladder and climb up. Land on a snake's head and slide down.", "With 'Roll again on a 6', a 6 gives you another go.", "First to square 100 wins."],
  init: (players, opts) => ({ pos: players.map(() => 0), turn: Math.floor(Math.random() * players.length), die: null, rolls: 0, path: [], mover: -1, won: -1, n: players.length, msg: "", o: optsWithDefaults(Snakes, opts), sixes: 0 }),
  actors: (s) => (s.won >= 0 ? [] : [s.turn]),
  apply(s, m) {
    if (m.a !== "roll") return null;
    const n = clone(s), me = s.turn, d = 1 + Math.floor(Math.random() * 6);
    n.die = d; n.rolls++; n.mover = me;
    const from = s.pos[me]; let to = from + d; const path: number[] = [];
    if (to > 100) {
      if (s.o.end === "exact") to = from;
      else if (s.o.end === "any") to = 100;
      else to = 200 - to;
    }
    if (to !== from) {
      if (from + d > 100 && s.o.end === "bounce") { for (let k = from + 1; k <= 100; k++) path.push(k); for (let k = 99; k >= to; k--) path.push(k); }
      else for (let k = from + 1; k <= to; k++) path.push(k);
    }
    let msg = to === from && d ? `Rolled ${d}. Too high!` : `Rolled ${d}.`;
    if (LADDERS[to]) { msg = `Rolled ${d}. Up the ladder to ${LADDERS[to]}!`; to = LADDERS[to]; path.push(-to); }
    else if (SNAKES[to]) { msg = `Rolled ${d}. Snake! Down to ${SNAKES[to]}.`; to = SNAKES[to]; path.push(-to); }
    n.pos[me] = to; n.path = path; n.msg = msg;
    if (to >= 100) { n.won = me; return n; }
    const six = d === 6 && s.o.six === "on";
    n.sixes = six ? s.sixes + 1 : 0;
    if (six && n.sixes < 3) n.msg += " Roll again!";
    else { if (n.sixes >= 3) n.msg = "Three 6s! Turn over."; n.turn = (me + 1) % s.n; n.sixes = 0; }
    return n;
  },
  bot: () => ({ a: "roll" }),
  botDelay: (s) => 900 + s.path.length * 220,
  outcome: (s) => (s.won >= 0 ? { winners: [s.won] } : null),
  score: (s, i) => (s.pos[i] ? `Square ${s.pos[i]}` : "Start"),
  Board: SnakesBoard,
};

const Board3D = dynamic(() => import("@/three/Snakes3D"), { ssr: false, loading: () => <div className="stage3d loading">Setting up the board…</div> });

function SnakesPreview({ opts }: { opts: Opts }) {
  const [gl, setGl] = useState<boolean | null>(null);
  useEffect(() => setGl(hasWebGL()), []);
  if (!gl) return null;
  return <Board3D preview pos={[12, 35, 58]} path={[]} mover={-1} rolls={0} theme={opts.theme || "jungle"} />;
}

function SnakesBoard({ state: s, players, mine, act }: BoardProps<S, M>) {
  const my = s.won < 0 && mine.includes(s.turn) && !players[s.turn]?.bot;
  const [gl, setGl] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => setGl(hasWebGL()), []);
  // wait for the pawn to finish walking before the next roll
  useEffect(() => { if (!s.rolls) return; sfx.dice(); setBusy(true); const t = setTimeout(() => setBusy(false), 500 + s.path.length * 200); return () => clearTimeout(t); }, [s.rolls]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (s.path.some((p) => p < 0)) setTimeout(() => (s.msg.includes("Snake") ? sfx.bad() : sfx.coin()), 400 + s.path.length * 180); }, [s.rolls]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="snakes">
      {gl ? <Board3D pos={s.pos} path={s.path} mover={s.mover} rolls={s.rolls} theme={s.o?.theme || "jungle"} />
        : gl === false ? <FlatBoard s={s} /> : <div className="stage3d loading" />}
      <div className="ldock">
        <Die3D value={s.die} rolls={s.rolls} color={SEAT_COLORS[s.turn]} />
        <button className="btn gold" disabled={!my || busy} onClick={() => act({ a: "roll" }, s.turn)}>{my ? "Roll" : `${players[s.turn]?.name}'s roll`}</button>
      </div>
    </div>
  );
}

function FlatBoard({ s }: { s: S }) {
  return (
    <div className="snk-flat">
      {Array.from({ length: 100 }, (_, k) => {
        const row = 9 - ((k / 10) | 0), col = k % 10, n = row * 10 + (row % 2 ? 10 - col : col + 1);
        return (
          <span key={k} className={LADDERS[n] ? "lad" : SNAKES[n] ? "snk" : ""}>
            {n}{LADDERS[n] ? `↑${LADDERS[n]}` : SNAKES[n] ? `↓${SNAKES[n]}` : ""}
            {s.pos.map((p, i) => (p === n ? <i key={i} style={{ background: SEAT_COLORS[i] }} /> : null))}
          </span>
        );
      })}
    </div>
  );
}
