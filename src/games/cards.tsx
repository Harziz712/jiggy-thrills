"use client";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { AnimatePresence, motion } from "framer-motion";
import { hasWebGL, sfx } from "@/lib/sfx";
import { clone, pick, shuffle, optsWithDefaults, type BoardProps, type GameDef, type Opts } from "@/lib/types";

export type Shape = "circle" | "triangle" | "cross" | "square" | "star";
export const SHAPES: Shape[] = ["circle", "triangle", "cross", "square", "star"];
export interface Card { s: Shape | "jiggy"; n: number }
const NUMS: Record<Shape, number[]> = {
  circle: [1, 2, 3, 4, 5, 7, 8, 10, 11, 12, 13, 14], triangle: [1, 2, 3, 4, 5, 7, 8, 10, 11, 12, 13, 14],
  cross: [1, 2, 3, 5, 7, 10, 11, 13, 14], square: [1, 2, 3, 5, 7, 10, 11, 13, 14], star: [1, 2, 3, 4, 5, 7, 8],
};
export const CARDS: Card[] = [...SHAPES.flatMap((s) => NUMS[s].map((n) => ({ s, n }))), ...Array.from({ length: 5 }, () => ({ s: "jiggy" as const, n: 20 }))];

interface Pend { k: number; n: number }
interface S {
  hands: number[][]; pile: number[]; market: number[]; turn: number; need: Shape | null; n: number; won: number; msg: string; seq: number; stall: number;
  pend: Pend | null; called: boolean[]; o: Opts; tot: number[]; out: boolean[]; round: number; phase: "play" | "round"; roundWin: number; roundPts: number[];
  lastBy: number; lastDraw: { by: number; k: number; seq: number } | null; callout: string;
}
type M = { a: "play"; c: number; shape?: Shape } | { a: "draw" } | { a: "last" } | { a: "next" };

export const cardVal = (id: number) => { const c = CARDS[id]; return c.s === "star" ? c.n * 2 : c.n; };
const top = (s: S) => CARDS[s.pile[s.pile.length - 1]];
const on = (s: S, k: string) => s.o?.[k] === "on";
const target = (s: S) => (s.o?.mode === "t50" ? 50 : s.o?.mode === "t100" ? 100 : 0);
export const playable = (s: S, id: number) => {
  const c = CARDS[id];
  if (s.pend) return on(s, "stack") && c.s !== "jiggy" && c.n === s.pend.k;
  if (c.s === "jiggy") return true;
  if (s.need) return c.s === s.need;
  const t = top(s);
  return c.s === t.s || c.n === t.n;
};
function take(n: S, who: number, k: number) {
  let got = 0;
  for (let i = 0; i < k; i++) {
    if (!n.market.length) {
      if (n.o?.empty === "count") break;
      const keep = n.pile.pop()!; n.market = shuffle(n.pile); n.pile = [keep];
      if (!n.market.length) break;
    }
    n.hands[who].push(n.market.pop()!); got++;
  }
  if (got) n.lastDraw = { by: who, k: got, seq: n.seq };
  return got;
}
const nx = (n: S, i: number, k = 1) => { let j = i, c = 0, guard = 0; while (c < k && guard++ < 20) { j = (j + 1) % n.n; if (!n.out[j]) c++; } return j; };

function deal(n: S, first: number) {
  const deck = shuffle(CARDS.map((_, i) => i)), size = +(n.o?.hand || 5);
  n.hands = n.hands.map((_, i) => (n.out[i] ? [] : deck.splice(0, size)));
  let st = deck.findIndex((i) => CARDS[i].s !== "jiggy" && ![1, 2, 5, 8, 14].includes(CARDS[i].n)); if (st < 0) st = 0;
  n.pile = deck.splice(st, 1); n.market = deck; n.need = null; n.pend = null; n.stall = 0; n.called = n.hands.map(() => false);
  n.turn = n.out[first] ? nx(n, first) : first; n.phase = "play"; n.lastBy = -1; n.lastDraw = null;
}
function finishRound(n: S, w: number, how: string) {
  const T = target(n);
  if (!T) { n.won = w; n.callout = how; return; }
  n.roundPts = n.hands.map((h, i) => (n.out[i] || i === w ? 0 : h.reduce((a, c) => a + cardVal(c), 0)));
  n.tot = n.tot.map((t, i) => t + n.roundPts[i]); n.roundWin = w; n.round++;
  n.out = n.out.map((o, i) => o || n.tot[i] >= T);
  const alive = n.out.map((o, i) => (o ? -1 : i)).filter((i) => i >= 0);
  if (alive.length <= 1) { n.won = alive[0] ?? n.tot.indexOf(Math.min(...n.tot)); n.callout = "Tournament over!"; return; }
  n.phase = "round"; n.callout = how;
}
function endByCount(n: S) {
  const live = n.hands.map((h, i) => (n.out[i] ? Infinity : h.reduce((a, c) => a + cardVal(c), 0)));
  finishRound(n, live.indexOf(Math.min(...live)), "Market finished! Lowest count wins.");
}

export const Cards: GameDef<S, M> = {
  id: "cards", name: "Shape Up", tag: "Naija Whot rules: match shape or number, fire specials, call last card, empty your hand.", min: 2, max: 4, accent: "#ff3b5c",
  options: [
    { key: "mode", label: "Game mode", default: "single", choices: [
      { v: "single", label: "One round", hint: "First to empty their hand wins" },
      { v: "t50", label: "Tournament · 50", hint: "Leftover cards count as points. Reach 50 and you're out" },
      { v: "t100", label: "Tournament · 100", hint: "Leftover cards count as points. Reach 100 and you're out" },
    ] },
    { key: "hand", label: "Cards to start", default: "5", choices: ["4", "5", "6", "7"].map((v) => ({ v, label: v + " cards" })) },
    { key: "stack", label: "Defend Pick Two", kind: "toggle", default: "on", choices: [{ v: "on", label: "On", hint: "Answer a 2 with your own 2 and the penalty stacks onto the next player" }, { v: "off", label: "Off" }] },
    { key: "pick3", label: "Pick Three on 5", kind: "toggle", default: "off", choices: [{ v: "on", label: "On", hint: "A 5 makes the next player pick three" }, { v: "off", label: "Off" }] },
    { key: "lastcard", label: "Call 'Last card!'", kind: "toggle", default: "on", choices: [{ v: "on", label: "On", hint: "Tap Last card before your second-last card, or pick 2" }, { v: "off", label: "Off" }] },
    { key: "empty", label: "When market runs out", default: "reshuffle", choices: [{ v: "reshuffle", label: "Reshuffle the pile", hint: "Played cards go back into the market" }, { v: "count", label: "Count cards", hint: "Lowest total in hand wins the round" }] },
    { key: "table", label: "Table", kind: "swatch", default: "felt", choices: [
      { v: "felt", label: "Green felt", swatch: ["#0f5a3c", "#1f7a4d"] }, { v: "wood", label: "Mahogany", swatch: ["#5a2a12", "#8a4a22"] }, { v: "ankara", label: "Ankara cloth", swatch: ["#ff7a1a", "#6b4bd1"] },
    ] },
  ],
  Preview: CardsPreview,
  rules: ["Play a card that matches the top card's shape or number. Can't play? Go to market and pick one.", "1 Hold on: you play again. 2 Pick two: the next player picks 2, unless they defend with their own 2 (if Defend is on).", "5 Pick three (if on). 8 Suspension: the next player is skipped. 14 General market: everyone else picks 1 and you go again.", "20 Jiggy card is wild: play it anytime and call the shape you want.", "With Last card on, tap Last card! before playing your second-last card, or you pick 2.", "Tournament: when someone empties their hand, everyone else scores the numbers left in their hand (stars count double). Reach the limit and you're out."],
  init(players, opts) {
    const o = optsWithDefaults(Cards, opts);
    const n: S = { hands: players.map(() => []), pile: [], market: [], turn: 0, need: null, n: players.length, won: -1, msg: "", seq: 0, stall: 0, pend: null, called: players.map(() => false), o,
      tot: players.map(() => 0), out: players.map(() => false), round: 1, phase: "play", roundWin: -1, roundPts: players.map(() => 0), lastBy: -1, lastDraw: null, callout: "" };
    deal(n, Math.floor(Math.random() * players.length));
    return n;
  },
  actors: (s) => (s.won >= 0 || s.phase !== "play" ? [] : [s.turn]),
  apply(s, m) {
    const n = clone(s); n.seq++; n.callout = "";
    const me = s.turn;
    if (m.a === "next") { if (s.phase !== "round") return null; deal(n, s.roundWin); n.msg = `Round ${n.round}`; return n; }
    if (s.phase !== "play") return null;
    if (m.a === "last") {
      if (!on(s, "lastcard") || s.hands[me].length !== 2 || s.called[me]) return null;
      n.called[me] = true; n.callout = "Last card!"; return n;
    }
    if (m.a === "draw") {
      n.called[me] = false;
      if (s.pend) { const got = take(n, me, s.pend.n); n.msg = `Picked ${got}.`; n.pend = null; n.turn = nx(n, me); return n; }
      const got = take(n, me, 1);
      if (!got && n.o.empty === "count") { endByCount(n); return n; }
      n.stall = got ? 0 : s.stall + 1; n.msg = "Went to market."; n.turn = nx(n, me);
      if (n.stall >= n.n * 2) endByCount(n);
      return n;
    }
    if (!s.hands[me].includes(m.c) || !playable(s, m.c)) return null;
    const c = CARDS[m.c];
    n.hands[me] = n.hands[me].filter((x) => x !== m.c); n.pile.push(m.c); n.need = null; n.stall = 0; n.lastBy = me; n.lastDraw = null;
    if (on(n, "lastcard") && n.hands[me].length === 1 && !s.called[me]) { take(n, me, 2); n.callout = "Forgot Last card! +2"; }
    n.called[me] = false;
    if (!n.hands[me].length) { finishRound(n, me, "Check up!"); n.msg = ""; return n; }
    const pendN = s.pend?.n ?? 0;
    if (c.s === "jiggy") { n.need = m.shape && SHAPES.includes(m.shape) ? m.shape : "circle"; n.turn = nx(n, me); n.callout = `I need ${n.need}!`; }
    else if (c.n === 1) { n.turn = me; n.callout ||= "Hold on!"; }
    else if (c.n === 2) { n.pend = { k: 2, n: pendN + 2 }; n.turn = nx(n, me); n.callout ||= n.pend.n > 2 ? `Pick ${n.pend.n}!` : "Pick two!"; }
    else if (c.n === 5 && on(n, "pick3")) { n.pend = { k: 5, n: pendN + 3 }; n.turn = nx(n, me); n.callout ||= n.pend.n > 3 ? `Pick ${n.pend.n}!` : "Pick three!"; }
    else if (c.n === 8) { n.turn = nx(n, me, 2); n.callout ||= "Suspension!"; }
    else if (c.n === 14) { for (let i = 0; i < n.n; i++) if (i !== me && !n.out[i]) take(n, i, 1); n.lastDraw = null; n.turn = me; n.callout ||= "General market!"; }
    else { n.turn = nx(n, me); }
    n.msg = "";
    return n;
  },
  auto: (s) => (s.phase === "round" && s.won < 0 ? { m: { a: "next" }, delay: 5000 } : null),
  bot(s, by, diff) {
    const hand = s.hands[by], ok = hand.filter((id) => playable(s, id));
    if (s.pend) return ok.length && diff !== "chill" ? { a: "play", c: ok[0] } : ok.length && Math.random() < 0.5 ? { a: "play", c: ok[0] } : { a: "draw" };
    if (on(s, "lastcard") && hand.length === 2 && ok.length && !s.called[by] && (diff !== "chill" || Math.random() < 0.7)) return { a: "last" };
    if (!ok.length) return { a: "draw" };
    const callShape = (): Shape => {
      const cnt: Record<string, number> = {}; for (const id of hand) { const k = CARDS[id]; if (k.s !== "jiggy") cnt[k.s] = (cnt[k.s] || 0) + 1; }
      return (Object.entries(cnt).sort((a, b) => b[1] - a[1])[0]?.[0] as Shape) || pick(SHAPES);
    };
    let c: number;
    if (diff === "chill") c = pick(ok);
    else {
      const others = Math.min(...s.hands.filter((_, i) => i !== by && !s.out[i]).map((h) => h.length));
      const score = (id: number) => {
        const k = CARDS[id];
        if (k.s === "jiggy") return hand.length <= 2 ? 50 : -10;
        let v = 0;
        if ([2, 14, 8].includes(k.n) || (k.n === 5 && on(s, "pick3"))) v += diff === "ruthless" && others <= 3 ? 30 : 8;
        if (k.n === 1) v += 12;
        if (target(s)) v += cardVal(id) / 4; // dump heavy cards in tournaments
        v += hand.filter((h) => CARDS[h].s === k.s).length;
        return v + Math.random();
      };
      c = ok.sort((a, b) => score(b) - score(a))[0];
    }
    return CARDS[c].s === "jiggy" ? { a: "play", c, shape: callShape() } : { a: "play", c };
  },
  botDelay: (s) => (s.pend ? 1100 : 900),
  outcome: (s) => (s.won >= 0 ? { winners: [s.won], note: target(s) ? "Final points: " + s.tot.map((t) => t).join(" · ") : undefined } : null),
  score: (s, i) => (s.out[i] ? "Out" : target(s) ? `${s.tot[i]} pts` : `${s.hands[i].length} ${s.hands[i].length === 1 ? "card" : "cards"}`),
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

const Table3D = dynamic(() => import("@/three/Cards3D"), { ssr: false, loading: () => <div className="stage3d cards3d loading">Laying the table…</div> });

function CardsPreview({ opts }: { opts: Opts }) {
  const [gl, setGl] = useState<boolean | null>(null);
  useEffect(() => setGl(hasWebGL()), []);
  if (!gl) return null;
  return <Table3D preview pile={[3, 17, 30, 50]} market={30} hands={[5, 5, 5]} turn={0} viewer={0} lastBy={-1} lastDraw={null} table={opts.table || "felt"} />;
}

function CardsBoard({ state: s, players, mine, act }: BoardProps<S, M>) {
  const myTurn = s.won < 0 && s.phase === "play" && mine.includes(s.turn) && !players[s.turn]?.bot;
  const humans = mine.filter((i) => !players[i]?.bot);
  // whose hand to show: in pass & play, the player whose turn it is (after a tap to reveal)
  const viewer = humans.length === 1 ? humans[0] : myTurn ? s.turn : humans[0] ?? 0;
  const privacy = humans.length > 1;
  const [shown, setShown] = useState(!privacy);
  const [wild, setWild] = useState<number | null>(null);
  const [gl, setGl] = useState<boolean | null>(null);
  useEffect(() => setGl(hasWebGL()), []);
  useEffect(() => { if (privacy) setShown(false); setWild(null); }, [s.turn, privacy]);
  useEffect(() => { if (myTurn && !privacy) sfx.turn(); }, [myTurn, s.seq]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (s.callout) { if (/Forgot|Pick/.test(s.callout)) sfx.bad(); else sfx.coin(); } }, [s.seq]); // eslint-disable-line react-hooks/exhaustive-deps
  const hidden = privacy && !shown && myTurn;
  const t = top(s);
  const T = target(s);
  return (
    <div className="cards">
      <div className="table-wrap">
        {gl ? (
          <Table3D pile={s.pile} market={s.market.length} hands={s.hands.map((h) => h.length)} turn={s.turn} viewer={viewer} lastBy={s.lastBy} lastDraw={s.lastDraw} table={s.o?.table || "felt"} />
        ) : gl === false ? (
          <div className="table"><CardFace id={s.pile[s.pile.length - 1]} /></div>
        ) : <div className="stage3d cards3d loading" />}
        <div className="hud">
          {s.need && <span className="need">Wants <ShapeIcon s={s.need} size={22} color="#ffc93c" /> {s.need}</span>}
          {s.pend && <span className="need red">Pick {s.pend.n} pending</span>}
          {!s.need && !s.pend && t && <span className="need dim">On top: {t.s === "jiggy" ? "Jiggy" : `${t.s} ${t.n}`}</span>}
          <span className="need dim">Market {s.market.length}</span>
          {T ? <span className="need dim">Round {s.round} · out at {T}</span> : null}
        </div>
        <AnimatePresence>
          {s.callout && (
            <motion.div key={s.seq} className="callout" initial={{ scale: 0.3, rotate: -12, opacity: 0 }} animate={{ scale: 1, rotate: -4, opacity: 1 }} exit={{ opacity: 0, scale: 1.4 }} transition={{ type: "spring", stiffness: 320, damping: 14 }}>
              {s.callout}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {hidden ? (
        <button className="btn gold wide" onClick={() => setShown(true)}>Pass to {players[s.turn].name} · tap to see your cards</button>
      ) : (
        <>
          <div className="hand-actions">
            {myTurn && viewer === s.turn && (
              <>
                <button className="btn orange" onClick={() => act({ a: "draw" }, s.turn)}>{s.pend ? `Pick ${s.pend.n}` : "Go market"}</button>
                {on(s, "lastcard") && s.hands[s.turn].length === 2 && (
                  <motion.button className={"btn " + (s.called[s.turn] ? "" : "pink")} disabled={s.called[s.turn]} animate={s.called[s.turn] ? {} : { scale: [1, 1.08, 1] }} transition={{ repeat: Infinity, duration: 0.9 }}
                    onClick={() => act({ a: "last" }, s.turn)}>{s.called[s.turn] ? "Called ✓" : "Last card!"}</motion.button>
                )}
              </>
            )}
            {!myTurn && s.won < 0 && s.phase === "play" && <span className="hint">Waiting for {players[s.turn]?.name}…</span>}
          </div>
          <div className="hand">
            <AnimatePresence initial={false}>
              {(s.hands[viewer] ?? []).map((id, k) => {
                const ok = myTurn && viewer === s.turn && playable(s, id);
                return (
                  <motion.button key={id} className={"hcard" + (ok ? " ok" : "")} disabled={!ok} layout
                    initial={{ y: 90, opacity: 0, rotate: 8 }} animate={{ y: 0, opacity: 1, rotate: 0 }} exit={{ y: -140, opacity: 0, scale: 0.6 }} transition={{ delay: k * 0.015 }}
                    onClick={() => (CARDS[id].s === "jiggy" ? setWild(id) : act({ a: "play", c: id }, s.turn))}>
                    <CardFace id={id} small />
                  </motion.button>
                );
              })}
            </AnimatePresence>
          </div>
        </>
      )}
      <AnimatePresence>
        {wild !== null && (
          <motion.div className="picker" initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }}>
            <p>Call a shape</p>
            <div className="row">
              {SHAPES.map((sh) => <button key={sh} className="btn" aria-label={sh} onClick={() => { act({ a: "play", c: wild, shape: sh }, s.turn); setWild(null); }}><ShapeIcon s={sh} size={30} color="#ffc93c" /></button>)}
            </div>
            <button className="btn wide" onClick={() => setWild(null)}>Cancel</button>
          </motion.div>
        )}
        {s.phase === "round" && (
          <motion.div className="round-card" initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }}>
            <h3>Check up! {players[s.roundWin]?.name} wins round {s.round - 1}</h3>
            <table>
              <thead><tr><th>Player</th><th>This round</th><th>Total</th></tr></thead>
              <tbody>{players.map((p, i) => (
                <tr key={i} className={s.out[i] ? "out" : ""}><td>{p.name}</td><td>+{s.roundPts[i]}</td><td>{s.tot[i]}{s.out[i] ? " · out" : ""}</td></tr>
              ))}</tbody>
            </table>
            <p className="hint">Next round starting…</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
