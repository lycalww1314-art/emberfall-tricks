// Emberfall Tricks — pure rules: who may play what, who takes a trick, scoring.
// Kept free of DOM so the AI and the table share exactly one definition of legal.

import { gemsOf } from './cards.js';

export const HAND_SIZE = 9;
export const ROUNDS = 3;

// Follow the led suit if you can; otherwise anything goes (trump or a discard).
export function legalCards(hand, ledCard) {
  if (!ledCard) return [...hand];
  const follow = hand.filter((c) => c.suit === ledCard.suit);
  return follow.length ? follow : [...hand];
}

// Strength of a card inside one trick: trump outranks the led suit,
// which outranks an off-suit discard (which can never win).
export function trickStrength(card, ledSuit, trump) {
  if (card.suit === trump) return 200 + card.rank;
  if (card.suit === ledSuit) return 100 + card.rank;
  return card.rank;
}

export function trickWinner(leadCard, followCard, trump) {
  const a = trickStrength(leadCard, leadCard.suit, trump);
  const b = trickStrength(followCard, leadCard.suit, trump);
  return b > a ? 'follower' : 'leader';
}

export function trickGems(cards) {
  return cards.reduce((sum, c) => sum + gemsOf(c), 0);
}

// Round scoring. The contract is the heart of it, and it cuts both ways
// so calling your hand honestly is the winning line, never lowballing:
//   exact bid  -> +15 bonus (call your hand right and it pays)
//   overtricks -> -3 each (greed breaks the contract too)
//   under bid  -> -4 per missing trick (a broken contract stings)
//   every trick taken is worth 2, every captured gem 1.
export function scoreRound({ bid, tricks, gems }) {
  const diff = tricks - bid;
  let contract = 0;
  if (diff === 0) contract = 15;
  else if (diff > 0) contract = diff * -3;
  else contract = diff * 4;
  const trickPoints = tricks * 2;
  return { contract, trickPoints, gemPoints: gems, total: contract + trickPoints + gems, exact: diff === 0, diff };
}

export function scoreLine(label, s) {
  const verdict = s.exact ? 'exact contract +15' : s.diff > 0 ? `${s.diff} overtrick${s.diff > 1 ? 's' : ''} ${s.contract}` : `${-s.diff} short ${s.contract}`;
  return `${label}: ${verdict} · tricks +${s.trickPoints} · gems +${s.gemPoints} = ${s.total >= 0 ? '+' : ''}${s.total}`;
}
