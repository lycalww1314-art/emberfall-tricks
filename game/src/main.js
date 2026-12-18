// Emberfall Tricks — table flow: title, three rounds of bid-and-trick duel
// against the Keeper, round reckonings, and a final win / loss screen.
// Round 1 the Keeper plays simply, round 2 it counts cards, round 3 it
// reads your contract and tries to break it. First to the higher total wins.

import { SUITS, buildDeck, shuffle, makeRng, sortHand, suitOf, cardName, gemsOf } from './cards.js';
import { HAND_SIZE, ROUNDS, legalCards, trickWinner, scoreRound, scoreLine } from './rules.js';
import { KeeperBrain, keeperBid, suggestedBid, readKeeperIntent } from './ai.js';
import { pickOmenSuit, potGems, powerOf, previewPlay, resolveTrickPayout } from './powers.js';
import { cardElement, cardBackElement, lanternRow, burst, pipSvg } from './render.js';
import { sfx, setMuted, isMuted } from './audio.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') || 7);
const rng = makeRng(shot ? seed * 7919 + 13 : (Date.now() % 2147483647));
const wait = (ms) => new Promise((r) => setTimeout(r, shot ? 0 : ms));

const G = {
  phase: 'title', round: 1, trump: 'ember', omenSuit: 'tide',
  you: [], keeper: [], deckLeft: 0,
  bidYou: null, bidKeeper: null,
  tricksYou: 0, tricksKeeper: 0, gemsYou: 0, gemsKeeper: 0,
  streakYou: 0, streakKeeper: 0, bestStreak: 0, revealedId: null,
  totalGemsYou: 0, exactYou: 0,
  scoreYou: 0, scoreKeeper: 0, roundsWonYou: 0, roundsWonKeeper: 0,
  leader: 'you', ledCard: null, busy: false, selected: 0, brain: null,
  history: [],
};

function setMessage(html) { $('message').innerHTML = html; }
function trumpSuit() { return suitOf(G.trump); }

function renderHud() {
  $('hudRound').textContent = `Round ${G.round} / ${ROUNDS}`;
  const t = trumpSuit();
  $('hudTrump').innerHTML = `Trump <span style="color:${t.color}">${t.glyph} ${t.name.toUpperCase()}</span>`;
  const omen = suitOf(G.omenSuit);
  $('hudOmen').innerHTML = `Omen <span style="color:${omen.color}">${omen.glyph} ${omen.name.toUpperCase()} +1◆</span>`;
  $('scoreYou').textContent = G.scoreYou;
  $('scoreKeeper').textContent = G.scoreKeeper;
  $('hudContract').textContent = G.bidYou === null
    ? 'Contract —'
    : `Contract: you ${G.tricksYou}/${G.bidYou} · Keeper ${G.tricksKeeper}/${G.bidKeeper}`;
  $('youMeta').textContent = `bid ${G.bidYou ?? '—'} · tricks ${G.tricksYou} · ◆ ${G.gemsYou}${G.streakYou >= 2 ? ` · ▲ streak ×${G.streakYou}` : ''}`;
  $('keeperMeta').textContent = `bid ${G.bidKeeper ?? '—'} · tricks ${G.tricksKeeper} · ◆ ${G.gemsKeeper}${G.streakKeeper >= 2 ? ` · ▲ streak ×${G.streakKeeper}` : ''}`;
  if (G.bidKeeper !== null) {
    const intent = readKeeperIntent({ ...keeperState(), round: G.round });
    $('intentLabel').textContent = `${intent.icon} ${intent.label}`;
    $('intentDetail').textContent = intent.detail;
  }
  $('youLanterns').innerHTML = lanternRow(G.roundsWonYou, ROUNDS);
  $('keeperLanterns').innerHTML = lanternRow(G.roundsWonKeeper, ROUNDS);
}

function fanTilt(i, n) {
  const mid = (n - 1) / 2;
  return { tilt: (i - mid) * 2.1, dip: Math.abs(i - mid) * 2.1 };
}

function renderHands({ dealt = false } = {}) {
  const legal = G.phase === 'play' && !G.busy && G.leaderTurn === 'you'
    ? legalCards(G.you, G.ledCard).map((c) => c.id) : [];
  const your = $('yourHand');
  your.innerHTML = '';
  G.you.forEach((card, i) => {
    const el = cardElement(card, {
      trump: G.trump,
      omenSuit: G.omenSuit,
      playable: legal.includes(card.id),
      selected: legal.length > 0 && legal[G.selected % legal.length] === card.id,
    });
    const { tilt, dip } = fanTilt(i, G.you.length);
    el.style.setProperty('--tilt', `${tilt}deg`);
    el.style.setProperty('--dip', `${dip}px`);
    if (legal.length && !legal.includes(card.id)) el.classList.add('dim');
    if (dealt) { el.classList.add('dealt'); el.style.animationDelay = `${i * 70}ms`; }
    el.title = cardName(card) + (card.suit === G.trump ? ' (trump)' : '') + (gemsOf(card) ? ` — ${gemsOf(card)} gems` : '');
    el.addEventListener('mouseenter', () => {
      if (!legal.includes(card.id)) return;
      const preview = previewPlay(card, G.ledCard, G.trump, G.omenSuit);
      if (preview) setMessage(`<b>${cardName(card)}</b> — ${preview}`);
    });
    el.addEventListener('click', () => playYourCard(card, el));
    your.appendChild(el);
  });
  const keeper = $('keeperHand');
  keeper.innerHTML = '';
  G.keeper.forEach((card, i) => {
    const el = card.id === G.revealedId
      ? cardElement(card, { trump: G.trump, omenSuit: G.omenSuit, small: true, revealed: true })
      : cardBackElement({ small: true });
    const { tilt, dip } = fanTilt(i, G.keeper.length);
    el.style.setProperty('--tilt', `${-tilt}deg`);
    el.style.setProperty('--dip', `${dip}px`);
    if (dealt) { el.classList.add('dealt'); el.style.animationDelay = `${i * 70 + 35}ms`; }
    keeper.appendChild(el);
  });
  const deck = $('deckPile');
  deck.innerHTML = '';
  const omen = suitOf(G.omenSuit);
  const omenCard = cardElement(
    { suit: G.omenSuit, rank: 13, id: `omen-${G.omenSuit}` },
    { trump: G.trump, omenSuit: G.omenSuit, small: true },
  );
  omenCard.classList.add('omen-showcase');
  deck.appendChild(omenCard);
  const label = document.createElement('div');
  label.className = 'deck-count';
  label.innerHTML = `OMEN ${omen.glyph} ${omen.name.toUpperCase()}<br>face cards +1◆`;
  deck.appendChild(label);
  renderHud();
}

function showTrick(youCard, keeperCard, winner = null) {
  const sy = $('slotYou'); const sk = $('slotKeeper');
  sy.innerHTML = ''; sk.innerHTML = '';
  if (keeperCard) {
    const el = cardElement(keeperCard, { trump: G.trump, omenSuit: G.omenSuit });
    el.classList.add('played-anim');
    el.style.setProperty('--from-y', '-130px');
    if (winner === 'keeper') el.classList.add('won-trick');
    sk.appendChild(el);
  }
  if (youCard) {
    const el = cardElement(youCard, { trump: G.trump, omenSuit: G.omenSuit });
    el.classList.add('played-anim');
    el.style.setProperty('--from-y', '130px');
    if (winner === 'you') el.classList.add('won-trick');
    sy.appendChild(el);
  }
  const gems = potGems([youCard, keeperCard].filter(Boolean), G.omenSuit);
  $('gemPot').innerHTML = gems
    ? `<div class="pot-gems">${'◆'.repeat(gems)}</div>${gems} gem${gems > 1 ? 's' : ''} in this trick`
    : '<div class="pot-gems" style="opacity:.35">◆</div>no gems at stake';
}

function banner(html) { $('trickBanner').innerHTML = html; }

/* ---------------- round flow ---------------- */

async function startRound() {
  if (G.startingRound) return;
  G.startingRound = true;
  G.phase = 'deal'; G.busy = true;
  G.resolvedTrickKey = null; G.nextTrickRunning = false;
  G.bidYou = null; G.bidKeeper = null;
  G.tricksYou = 0; G.tricksKeeper = 0; G.gemsYou = 0; G.gemsKeeper = 0;
  G.streakYou = 0; G.streakKeeper = 0; G.revealedId = null;
  G.ledCard = null; G.leader = G.round % 2 === 1 ? 'you' : 'keeper';
  G.brain = new KeeperBrain(G.round);
  const deck = shuffle(buildDeck(), rng);
  G.trump = deck[deck.length - 1].suit;
  G.omenSuit = pickOmenSuit(SUITS, G.trump, rng);
  G.you = sortHand(deck.slice(0, HAND_SIZE), G.trump);
  G.keeper = sortHand(deck.slice(HAND_SIZE, HAND_SIZE * 2), G.trump);
  G.deckLeft = deck.length - HAND_SIZE * 2;
  showTrick(null, null);
  banner(`<span class="big">ROUND ${G.round}</span>${trumpSuit().glyph} ${trumpSuit().name} trump · ${suitOf(G.omenSuit).glyph} ${suitOf(G.omenSuit).name} omen`);
  renderHands({ dealt: true });
  sfx.deal();
  setMessage(G.round === 1
    ? 'Nine cards each. Study your hand, then call your contract.'
    : G.round === 2 ? 'The Keeper is counting cards now. Call carefully.'
      : 'Final round — the Keeper will hunt your contract. Call true.');
  await wait(950);
  G.startingRound = false;
  askBid();
}

function askBid() {
  G.phase = 'bid'; G.busy = false;
  const hint = suggestedBid(G.you, G.trump);
  const box = $('bidButtons');
  box.innerHTML = '';
  for (let n = 0; n <= HAND_SIZE; n++) {
    const b = document.createElement('button');
    b.className = 'bid-btn' + (n === hint ? ' suggested' : '');
    b.textContent = n;
    b.title = n === hint ? 'Your hand looks worth about this' : `Bid ${n} tricks`;
    b.addEventListener('click', () => placeBid(n));
    box.appendChild(b);
  }
  $('bidHint').textContent = `Your hand reads like ${hint} trick${hint === 1 ? '' : 's'} (lit). Bid bold for gems, bid exact for +15.`;
  $('bidPanel').classList.remove('hidden');
  renderHands();
}

async function placeBid(n) {
  if (G.phase !== 'bid') return;
  $('bidPanel').classList.add('hidden');
  G.bidYou = n;
  G.bidKeeper = keeperBid(G.keeper, G.trump, G.round);
  sfx.bid();
  G.phase = 'play';
  G.busy = true; G.leaderTurn = null; // locked until nextTrick opens the lead
  banner(`<span class="big">${G.bidYou} — ${G.bidKeeper}</span>contracts called`);
  setMessage(`You bid <b>${G.bidYou}</b>, the Keeper bids <b>${G.bidKeeper}</b>. ${G.leader === 'you' ? 'You lead the first trick.' : 'The Keeper leads.'}`);
  renderHands();
  await wait(850);
  nextTrick();
}

function keeperState() {
  return {
    hand: G.keeper, trump: G.trump, omenSuit: G.omenSuit,
    tricks: G.tricksKeeper, bid: G.bidKeeper,
    tricksLeft: G.keeper.length, playerBid: G.bidYou, playerTricks: G.tricksYou,
    gemsYou: G.gemsYou, gemsKeeper: G.gemsKeeper,
    streakYou: G.streakYou, streakKeeper: G.streakKeeper,
    playerCards: G.you.length,
  };
}

// Lantern Jack: peek at the opponent's strongest remaining card. Yours
// turns face-up in the Keeper's hand; his lets him read your top suit.
function lanternPeek(owner) {
  if (owner === 'you' && G.keeper.length) {
    const strongest = [...G.keeper].sort((a, b) =>
      (b.suit === G.trump) - (a.suit === G.trump) || b.rank - a.rank)[0];
    G.revealedId = strongest.id;
    sfx.peek();
    return `✦ Lantern peeks: the Keeper holds <b>${cardName(strongest)}</b>.`;
  }
  if (owner === 'keeper' && G.you.length) {
    const strongest = [...G.you].sort((a, b) => b.rank - a.rank)[0];
    G.brain.observe(strongest);
    sfx.peek();
    return `✦ The Keeper's Lantern reads your <b>${suitOf(strongest.suit).name}</b> strength.`;
  }
  return '';
}

async function nextTrick() {
  if (G.you.length === 0 || G.keeper.length === 0) return endRound();
  if (G.nextTrickRunning) return; // a duplicate call must not lead twice
  G.nextTrickRunning = true;
  G.ledCard = null;
  showTrick(null, null);
  banner('');
  if (G.leader === 'keeper') {
    G.busy = true; G.leaderTurn = 'keeper';
    renderHands();
    setMessage('The Keeper leads…');
    await wait(720);
    const card = G.brain.choose(keeperState(), null);
    G.keeper = G.keeper.filter((c) => c.id !== card.id);
    G.brain.observe(card);
    G.ledCard = card; G.ledBy = 'keeper';
    sfx.play();
    showTrick(null, card);
    renderHands();
    G.busy = false; G.leaderTurn = 'you';
    const peek = card.rank === 11 ? lanternPeek('keeper') : '';
    setMessage(`Keeper leads <b>${cardName(card)}</b>${card.suit === G.trump ? ' — trump!' : ''}. ${legalCards(G.you, card).length < G.you.length ? `Follow ${suitOf(card.suit).name} if you can.` : 'You are void — trump it or duck.'} ${peek}`);
    renderHands();
  } else {
    G.busy = false; G.leaderTurn = 'you';
    setMessage(`Your lead. You need <b>${Math.max(0, G.bidYou - G.tricksYou)}</b> more trick${G.bidYou - G.tricksYou === 1 ? '' : 's'} for your contract.`);
    renderHands();
  }
  G.nextTrickRunning = false;
}

async function playYourCard(card, el) {
  if (G.phase !== 'play' || G.busy || G.leaderTurn !== 'you') return;
  if (!G.you.some((c) => c.id === card.id)) return; // stale click on a re-rendered hand
  const legal = legalCards(G.you, G.ledCard);
  if (!legal.some((c) => c.id === card.id)) {
    sfx.denied();
    el.classList.add('shake');
    setMessage(`You must follow <b>${suitOf(G.ledCard.suit).name}</b> — you still hold one.`);
    setTimeout(() => el.classList.remove('shake'), 360);
    return;
  }
  G.busy = true;
  G.you = G.you.filter((c) => c.id !== card.id);
  G.brain.notePlayerPlayed(card, G.ledCard);
  sfx.play();
  if (card.rank === 11) setMessage(lanternPeek('you'));
  if (G.ledBy === 'keeper' && G.ledCard) {
    const ledCard = G.ledCard; // capture: G.ledCard is cleared for the next trick
    showTrick(card, ledCard);
    renderHands();
    await wait(650);
    return resolveTrick(card, ledCard, 'keeper');
  }
  // You led: the Keeper answers.
  G.ledCard = card; G.ledBy = 'you';
  showTrick(card, null);
  renderHands();
  setMessage(`You lead <b>${cardName(card)}</b>. The Keeper considers…`);
  await wait(780);
  const answer = G.brain.choose(keeperState(), card);
  G.keeper = G.keeper.filter((c) => c.id !== answer.id);
  G.brain.observe(answer);
  sfx.play();
  if (answer.rank === 11) setMessage(lanternPeek('keeper'));
  showTrick(card, answer);
  renderHands();
  await wait(650);
  return resolveTrick(card, answer, 'you');
}

async function resolveTrick(youCard, keeperCard, ledBy) {
  if (!youCard || !keeperCard) return;
  const trickKey = `${youCard.id}|${keeperCard.id}|${G.tricksYou + G.tricksKeeper}`;
  if (G.resolvedTrickKey === trickKey) return; // never settle one trick twice
  G.resolvedTrickKey = trickKey;
  const leadCard = ledBy === 'you' ? youCard : keeperCard;
  const followCard = ledBy === 'you' ? keeperCard : youCard;
  const result = trickWinner(leadCard, followCard, G.trump);
  const winner = result === 'leader' ? ledBy : (ledBy === 'you' ? 'keeper' : 'you');
  const pay = resolveTrickPayout({
    youCard, keeperCard, winner, omenSuit: G.omenSuit,
    streakYou: G.streakYou, streakKeeper: G.streakKeeper,
  });
  G.gemsYou += pay.youGems; G.gemsKeeper += pay.keeperGems;
  if (winner === 'you') {
    G.tricksYou++; G.streakYou++; G.streakKeeper = 0;
    G.bestStreak = Math.max(G.bestStreak, G.streakYou);
  } else { G.tricksKeeper++; G.streakKeeper++; G.streakYou = 0; }
  if (G.revealedId === keeperCard.id) G.revealedId = null;
  showTrick(youCard, keeperCard, winner);
  const winnerGems = winner === 'you' ? pay.youGems : pay.keeperGems;
  banner(winner === 'you'
    ? `<span class="big">YOUR TRICK</span>${winnerGems ? `+${winnerGems} ◆ captured` : 'well played'}${pay.notes.length ? `<span class="power-notes">${pay.notes.join(' · ')}</span>` : ''}`
    : `<span class="big">KEEPER'S</span>${winnerGems ? `+${winnerGems} ◆ to the Keeper` : 'the Keeper takes it'}${pay.notes.length ? `<span class="power-notes">${pay.notes.join(' · ')}</span>` : ''}`);
  if (winner === 'you') {
    sfx.winTrick();
    if (pay.youGems) sfx.gem(pay.youGems);
    if (pay.notes.length) sfx.power();
    if (G.streakYou >= 2) sfx.streak(G.streakYou);
  } else sfx.loseTrick();
  G.leader = winner;
  renderHands();
  await wait(1050);
  G.busy = false;
  nextTrick();
}

async function endRound() {
  G.phase = 'reckoning'; G.busy = true;
  const you = scoreRound({ bid: G.bidYou, tricks: G.tricksYou, gems: G.gemsYou });
  const keeper = scoreRound({ bid: G.bidKeeper, tricks: G.tricksKeeper, gems: G.gemsKeeper });
  G.scoreYou += you.total; G.scoreKeeper += keeper.total;
  G.totalGemsYou += G.gemsYou;
  if (you.exact) G.exactYou++;
  if (you.total > keeper.total) G.roundsWonYou++; else if (keeper.total > you.total) G.roundsWonKeeper++;
  G.history.push({ round: G.round, you, keeper, bidYou: G.bidYou, bidKeeper: G.bidKeeper, tricksYou: G.tricksYou, tricksKeeper: G.tricksKeeper });
  renderHands();
  if (you.exact) { sfx.exact(); burst($('table')); } else if (you.diff < 0) sfx.broken();
  const last = G.round >= ROUNDS;
  showOverlay(`
    <div class="title-kicker">ROUND ${G.round} RECKONING</div>
    <div class="end-title ${you.total >= keeper.total ? 'win' : 'lose'}" style="font-size:52px">${you.exact ? 'CONTRACT KEPT' : you.diff < 0 ? 'CONTRACT BROKEN' : 'ROUND DONE'}</div>
    <div class="round-lines">
      ${scoreLine(`You (${G.tricksYou}/${G.bidYou} tricks)`, you)}<br>
      ${scoreLine(`Keeper (${G.tricksKeeper}/${G.bidKeeper} tricks)`, keeper)}<br>
      <b>Match: You ${G.scoreYou} — ${G.scoreKeeper} Keeper</b>
    </div>
    <button class="big-btn" id="btnNext">${last ? 'SEE THE VERDICT' : `ROUND ${G.round + 1} — DEAL`}</button>`);
  $('btnNext').addEventListener('click', () => {
    hideOverlay();
    if (last) endMatch(); else { G.round++; startRound(); }
  });
}

function endMatch() {
  G.phase = 'end';
  const won = G.scoreYou > G.scoreKeeper;
  const tied = G.scoreYou === G.scoreKeeper;
  if (won) { sfx.victory(); burst($('table'), 46); } else sfx.defeat();
  const lines = G.history.map((h) =>
    `Round ${h.round}: you ${h.tricksYou}/${h.bidYou} tricks (${h.you.total >= 0 ? '+' : ''}${h.you.total}) · Keeper ${h.tricksKeeper}/${h.bidKeeper} (${h.keeper.total >= 0 ? '+' : ''}${h.keeper.total})`).join('<br>');
  showOverlay(`
    <div class="title-kicker">${tied ? 'THE LANTERNS BURN EVEN' : won ? 'THE KEEPER BOWS' : 'THE KEEPER KEEPS THE GATE'}</div>
    <div class="end-title ${won ? 'win' : 'lose'}">${tied ? 'A DRAW' : won ? 'VICTORY' : 'DEFEAT'}</div>
    <div class="end-score">You <b>${G.scoreYou}</b> — <b>${G.scoreKeeper}</b> Keeper</div>
    <div class="end-lines">${lines}<br><b>${G.exactYou} exact contract${G.exactYou === 1 ? '' : 's'} · ◆ ${G.totalGemsYou} gems captured · ▲ best streak ×${Math.max(1, G.bestStreak)}</b><br>${won ? 'Exact contracts, captured gems, a Keeper outread. The gate is yours.' : 'The Keeper read your contract like an open book. Bid truer, duck smarter.'}</div>
    <button class="big-btn" id="btnAgain">PLAY AGAIN</button>`);
  $('btnAgain').addEventListener('click', resetMatch);
}

function resetMatch() {
  Object.assign(G, {
    round: 1, scoreYou: 0, scoreKeeper: 0, roundsWonYou: 0, roundsWonKeeper: 0, history: [],
    bestStreak: 0, totalGemsYou: 0, exactYou: 0,
  });
  hideOverlay();
  startRound();
}

function showOverlay(html) { const o = $('overlay'); o.innerHTML = html; o.classList.remove('hidden'); }
function hideOverlay() { $('overlay').classList.add('hidden'); }

function showTitle() {
  G.phase = 'title';
  const showcase = [
    { suit: 'ember', rank: 14, id: 'ember-14' }, { suit: 'tide', rank: 13, id: 'tide-13' },
    { suit: 'star', rank: 12, id: 'star-12' }, { suit: 'thorn', rank: 11, id: 'thorn-11' },
    { suit: 'ember', rank: 10, id: 'ember-10' },
  ];
  showOverlay(`
    <div class="title-kicker">A DUEL OF CONTRACTS IN THREE ROUNDS</div>
    <div class="title-main">EMBER<span class="fall">FALL</span> TRICKS</div>
    <div class="title-sub">Bid exact. Trump or duck. Outwit the Keeper.</div>
    <div class="title-cards" id="titleCards"></div>
    <div class="how-grid">
      <div class="how-card"><b>1 · CALL IT</b>Nine cards each, a trump suit and an Omen suit. Bid exactly how many tricks you will take — exact pays <b style="display:inline">+15</b>, short costs −4 a trick.</div>
      <div class="how-card"><b>2 · POWERS &amp; STREAKS</b>♛ Crown +2◆ · ♜ Command +1◆ · ⛨ Ward steals 1◆ in defeat · ✦ Lantern peeks. Win back to back and the ▲ streak grows every pot.</div>
      <div class="how-card"><b>3 · OUTREAD HIM</b>His intent is shown at the table — ducking safe, hunting gems, breaking your contract. He counts, samples your hand, and sharpens each round.</div>
    </div>
    <button class="big-btn" id="btnStart">DEAL THE FIRST ROUND</button>`);
  const holder = $('titleCards');
  showcase.forEach((card, i) => {
    const el = cardElement(card, { trump: 'ember', omenSuit: 'tide' });
    const { tilt, dip } = fanTilt(i, showcase.length);
    el.style.setProperty('--tilt', `${tilt * 2.2}deg`);
    el.style.setProperty('--dip', `${dip * 2}px`);
    holder.appendChild(el);
  });
  $('btnStart').addEventListener('click', () => { hideOverlay(); sfx.flip(); startRound(); });
  renderHands();
}

function showHelp() {
  showOverlay(`
    <div class="title-kicker">HOW TO PLAY</div>
    <div class="end-title win" style="font-size:46px">THE CONTRACT</div>
    <div class="end-lines" style="max-width:640px;text-align:left">
      Each round: 9 cards each, a trump suit and an Omen suit are named, both sides bid.<br>
      Leader plays a card; the other must follow suit if able. Highest trump wins,
      else highest of the led suit. Winner leads next.<br><br>
      Scoring: each trick <b>+2</b> · each captured gem <b>+1</b> (A ◆◆◆ K ◆◆ Q ◆,
      Omen face cards +1◆ more) · exact bid <b>+15</b> · overtricks −3 each ·
      short of your bid <b>−4</b> per trick.<br>
      Powers: ♛ Ace Crown wins +2◆ · ♜ King Command wins +1◆ · ⛨ Queen Ward
      loses but steals 1◆ · ✦ Jack Lantern peeks at their strongest card.
      Consecutive wins build a ▲ streak that grows gem pots. The Keeper's
      intent is always shown — read it and counter it.<br><br>
      Keys: 1–9 play a card · ←/→ choose · Enter play · M mute · H help.
    </div>
    <button class="big-btn" id="btnCloseHelp">BACK TO THE TABLE</button>`);
  $('btnCloseHelp').addEventListener('click', () => {
    hideOverlay();
    if (G.phase === 'title') showTitle();
  });
}

/* ---------------- screenshot poses (real states, seeded) ---------------- */

function poseTable() {
  // A live mid-round decision: round 2, trump Ember, Omen Tide, contracts
  // called, a streak running, and the player void in the led suit — so
  // trumping with the Crown Ace, ducking with the Ward Queen, and peeking
  // with the Lantern Jack are all real, legal choices on the felt.
  Object.assign(G, {
    phase: 'play', round: 2, trump: 'ember', omenSuit: 'tide',
    scoreYou: 34, scoreKeeper: 29,
    roundsWonYou: 1, roundsWonKeeper: 0, bidYou: 5, bidKeeper: 5,
    tricksYou: 3, tricksKeeper: 2, gemsYou: 6, gemsKeeper: 2, deckLeft: 34,
    streakYou: 2, streakKeeper: 0, bestStreak: 2, revealedId: null,
    leader: 'keeper', leaderTurn: 'you', busy: false,
    you: sortHand([
      { suit: 'ember', rank: 14, id: 'ember-14' }, { suit: 'ember', rank: 9, id: 'ember-9' },
      { suit: 'tide', rank: 13, id: 'tide-13' }, { suit: 'tide', rank: 12, id: 'tide-12' },
      { suit: 'thorn', rank: 11, id: 'thorn-11' }, { suit: 'thorn', rank: 10, id: 'thorn-10' },
      { suit: 'tide', rank: 7, id: 'tide-7' },
    ], 'ember'),
    keeper: [
      { suit: 'star', rank: 14, id: 'star-14' },
      ...Array.from({ length: 6 }, (_, i) => ({ suit: 'tide', rank: 2 + i, id: `back-${i}` })),
    ],
  });
  G.brain = new KeeperBrain(2);
  G.ledCard = { suit: 'star', rank: 13, id: 'star-13' };
  G.ledBy = 'keeper';
  showTrick(null, G.ledCard);
  banner('<span class="big">TRUMP OR DUCK?</span>▲ streak ×2 · ◆◆ in the pot');
  setMessage('Void in Star: Crown Ace trumps ◆◆+2 · Ward Queen ducks, steals 1◆ · Lantern Jack peeks.');
  renderHands();
}

function poseEnd(won) {
  Object.assign(G, {
    phase: 'end', round: 3, trump: 'star',
    scoreYou: won ? 58 : 39, scoreKeeper: won ? 41 : 57,
    roundsWonYou: won ? 2 : 1, roundsWonKeeper: won ? 1 : 2,
    bidYou: 5, bidKeeper: 4, tricksYou: won ? 5 : 3, tricksKeeper: won ? 4 : 6,
    gemsYou: won ? 6 : 2, gemsKeeper: won ? 3 : 8, deckLeft: 34,
    omenSuit: 'tide', streakYou: 0, streakKeeper: 0,
    exactYou: won ? 3 : 1, totalGemsYou: won ? 17 : 8, bestStreak: won ? 4 : 2,
    you: [], keeper: [],
    history: [
      { round: 1, tricksYou: 4, bidYou: 4, tricksKeeper: 5, bidKeeper: 4, you: { total: 18 }, keeper: { total: 12 } },
      { round: 2, tricksYou: 5, bidYou: 5, tricksKeeper: 4, bidKeeper: 5, you: { total: 21 }, keeper: { total: 14 } },
      { round: 3, tricksYou: won ? 5 : 3, bidYou: 5, tricksKeeper: won ? 4 : 6, bidKeeper: 4, you: { total: won ? 19 : 0 }, keeper: { total: won ? 15 : 31 } },
    ],
  });
  showTrick({ suit: 'star', rank: 14, id: 'star-14' }, { suit: 'ember', rank: 13, id: 'ember-13' }, won ? 'you' : 'keeper');
  banner('');
  renderHands();
  endMatch();
}

/* ---------------- input ---------------- */

document.addEventListener('keydown', (e) => {
  if (e.key === 'm' || e.key === 'M') return toggleSound();
  if (e.key === 'h' || e.key === 'H') return showHelp();
  if (G.phase === 'title' && (e.key === 'Enter' || e.key === ' ')) { hideOverlay(); return startRound(); }
  if (G.phase !== 'play' || G.busy || G.leaderTurn !== 'you') return;
  const legal = legalCards(G.you, G.ledCard);
  if (/^[1-9]$/.test(e.key)) {
    const card = G.you[Number(e.key) - 1];
    if (card) playYourCard(card, $('yourHand').children[Number(e.key) - 1]);
  } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    G.selected = (G.selected + (e.key === 'ArrowRight' ? 1 : legal.length - 1)) % legal.length;
    renderHands();
  } else if (e.key === 'Enter') {
    const card = legal[G.selected % legal.length];
    if (card) playYourCard(card, [...$('yourHand').children].find((el) => el.dataset.cardId === card.id));
  }
});

function toggleSound() {
  setMuted(!isMuted());
  $('btnSound').textContent = isMuted() ? '✕' : '♪';
}
$('btnSound').addEventListener('click', toggleSound);
$('btnHelp').addEventListener('click', showHelp);

// Exposed for automated play-testing (same state the table shows).
window.__emberfall = G;

if (shot === 'title') showTitle();
else if (shot === 'table') poseTable();
else if (shot === 'win') poseEnd(true);
else if (shot === 'loss') poseEnd(false);
else showTitle();
