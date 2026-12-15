"use client";
import { motion } from "framer-motion";
import { clone, pick, shuffle, SEAT_COLORS, type BoardProps, type GameDef } from "@/lib/types";

const ITEMS: [string, string, string][] = [
  ["Jollof", "#ff7a1a", "J"], ["Suya", "#ffc93c", "S"], ["Puff-puff", "#f2c58a", "P"], ["Zobo", "#ff6fb5", "Z"],
  ["Danfo", "#ffd84a", "D"], ["Okada", "#3fd6c6", "O"], ["Agbada", "#b9a2ff", "A"], ["Chin chin", "#ffb27a", "C"],
  ["Gele", "#ff9aab", "G"], ["Moi moi", "#e9b872", "M"],
];
interface S { deck: number[]; own: number[]; open: number[]; turn: number; sc: number[]; seen: number[]; n: number; msg: string }
type M = { a: "flip"; i: number } | { a: "resolve" };

const done = (s: S) => s.own.every((o) => o >= 0);

export const Pairs: GameDef<S, M> = {
  id: "pairs", name: "Pair Up", tag: "Memory cards of Naija favourites. Remember where they hide.", min: 2, max: 4, accent: "#ff6fb5",
  rules: ["Flip two cards per turn.", "A match is yours and you go again. No match, they flip back and the next player goes.", "Most pairs at the end wins."],
  init(players) {
    const k = players.length > 2 ? 10 : 8;
    const deck = shuffle([...Array(k).keys(), ...Array(k).keys()]);
    return { deck, own: deck.map(() => -1), open: [], turn: Math.floor(Math.random() * players.length), sc: players.map(() => 0), seen: [], n: players.length, msg: "" };
  },
  actors: (s) => (done(s) || s.open.length >= 2 ? [] : [s.turn]),
  apply(s, m) {
    const n = clone(s);
    if (m.a === "flip") {
      if (s.open.length >= 2 || s.open.includes(m.i) || s.own[m.i] >= 0 || m.i < 0 || m.i >= s.deck.length) return null;
      n.open.push(m.i); if (!n.seen.includes(m.i)) n.seen.push(m.i);
      if (n.open.length === 2) n.msg = s.deck[n.open[0]] === s.deck[n.open[1]] ? `${ITEMS[s.deck[m.i]][0]}! A match.` : "No match.";
      else n.msg = "";
      return n;
    }
    if (s.open.length < 2) return null;
    const [a, b] = s.open;
    if (s.deck[a] === s.deck[b]) { n.own[a] = n.own[b] = s.turn; n.sc[s.turn]++; n.msg = done(n) ? "" : "Go again!"; }
    else { n.turn = (s.turn + 1) % s.n; n.msg = ""; }
    n.open = [];
    return n;
  },
  auto: (s) => (s.open.length === 2 ? { m: { a: "resolve" }, delay: s.deck[s.open[0]] === s.deck[s.open[1]] ? 800 : 1200 } : null),
  bot(s, _by, diff) {
    const keep = { chill: 0.3, sharp: 0.65, ruthless: 0.95 }[diff];
    const live = s.deck.map((_, i) => i).filter((i) => s.own[i] < 0 && !s.open.includes(i));
    const mem = s.seen.filter((i) => s.own[i] < 0 && Math.random() < keep);
    if (s.open.length === 1) {
      const f = s.open[0];
      const known = mem.find((i) => i !== f && s.deck[i] === s.deck[f]);
      if (known !== undefined) return { a: "flip", i: known };
      const unk = live.filter((i) => !s.seen.includes(i));
      return { a: "flip", i: pick(unk.length ? unk : live) };
    }
    for (const i of mem) { const j = mem.find((k) => k !== i && s.deck[k] === s.deck[i]); if (j !== undefined) return { a: "flip", i }; }
    const unk = live.filter((i) => !s.seen.includes(i));
    return { a: "flip", i: pick(unk.length ? unk : live) };
  },
  botDelay: () => 750,
  outcome(s) {
    if (!done(s) || s.open.length) return null;
    const m = Math.max(...s.sc), w = s.sc.map((v, i) => (v === m ? i : -1)).filter((i) => i >= 0);
    return { winners: w.length > 1 ? [] : w };
  },
  score: (s, i) => String(s.sc[i]),
  Board: PairsBoard,
};

function PairsBoard({ state: s, mine, act }: BoardProps<S, M>) {
  const can = mine.includes(s.turn) && s.open.length < 2;
  const cols = s.deck.length > 16 ? 5 : 4;
  return (
    <div className="mem" style={{ gridTemplateColumns: `repeat(${cols},minmax(0,1fr))` }}>
      {s.deck.map((it, i) => {
        const up = s.open.includes(i) || s.own[i] >= 0, I = ITEMS[it];
        return (
          <button key={i} className="mc-wrap" disabled={!can || up} onClick={() => act({ a: "flip", i }, s.turn)} aria-label={up ? I[0] : "Hidden card"}>
            <motion.span className="mc" animate={{ rotateY: up ? 180 : 0, opacity: s.own[i] >= 0 ? 0.35 : 1 }} transition={{ duration: 0.4 }}>
              <span className="mc-back" />
              <span className="mc-face" style={{ background: I[1], borderColor: s.own[i] >= 0 ? SEAT_COLORS[s.own[i]] : "#fff" }}>
                <b>{I[2]}</b>{I[0]}
              </span>
            </motion.span>
          </button>
        );
      })}
    </div>
  );
}
