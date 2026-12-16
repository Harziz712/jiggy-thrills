"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { GAMES } from "@/games";
import { deviceId, fetchBoard, leaderboardEnabled, type Row } from "@/lib/leaderboard";
import { SEAT_COLORS } from "@/lib/types";

const WINDOWS: [string, number | null][] = [["This week", 7], ["This month", 30], ["All time", null]];

export default function Leaderboard() {
  const [game, setGame] = useState<string>("all");
  const [win, setWin] = useState(0);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState("");
  const [me, setMe] = useState("");
  useEffect(() => setMe(deviceId()), []);
  useEffect(() => {
    let alive = true; setRows(null); setErr("");
    fetchBoard(game, WINDOWS[win][1]).then((r) => alive && setRows(r ?? [])).catch(() => alive && setErr("Couldn't load the leaderboard right now."));
    return () => { alive = false; };
  }, [game, win]);
  const podium = rows?.slice(0, 3) ?? [];
  const order = [1, 0, 2].filter((i) => podium[i]);
  return (
    <main className="setup lb">
      <header className="gv-top"><Link className="icon" href="/" aria-label="Home">←</Link><h1>Leaderboard</h1></header>
      <p className="lead">Points: 3 for beating a friend online, 2 for beating a Ruthless bot, 1 for Sharp. Draws with friends score 1.</p>
      <div className="opt-row pill">
        <button className={"opt-chip" + (game === "all" ? " on" : "")} onClick={() => setGame("all")}>All games</button>
        {GAMES.map((g) => <button key={g.id} className={"opt-chip" + (game === g.id ? " on" : "")} onClick={() => setGame(g.id)}>{g.name}</button>)}
      </div>
      <div className="seg" style={{ marginTop: 8 }}>{WINDOWS.map(([l], i) => <button key={l} aria-pressed={win === i} onClick={() => setWin(i)}>{l}</button>)}</div>

      {!leaderboardEnabled ? <p className="hint">The global leaderboard needs Supabase connected.</p> : err ? <p className="hint">{err}</p> : !rows ? (
        <div className="panel center"><motion.div className="spinner" animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1.2, ease: "linear" }} /></div>
      ) : !rows.length ? (
        <div className="panel center"><h3>No scores yet</h3><p className="hint">Win a game against a Sharp or Ruthless bot, or beat a friend online, to get on the board.</p><Link className="btn gold" href="/">Play now</Link></div>
      ) : (
        <>
          <div className="podium">
            {order.map((i) => {
              const r = podium[i], h = [150, 110, 80][i];
              return (
                <motion.div key={r.device + game + win} className={"pod p" + (i + 1)} initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.15 * (2 - i), type: "spring", stiffness: 180, damping: 16 }}>
                  <motion.span className="medal" animate={{ rotate: [0, -8, 8, 0] }} transition={{ repeat: Infinity, duration: 2.4, delay: i * 0.3 }}>{i === 0 ? "♛" : i + 1}</motion.span>
                  <span className="av" style={{ background: SEAT_COLORS[i] }}>{r.name.slice(0, 1).toUpperCase()}</span>
                  <b className="nm">{r.name}{r.device === me ? " (you)" : ""}</b>
                  <span className="pts">{r.points} pts</span>
                  <div className="step" style={{ height: h }}><span>{i + 1}</span></div>
                </motion.div>
              );
            })}
          </div>
          <ol className="lb-list">
            <AnimatePresence>
              {rows.slice(3).map((r, k) => (
                <motion.li key={r.device} className={r.device === me ? "me" : ""} initial={{ x: -20, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: Math.min(k, 15) * 0.03 }}>
                  <span className="rk">{k + 4}</span><span className="nm">{r.name}{r.device === me ? " (you)" : ""}</span>
                  <span className="wl">{r.wins}W · {r.played}P</span><b>{r.points}</b>
                </motion.li>
              ))}
            </AnimatePresence>
          </ol>
        </>
      )}
    </main>
  );
}
