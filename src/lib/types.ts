import type { ComponentType } from "react";

export type Diff = "chill" | "sharp" | "ruthless";

export interface Player {
  id: string; // client id that controls this seat ("local" for pass & play)
  name: string;
  bot?: Diff; // set when the seat is played by the computer
}

export interface Outcome {
  winners: number[]; // empty = draw
  note?: string;
}

export interface BoardProps<S, M> {
  state: S;
  players: Player[];
  mine: number[]; // seats this device may act for
  act: (move: M, by: number) => void;
}

export interface OptionChoice { v: string; label: string; hint?: string; swatch?: string[] }
export interface OptionSpec { key: string; label: string; choices: OptionChoice[]; default: string; kind?: "swatch" | "pill" | "toggle" }
export type Opts = Record<string, string>;
export const optsWithDefaults = (g: GameDef, o?: Opts): Opts =>
  Object.fromEntries((g.options ?? []).map((sp) => [sp.key, o?.[sp.key] && sp.choices.some((c) => c.v === o[sp.key]) ? o[sp.key] : sp.default]));

export interface GameDef<S = any, M = any> {
  id: string;
  name: string;
  tag: string;
  min: number;
  max: number;
  accent: string;
  rules: string[];
  /** Setup choices shown before a game (themes, house rules, board size…). Stored in the state so every player sees the same. */
  options?: OptionSpec[];
  /** Live preview shown on the setup screen while choosing options. */
  Preview?: ComponentType<{ opts: Opts }>;
  init(players: Player[], opts?: Opts): S;
  /** Seats that may act right now. */
  actors(s: S): number[];
  /** Returns the next state, or null if the move is illegal. by = -1 for system moves. */
  apply(s: S, m: M, by: number): S | null;
  /** A timed system move (e.g. flip cards back, question time-up). */
  auto?(s: S): { m: M; delay: number } | null;
  bot(s: S, by: number, diff: Diff): M;
  botDelay?(s: S, by: number): number;
  outcome(s: S): Outcome | null;
  score(s: S, seat: number): string;
  /** Optional per-seat colour (defaults to SEAT_COLORS). */
  color?(s: S, seat: number): string;
  Board: ComponentType<BoardProps<S, M>>;
}

export const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
export const pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)];
export const shuffle = <T,>(a: T[]): T[] => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
export const SEAT_COLORS = ["#ff7a1a", "#3fd6c6", "#ffc93c", "#ff6fb5"];
