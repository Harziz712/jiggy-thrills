"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { gameById } from "@/games";
import { prefs } from "@/lib/store";
import { connect, transportKind, type Msg, type NetStatus, type Transport } from "@/lib/net";
import { useAuthority } from "@/lib/runner";
import { SEAT_COLORS, optsWithDefaults, type Diff, type GameDef, type Opts, type Player } from "@/lib/types";
import { GameView } from "./GameView";
import { Art } from "./Art";
import { Seg } from "./Play";
import { OptionPickers } from "./Options";
import { SocialRoom, useRoomSocial } from "./Social";

export default function Room({ code }: { code: string }) {
  const router = useRouter();
  const search = useSearchParams();
  const [ready, setReady] = useState(false);
  const [hostGame, setHostGame] = useState("");
  const [myId, setMyId] = useState("");
  const [name, setName] = useState("");
  const [named, setNamed] = useState(false);
  useEffect(() => {
    setHostGame(prefs.hostOf(code)); setMyId(prefs.myId());
    const n = prefs.name(); setName(n); setNamed(!!n); setReady(true);
  }, [code]);
  if (!ready) return <main className="setup"><p className="hint">Loading room…</p></main>;
  if (!named) {
    return (
      <main className="setup narrow">
        <header className="gv-top"><Link className="icon" href="/" aria-label="Home">←</Link><h1>{hostGame ? `Your room ${code}` : `Join room ${code}`}</h1></header>
        <form className="panel" onSubmit={(e) => { e.preventDefault(); if (!name.trim()) return; prefs.setName(name.trim()); setNamed(true); }}>
          <span className="lbl">What should your friends call you?</span>
          <input autoFocus value={name} maxLength={12} onChange={(e) => setName(e.target.value)} placeholder="Your name" aria-label="Your name" />
          <button className="btn gold wide go" type="submit" disabled={!name.trim()}>{hostGame ? "Open my room" : "Join the game"}</button>
        </form>
      </main>
    );
  }
  return (
    <SocialRoom code={code} me={{ id: myId, name: name.trim() }}>
      {hostGame
        ? <HostRoom code={code} game={gameById(hostGame)!} myId={myId} myName={name.trim()} onExit={() => router.push("/")} />
        : <GuestRoom code={code} hint={search.get("g") || ""} myId={myId} myName={name.trim()} onExit={() => router.push("/")} />}
    </SocialRoom>
  );
}

/* ---------------- shared bits ---------------- */
function useTransport(code: string, isHost: boolean, onMsg: (m: Msg) => void) {
  const [status, setStatus] = useState<NetStatus>("connecting");
  const tr = useRef<Transport | null>(null);
  const handler = useRef(onMsg); handler.current = onMsg;
  useEffect(() => {
    let alive = true, t: Transport | null = null;
    connect(code, isHost, (m) => handler.current(m), (s) => alive && setStatus(s)).then((x) => { t = x; if (alive) tr.current = x; else x.close(); });
    return () => { alive = false; t?.close(); tr.current = null; };
  }, [code, isHost]);
  const send = useCallback((m: Msg) => tr.current?.send(m), []);
  return { status, send };
}

function NetChip({ status, players }: { status: NetStatus; players?: number }) {
  const label = status === "open" ? (transportKind === "supabase" ? "Live" : "Live · direct") : status === "connecting" ? "Connecting…" : "Reconnecting…";
  return <span className={"net " + status} title={label} aria-label={label}><i className="netdot" /><span className="lbl">{label}{players ? ` · ${players}` : ""}</span></span>;
}

function ShareBox({ code, gameId, gameName }: { code: string; gameId: string; gameName: string }) {
  const [copied, setCopied] = useState(false);
  const [url, setUrl] = useState("");
  useEffect(() => setUrl(`${location.origin}/room/${code}?g=${gameId}`), [code, gameId]);
  const text = `Come play ${gameName} with me on Jiggy Thrills! ${url}`;
  return (
    <div className="share">
      <p className="lbl">Room code</p>
      <motion.p className="code" initial={{ letterSpacing: "0.6em", opacity: 0 }} animate={{ letterSpacing: "0.18em", opacity: 1 }}>{code}</motion.p>
      <p className="link">{url}</p>
      <div className="row">
        <button className="btn gold" onClick={async () => { try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch {} }}>{copied ? "Copied!" : "Copy link"}</button>
        <a className="btn wa" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">WhatsApp</a>
        <button className="btn" onClick={() => { (navigator as any).share?.({ title: "Jiggy Thrills", text, url }).catch(() => {}); }}>Share…</button>
      </div>
    </div>
  );
}

function Lobby({ game, players, code, me, host, onStart, onAddBot, onRemove, status, opts, onOpts }: {
  game: GameDef; players: Player[]; code: string; me: string; host: boolean; status: NetStatus;
  onStart?: () => void; onAddBot?: (d: Diff) => void; onRemove?: (i: number) => void; opts: Opts; onOpts?: (o: Opts) => void;
}) {
  const [diff, setDiff] = useState<Diff>("sharp");
  const social = useRoomSocial();
  return (
    <main className="setup">
      <header className="gv-top"><Link className="icon" href="/" aria-label="Home">←</Link><h1>{game.name}</h1><NetChip status={status} /></header>
      {game.Preview ? <div className="setup-3d short"><game.Preview opts={opts} /></div> : <div className="setup-art small"><Art id={game.id} /></div>}
      {host ? <ShareBox code={code} gameId={game.id} gameName={game.name} /> : <p className="lead">You&apos;re in room <b>{code}</b>. Waiting for the host to start.</p>}
      <div className="panel">
        <span className="lbl">Players {players.length}/{game.max}</span>
        <ul className="seats">
          <AnimatePresence>
            {players.map((p, i) => (
              <motion.li key={p.id + i} className={social?.speaking.has(p.id) ? "talking" : ""} initial={{ x: -20, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 20, opacity: 0 }}>
                <span className="av" style={{ background: SEAT_COLORS[i] }}>{p.name.slice(0, 1).toUpperCase()}</span>
                <span className="nm">{p.name}{p.bot ? <em> bot · {p.bot}</em> : null}{p.id === me ? <em> you</em> : null}{i === 0 ? <em> host</em> : null}{social?.members[p.id]?.voice ? <em>{social.members[p.id].muted ? " · 🔇" : " · 🎙️"}</em> : null}</span>
                {host && i > 0 && <button className="icon sm" onClick={() => onRemove?.(i)} aria-label={`Remove ${p.name}`}>×</button>}
              </motion.li>
            ))}
          </AnimatePresence>
          {Array.from({ length: game.max - players.length }, (_, i) => <li key={"e" + i} className="empty">Waiting for a friend…</li>)}
        </ul>
        {host && players.length < game.max && (
          <div className="addbot">
            <Seg value={diff} onChange={(v) => setDiff(v as Diff)} options={[["chill", "Chill"], ["sharp", "Sharp"], ["ruthless", "Ruthless"]]} />
            <button className="btn" onClick={() => onAddBot?.(diff)}>+ Add a bot</button>
          </div>
        )}
        {host && (
          <button className="btn gold wide go" disabled={players.length < game.min} onClick={onStart}>
            {players.length < game.min ? `Need ${game.min - players.length} more player${game.min - players.length > 1 ? "s" : ""}` : "Start game"}
          </button>
        )}
      </div>
      {game.options?.length ? (
        <div className="panel make">
          <h3>{host ? "Make it yours" : "Host's setup"}</h3>
          <OptionPickers game={game} opts={opts} onChange={onOpts} readOnly={!host} />
        </div>
      ) : null}
      {transportKind === "p2p" && host && <p className="hint">Keep this page open: in direct mode your phone hosts the game.</p>}
    </main>
  );
}

/* ---------------- host ---------------- */
function HostRoom({ code, game, myId, myName, onExit }: { code: string; game: GameDef; myId: string; myName: string; onExit: () => void }) {
  const saved = useMemo(() => prefs.saved(code), [code]);
  const [players, setPlayers] = useState<Player[]>(saved?.players ?? [{ id: myId, name: myName }]);
  const [started, setStarted] = useState<boolean>(!!saved?.state);
  const [opts, setOpts] = useState<Opts>(() => optsWithDefaults(game, saved?.opts ?? prefs.opts(game.id)));
  const optsRef = useRef(opts); optsRef.current = opts;
  const [initial, setInitial] = useState<any>(saved?.state ?? null);
  const [round, setRound] = useState(0);
  const latest = useRef<any>(saved?.state ?? null);
  const dispatchRef = useRef<(m: any, by: number) => void>(() => {});
  const playersRef = useRef(players); playersRef.current = players;
  const startedRef = useRef(started); startedRef.current = started;

  const { status, send } = useTransport(code, true, (m) => {
    if (m.from === myId) return;
    if (m.t === "join") {
      if (!startedRef.current) {
        setPlayers((ps) => {
          const i = ps.findIndex((p) => p.id === m.from);
          if (i >= 0) { if (ps[i].name === m.name) return ps; const n = ps.slice(); n[i] = { ...n[i], name: String(m.name).slice(0, 12) }; return n; }
          if (ps.length >= game.max) return ps;
          return [...ps, { id: m.from, name: String(m.name || "Friend").slice(0, 12) }];
        });
      }
      push();
    } else if (m.t === "move" && startedRef.current) {
      if (playersRef.current[m.by]?.id === m.from) dispatchRef.current(m.m, m.by);
    }
  });

  const push = useCallback(() => {
    const ps = playersRef.current;
    if (startedRef.current && latest.current) send({ t: "state", from: myId, game: game.id, players: ps, state: latest.current });
    else send({ t: "lobby", from: myId, game: game.id, players: ps, opts: optsRef.current });
  }, [send, myId, game.id]);

  useEffect(() => { push(); prefs.save(code, { players, opts, state: started ? latest.current : null }); }, [players, started, opts, push, code]);
  useEffect(() => { const id = setInterval(push, 3000); return () => clearInterval(id); }, [push]);
  useEffect(() => { if (status === "open") push(); }, [status, push]);

  const onState = useCallback((s: any) => {
    latest.current = s;
    send({ t: "state", from: myId, game: game.id, players: playersRef.current, state: s });
    prefs.save(code, { players: playersRef.current, opts: optsRef.current, state: s });
  }, [send, myId, game.id, code]);

  if (!started) {
    return (
      <Lobby game={game} players={players} code={code} me={myId} host status={status} opts={opts} onOpts={(o) => { setOpts(o); prefs.setOpts(game.id, o); }}
        onAddBot={(d) => setPlayers((ps) => [...ps, { id: "bot-" + Math.random().toString(36).slice(2, 7), name: `${prefs.bot() || "Sabi"}${ps.some((p) => p.bot) ? " " + (ps.filter((p) => p.bot).length + 1) : ""}`, bot: d }])}
        onRemove={(i) => setPlayers((ps) => ps.filter((_, j) => j !== i))}
        onStart={() => { const s = game.init(players, opts); latest.current = s; setInitial(s); setStarted(true); setRound((r) => r + 1); }} />
    );
  }
  return (
    <HostGame key={round} roomCode={code} game={game} players={players} initial={initial} myId={myId} onState={onState} bind={(d) => (dispatchRef.current = d)}
      status={status} onExit={onExit}
      onRematch={() => { const s = game.init(players, optsRef.current); latest.current = s; setInitial(s); setRound((r) => r + 1); onState(s); }} />
  );
}

function HostGame({ game, players, initial, myId, onState, bind, status, onExit, onRematch, roomCode }: {
  game: GameDef; players: Player[]; initial: any; myId: string; onState: (s: any) => void; bind: (d: (m: any, by: number) => void) => void;
  status: NetStatus; onExit: () => void; onRematch: () => void; roomCode: string;
}) {
  const { state, dispatch } = useAuthority(game, players, initial, onState);
  useEffect(() => { bind((m, by) => dispatch(m, by)); }, [bind, dispatch]);
  const mine = players.map((p, i) => (p.id === myId ? i : -1)).filter((i) => i >= 0);
  return <GameView game={game} players={players} state={state} mine={mine} act={(m, by) => dispatch(m, by)} onExit={onExit} onRematch={onRematch} topRight={<NetChip status={status} />} online tallyId={"room-" + roomCode} />;
}

/* ---------------- guest ---------------- */
function GuestRoom({ code, hint, myId, myName, onExit }: { code: string; hint: string; myId: string; myName: string; onExit: () => void }) {
  const [gameId, setGameId] = useState(hint);
  const [players, setPlayers] = useState<Player[]>([]);
  const [state, setState] = useState<any>(null);
  const [heard, setHeard] = useState(false);
  const [opts, setOpts] = useState<Opts>({});
  const { status, send } = useTransport(code, false, (m) => {
    if (m.t === "lobby") { setHeard(true); setGameId(m.game); setPlayers(m.players); setState(null); if (m.opts) setOpts(m.opts); }
    else if (m.t === "state") { setHeard(true); setGameId(m.game); setPlayers(m.players); setState(m.state); }
  });
  const inRoom = players.some((p) => p.id === myId);
  useEffect(() => {
    const hello = () => send({ t: "join", from: myId, name: myName });
    hello();
    const id = setInterval(hello, inRoom ? 8000 : 2000);
    return () => clearInterval(id);
  }, [send, myId, myName, inRoom, status]);

  const game = gameById(gameId);
  if (!heard || !game) {
    return (
      <main className="setup narrow">
        <header className="gv-top"><Link className="icon" href="/" aria-label="Home">←</Link><h1>Room {code}</h1><NetChip status={status} /></header>
        <div className="panel center">
          <motion.div className="spinner" animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1.2, ease: "linear" }} />
          <p className="lead">Finding the room…</p>
          <p className="hint">Make sure your friend still has the game open. If this takes long, check the code or ask them for a new link.</p>
        </div>
      </main>
    );
  }
  if (!state) return <Lobby game={game} players={players} code={code} me={myId} host={false} status={status} opts={optsWithDefaults(game, opts)} />;
  const mine = players.map((p, i) => (p.id === myId ? i : -1)).filter((i) => i >= 0);
  return (
    <GameView game={game} players={players} state={state} mine={mine} act={(m, by) => send({ t: "move", from: myId, m, by })}
      onExit={onExit} rematchNote="Waiting for the host to start a rematch…" topRight={<NetChip status={status} />} online tallyId={"room-" + code} />
  );
}
