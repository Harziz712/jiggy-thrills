"use client";
import { AnimatePresence, motion } from "framer-motion";
import { clone, type BoardProps, type GameDef } from "@/lib/types";

const TARGET = 100;
type Tok = { k: "coin"; v: number } | { k: "jollof" | "double" | "shield" | "thief" | "wahala" };
interface S { sc: number[]; turn: number; pot: number; strikes: number; shield: boolean; trail: string[]; last: Tok | null; draws: number; phase: "play" | "bust" | "hot"; q: string; n: number; won: number; botSeats: number[]; msg: string }
type M = { a: "draw" } | { a: "bank" } | { a: "next" } | { a: "newq" };

const HOT = ["Do your best impression of someone you both know. Others guess who.", "What's your most useless talent? Show it right now.", "Dance for 10 seconds. No music allowed.", "Compliment another player for 10 seconds without repeating a word.", "Honest first impression of another player. Go.", "Hum a song you know every word of but would never admit to.", "Describe your perfect Sunday in exactly three words.", "Which food would you never share, even with someone you love?", "Who here survives longest in a zombie film, and who goes first?", "Tell your most embarrassing moment in 20 seconds.", "What's the pettiest thing you've ever done?", "Do your best Nollywood dramatic crying scene.", "Share one bucket-list item nobody here knows.", "Let the others pick your nickname for the rest of the game.", "Worst date or hangout you've ever been on?", "Give a 15-second TED talk on why jollof is serious business.", "What habit of yours would surprise people most?", "Name three things you'd save in a fire. No people or pets.", "Say something nice about every player, fast.", "What's your hidden red flag? Be real.", "Swap lives with another player for a day: who and why?", "Pitch your dream business in 15 seconds.", "Best compliment you've ever received?", "Send the last emoji you used and explain it."];

function draw(): Tok {
  const r = Math.random() * 100;
  if (r < 54) return { k: "coin", v: 1 + Math.floor(Math.random() * 6) };
  if (r < 76) return { k: "wahala" }; if (r < 84) return { k: "jollof" }; if (r < 90) return { k: "shield" }; if (r < 95) return { k: "thief" };
  return { k: "double" };
}
const nextTurn = (n: S) => { n.turn = (n.turn + 1) % n.n; n.pot = 0; n.strikes = 0; n.shield = false; n.trail = []; n.last = null; n.draws = 0; n.phase = "play"; };

export const Wahala: GameDef<S, M> = {
  id: "wahala", name: "Wahala!", tag: "Push your luck from the calabash. Bank before double wahala.", min: 2, max: 4, accent: "#ff7a1a",
  rules: ["Tap Open to pull a token. Naira ₦1–₦6 go into your pot.", "Jollof adds ₦10, Double doubles your pot, Shield blocks your next Wahala.", "Thief steals up to ₦8 of banked points from whoever leads.", "Two Wahalas in one turn and you lose the pot, then face the Hot Seat. Bank to keep your pot.", `First to ₦${TARGET} wins.`],
  init: (players) => ({ sc: players.map(() => 0), turn: Math.floor(Math.random() * players.length), pot: 0, strikes: 0, shield: false, trail: [], last: null, draws: 0, phase: "play", q: "", n: players.length, won: -1, botSeats: players.map((p, i) => (p.bot ? i : -1)).filter((i) => i >= 0), msg: "" }),
  actors: (s) => (s.won >= 0 || s.phase === "bust" ? [] : [s.turn]),
  apply(s, m, by) {
    const n = clone(s);
    if (m.a === "next") {
      if (s.phase === "play") return null;
      // a human who busts faces the Hot Seat before the turn passes
      if (s.phase === "bust" && !s.botSeats.includes(s.turn)) { n.phase = "hot"; n.q = HOT[Math.floor(Math.random() * HOT.length)]; return n; }
      nextTurn(n); n.msg = ""; return n;
    }
    if (m.a === "newq") { if (s.phase !== "hot") return null; n.q = HOT[Math.floor(Math.random() * HOT.length)]; return n; }
    if (s.phase !== "play") return null;
    if (m.a === "bank") {
      if (!s.pot) return null;
      n.sc[s.turn] += s.pot; n.msg = `Banked ₦${s.pot}.`;
      if (n.sc[s.turn] >= TARGET) { n.won = s.turn; return n; }
      const msg = n.msg; nextTurn(n); n.msg = msg; return n;
    }
    const t = draw(); n.last = t; n.draws++;
    switch (t.k) {
      case "coin": n.pot += t.v; n.trail.push("₦" + t.v); n.msg = `₦${t.v} into the pot.`; break;
      case "jollof": n.pot += 10; n.trail.push("Jollof"); n.msg = "Jollof! Plus ₦10."; break;
      case "double": n.trail.push("×2"); n.msg = n.pot ? `Double! ₦${n.pot} becomes ₦${n.pot * 2}.` : "Double… on an empty pot."; n.pot *= 2; break;
      case "shield": n.trail.push("Shield"); n.msg = n.shield ? "Another shield. You can only hold one." : "Shield up. Next Wahala is blocked."; n.shield = true; break;
      case "thief": {
        n.trail.push("Thief"); let v = -1;
        n.sc.forEach((x, i) => { if (i !== s.turn && x > 0 && (v < 0 || x > n.sc[v])) v = i; });
        if (v < 0) n.msg = "Thief found nobody worth robbing.";
        else { const a = Math.min(8, n.sc[v]); n.sc[v] -= a; n.sc[s.turn] += a; n.msg = `Thief! Stole ₦${a}.`; if (n.sc[s.turn] >= TARGET) n.won = s.turn; }
        break;
      }
      case "wahala":
        n.trail.push("Wahala");
        if (n.shield) { n.shield = false; n.msg = "Wahala! Your shield took the hit."; }
        else if (++n.strikes >= 2) { n.msg = `Double Wahala! Lost ₦${n.pot}.`; n.pot = 0; n.phase = "bust"; }
        else n.msg = "Wahala! One more and you bust.";
    }
    return n;
  },
  auto(s) {
    if (s.phase !== "bust") return null;
    return { m: { a: "next" }, delay: 1500 };
  },
  bot(s, by, diff) {
    if (s.phase === "hot") return { a: "next" };
    const oppMax = Math.max(...s.sc.filter((_, i) => i !== by));
    let thr = { chill: 13, sharp: 18, ruthless: 22 }[diff];
    if (s.strikes && !s.shield) thr = { chill: 7, sharp: 10, ruthless: 13 }[diff];
    if (diff !== "chill") { if (oppMax >= TARGET - 15 && oppMax > s.sc[by]) thr += 12; else if (s.sc[by] - oppMax > 25) thr -= 4; }
    if (s.pot > 0 && (s.sc[by] + s.pot >= TARGET || s.pot >= thr || (diff === "chill" && Math.random() < 0.12))) return { a: "bank" };
    return { a: "draw" };
  },
  botDelay: () => 850,
  outcome: (s) => (s.won >= 0 ? { winners: [s.won] } : null),
  score: (s, i) => "₦" + s.sc[i],
  Board: WahalaBoard,
};

const TOK: Record<string, [string, string, string]> = {
  coin: ["", "naira", "radial-gradient(circle at 35% 30%,#ffe9a0,#ffc93c 55%,#d99a12)"],
  jollof: ["+10", "jollof", "radial-gradient(circle at 35% 30%,#ffb27a,#ff7a1a 60%,#c4500a)"],
  double: ["×2", "double", "radial-gradient(circle at 35% 30%,#b6fff6,#3fd6c6 60%,#1c9a8d)"],
  shield: ["◆", "shield", "radial-gradient(circle at 35% 30%,#e9dcff,#a98bff 60%,#6b4bd1)"],
  thief: ["−8", "thief", "radial-gradient(circle at 35% 30%,#d9d9d9,#8f8f9a 60%,#55555f)"],
  wahala: ["!!", "wahala", "radial-gradient(circle at 35% 30%,#ff9aab,#ff3b5c 60%,#b3102e)"],
};

function WahalaBoard({ state: s, players, mine, act }: BoardProps<S, M>) {
  const can = s.phase === "play" && s.won < 0 && mine.includes(s.turn) && !players[s.turn]?.bot;
  const t = s.last;
  return (
    <div className={"wahala" + (s.phase === "bust" ? " shake" : "")}>
      <div className="fig">
        <svg viewBox="0 0 380 250" aria-hidden="true">
          <defs>
            <radialGradient id="gb" cx="50%" cy="20%" r="80%"><stop offset="0" stopColor="#e0a24a" /><stop offset=".6" stopColor="#a8601e" /><stop offset="1" stopColor="#6a3510" /></radialGradient>
          </defs>
          <ellipse cx="190" cy="236" rx="150" ry="12" fill="#12071f" />
          <path d="M40 130 Q40 236 190 236 Q340 236 340 130 Z" fill="url(#gb)" />
          <g stroke="#5a2a08" strokeWidth="3" fill="none" opacity=".75">
            <path d="M60 160 Q190 190 320 160" /><path d="M80 196 Q190 222 300 196" />
            <path d="M100 165 l14 14 l14 -14 l14 14 l14 -14 l14 14 l14 -14 l14 14 l14 -14 l14 14 l14 -14 l14 14 l14 -14" />
          </g>
          <ellipse cx="190" cy="130" rx="150" ry="28" fill="#c98636" />
          <ellipse cx="190" cy="132" rx="136" ry="21" fill="#3a1a06" />
        </svg>
        <AnimatePresence mode="popLayout">
          <motion.div key={s.turn + "-" + s.draws} className={"tok" + (t ? "" : " idle")}
            style={t ? { background: TOK[t.k][2], color: t.k === "wahala" || t.k === "thief" ? "#fff" : "#2a1100" } : undefined}
            initial={{ y: 90, scale: 0.3, opacity: 0, rotate: -40 }} animate={{ y: 0, scale: 1, opacity: 1, rotate: 0 }} exit={{ y: -30, opacity: 0, scale: 0.6 }}
            transition={{ type: "spring", stiffness: 300, damping: 15 }}>
            <b>{t ? (t.k === "coin" ? "₦" + t.v : TOK[t.k][0]) : "?"}</b>
            <span>{t ? TOK[t.k][1] : "tap open"}</span>
          </motion.div>
        </AnimatePresence>
      </div>
      <div className="pot"><span>Pot</span><motion.span key={s.pot} className="v" initial={{ scale: 1.4 }} animate={{ scale: 1 }}>₦{s.pot}</motion.span></div>
      <div className="chips">
        {s.strikes > 0 && <span className="chip red">1 Wahala: careful</span>}
        {s.shield && <span className="chip vio">Shield up</span>}
        <span className="chip">Bank → ₦{s.sc[s.turn] + s.pot} / {TARGET}</span>
      </div>
      <div className="big2">
        <button className="btn orange" disabled={!can} onClick={() => act({ a: "draw" }, s.turn)}>Open</button>
        <button className="btn gold" disabled={!can || !s.pot} onClick={() => act({ a: "bank" }, s.turn)}>Bank</button>
      </div>
      <div className="trail">{s.trail.map((x, i) => <i key={i}>{x}</i>)}</div>
      <AnimatePresence>
        {s.phase === "hot" && (
          <motion.div className="hotseat" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }}>
            <h3>Hot Seat</h3>
            <p className="who">{players[s.turn]?.name} busted, so…</p>
            <p className="q">{s.q}</p>
            {mine.includes(s.turn) ? (
              <div className="big2">
                <button className="btn gold" onClick={() => act({ a: "next" }, s.turn)}>Done, next</button>
                <button className="btn" onClick={() => act({ a: "newq" }, s.turn)}>New question</button>
              </div>
            ) : <p className="hint">Waiting for {players[s.turn]?.name} to answer…</p>}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
