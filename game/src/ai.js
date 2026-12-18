// The Keeper — an opponent with a plan, not a random card picker.
//
// Bidding: it values its hand (sure winners, trump length, short-suit ruffing
// potential, gem cards it can protect) and bids the tricks it expects.
// Play: it counts cards. It remembers every card seen, infers which suits the
// player is void in, and plays to its contract — fighting cheaply for gem
// tricks, ducking once its bid is safe, and squeezing when it is behind.
// It sharpens each round: round 1 it plays honestly but simply, round 2 it
// counts, round 3 it also reads the player's contract and tries to break it.

import { SUITS, gemsOf } from './cards.js';
import { legalCards, trickStrength } from './rules.js';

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

export function keeperBid(hand, trump, round) {
  const raw = evaluateHand(hand, trump);
  // Later rounds the Keeper bids tighter to its true expectation.
  const bias = round === 1 ? -0.4 : round === 2 ? -0.1 : 0.15;
  return Math.max(0, Math.min(9, Math.round(raw + bias)));
}

// A gentle hint for the player's own bid panel (same maths, shown honestly).
export function suggestedBid(hand, trump) {
  return Math.max(0, Math.min(9, Math.round(evaluateHand(hand, trump))));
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

  choose(state, ledCard) {
    return ledCard ? this.chooseFollow(state, ledCard) : this.chooseLead(state);
  }
}
