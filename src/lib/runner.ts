"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { GameDef, Player } from "./types";

/**
 * Runs a game where this device is the authority (local play, or the host of an online room).
 * Applies moves, schedules bot moves and timed system moves, and reports every new state.
 */
export function useAuthority(
  game: GameDef,
  players: Player[],
  initial: any,
  onState?: (s: any) => void
) {
  const [state, setState] = useState<any>(initial);
  const ref = useRef(state);
  ref.current = state;
  const onStateRef = useRef(onState);
  onStateRef.current = onState;

  const commit = useCallback((next: any) => {
    ref.current = next;
    setState(next);
    onStateRef.current?.(next);
  }, []);

  const dispatch = useCallback(
    (m: any, by: number) => {
      const s = ref.current;
      if (!s || game.outcome(s)) return false;
      if (by >= 0 && !game.actors(s).includes(by)) return false;
      const next = game.apply(s, m, by);
      if (!next) return false;
      commit(next);
      return true;
    },
    [game, commit]
  );

  const reset = useCallback(
    (s: any) => {
      commit(s);
    },
    [commit]
  );

  // schedule system moves and bots whenever the state changes
  useEffect(() => {
    if (!state || game.outcome(state)) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const a = game.auto?.(state);
    if (a) timers.push(setTimeout(() => dispatch(a.m, -1), Math.max(0, a.delay)));
    for (const seat of game.actors(state)) {
      const p = players[seat];
      if (!p?.bot) continue;
      const delay = game.botDelay ? game.botDelay(state, seat) : 750;
      timers.push(
        setTimeout(() => {
          const cur = ref.current;
          if (!game.actors(cur).includes(seat)) return;
          dispatch(game.bot(cur, seat, p.bot!), seat);
        }, delay)
      );
    }
    return () => timers.forEach(clearTimeout);
  }, [state, game, players, dispatch]);

  return { state, dispatch, reset };
}
