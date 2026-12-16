"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { gameById } from "@/games";
import { prefs } from "@/lib/store";
import { newCode } from "@/lib/net";
import { useAuthority } from "@/lib/runner";
import { optsWithDefaults, type Diff, type GameDef, type Opts, type Player } from "@/lib/types";
import { GameView } from "./GameView";
import { Art } from "./Art";
import { OptionPickers } from "./Options";

type Mode = "bot" | "party" | "online";

export default function Play({ id }: { id: string }) {
  const game = gameById(id);
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("bot");
  const [diff, setDiff] = useState<Diff>("sharp");
  const [bots, setBots] = useState(1);
  const [count, setCount] = useState(2);
  const [names, setNames] = useState<string[]>(["Player 1", "Player 2", "Player 3", "Player 4"]);
  const [players, setPlayers] = useState<Player[] | null>(null);
  const [run, setRun] = useState(0);
  const [opts, setOpts] = useState<Opts>({});
  useEffect(() => { setDiff(prefs.diff()); setNames(prefs.party()); if (game) setOpts(optsWithDefaults(game, prefs.opts(game.id))); }, [game]);
  const changeOpts = (o: Opts) => { setOpts(o); if (game) prefs.setOpts(game.id, o); };
  if (!game) return <main className="setup"><h1>Game not found</h1><Link className="btn gold" href="/">All games</Link></main>;

  const start = () => {
    const me = prefs.name() || "You", botName = prefs.bot() || "Sabi";
    let ps: Player[];
    if (mode === "bot") ps = [{ id: "local", name: me }, ...Array.from({ length: bots }, (_, i) => ({ id: "bot" + i, name: bots > 1 ? `${botName} ${i + 1}` : botName, bot: diff }))];
    else ps = Array.from({ length: count }, (_, i) => ({ id: "local", name: names[i]?.trim() || `Player ${i + 1}` }));
    prefs.setDiff(diff);
    setPlayers(ps); setRun((r) => r + 1);
  };
  const online = () => {
    const code = newCode(); prefs.setHost(code, game.id); prefs.setOpts(game.id, opts);
    router.push(`/room/${code}?g=${game.id}`);
  };

  if (players) return <LocalGame key={run} game={game} players={players} opts={opts} solo={mode === "bot"} onExit={() => setPlayers(null)} />;

  const counts = Array.from({ length: game.max - game.min + 1 }, (_, i) => i + game.min);
  return (
    <main className="setup">
      <header className="gv-top"><Link className="icon" href="/" aria-label="All games">←</Link><h1>{game.name}</h1></header>
      {game.Preview
        ? <motion.div className="setup-3d" initial={{ scale: 0.94, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}><game.Preview opts={opts} /></motion.div>
        : <motion.div className="setup-art" initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}><Art id={game.id} /></motion.div>}
      <p className="lead">{game.tag}</p>
      {game.options?.length ? <div className="panel make"><h3>Make it yours</h3><OptionPickers game={game} opts={opts} onChange={changeOpts} /></div> : null}
      <div className="tabs" role="tablist">
        {([["bot", "Vs bot"], ["party", "Pass & play"], ["online", "Play online"]] as [Mode, string][]).map(([m, l]) => (
          <button key={m} role="tab" aria-selected={mode === m} className={mode === m ? "on" : ""} onClick={() => setMode(m)}>{l}</button>
        ))}
      </div>
      <AnimatePresence mode="wait">
        <motion.div key={mode} className="panel" initial={{ x: 20, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -20, opacity: 0 }} transition={{ duration: 0.18 }}>
          {mode === "bot" && (
            <>
              <span className="lbl">Bot level</span>
              <Seg value={diff} onChange={(v) => setDiff(v as Diff)} options={[["chill", "Chill"], ["sharp", "Sharp"], ["ruthless", "Ruthless"]]} />
              {game.max > 2 && (<><span className="lbl">How many bots?</span><Seg value={String(bots)} onChange={(v) => setBots(+v)} options={Array.from({ length: game.max - 1 }, (_, i) => [String(i + 1), String(i + 1)])} /></>)}
              <button className="btn gold wide go" onClick={start}>Start</button>
            </>
          )}
          {mode === "party" && (
            <>
              {counts.length > 1 && (<><span className="lbl">Players</span><Seg value={String(count)} onChange={(v) => setCount(+v)} options={counts.map((c) => [String(c), String(c)])} /></>)}
              <span className="lbl">Names</span>
              <div className="names">
                {Array.from({ length: count }, (_, i) => (
                  <input key={i} value={names[i] ?? ""} maxLength={12} aria-label={`Player ${i + 1} name`} onChange={(e) => { const n = names.slice(); n[i] = e.target.value; setNames(n); prefs.setParty(n); }} />
                ))}
              </div>
              <button className="btn gold wide go" onClick={start}>Start</button>
            </>
          )}
          {mode === "online" && (
            <>
              <p className="hint">Create a room, send the link to your friends on WhatsApp or anywhere, and play live on your own phones. You can fill empty seats with bots.</p>
              <button className="btn gold wide go" onClick={online}>Create a room</button>
            </>
          )}
        </motion.div>
      </AnimatePresence>
      <details className="howto"><summary>How to play</summary><ul className="rules">{game.rules.map((r, i) => <li key={i}>{r}</li>)}</ul></details>
    </main>
  );
}

export function Seg({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: string[][] }) {
  return (
    <div className="seg">
      {options.map(([v, l]) => <button key={v} aria-pressed={value === v} onClick={() => onChange(v)}>{l}</button>)}
    </div>
  );
}

function LocalGame({ game, players, opts, solo, onExit }: { game: GameDef; players: Player[]; opts: Opts; solo: boolean; onExit: () => void }) {
  const initial = useMemo(() => game.init(players, opts), [game, players, opts]);
  const { state, dispatch, reset } = useAuthority(game, players, initial);
  const mine = players.map((p, i) => (p.bot ? -1 : i)).filter((i) => i >= 0);
  return <GameView game={game} players={players} state={state} mine={mine} act={(m, by) => dispatch(m, by)} solo={solo} tallyId={"local-" + game.id + "-" + players.map((p) => p.name).join("|")} onExit={onExit} onRematch={() => reset(game.init(players, opts))} />;
}
