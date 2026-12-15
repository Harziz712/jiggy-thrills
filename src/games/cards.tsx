"use client";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { clone, pick, shuffle, type BoardProps, type GameDef } from "@/lib/types";

export type Shape = "circle" | "triangle" | "cross" | "square" | "star";
const SHAPES: Shape[] = ["circle", "triangle", "cross", "square", "star"];
interface Card { s: Shape | "jiggy"; n: number }
const NUMS: Record<Shape, number[]> = {
  circle: [1, 2, 3, 4, 5, 7, 8, 10, 11, 12, 13, 14], triangle: [1, 2, 3, 4, 5, 7, 8, 10, 11, 12, 13, 14],
  cross: [1, 2, 3, 5, 7, 10, 11, 13, 14], square: [1, 2, 3, 5, 7, 10, 11, 13, 14], star: [1, 2, 3, 4, 5, 7, 8],
};
const CARDS: Card[] = [...SHAPES.flatMap((s) => NUMS[s].map((n) => ({ s, n }))), ...Array.from({ length: 5 }, () => ({ s: "jiggy" as const, n: 20 }))];

interface S { hands: number[][]; pile: number[]; market: number[]; turn: number; need: Shape | null; n: number; won: number; msg: string; seq: number; stall: number }
type M = { a: "play"; c: number; shape?: Shape } | { a: "draw" };

const top = (s: S) => CARDS[s.pile[s.pile.length - 1]];
const playable = (s: S, id: number) => {
  const c = CARDS[id], t = top(s);
  if (c.s === "jiggy") return true;
  if (s.need) return c.s === s.need;
  return c.s === t.s || c.n === t.n;
};
function take(n: S, who: number, k: number) {
  for (let i = 0; i < k; i++) {
    if (!n.market.length) {
      const keep = n.pile.pop()!; n.market = shuffle(n.pile); n.pile = [keep];
      if (!n.market.length) return;
    }
    n.hands[who].push(n.market.pop()!);
  }
}
const nx = (n: S, i: number, k = 1) => (i + k) % n.n;

export const Cards: GameDef<S, M> = {
  id: "cards", name: "Shape Up", tag: "The Naija card game: match shape or number, fire specials, empty your hand.", min: 2, max: 4, accent: "#ff3b5c",
  rules: ["Play a card that matches the top card's shape or number. Can't play? Go to market and pick one.", "1 Hold on: you play again. 2 Pick two: the next player picks 2 and misses a turn.", "8 Suspension: the next player is skipped. 14 General market: everyone else picks 1 and you go again.", "20 Jiggy card is wild: play it anytime and call the shape you want.", "First to empty their hand wins."],
  init(players) {
    const deck = shuffle(CARDS.map((_, i) => i));
    const hands = players.map(() => deck.splice(0, 5));
    let start = deck.findIndex((i) => CARDS[i].s !== "jiggy" && ![1, 2, 8, 14].includes(CARDS[i].n));
    if (start < 0) start = 0;
    const pile = deck.splice(start, 1);
    return { hands, pile, market: deck, turn: Math.floor(Math.random() * players.length), need: null, n: players.length, won: -1, msg: "", seq: 0, stall: 0 };
  },
  actors: (s) => (s.won >= 0 ? [] : [s.turn]),
  apply(s, m) {
    const n = clone(s); n.seq++;
    const me = s.turn;
    if (m.a === "draw") {
      const before = n.hands[me].length; take(n, me, 1); n.need = s.need; n.turn = nx(n, me); n.msg = "Went to market.";
      n.stall = n.hands[me].length === before ? s.stall + 1 : 0;
      if (n.stall >= n.n * 2) { // nobody can play and the market is empty: fewest cards wins
        const least = Math.min(...n.hands.map((h) => h.length)); n.won = n.hands.findIndex((h) => h.length === least); n.msg = "Market is empty. Fewest cards wins.";
      }
      return n;
    }
    if (!s.hands[me].includes(m.c) || !playable(s, m.c)) return null;
    const c = CARDS[m.c];
    n.hands[me] = n.hands[me].filter((x) => x !== m.c); n.pile.push(m.c); n.need = null; n.stall = 0;
    if (!n.hands[me].length) { n.won = me; n.msg = "Last card!"; return n; }
    if (c.s === "jiggy") { n.need = m.shape && SHAPES.includes(m.shape) ? m.shape : "circle"; n.turn = nx(n, me); n.msg = `Calls ${n.need}!`; }
    else if (c.n === 1) { n.turn = me; n.msg = "Hold on! Plays again."; }
    else if (c.n === 2) { const v = nx(n, me); take(n, v, 2); n.turn = nx(n, me, 2); n.msg = "Pick two!"; }
    else if (c.n === 8) { n.turn = nx(n, me, 2); n.msg = "Suspension!"; }
    else if (c.n === 14) { for (let i = 0; i < n.n; i++) if (i !== me) take(n, i, 1); n.turn = me; n.msg = "General market!"; }
    else { n.turn = nx(n, me); n.msg = ""; }
    return n;
  },
  bot(s, by, diff) {
    const hand = s.hands[by], ok = hand.filter((id) => playable(s, id));
    if (!ok.length) return { a: "draw" };
    const callShape = (): Shape => {
      const cnt: Record<string, number> = {}; for (const id of hand) { const c = CARDS[id]; if (c.s !== "jiggy") cnt[c.s] = (cnt[c.s] || 0) + 1; }
      return (Object.entries(cnt).sort((a, b) => b[1] - a[1])[0]?.[0] as Shape) || pick(SHAPES);
    };
    let c: number;
    if (diff === "chill") c = pick(ok);
    else {
      const others = Math.min(...s.hands.filter((_, i) => i !== by).map((h) => h.length));
      const score = (id: number) => {
        const k = CARDS[id];
        if (k.s === "jiggy") return hand.length <= 2 ? 50 : -10; // save wilds
        let v = 0;
        if ([2, 14, 8].includes(k.n)) v += diff === "ruthless" && others <= 3 ? 30 : 8;
        if (k.n === 1) v += 12;
        v += hand.filter((h) => CARDS[h].s === k.s).length; // keep options open
        return v + Math.random();
      };
      c = ok.sort((a, b) => score(b) - score(a))[0];
    }
    return CARDS[c].s === "jiggy" ? { a: "play", c, shape: callShape() } : { a: "play", c };
  },
  botDelay: () => 900,
  outcome: (s) => (s.won >= 0 ? { winners: [s.won] } : null),
  score: (s, i) => `${s.hands[i].length} ${s.hands[i].length === 1 ? "card" : "cards"}`,
  Board: CardsBoard,
};

export function ShapeIcon({ s, size = 40, color = "#c4161c" }: { s: Shape | "jiggy"; size?: number; color?: string }) {
  const p = { fill: color };
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      {s === "circle" && <circle cx="20" cy="20" r="15" {...p} />}
      {s === "triangle" && <path d="M20 4 L37 35 H3 Z" {...p} />}
      {s === "cross" && <path d="M15 3h10v12h12v10H25v12H15V25H3V15h12z" {...p} />}
      {s === "square" && <rect x="5" y="5" width="30" height="30" {...p} />}
      {s === "star" && <path d="M20 3l4.9 10.6 11.6 1.3-8.6 7.9 2.4 11.4L20 28.4 9.7 34.2l2.4-11.4-8.6-7.9 11.6-1.3z" {...p} />}
      {s === "jiggy" && <text x="20" y="28" textAnchor="middle" fontSize="20" fontFamily="Lilita One, sans-serif" fill={color}>J!</text>}
    </svg>
  );
}

function CardFace({ id, small }: { id: number; small?: boolean }) {
  const c = CARDS[id];
  return (
    <span className={"pcard" + (small ? " sm" : "") + (c.s === "jiggy" ? " wild" : "")}>
      <i className="cn">{c.n}</i>
      <ShapeIcon s={c.s} size={small ? 26 : 44} color={c.s === "jiggy" ? "#fff" : "#c4161c"} />
      <i className="cn r">{c.n}</i>
    </span>
  );
}

function CardsBoard({ state: s, players, mine, act }: BoardProps<S, M>) {
  const myTurn = s.won < 0 && mine.includes(s.turn);
  // whose hand to show: in pass & play, the player whose turn it is (after a tap to reveal)
  const viewer = mine.length === 1 ? mine[0] : myTurn ? s.turn : mine[0];
  const privacy = mine.length > 1;
  const [shown, setShown] = useState(!privacy);
  const [wild, setWild] = useState<number | null>(null);
  useEffect(() => { if (privacy) setShown(false); setWild(null); }, [s.turn, privacy]);
  return (
    <div className="cards">
      <div className="opps">
        {players.map((p, i) => i === viewer ? null : (
          <div key={i} className={"opp" + (i === s.turn ? " on" : "")}>
            <span className="fan">{Array.from({ length: Math.min(s.hands[i].length, 8) }, (_, k) => <i key={k} style={{ transform: `rotate(${(k - 3.5) * 6}deg)` }} />)}</span>
            {p.name} · {s.hands[i].length}
          </div>
        ))}
      </div>
      <div className="table">
        <button className="market" disabled={!myTurn || (privacy && !shown)} onClick={() => act({ a: "draw" }, s.turn)}>
          <span className="pcard back" /><b>Market</b><small>{s.market.length}</small>
        </button>
        <AnimatePresence mode="popLayout">
          <motion.div key={s.pile[s.pile.length - 1]} initial={{ y: 120, rotate: 25, scale: 0.6 }} animate={{ y: 0, rotate: 0, scale: 1 }} transition={{ type: "spring", stiffness: 260, damping: 18 }}>
            <CardFace id={s.pile[s.pile.length - 1]} />
          </motion.div>
        </AnimatePresence>
        {s.need && <div className="need">Wants <ShapeIcon s={s.need} size={26} color="#ffc93c" /></div>}
      </div>
      {privacy && !shown && myTurn ? (
        <button className="btn gold wide" onClick={() => setShown(true)}>Pass to {players[s.turn].name} · tap to see your cards</button>
      ) : (
        <div className="hand">
          {s.hands[viewer].map((id, k) => {
            const ok = myTurn && viewer === s.turn && playable(s, id);
            return (
              <motion.button key={id} className={"hcard" + (ok ? " ok" : "")} disabled={!ok} layout
                initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: k * 0.02 }}
                onClick={() => (CARDS[id].s === "jiggy" ? setWild(id) : act({ a: "play", c: id }, s.turn))}>
                <CardFace id={id} small />
              </motion.button>
            );
          })}
        </div>
      )}
      <AnimatePresence>
        {wild !== null && (
          <motion.div className="picker" initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }}>
            <p>Call a shape</p>
            <div className="row">
              {SHAPES.map((sh) => <button key={sh} className="btn" aria-label={sh} onClick={() => { act({ a: "play", c: wild, shape: sh }, s.turn); setWild(null); }}><ShapeIcon s={sh} size={30} color="#ffc93c" /></button>)}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
