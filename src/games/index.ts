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
import { Snakes } from "./snakes";
import { Chess } from "./chess";
import { Pool } from "./pool";
import { Words } from "./words";

export const GAMES: GameDef[] = [Four, Cards, Ludo, Chess, Pool, Words, Snakes, Draughts, Trivia, Wahala, Ayo, Dots, Pairs, Code];
export const gameById = (id: string) => GAMES.find((g) => g.id === id);
