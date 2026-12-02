# PrismVault (Daily Laser Vault)

> Built for hackathon submission.

**PrismVault** is a daily 6x6 optical laser puzzle built natively for Reddit using **Devvit Web** (React 19, TypeScript, Tailwind CSS v4, Vite, Hono, and Devvit Redis).

Every UTC day (`YYYY-MM-DD`), all Redditors receive the exact same deterministically seeded 6x6 vault chamber, guaranteed solvable with an exhaustively verified optimal **Par** move count. Rotate solid mirrors and dichroic beam splitters to energize every crystal receptor simultaneously, climb the subreddit's Top-10 daily leaderboard, keep your daily streak alive, and post a 100% spoiler-free emoji grid directly into the post comments.

## Key Features

- **Deterministic Daily Puzzle (`YYYY-MM-DD`):** FNV-1a + Mulberry32 seeded optical tree generator with an exhaustive `2^K` solver check verifying unsolved starting state, guaranteed solvability, and exact optimal Par (`4` to `7` moves).
- **Endless / Practice Mode:** Unlimited deterministic practice vaults (`#1, #2, #3...`) with an optional Hint pulse so players and judges can test as many boards as they want without affecting the Daily Leaderboard.
- **Tactile Game Feel:**
  - Multi-pass glowing SVG laser beams with animated directional photon flow and reflection junction sparks.
  - Spring-eased cumulative `+90°` mirror/splitter rotation with squash-and-pop cell feedback.
  - Procedural Web Audio API synthesizer (mechanical optical clicks, escalating pentatonic receptor chimes, resonant major-9th unlock chord) with a persistent mute toggle.
  - Brief 90ms white-hot hit-stop flash, quadratic decaying trauma screen shake, and high-DPI Canvas celebration particles on unlock (with full `prefers-reduced-motion` support).
- **Native Reddit Community Features (Devvit + Redis):**
  - Inline **Feed Preview Splash Screen** (`splash.html`) displaying today's Daily Vault number, Par target, live daily unlock count, and player streak.
  - **Daily Top-10 Leaderboard** (`leaderboard:YYYY-MM-DD`) ranked by fewest moves, tie-broken by fastest solve time.
  - **Server-Side Solution Verification** (`POST /api/solve`) using the shared optical ray-tracer to prevent spoofed scores.
  - **Player Streaks & Community Percentile** ("Beat X% of players today").
  - **1-Click "Share Result to Comments"** posting a spoiler-free move-by-move charge grid via `reddit.submitComment` (with automatic copy-to-clipboard support).

## Project Structure

```text
src/
├── shared/
│   ├── api.ts                 # Shared client/server API payload types
│   └── puzzle/
│       ├── types.ts           # Grid, optics, and beam segment types
│       ├── prng.ts            # Deterministic FNV-1a + Mulberry32 PRNG & UTC date helpers
│       ├── raytracer.ts       # Cycle-safe 6x6 optical laser ray-tracer
│       ├── generator.ts       # Seeded puzzle synthesizer + exact 2^K optimal par verifier
│       └── share.ts           # Spoiler-free Reddit comment emoji grid formatter
├── server/
│   ├── index.ts               # Hono server entry point
│   ├── core/
│   │   ├── post.ts            # Custom Reddit post creation
│   │   └── storage.ts         # Devvit Redis leaderboard, streak, and daily solve persistence
│   ├── routes/
│   │   ├── api.ts             # /api/splash-stats, /api/init, /api/leaderboard, /api/solve, /api/share
│   │   ├── menu.ts            # Moderator subreddit menu action to publish a Daily Vault post
│   │   └── triggers.ts        # Auto-post on app installation
│   └── puzzle.test.ts         # Automated solver verification across 60 daily + 30 practice boards
└── client/
    ├── splash.html / splash.tsx   # Lightweight inline Reddit feed preview splash
    ├── game.html / game.tsx       # Expanded interactive PrismVault game client
    ├── audio/synth.ts             # Zero-dependency Web Audio synthesizer
    └── components/
        ├── VaultBoard.tsx         # 6x6 board, SVG laser renderer, trauma shake, keyboard nav
        ├── ParticleOverlay.tsx    # High-DPI Canvas spark & celebration particle engine
        ├── VictorySheet.tsx       # Post-solve percentile, spoiler-free preview & comment share
        ├── LeaderboardModal.tsx   # Top-10 daily ranks & personal streak stats
        └── HowToPlayModal.tsx     # Visual optical component legend & shortcuts
```

## Development Commands

```bash
npm run test:unit   # Run deterministic solver & raytracer unit tests
npm run test:types  # Strict TypeScript build check (shared, server, client)
npm run lint        # ESLint check
npm run build       # Build client (splash + game) and server bundles for Devvit
npx devvit login    # Authenticate with your Reddit developer account
npm run dev         # Start live Devvit playtest in your public test subreddit
npx devvit upload   # Upload app bundle to Reddit Developer Portal
```
