"use client";
import type { Diff, Opts } from "./types";

const get = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : d; } catch { return d; } };
const set = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
// per-tab values: a room identity belongs to one tab, so two tabs can be two players
const sget = (k: string) => { try { return sessionStorage.getItem(k) || ""; } catch { return ""; } };
const sset = (k: string, v: string) => { try { sessionStorage.setItem(k, v); } catch {} };

export const prefs = {
  myId(): string { let id = sget("jt-id"); if (!id) { id = Math.random().toString(36).slice(2, 10); sset("jt-id", id); } return id; },
  name: () => get("jt-name", ""), setName: (v: string) => set("jt-name", v),
  bot: () => get("jt-bot", "Sabi"), setBot: (v: string) => set("jt-bot", v),
  diff: () => get<Diff>("jt-diff", "sharp"), setDiff: (v: Diff) => set("jt-diff", v),
  party: () => get<string[]>("jt-party", ["Player 1", "Player 2", "Player 3", "Player 4"]), setParty: (v: string[]) => set("jt-party", v),
  opts: (game: string) => get<Opts>("jt-opts-" + game, {}), setOpts: (game: string, o: Opts) => set("jt-opts-" + game, o),
  record: () => get<Record<string, { w: number; l: number }>>("jt-rec", {}),
  addResult(game: string, won: boolean) { const r = prefs.record(); const x = r[game] || { w: 0, l: 0 }; won ? x.w++ : x.l++; r[game] = x; set("jt-rec", r); },
  hostOf: (code: string) => sget("jt-host-" + code), setHost: (code: string, game: string) => sset("jt-host-" + code, game),
  saved: (code: string) => { try { const v = sessionStorage.getItem("jt-room-" + code); return v ? JSON.parse(v) : null; } catch { return null; } },
  save: (code: string, v: unknown) => { try { sessionStorage.setItem("jt-room-" + code, JSON.stringify(v)); } catch {} },
};
