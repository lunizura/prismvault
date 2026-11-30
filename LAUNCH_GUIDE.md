# PrismVault Launch & Devpost Submission Guide
**Target:** Reddit Game of the Day Hackathon (Deadline: Dec 8, 2026 PT)

---

## 1. Authenticate with Reddit Devvit CLI

Open PowerShell in `C:\Users\asus\.gemini\antigravity\scratch\prismvault` and run:

```powershell
cd C:\Users\asus\.gemini\antigravity\scratch\prismvault
npx devvit login
```

1. A browser tab opens on `reddit.com` asking to authorize Devvit CLI.
2. Click **Allow** while signed into your Reddit developer account.
3. Verify login:
   ```powershell
   npx devvit whoami
   ```

> **Note:** App slugs on Reddit are globally unique. If `prismvault` is already taken when you run `npx devvit upload`, update `"name"` in `devvit.json` (for example, `"prismvault-daily"` or `"prismvault-game"`) and re-run `npm run build` + `npx devvit upload`.

---

## 2. Create & Playtest on a Public Test Subreddit

1. On Reddit, create a **Public** subreddit (e.g., `r/prismvault_playtest` or `r/prismvault_dev`) where you are a moderator.
   - Make sure the subreddit visibility is **Public** (not Private or Restricted) so hackathon judges can open and play your live demo post directly!
2. Start live Devvit playtesting from the project root:
   ```powershell
   npx devvit playtest r/<your_public_test_subreddit>
   ```
   *(Or run `npm run dev` and enter your subreddit name when prompted.)*
3. Open `https://www.reddit.com/r/<your_public_test_subreddit>` in your browser.
4. Click the subreddit's **Mod Tools / Overflow (`...`) menu -> "Create PrismVault Daily Post"** (or use the auto-created post triggered on app install).
5. **Playtest Checklist:**
   - [ ] Feed Preview Splash renders inline in the subreddit feed with live daily stats & laser crest.
   - [ ] Clicking **"Unlock Today's Vault"** smoothly opens the expanded game view.
   - [ ] Rotating mirrors & cyan dichroic splitters produces smooth +90° spins, real-time glowing beams, directional photon flow, and Web Audio synth clicks.
   - [ ] Solving triggers the 90ms hit-stop flash, emerald beam surge, screen shake, Canvas particles, and unlock chord.
   - [ ] Victory sheet shows Moves/Par, Time, Streak, Community Percentile, and Spoiler-Free Emoji Grid.
   - [ ] Clicking **"Share Result to Comments"** posts the spoiler-free grid cleanly to the post's comment section.
   - [ ] Opening **Top 10 Ranks** shows your entry in `leaderboard:YYYY-MM-DD`.
   - [ ] Switching to **Endless Practice** lets you play unlimited additional boards (with Hint & Skip).
   - [ ] Test on a narrow mobile viewport (~375px) or Reddit mobile app to verify zero clipping and comfortable tap targets.

---

## 3. Upload & Publish Your App Bundle

Before uploading, run the full verification suite:

```powershell
npm run test:unit
npm run test:types
npm run lint
npm run build
```

Then upload to Reddit Developer Portal:

```powershell
npx devvit upload
```

To make the app live on your public demo subreddit without keeping `playtest` running locally:

```powershell
npx devvit install r/<your_public_test_subreddit> prismvault
```
*(Replace `prismvault` with your chosen slug from `devvit.json` if you renamed it.)*

If you want `runAs: 'USER'` comment attribution enabled for all Redditors (beyond the automatic fallback to app-attributed comments during unapproved testing), submit for review:

```powershell
npx devvit publish
```

---

## 4. Devpost Submission Prep (Deadline: Dec 8, 2026 PT)

### Suggested Tagline (<= 60 chars)
> Daily 6x6 laser & prism vault built natively for Reddit.

### Key Submission Assets to Prepare
1. **Public Demo Post URL:** Link directly to your live PrismVault post in `r/<your_public_test_subreddit>` so judges can play in 1 click.
2. **GitHub Repository URL:** Push `C:\Users\asus\.gemini\antigravity\scratch\prismvault` to a public GitHub repo (remove any private notes if needed).
3. **Demo Video (60–90 seconds):**
   - `0:00–0:15`: Show the inline **Feed Preview Splash** inside your subreddit feed and tap **"Unlock Today's Vault"**.
   - `0:15–0:40`: Solve today's 6x6 Daily Vault (highlight beam splitting, sound clicks, receptor lock chimes, and the hit-stop + emerald particle unlock!).
   - `0:40–0:55`: Click **"Share Result to Comments"**, scroll to show the spoiler-free emoji grid live in Reddit comments, and open the **Daily Top-10 Leaderboard**.
   - `0:55–1:15`: Switch to **Endless Practice Mode** to show judges unlimited deterministic vaults + Hint support.
4. **Screenshots (3–5 crisp captures):**
   - Inline Reddit Feed Preview Splash card
   - Mid-solve board with amber primary + cyan split laser beams
   - Unlocked emerald laser web + celebration particles
   - Victory Sheet with percentile + spoiler-free comment grid
   - Daily Top-10 Leaderboard modal

### Devpost Story Outline (Ready to Paste & Adapt)
- **Inspiration:** Daily ritual puzzles thrive on Reddit because every player gets the exact same board and immediately heads to the comments to compare efficiency. We wanted a tactile, visual optical puzzle that feels like cracking a precision laser vault in under 90 seconds.
- **What it does:** PrismVault delivers a deterministically seeded 6x6 daily laser puzzle (`YYYY-MM-DD`) where Redditors rotate mirrors and dichroic beam splitters to energize every crystal receptor simultaneously. Every puzzle is solver-verified for an exact optimal Par move count (4–7 moves), paired with an Endless Practice mode, daily Top-10 Redis leaderboards, streak tracking, community percentiles, and 1-click spoiler-free comment sharing.
- **How we built it:** Built on Reddit's Devvit Web React template (React 19, TypeScript, Tailwind CSS v4, Vite, Hono, and Devvit Redis). A shared zero-dependency optical engine (`src/shared/puzzle/`) runs on both client and server: client-side for instant 60fps SVG laser rendering, and server-side (`POST /api/solve`) to cryptographically verify submitted mirror configurations before recording scores to Redis sorted sets (`leaderboard:YYYY-MM-DD`). Audio is 100% procedural Web Audio API synthesis (zero external assets, instant CSP-safe load).
- **Challenges we ran into:** Guaranteeing every daily seed produces an engaging multi-branch split-beam puzzle with a verified shortest move count (solved with an exhaustive `2^K` Hamming-distance solver running in ~3ms), plus handling cycle-safe ray tracing for closed mirror loops and ensuring smooth game feel inside Reddit's WebView without external font/media dependencies.
