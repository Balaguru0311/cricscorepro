# CricScore

Ball-by-ball cricket scoring for turf and ground matches.

## Run it

Needs Node.js 22.13 or later.

    npm install     # once
    npm run dev     # open the address it prints; you should see Match details
    npm run check   # lint, type check, tests and build

## Try offline on your computer

    npm run build
    npm run preview  # open the address it prints

Open it once, stop the preview, and reload the page: the app still opens. `npm run dev` does not work offline.

## Put it on your phone

The app must be served over https to install, so host it first (free Cloudflare account):

    npm run deploy   # builds, then asks you to sign in to Cloudflare the first time

Open the address it prints on your phone.
Android (Chrome): menu, then Install app or Add to Home screen. iPhone (Safari): Share, then Add to Home Screen.
Matches stay on the phone unless you sign in.

## Online saving (step 6)

Once, before the next deploy:

1. `npx wrangler@4 d1 create cricscore-db`, then paste the printed id into `wrangler.jsonc`.
2. In Google Cloud console create an OAuth client of type Web application, add your app's address as an
   Authorised JavaScript origin, and paste the client ID into `wrangler.jsonc`.
3. `npm run db:migrate`, then `npm run deploy`.

Sign in from the History screen. `npm run dev` has no server, so sign-in shows as unavailable there.

## Live, Results and handover (step 7)

`npm run deploy` updates the database first (`db:migrate`) and then publishes. Answer yes if it asks.

- **Live** tab: matches being played. **Results**: finished ones. No sign-in needed to watch.
- Only a signed-in scorer's matches appear. A match is public unless you make it private
  (tick box at setup, More while scoring, or History).
- A match with no new ball for 3 hours leaves the Live list.
- Handover: More, Hand over scoring. The new scorer signs in, opens Live and enters the code.
  Only one phone scores at a time; getting it back needs a code from the phone that is scoring.

## Players and statistics (step 8)

- **Players** tab: figures from finished matches you started, filtered by day, month or tournament.
- A typed name that is taken or looks alike asks whether it is the same person.
- A player's profile can be renamed, or merged with a second entry for the same person.

A finished match's scorecard has **Match awards**: player of the match, best batter and best bowler.

## Put it on GitHub

Run `npm install` first: it creates `package-lock.json`, which must be committed.

    git init
    git add .
    git commit -m "Project setup with scoring engine"
    git branch -M main
    git remote add origin <your repository address>
    git push -u origin main

The Actions tab on GitHub then runs `npm run check` on every push.

## What each file does

| File | Purpose |
| --- | --- |
| package.json | Lists the parts (workspaces) and the commands |
| eslint.config.js | Code quality rules |
| .github/workflows/ci.yml | Automatic checks on GitHub |
| packages/engine/src/types.ts | Shapes of rules, events and state |
| packages/engine/src/engine.ts | The cricket rules |
| packages/engine/src/index.ts | What the app may import from the engine |
| packages/engine/test | One test per rule |
| apps/web/index.html, src/main.tsx | Where the app starts |
| apps/web/src/App.tsx | Shows the screen for the current setup step |
| apps/web/src/features/setup/draft.ts | What setup collects, and the checks on it (no React) |
| apps/web/src/features/setup/storage.ts | Keeps the draft, squads and player names on this device |
| apps/web/src/features/setup/*Step.tsx | One screen each: details, squads, openers |
| apps/web/src/features/setup/RulesPanel.tsx | Match rules |
| apps/web/src/store/matchStore.ts | The balls of the live match (Zustand), kept on this device |
| apps/web/src/features/scoring/model.ts | What the screens ask about a match (no React) |
| apps/web/src/features/scoring/ScoreScreen.tsx | The live match: run buttons, undo, menu |
| apps/web/src/features/scoring/ScorePanel.tsx, Scorecard.tsx | Current score, full scorecard |
| apps/web/src/features/scoring/*Sheet*.tsx | Pop-ups for extras, wickets and players |
| apps/web/src/features/scoring/SecondInnings.tsx | Openers for the chase |
| apps/web/src/features/setup/ui.tsx, types.ts | Shared styles and small pieces |
| apps/web/src/db/matches.ts | Match history in IndexedDB |
| apps/web/src/features/matches | History list and saved scorecards |
| apps/web/pwa, public | Offline support, app name and icons |
| apps/api/src | Server: sign-in, saving matches, live rooms |
| apps/web/src/features/live | Live and Results lists, watching a match, taking over |
| apps/api/migrations | Database tables |
| apps/web/src/online | Sign-in button, syncing and handover |
| wrangler.jsonc | Hosting settings for Cloudflare |
| apps/web/test | Tests for the setup checks and a short full match |
| apps/web/vite.config.ts | Build tool with React and Tailwind |

## Try it

1. Score a few balls, refresh the page: nothing is lost. Only the events are saved.
2. Press Undo repeatedly. It drops one event at a time, back to the openers.
3. In ScoreScreen.tsx, follow `send`: every button ends there, and the engine accepts or refuses.

## How a tap becomes a score

A button builds an event, `send` asks the engine if it is allowed, the store appends it,
and the screen calls `replay` again. No total is stored anywhere.

## How a setup screen works

Each setup screen gets `draft` (the data) and `onChange` (how to replace it). Screens never change
the draft directly: they pass a new copy.

## Scoring rules to know

- Squads decide when a side is all out. The last batter cannot bat alone.
- A bowler cannot bowl two overs in a row.
- On a free hit only a run out counts, including on a wide.
- With the overthrow rule on, the OT button adds runs run plus overthrow runs. If the throw reaches the boundary,
  only the completed runs change the batters' ends, and it is not counted as a four or six.
- A no-ball counts as a ball faced by the batter but not as a ball in the over. A wide counts as neither.
