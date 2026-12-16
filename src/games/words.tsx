"use client";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { AnimatePresence, motion } from "framer-motion";
import { clone, SEAT_COLORS, optsWithDefaults, type BoardProps, type GameDef, type Opts } from "@/lib/types";
import { hasWebGL, sfx } from "@/lib/sfx";

/* ---------- dictionary (loaded once in the browser, MIT word list) ---------- */
let DICT: Set<string> | null = null;
let COMMON: Set<string> | null = null;
let TRIE: any = null;
let loading: Promise<void> | null = null;
export function loadDict() {
  if (DICT || loading || typeof window === "undefined") return loading;
  loading = fetch("/words.txt").then((r) => r.text()).then((t) => {
    const lines = t.split("\n").filter(Boolean), words = lines.map((w) => (w[0] === "*" ? w.slice(1) : w));
    DICT = new Set(words); COMMON = new Set(lines.filter((w) => w[0] === "*").map((w) => w.slice(1)));
    TRIE = {}; for (const w of words) { let n = TRIE; for (const ch of w) n = n[ch] ??= {}; n.$ = 1; }
  }).catch(() => { loading = null; });
  return loading;
}
if (typeof window !== "undefined") setTimeout(loadDict, 1500);
export const dictReady = () => !!DICT;

/* ---------- letters ---------- */
const FREQ = "eeeeeeeeeeeeaaaaaaaaaiiiiiiiiioooooooonnnnnnrrrrrrttttttllllssssuuuuddddgggbbccmmppffhhvvwwyykjxz";
function makeGrid(n: number): string[] {
  for (;;) {
    const g = Array.from({ length: n * n }, () => FREQ[Math.floor(Math.random() * FREQ.length)]);
    const vowels = g.filter((c) => "aeiou".includes(c)).length;
    if (vowels >= Math.round(n * n * 0.3) && vowels <= Math.round(n * n * 0.5)) return g;
  }
}
const adj = (a: number, b: number, n: number) => a !== b && Math.abs(((a / n) | 0) - ((b / n) | 0)) <= 1 && Math.abs((a % n) - (b % n)) <= 1;
export const wordPoints = (w: string) => (w.length <= 4 ? 1 : w.length === 5 ? 2 : w.length === 6 ? 3 : w.length === 7 ? 5 : 11);

/** Every dictionary word on the grid, with a path for each (for the bots). */
function solve(grid: string[], n: number): { w: string; path: number[] }[] {
  if (!TRIE) return [];
  const out = new Map<string, number[]>();
  const dfs = (i: number, node: any, path: number[], w: string) => {
    const nx = node[grid[i]]; if (!nx) return;
    const word = w + grid[i], p = [...path, i];
    if (nx.$ && word.length >= 3 && !out.has(word)) out.set(word, p);
    if (word.length >= 8) return;
    for (let j = 0; j < n * n; j++) if (!p.includes(j) && adj(i, j, n)) dfs(j, nx, p, word);
  };
  for (let i = 0; i < n * n; i++) dfs(i, TRIE, [], "");
  return [...out.entries()].map(([w, path]) => ({ w, path }));
}

interface S { n: number; grid: string[]; round: number; rounds: number; secs: number; phase: "play" | "scores" | "done"; endsAt: number; found: string[][]; totals: number[]; roundPts: number[]; seq: number; last: { by: number; w: string; ok: boolean } | null; msg: string; o: Opts; np: number; bots: (string | null)[] }
type M = { a: "word"; w: string; path: number[] } | { a: "end" } | { a: "next" };

function score(s: S) {
  const cancel = s.o.cancel === "on";
  return s.found.map((ws, i) => ws.reduce((t, w) => t + (cancel && s.found.some((o, j) => j !== i && o.includes(w)) ? 0 : wordPoints(w)), 0));
}

export const Words: GameDef<S, M> = {
  id: "words", name: "Word Rush", tag: "Shake the letter cubes and race to find words. Everyone plays at once.", min: 2, max: 4, accent: "#b07bff",
  options: [
    { key: "size", label: "Grid", default: "4", choices: [{ v: "4", label: "4×4", hint: "Classic" }, { v: "5", label: "5×5", hint: "More letters, longer words" }] },
    { key: "time", label: "Round time", default: "90", choices: [{ v: "60", label: "60s" }, { v: "90", label: "90s" }, { v: "120", label: "2 min" }] },
    { key: "rounds", label: "Rounds", default: "3", choices: [{ v: "1", label: "1" }, { v: "3", label: "3" }, { v: "5", label: "5" }] },
    { key: "cancel", label: "Shared words cancel", kind: "toggle", default: "on", choices: [{ v: "on", label: "On", hint: "Words more than one player found score nothing" }, { v: "off", label: "Off" }] },
    { key: "cubes", label: "Cubes", kind: "swatch", default: "maple", choices: [{ v: "maple", label: "Maple wood", swatch: ["#f0d9a8", "#5a3418"] }, { v: "ice", label: "Ice glass", swatch: ["#d8f7ff", "#1b3d6e"] }, { v: "neon", label: "Neon", swatch: ["#1a0c2e", "#ff2fd0"] }] },
  ],
  Preview: WordsPreview,
  rules: ["Drag across neighbouring cubes (sideways or diagonal) to spell a word, then tap Submit. You can also tap cubes one by one.", "Words need 3+ letters and each cube once per word.", "3–4 letters: 1 point, 5: 2, 6: 3, 7: 5, 8: 11.", "With 'Shared words cancel' on, a word anyone else also found scores nothing.", "Most points after the last round wins."],
  init(players, opts) {
    const o = optsWithDefaults(Words, opts), n = +o.size;
    return { n, grid: makeGrid(n), round: 1, rounds: +o.rounds, secs: +o.time, phase: "play", endsAt: Date.now() + +o.time * 1000 + 1500, found: players.map(() => []), totals: players.map(() => 0), roundPts: players.map(() => 0), seq: 0, last: null, msg: "", o, np: players.length, bots: players.map((p) => p.bot ?? null) };
  },
  actors: (s) => (s.phase === "play" ? Array.from({ length: s.np }, (_, i) => i) : []),
  apply(s, m, by) {
    const n = clone(s); n.seq++;
    if (m.a === "end") {
      if (s.phase !== "play") return null;
      n.roundPts = score(s); n.totals = s.totals.map((t, i) => t + n.roundPts[i]);
      n.phase = s.round >= s.rounds ? "done" : "scores"; return n;
    }
    if (m.a === "next") {
      if (s.phase !== "scores") return null;
      n.round++; n.grid = makeGrid(s.n); n.found = n.found.map(() => []); n.phase = "play"; n.endsAt = Date.now() + s.secs * 1000 + 1500; n.last = null; return n;
    }
    if (s.phase !== "play" || by < 0) return null;
    const w = String(m.w || "").toLowerCase(), path = Array.isArray(m.path) ? m.path : [];
    const okPath = w.length >= 3 && path.length === w.length && new Set(path).size === path.length && path.every((p, k) => p >= 0 && p < s.n * s.n && s.grid[p] === w[k] && (k === 0 || adj(path[k - 1], p, s.n)));
    if (!okPath) return null;
    if (s.found[by].includes(w)) { n.last = { by, w, ok: false }; n.msg = `Already have ${w.toUpperCase()}`; return n; }
    const ok = !DICT || DICT.has(w);
    n.last = { by, w, ok };
    if (ok) n.found[by] = [...s.found[by], w];
    return n;
  },
  auto(s) {
    if (s.phase === "play") return { m: { a: "end" }, delay: s.endsAt - Date.now() };
    if (s.phase === "scores") return { m: { a: "next" }, delay: 7000 };
    return null;
  },
  bot(s, by, diff) {
    // bots stick to everyday words so they play like people
    const all = solve(s.grid, s.n).filter((x) => !s.found[by].includes(x.w) && (!COMMON || COMMON.has(x.w)));
    const maxLen = { chill: 4, sharp: 6, ruthless: 8 }[diff];
    const pool = all.filter((x) => x.w.length <= maxLen && (diff !== "chill" || x.w.length <= 4));
    if (!pool.length) return { a: "word", w: "", path: [] };
    pool.sort((a, b) => (diff === "ruthless" ? b.w.length - a.w.length : a.w.length - b.w.length) + (Math.random() - 0.5) * 3);
    return { a: "word", ...pool[0] };
  },
  botDelay: (s, by) => {
    const [lo, hi] = ({ chill: [4500, 8500], sharp: [2600, 5200], ruthless: [1500, 3400] } as Record<string, number[]>)[s.bots?.[by] ?? "sharp"] ?? [2600, 5200];
    return lo + Math.random() * (hi - lo) + by * 250;
  },
  outcome(s) {
    if (s.phase !== "done") return null;
    const m = Math.max(...s.totals), w = s.totals.map((v, i) => (v === m ? i : -1)).filter((i) => i >= 0);
    return { winners: w.length > 1 ? [] : w };
  },
  score: (s, i) => `${s.totals[i]} pts`,
  Board: WordsBoard,
};

const Tray3D = dynamic(() => import("@/three/Words3D"), { ssr: false, loading: () => <div className="stage3d loading">Shaking the cubes…</div> });
function WordsPreview({ opts }: { opts: Opts }) {
  const [gl, setGl] = useState<boolean | null>(null);
  const [grid] = useState(() => makeGrid(+(opts.size || 4)));
  useEffect(() => setGl(hasWebGL()), []);
  if (!gl) return null;
  const n = +(opts.size || 4);
  return <Tray3D preview n={n} grid={grid.length === n * n ? grid : makeGrid(n)} path={[]} round={1} cubes={opts.cubes || "maple"} />;
}

function WordsBoard({ state: s, players, mine, act }: BoardProps<S, M>) {
  const humans = mine.filter((i) => !players[i]?.bot);
  const [who, setWho] = useState(humans[0] ?? 0);
  const [path, setPath] = useState<number[]>([]);
  const [gl, setGl] = useState<boolean | null>(null);
  const [now, setNow] = useState(Date.now());
  const [start, setStart] = useState(Date.now());
  const [ready, setReady] = useState(dictReady());
  useEffect(() => { setGl(hasWebGL()); loadDict()?.then(() => setReady(true)); }, []);
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(id); }, []);
  useEffect(() => { setStart(Date.now()); setPath([]); }, [s.round]);
  useEffect(() => { if (!s.last || !mine.includes(s.last.by)) return; s.last.ok && !s.msg.startsWith("Already") ? sfx.coin() : sfx.bad(); }, [s.seq]); // eslint-disable-line react-hooks/exhaustive-deps
  const left = Math.max(0, s.secs * 1000 + 1500 - (now - start));
  const word = path.map((i) => s.grid[i]).join("");
  const play = s.phase === "play" && humans.length > 0;
  const tap = (i: number) => {
    if (!play) return;
    setPath((p) => {
      if (p.length && p[p.length - 1] === i) return p.slice(0, -1);
      if (p.includes(i)) return p;
      if (p.length && !adj(p[p.length - 1], i, s.n)) return [i];
      sfx.tap(); return [...p, i];
    });
  };
  const submit = () => { if (word.length >= 3) act({ a: "word", w: word, path }, who); setPath([]); };
  return (
    <div className="words">
      <div className="tbar"><motion.i animate={{ width: s.phase === "play" ? `${(left / (s.secs * 1000 + 1500)) * 100}%` : "0%" }} transition={{ ease: "linear", duration: 0.25 }} /></div>
      <p className="qn">Round {s.round} of {s.rounds} · {s.phase === "play" ? `${Math.ceil(left / 1000)}s left` : "Time!"}{!ready ? " · loading words…" : ""}</p>
      {gl ? <Tray3D n={s.n} grid={s.grid} path={path} round={s.round} cubes={s.o?.cubes || "maple"} onTap={tap} />
        : <div className="wgrid" style={{ gridTemplateColumns: `repeat(${s.n},1fr)` }}>{s.grid.map((c, i) => <button key={i} className={path.includes(i) ? "on" : ""} onClick={() => tap(i)}>{c.toUpperCase()}</button>)}</div>}
      <div className="wbar">
        <motion.span key={word} className={"wcur" + (word.length >= 3 ? " ok" : "")} initial={{ scale: 0.9 }} animate={{ scale: 1 }}>{word.toUpperCase() || <small>Drag across the cubes</small>}</motion.span>
        <button className="btn" onClick={() => setPath([])} disabled={!path.length}>Clear</button>
        <button className="btn gold" onClick={submit} disabled={!play || word.length < 3}>Submit</button>
      </div>
      {humans.length > 1 && (
        <div className="seg">{humans.map((h) => <button key={h} aria-pressed={who === h} onClick={() => setWho(h)}>{players[h].name}</button>)}</div>
      )}
      <AnimatePresence>
        {s.last && mine.includes(s.last.by) && (
          <motion.p key={s.seq} className={"wtoast " + (s.last.ok && !s.msg.startsWith("Already") ? "good" : "bad")} initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }}>
            {s.last.ok && !s.msg.startsWith("Already") ? `+${wordPoints(s.last.w)} ${s.last.w.toUpperCase()}` : s.msg.startsWith("Already") ? s.msg : `${s.last.w.toUpperCase()} isn't in the dictionary`}
          </motion.p>
        )}
      </AnimatePresence>
      <div className="wfound">
        {players.map((p, i) => (mine.includes(i) || s.phase !== "play") && (
          <div key={i} className="wcol" style={{ borderColor: SEAT_COLORS[i] }}>
            <b>{p.name}{s.phase !== "play" ? ` · +${s.roundPts[i]}` : ` · ${s.found[i].length}`}</b>
            <div>{(s.phase === "play" && !mine.includes(i) ? [] : s.found[i]).map((w) => {
              const dup = s.o?.cancel === "on" && s.phase !== "play" && s.found.some((o, j) => j !== i && o.includes(w));
              return <span key={w} className={dup ? "dup" : ""}>{w}</span>;
            })}</div>
          </div>
        ))}
      </div>
      {s.phase === "play" && <p className="hint">Rivals&apos; words appear when the round ends.</p>}
    </div>
  );
}
