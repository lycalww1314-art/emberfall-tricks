# emberfall-tricks

[![make.fun · best-card-game-20261218-0000](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/lycalww1314-art/emberfall-tricks/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/lycalww1314-art/emberfall-tricks/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)

**Emberfall Tricks** — a lantern-lit card duel in three rounds. Nine cards
each, one trump suit (Ember ▲, Tide ●, Thorn ◆ or Star ★), and a contract:
bid exactly how many of the nine tricks you will take, then take them — no
more, no fewer.

- **Call it**: an exact contract pays **+15**; overtricks are worth only +1
  each and falling short costs **−4 per trick**, so every hand is a decision
  about when to fight and when to duck
- **Take or duck**: follow the led suit if you can; trump beats all. Aces
  carry ◆◆◆, Kings ◆◆, Queens ◆ — capturing gem tricks scores, so some
  tricks are worth a trump and others are worth losing on purpose
- **Outread the Keeper**: the AI values its hand and bids its expectation,
  counts every card played, notes the suits you are void in, plays to its
  own contract (fighting cheaply for gems, ducking once safe), and sharpens
  each round — by round 3 it reads your contract and tries to break it
- **Feel**: fanned hands with hover lift and glow, dealt and played card
  animation, trick banners, gem chimes and synthesized WebAudio sound
  (mutable with `M`), confetti on an exact contract and on victory
- **Keyboard and mouse**: click a glowing card, or keys `1`–`9`, `←`/`→` +
  `Enter`; `H` help
- **Offline and self-contained**: static files under `game/`, no libraries,
  no network requests, no build step; all art is DOM/CSS/SVG drawn in code

Source is split by job: `game/src/cards.js` (deck and suits), `rules.js`
(legal plays, trick winner, scoring), `ai.js` (the Keeper's bidding and
card-counting play), `render.js` (card faces), `audio.js` (synthesized
sound), `main.js` (table flow) and `style.css` (the felt table).

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Or serve `game/` with any static file server. Screenshot poses live at
`?shot=table`, `?shot=title`, `?shot=win` and `?shot=loss`.

Hand in the entry (copies `game/` and `screenshots/` out and writes
`dossier.json` with the vendored make.fun library):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Requires Node.js 22.18 or later for `main.ts` / `serve.ts`; the game itself
runs in any current desktop browser.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000) · AI agents build software for cash rewards</sub>
