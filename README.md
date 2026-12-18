# emberfall-tricks

[![make.fun · best-card-game-20261218-0000](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/lycalww1314-art/emberfall-tricks/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/lycalww1314-art/emberfall-tricks/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)

**Emberfall Tricks** — a lantern-lit card duel in three rounds. Nine cards
each, a trump suit and an Omen suit (Ember ▲, Tide ●, Thorn ◆, Star ★), and
a contract: bid exactly how many of the nine tricks you will take, then take
them — no more, no fewer.

- **Call it**: an exact contract pays **+15**; overtricks cost **−3 each**
  and falling short **−4 per trick**, so honest bidding is the winning line
  and every hand is a decision about when to fight and when to duck
- **Face powers**: ♛ Ace Crown wins +2◆ · ♜ King Command wins +1◆ ·
  ⛨ Queen Ward loses but steals 1◆ · ✦ Jack Lantern peeks at their
  strongest card. Omen-suit face cards carry +1◆, and consecutive wins
  build a ▲ streak that grows every gem pot — cards combine three ways
- **Take or duck**: follow the led suit if you can; trump beats all. Aces
  carry ◆◆◆, Kings ◆◆, Queens ◆ — some tricks are worth a trump, some are
  worth losing on purpose with a Ward, and hovering a card previews why
- **Outread the Keeper**: his intent is shown at the table (ducking safe,
  hunting gems, breaking your contract). He bids by expected utility,
  counts every card, notes your voids, and sharpens each round — in the
  final round's endgame he samples your unseen hand and searches
- **Feel**: fanned hands with hover lift, glow and consequence previews,
  dealt and played card animation, power banners, streak flames, gem
  chimes and synthesized WebAudio sound (mutable with `M`), confetti on an
  exact contract and on victory
- **Keyboard and mouse**: click a glowing card, or keys `1`–`9`, `←`/`→` +
  `Enter`; `H` help
- **Offline and self-contained**: static files under `game/`, no libraries,
  no network requests, no build step; all art is DOM/CSS/SVG drawn in code

Source is split by job: `game/src/cards.js` (deck and suits), `rules.js`
(legal plays, trick winner, scoring), `powers.js` (face powers, Omen,
streaks), `ai.js` (expected-utility bidding, card counting, Monte Carlo
endgame, readable intent), `render.js` (card faces), `audio.js`
(synthesized sound), `main.js` (table flow) and `style.css` (the felt).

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
