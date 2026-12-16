"use client";
import type { Diff } from "./types";

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
export const leaderboardEnabled = !!(URL_ && KEY);

let client: any = null;
async function sb() {
  if (!leaderboardEnabled) return null;
  if (!client) { const { createClient } = await import("@supabase/supabase-js"); client = createClient(URL_!, KEY!, { auth: { persistSession: false } }); }
  return client;
}

/** A stable id for this phone/browser, so one player's results group together. */
export function deviceId() {
  try { let d = localStorage.getItem("jt-dev"); if (!d) { d = crypto.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem("jt-dev", d); } return d; } catch { return "unknown-device"; }
}

export type Vs = "human" | Diff;
export const pointsFor = (result: "win" | "loss" | "draw", vs: Vs) =>
  result === "win" ? ({ human: 3, ruthless: 2, sharp: 1, chill: 0 } as const)[vs] : result === "draw" && vs === "human" ? 1 : 0;

export async function recordResult(r: { name: string; game: string; result: "win" | "loss" | "draw"; vs: Vs }) {
  try {
    const c = await sb(); if (!c) return;
    await c.from("jt_results").insert({ device: deviceId(), name: r.name.slice(0, 16) || "Player", game: r.game, result: r.result, vs: r.vs, points: pointsFor(r.result, r.vs) });
  } catch { /* offline or table missing: the game still works */ }
}

export interface Row { device: string; name: string; wins: number; played: number; points: number; last: string }

/** Rankings by points, for one game or all, over a time window. */
export async function fetchBoard(game: string | "all", days: number | null): Promise<Row[] | null> {
  const c = await sb(); if (!c) return null;
  let q = c.from("jt_results").select("device,name,game,result,points,created_at").order("created_at", { ascending: false }).limit(5000);
  if (game !== "all") q = q.eq("game", game);
  if (days) q = q.gte("created_at", new Date(Date.now() - days * 864e5).toISOString());
  const { data, error } = await q;
  if (error) throw error;
  const by = new Map<string, Row>();
  for (const r of data as any[]) {
    const x = by.get(r.device) ?? { device: r.device, name: r.name, wins: 0, played: 0, points: 0, last: r.created_at };
    x.played++; if (r.result === "win") x.wins++; x.points += r.points; by.set(r.device, x);
  }
  return [...by.values()].sort((a, b) => b.points - a.points || b.wins - a.wins || a.played - b.played).slice(0, 100);
}
