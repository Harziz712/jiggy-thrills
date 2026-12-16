"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { SEAT_COLORS, type GameDef, type Player } from "@/lib/types";
import { prefs } from "@/lib/store";
import { Confetti } from "./Confetti";
import { useRoomSocial } from "./Social";
import { isMuted, setMuted, sfx } from "@/lib/sfx";
import { recordResult, type Vs } from "@/lib/leaderboard";
import type { Diff } from "@/lib/types";

const hash = (str: string) => { let h = 5381; for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0; return String(h); };
const sget = (k: string) => { try { return sessionStorage.getItem(k); } catch { return null; } };
const sset = (k: string, v: string) => { try { sessionStorage.setItem(k, v); } catch {} };
const RANK: Diff[] = ["chill", "sharp", "ruthless"];

interface Props {
  game: GameDef;
  players: Player[];
  state: any;
  mine: number[];
  act: (m: any, by: number) => void;
  onExit: () => void;
  onRematch?: () => void;
  rematchNote?: string;
  topRight?: ReactNode;
  solo?: boolean;
  /** Online room: results count for the global leaderboard. */
  online?: boolean;
  /** Key for tonight's tally (room code, or a local session id). */
  tallyId?: string;
}

export function GameView({ game, players, state, mine, act, onExit, onRematch, rematchNote, topRight, solo, online, tallyId }: Props) {
  const [rules, setRules] = useState(false);
  const social = useRoomSocial();
  const [mute, setMute] = useState(false);
  useEffect(() => setMute(isMuted()), []);
  const out = state ? game.outcome(state) : null;
  const actors = state && !out ? game.actors(state) : [];
  const color = (i: number) => (game.color ? game.color(state, i) : SEAT_COLORS[i]);
  const outKey = out ? JSON.stringify(out.winners) + hash(JSON.stringify(state ?? "")) : "";
  const [tally, setTally] = useState<Record<string, number>>({});
  const [showTally, setShowTally] = useState(false);
  const tKey = "jt-tally-" + (tallyId ?? game.id);
  useEffect(() => { try { setTally(JSON.parse(sget(tKey) || "{}")); } catch {} }, [tKey]);
  const pid = (i: number) => players[i]?.id + ":" + players[i]?.name;
  // count each finished game once (online rooms rebroadcast the same final state)
  useEffect(() => {
    if (!out) return;
    const sig = hash(JSON.stringify(state)), seenKey = tKey + ":last";
    if (sget(seenKey) === sig) return;
    sset(seenKey, sig);
    const t: Record<string, number> = JSON.parse(sget(tKey) || "{}");
    out.winners.forEach((w) => { t[pid(w)] = (t[pid(w)] ?? 0) + 1; });
    sset(tKey, JSON.stringify(t)); setTally(t);
    if (solo && out.winners.length) prefs.addResult(game.id, !players[out.winners[0]]?.bot);
    // global leaderboard: only when one person plays on this device (not pass & play)
    const humansHere = mine.filter((i) => !players[i]?.bot);
    if ((solo || online) && humansHere.length === 1) {
      const me = humansHere[0], opp = players.filter((_, i) => i !== me);
      const vs: Vs = opp.some((p) => !p.bot) ? "human" : RANK[Math.max(...opp.map((p) => RANK.indexOf(p.bot as Diff)))] ?? "chill";
      recordResult({ name: players[me].name, game: game.id, result: out.winners.includes(me) ? "win" : out.winners.length ? "loss" : "draw", vs });
    }
  }, [outKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const tWins = players.map((_, i) => tally[pid(i)] ?? 0), tMax = Math.max(0, ...tWins), tTotal = tWins.reduce((a, b) => a + b, 0);

  useEffect(() => {
    if (!out) return;
    const t = setTimeout(() => { const mineWon = out.winners.some((w) => mine.includes(w) && !players[w]?.bot); mineWon || (out.winners.length && mine.length > 1) ? sfx.win() : out.winners.length ? sfx.lose() : sfx.coin(); }, 350);
    return () => clearTimeout(t);
  }, [outKey]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!state) return null;
  const single = actors.length === 1 ? actors[0] : -1;
  const turnText = out
    ? ""
    : single >= 0
      ? mine.includes(single) && !players[single].bot && mine.length === 1 ? "Your turn" : `${players[single].name}${players[single].bot ? " is thinking…" : "'s turn"}`
      : actors.length > 1 ? "Everyone answer!" : "";
  const iWon = out && out.winners.some((w) => mine.includes(w) && !players[w].bot);
  const lost = out && out.winners.length > 0 && !iWon && mine.length === 1;

  return (
    <div className="gv">
      <header className="gv-top">
        <button className="icon" onClick={onExit} aria-label="Back to games">←</button>
        <img className="mini-mark" src="/logo.png" alt="" width={30} height={30} />
        <h1>{game.name}</h1>
        <button className="icon" onClick={() => { const m = !mute; setMute(m); setMuted(m); if (!m) sfx.tap(); }} aria-label={mute ? "Turn sound on" : "Turn sound off"}>{mute ? "🔇" : "🔊"}</button>
        <button className="icon" onClick={() => setShowTally(true)} aria-label="Tonight's leaderboard">♛</button>
        <button className="icon" onClick={() => setRules(true)} aria-label="How to play">?</button>
        {topRight}
      </header>

      <div className="scores">
        {players.map((p, i) => (
          <motion.div key={i} className={"pl" + (actors.includes(i) ? " on" : "") + (social?.speaking.has(p.id) ? " talking" : "")} style={{ ["--c" as any]: color(i) }} layout>
            <span className="av" style={{ background: color(i) }}>{p.name.slice(0, 1).toUpperCase()}</span>
            <span className="nm">{tTotal > 0 && tWins[i] === tMax ? <span className="crown" aria-label="Leading tonight">♛ </span> : null}{p.name}{p.bot ? <em> bot</em> : null}{mine.includes(i) && mine.length === 1 ? <em> you</em> : null}{social?.members[p.id]?.voice ? <em>{social.members[p.id].muted ? " 🔇" : " 🎙️"}</em> : null}</span>
            <motion.b key={game.score(state, i)} initial={{ scale: 1.3 }} animate={{ scale: 1 }}>{game.score(state, i)}</motion.b>
          </motion.div>
        ))}
      </div>

      <div className="turnline">
        <AnimatePresence mode="wait">
          <motion.span key={turnText + (state.msg || "")} initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -8, opacity: 0 }}>
            {turnText && <b>{turnText}</b>} {state.msg}
          </motion.span>
        </AnimatePresence>
      </div>

      <div className="stage">
        <game.Board state={state} players={players} mine={mine} act={act} />
      </div>

      <AnimatePresence>
        {out && (
          <motion.div className="ov" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            {!lost && out.winners.length > 0 && <Confetti />}
            <motion.div className="card" initial={{ scale: 0.6, y: 40 }} animate={{ scale: 1, y: 0 }} transition={{ type: "spring", stiffness: 260, damping: 18, delay: 0.5 }}>
              <h2>{out.winners.length === 0 ? "Draw!" : lost ? "Oops!" : "Winner!"}</h2>
              <p className="who">
                {out.winners.length === 0 ? "Nobody takes it this time." : `${out.winners.map((w) => players[w].name).join(" & ")} ${lost ? "wins this one. Run it back?" : "takes the crown!"}`}
              </p>
              {out.note && <p className="hint">{out.note}</p>}
              <p className="tally">{players.map((p, i) => `${p.name} ${game.score(state, i)}`).join(" · ")}</p>
              <TonightList players={players} wins={tWins} color={color} />
              <div className="row">
                {onRematch ? <button className="btn gold" onClick={onRematch}>Play again</button> : <span className="hint">{rematchNote}</span>}
                <button className="btn" onClick={onExit}>All games</button>
              </div>
            </motion.div>
          </motion.div>
        )}
        {showTally && (
          <motion.div className="ov" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowTally(false)}>
            <motion.div className="card" initial={{ scale: 0.8 }} animate={{ scale: 1 }} onClick={(e) => e.stopPropagation()}>
              <h2>Tonight</h2>
              <p className="who">Wins in this {online ? "room" : "session"} so far</p>
              <TonightList players={players} wins={tWins} color={color} />
              <a className="btn wide" href="/leaderboard">All-time leaderboard</a>
              <button className="btn gold wide" style={{ marginTop: 8 }} onClick={() => setShowTally(false)}>Back to the game</button>
            </motion.div>
          </motion.div>
        )}
        {rules && (
          <motion.div className="ov" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setRules(false)}>
            <motion.div className="card" initial={{ scale: 0.8 }} animate={{ scale: 1 }} onClick={(e) => e.stopPropagation()}>
              <h2>How to play</h2>
              <ul className="rules">{game.rules.map((r, i) => <li key={i}>{r}</li>)}</ul>
              <button className="btn gold wide" onClick={() => setRules(false)}>Got it</button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function TonightList({ players, wins, color }: { players: Player[]; wins: number[]; color: (i: number) => string }) {
  const order = players.map((_, i) => i).sort((a, b) => wins[b] - wins[a]);
  const max = Math.max(1, ...wins);
  return (
    <ol className="tonight">
      {order.map((i, k) => (
        <motion.li key={i} layout initial={{ x: -20, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: k * 0.05 }}>
          <span className="rk">{k + 1}</span>
          <span className="nm">{wins[i] === max && wins[i] > 0 ? "♛ " : ""}{players[i].name}</span>
          <span className="bar"><motion.i style={{ background: color(i) }} initial={{ width: 0 }} animate={{ width: `${(wins[i] / max) * 100}%` }} /></span>
          <b>{wins[i]}</b>
        </motion.li>
      ))}
    </ol>
  );
}
