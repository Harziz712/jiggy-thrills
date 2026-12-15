import type { GameDef } from "@/lib/types";
import { Wahala } from "./wahala";
import { Four } from "./four";
import { Ludo } from "./ludo";
import { Cards } from "./cards";
import { Trivia } from "./trivia";
import { Ayo } from "./ayo";
import { Draughts } from "./draughts";
import { Dots } from "./dots";
import { Pairs } from "./pairs";
import { Code } from "./code";

export const GAMES: GameDef[] = [Four, Ludo, Cards, Trivia, Wahala, Ayo, Draughts, Dots, Pairs, Code];
export const gameById = (id: string) => GAMES.find((g) => g.id === id);
