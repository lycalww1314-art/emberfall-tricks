// The Keeper — an opponent with a plan, not a random card picker.
//
// Bidding: it values its hand (sure winners, trump length, short-suit ruffing
// potential, gem cards it can protect) and bids the tricks it expects.
// Play: it counts cards. It remembers every card seen, infers which suits the
// player is void in, and plays to its contract — fighting cheaply for gem
// tricks, ducking once its bid is safe, and squeezing when it is behind.
// It sharpens each round: round 1 it plays honestly but simply, round 2 it
// samples the unseen cards and plays sampled deals out (determinized Monte
// Carlo), round 3 it samples deeper and hunts the player's contract. Its
// intent is shown at the table, so its plan can be read and countered.

import { SUITS, buildDeck, gemsOf, makeRng } from './cards.js';
import { legalCards, scoreRound, trickStrength, trickWinner } from './rules.js';
import { resolveTrickPayout } from './powers.js';

const bySuit = (hand) => {
  const m = new Map(SUITS.map((s) => [s.id, []]));
  for (const c of hand) m.get(c.suit).push(c);
  for (const list of m.values()) list.sort((a, b) => b.rank - a.rank);
  return m;
};

// Expected tricks in a hand, before a card is played. Only 18 of 52 cards are
// dealt, so mid cards are often masters: a card's base value is its rank
// percentile raised to 1.6 (calibrated over simulated deals so an average
// hand values at 4.5 tricks, half of the nine). Trump, length and voids add.
export function evaluateHand(hand, trump) {
  const suits = bySuit(hand);
  let expected = 0;
  for (const [suit, cards] of suits) {
    const isTrump = suit === trump;
    for (const c of cards) {
      let value = Math.pow((c.rank - 1) / 13, 1.6);
      if (isTrump) value = Math.min(0.97, value + 0.2);
      expected += value;
    }
    if (isTrump) expected += Math.max(0, cards.length - 2) * 0.25; // long trump grinds out tricks
    else if (cards.length === 0) expected += Math.min(0.75, suits.get(trump).length * 0.2); // a void is a ruff waiting
    else if (cards.length === 1 && suits.get(trump).length >= 2) expected += 0.15;
  }
  return expected;
}

// Bidding by expected utility, not by rounding: a bid is scored against
// the whole distribution of trick counts this hand might take (mean from
// evaluateHand, spread measured over simulated deals), so the +15 exact
// bonus and the -4-per-trick penalty shape the call the way they shape
// the round. The bid that pays most on average is the bid.
export function expectedBidUtility(hand, trump, bid, bias = 0) {
  const mean = evaluateHand(hand, trump) + bias;
  const spread = 1.35;
  let utility = 0;
  for (let tricks = 0; tricks <= 9; tricks++) {
    const z = (tricks - mean) / spread;
    const weight = Math.exp(-0.5 * z * z);
    utility += weight * scoreRound({ bid, tricks, gems: Math.round(tricks * 0.5) }).total;
  }
  return utility;
}

export function bestBidByUtility(hand, trump, bias = 0) {
  let best = 0;
  let bestUtility = -Infinity;
  for (let bid = 0; bid <= 9; bid++) {
    const utility = expectedBidUtility(hand, trump, bid, bias);
    if (utility > bestUtility) { bestUtility = utility; best = bid; }
  }
  return best;
}

export function keeperBid(hand, trump, round) {
  // Later rounds the Keeper bids tighter to its true expectation.
  const bias = round === 1 ? -0.4 : round === 2 ? -0.15 : 0;
  return bestBidByUtility(hand, trump, bias);
}

// A gentle hint for the player's own bid panel (same maths, shown honestly).
export function suggestedBid(hand, trump) {
  return bestBidByUtility(hand, trump, 0);
}

// The Keeper's plan, readable at the table: an opponent whose intent you
// can see is one you can counter, so the table shows this verbatim.
export function readKeeperIntent(state) {
  const { tricks, bid, tricksLeft, playerBid, playerTricks } = state;
  const need = bid - tricks;
  if (state.round >= 3 && playerBid - playerTricks === 1 && tricksLeft <= 4) {
    return { icon: '♜', label: 'BREAK YOUR CONTRACT', detail: 'one more trick ruins your exact bid — he will hunt it' };
  }
  if (need >= tricksLeft) {
    return { icon: '▲', label: 'DESPERATE', detail: 'he must take every trick left or his contract breaks' };
  }
  if (need <= 0) {
    return { icon: '⛨', label: 'DUCKING SAFE', detail: 'his bid is made — he sheds losers and only fights for gems' };
  }
  if (need >= 3 || need >= tricksLeft - 2) {
    return { icon: '◆', label: 'HUNTING GEMS', detail: 'behind schedule — cashing winners before they can be trumped' };
  }
  return { icon: '✦', label: 'COUNTING', detail: 'tracking every card and your voids, waiting for a gem trick' };
}

// One fast contract-aware policy, used to play out sampled deals inside
// the Monte Carlo search (and never shown to the player directly).
export function heuristicPick(hand, ledCard, trump, need, tricksLeft) {
  const legal = legalCards(hand, ledCard);
  if (!ledCard) {
    if (need <= 0) {
      const low = [...legal].filter((c) => gemsOf(c) === 0).sort((a, b) => a.rank - b.rank);
      if (low.length) return low[0];
    }
    if (need >= tricksLeft - 1) return [...legal].sort((a, b) => trickStrength(b, b.suit, trump) - trickStrength(a, a.suit, trump))[0];
    const nonTrump = legal.filter((c) => c.suit !== trump).sort((a, b) => a.rank - b.rank);
    return nonTrump.length ? nonTrump[0] : [...legal].sort((a, b) => a.rank - b.rank)[0];
  }
  const ledStrength = trickStrength(ledCard, ledCard.suit, trump);
  const winners = legal.filter((c) => trickStrength(c, ledCard.suit, trump) > ledStrength)
    .sort((a, b) => trickStrength(a, ledCard.suit, trump) - trickStrength(b, ledCard.suit, trump));
  const losers = legal.filter((c) => trickStrength(c, ledCard.suit, trump) <= ledStrength)
    .sort((a, b) => a.rank - b.rank);
  const cheapestLoss = losers.find((c) => gemsOf(c) === 0) || losers[0];
  if (!winners.length) return cheapestLoss;
  if (need >= tricksLeft) return winners[0];
  if (need <= 0) return gemsOf(ledCard) >= 2 && gemsOf(winners[0]) === 0 ? winners[0] : (cheapestLoss || winners[0]);
  if (gemsOf(ledCard) >= 1) return winners[0];
  const burnsTrump = winners[0].suit === trump && ledCard.suit !== trump;
  return burnsTrump && need < tricksLeft - 1 ? (cheapestLoss || winners[0]) : winners[0];
}

export class KeeperBrain {
  constructor(round) {
    this.round = round;
    this.seen = new Set(); // every card that has hit the table
    this.playerVoid = new Set(); // suits the player failed to follow
  }

  observe(card) { this.seen.add(card.id); }
  notePlayerPlayed(card, ledCard) {
    this.observe(card);
    if (ledCard && card.suit !== ledCard.suit) this.playerVoid.add(ledCard.suit);
  }

  // Highest unseen card of a suit — is my King actually a winner yet?
  isMaster(card, ownHand) {
    for (let r = 14; r > card.rank; r--) {
      const id = `${card.suit}-${r}`;
      if (!this.seen.has(id) && !ownHand.some((c) => c.id === id)) return false;
    }
    return true;
  }

  chooseLead(state) {
    const { hand, trump, tricks, bid, tricksLeft } = state;
    const suits = bySuit(hand);
    const need = bid - tricks; // tricks still required for the contract
    const safe = need <= 0;
    const masters = hand.filter((c) => this.isMaster(c, hand) && c.suit !== trump);
    const trumpCards = suits.get(trump);

    // Contract already safe: lead low, shed losers, protect gem cards.
    if (safe && this.round >= 2) {
      const low = [...hand].filter((c) => gemsOf(c) === 0).sort((a, b) => a.rank - b.rank);
      if (low.length) return low[0];
    }
    // Behind schedule: cash sure winners first, gems before they can be trumped.
    if (need >= tricksLeft - 1 || this.round === 3) {
      const gemMaster = masters.filter((c) => gemsOf(c) > 0).sort((a, b) => gemsOf(b) - gemsOf(a));
      if (gemMaster.length) return gemMaster[0];
      if (masters.length) return masters.sort((a, b) => b.rank - a.rank)[0];
    }
    // Lead a suit the player is void in only with a master — otherwise it
    // hands them a free ruff. Prefer long suits to establish winners.
    const candidates = hand.filter((c) => !(this.round >= 2 && this.playerVoid.has(c.suit) && !this.isMaster(c, hand)));
    const pool = candidates.length ? candidates : hand;
    const longest = [...pool].sort((a, b) =>
      (suits.get(b.suit).length - suits.get(a.suit).length) || (b.rank - a.rank));
    // From a long suit lead low to keep the honours working; keep trump in reserve.
    const nonTrump = longest.filter((c) => c.suit !== trump);
    if (nonTrump.length) {
      const suitCards = suits.get(nonTrump[0].suit);
      return suitCards[suitCards.length - 1].rank <= 9 ? suitCards[suitCards.length - 1] : nonTrump[0];
    }
    return trumpCards.length ? trumpCards[trumpCards.length - 1] : longest[0];
  }

  chooseFollow(state, ledCard) {
    const { hand, trump, tricks, bid, tricksLeft, playerBid, playerTricks } = state;
    const legal = legalCards(hand, ledCard);
    const ledStrength = trickStrength(ledCard, ledCard.suit, trump);
    const winners = legal.filter((c) => trickStrength(c, ledCard.suit, trump) > ledStrength)
      .sort((a, b) => trickStrength(a, ledCard.suit, trump) - trickStrength(b, ledCard.suit, trump));
    const losers = legal.filter((c) => trickStrength(c, ledCard.suit, trump) <= ledStrength)
      .sort((a, b) => a.rank - b.rank);
    const potGems = gemsOf(ledCard);
    const need = bid - tricks;
    const mustWin = need >= tricksLeft; // every remaining trick or the contract breaks
    const safe = need <= 0;
    // Round 3 spite: if the player is one trick from an exact contract and
    // few tricks remain, stealing this trick can break their +15.
    const spite = this.round >= 3 && playerBid - playerTricks === 1 && tricksLeft <= 3;

    const cheapestWin = winners[0];
    const cheapestLoss = losers.find((c) => gemsOf(c) === 0) || losers[0];

    if (!winners.length) return cheapestLoss; // cannot win: shed the cheapest, keep gems safe
    if (mustWin || spite) return cheapestWin;
    if (safe) {
      // Bid made: only fight when the pot carries gems worth more than the card.
      if (potGems >= 2 && gemsOf(cheapestWin) === 0) return cheapestWin;
      return cheapestLoss || cheapestWin;
    }
    // Still hunting the contract: win gem tricks, win cheap tricks,
    // but do not burn a trump Ace to capture a bare 2.
    if (potGems >= 1) return cheapestWin;
    const winCost = cheapestWin.suit === trump && ledCard.suit !== trump ? 2 : 1;
    if (winCost === 1) return cheapestWin;
    if (need >= tricksLeft - 1) return cheapestWin;
    return cheapestLoss || cheapestWin;
  }

  heuristicChoose(state, ledCard) {
    return ledCard ? this.chooseFollow(state, ledCard) : this.chooseLead(state);
  }

  // Determinized Monte Carlo, rounds 2-3: deal the unseen cards into
  // plausible player hands (consistent with every card seen and every
  // void the player has shown), play each sampled deal out with the fast
  // heuristic, and keep the candidate whose average round outcome — the
  // Keeper's score minus the player's, contract and gems included — is
  // best. The same sampled hands judge every candidate, so the comparison
  // is paired and the noise mostly cancels.
  samplePlayerHand(state, rng) {
    const own = new Set(state.hand.map((c) => c.id));
    let pool = buildDeck().filter((c) => !this.seen.has(c.id) && !own.has(c.id)
      && !this.playerVoid.has(c.suit));
    if (pool.length < state.playerCards) {
      pool = buildDeck().filter((c) => !this.seen.has(c.id) && !own.has(c.id));
    }
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, state.playerCards);
  }

  playoutValue(state, keeperHand, playerHand, leader, tally) {
    const { trump, bid, playerBid, omenSuit } = state;
    let keeper = [...keeperHand];
    let player = [...playerHand];
    let { tricksK, tricksY, gemsK, gemsY, streakK, streakY } = tally;
    let turn = leader;
    while (keeper.length && player.length) {
      const left = keeper.length;
      let youCard; let keeperCard;
      if (turn === 'keeper') {
        keeperCard = heuristicPick(keeper, null, trump, bid - tricksK, left);
        keeper = keeper.filter((c) => c.id !== keeperCard.id);
        youCard = heuristicPick(player, keeperCard, trump, playerBid - tricksY, left);
        player = player.filter((c) => c.id !== youCard.id);
        turn = trickWinner(keeperCard, youCard, trump) === 'leader' ? 'keeper' : 'you';
      } else {
        youCard = heuristicPick(player, null, trump, playerBid - tricksY, left);
        player = player.filter((c) => c.id !== youCard.id);
        keeperCard = heuristicPick(keeper, youCard, trump, bid - tricksK, left);
        keeper = keeper.filter((c) => c.id !== keeperCard.id);
        turn = trickWinner(youCard, keeperCard, trump) === 'leader' ? 'you' : 'keeper';
      }
      const pay = resolveTrickPayout({
        youCard, keeperCard, winner: turn, omenSuit, streakYou: streakY, streakKeeper: streakK,
      });
      gemsY += pay.youGems; gemsK += pay.keeperGems;
      if (turn === 'you') { tricksY++; streakY++; streakK = 0; } else { tricksK++; streakK++; streakY = 0; }
    }
    const mine = scoreRound({ bid, tricks: tricksK, gems: gemsK }).total;
    const theirs = scoreRound({ bid: playerBid, tricks: tricksY, gems: gemsY }).total;
    // Shape toward contracts, not just points: landing exact (and breaking
    // the player's) is the duel's drama, worth a few points of search bias.
    const exactBias = (tricksK === bid ? 5 : 0) - (tricksY === playerBid ? 5 : 0);
    return mine - theirs + exactBias;
  }

  candidateValue(state, candidate, ledCard, sampledHands) {
    const { trump, omenSuit } = state;
    let total = 0;
    for (const sampled of sampledHands) {
      let player = [...sampled];
      const keeper = state.hand.filter((c) => c.id !== candidate.id);
      const tally = {
        tricksK: state.tricks, tricksY: state.playerTricks,
        gemsK: state.gemsKeeper || 0, gemsY: state.gemsYou || 0,
        streakK: state.streakKeeper || 0, streakY: state.streakYou || 0,
      };
      let youCard; let keeperCard = candidate; let winner;
      if (ledCard) {
        youCard = ledCard;
        winner = trickWinner(youCard, keeperCard, trump) === 'leader' ? 'you' : 'keeper';
      } else {
        youCard = heuristicPick(player, keeperCard, trump,
          state.playerBid - state.playerTricks, player.length);
        player = player.filter((c) => c.id !== youCard.id);
        winner = trickWinner(keeperCard, youCard, trump) === 'leader' ? 'keeper' : 'you';
      }
      const pay = resolveTrickPayout({
        youCard, keeperCard, winner, omenSuit,
        streakYou: tally.streakY, streakKeeper: tally.streakK,
      });
      tally.gemsY += pay.youGems; tally.gemsK += pay.keeperGems;
      if (winner === 'you') { tally.tricksY++; tally.streakY++; tally.streakK = 0; }
      else { tally.tricksK++; tally.streakK++; tally.streakY = 0; }
      total += this.playoutValue(state, keeper, player, winner, tally);
    }
    // A whisper of thrift breaks ties toward keeping the stronger card.
    return total / sampledHands.length - trickStrength(candidate, candidate.suit, trump) * 0.001;
  }

  chooseMonteCarlo(state, ledCard) {
    const candidates = legalCards(state.hand, ledCard);
    if (candidates.length === 1) return candidates[0];
    const samples = this.round >= 3 ? 28 : 18;
    const seed = state.hand.reduce((sum, c) => sum + c.rank * 31 + c.suit.length, this.seen.size * 7919);
    const rng = makeRng(seed);
    const sampledHands = Array.from({ length: samples }, () => this.samplePlayerHand(state, rng));
    let best = candidates[0];
    let bestValue = -Infinity;
    for (const candidate of candidates) {
      const value = this.candidateValue(state, candidate, ledCard, sampledHands);
      if (value > bestValue) { bestValue = value; best = candidate; }
    }
    return best;
  }

  choose(state, ledCard) {
    const full = { round: this.round, playerCards: state.hand.length, ...state };
    // Difficulty ladder: rounds 1-2 play the counting heuristic (beatable,
    // readable); the final round samples and searches. A Keeper who
    // crushes from the first deal teaches nothing and delights no one.
    if (this.round >= 3 && state.hand.length > 2 && state.hand.length <= 5) return this.chooseMonteCarlo(full, ledCard);
    return this.heuristicChoose(state, ledCard);
  }
}
