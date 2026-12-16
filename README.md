# Jiggy Thrills

Ten Naija party games in one web app. Play the bot, pass one phone around, or create a room and send the link so friends can play live from their own phones.

| Game | Players |
|---|---|
| Four in a Row | 2 |
| Ludo (3D die) | 2–4 |
| Shape Up (Whot-style cards) | 2–4 |
| Naija Trivia | 2–4 |
| Wahala! (push your luck + Hot Seat) | 2–4 |
| Ayo | 2 |
| Draughts | 2 |
| Dots & Boxes | 2–4 |
| Pair Up (memory) | 2–4 |
| Code Breaker | 2–4 |

Every game has three bot levels: Chill, Sharp and Ruthless.

Built with Next.js 15, TypeScript, three.js (@react-three/fiber) and framer-motion.

## Run locally

```bash
npm install
npm run dev
```

## How online rooms work

The host's phone runs the game. Each game is a pure reducer in `src/games/`. Friends send their moves to the host, and the host sends the new state back to everyone. Bots always run on the host.

The connection uses one of two transports, chosen in `src/lib/net.ts`:

1. **Supabase Realtime (recommended).** This is used when `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are set. It's reliable on mobile data, and you don't need any database tables.
2. **Direct peer-to-peer (fallback).** This is used when those keys are missing. It works with no setup through PeerJS/WebRTC, but some mobile networks block direct connections.

### Set up Supabase (free, about 3 minutes)

1. Create a project at supabase.com.
2. Open **Project Settings → API**. Copy the **Project URL** and the **anon public** key.
3. In Vercel, go to **Project → Settings → Environment Variables** and add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Then redeploy.

## Voice chat and reactions

In online rooms, players can tap 🎙️ to talk and 😀 to send emoji, quick phrases or short messages. Calls go straight between phones over WebRTC, using the Supabase channel to set them up. Audio is never stored.

Some mobile networks block direct calls, so the app also asks `/api/turn` for relay servers. Set `CF_TURN_KEY_ID` + `CF_TURN_API_TOKEN` (Cloudflare Realtime TURN) or `METERED_DOMAIN` + `METERED_API_KEY` in Vercel. These are server-side and never sent to browsers. Without them, calls still work on most Wi-Fi.

## Deploy on Vercel

Import the repo at vercel.com/new and keep the default Next.js settings. Add the Supabase variables above, then deploy.

## Adding a game

Create `src/games/<name>.tsx` that exports a `GameDef`, with `init`, `actors`, `apply`, `bot`, `outcome`, `score` and a `Board` component. Then add it to `src/games/index.ts`. It works with bots, pass-and-play and online rooms automatically.
