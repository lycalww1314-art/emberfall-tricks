// Emberfall Tricks — face-card powers, the round's Omen suit, and streaks.
//
// Every face card does two jobs, so a hand combines in more than one way:
//   Jack  LANTERN — peek at the opponent's strongest remaining card
//   Queen WARD    — lose a trick with her and still steal 1 gem
//   King  COMMAND — win a trick with him and take +1 bonus gem
//   Ace   CROWN   — win a trick with it and take +2 bonus gems
// The Omen suit (never trump) blesses its face cards: captured, each is
// worth +1 extra gem. Winning tricks back to back builds a streak: from
// the second win on, each captured gem pile grows by the streak, capped.
// Ducking, trumping, and spending a face card are now three different
// decisions, not one — that tension is the game.

import { gemsOf, suitOf } from './cards.js';

export const POWERS = {
  11: { name: 'LANTERN', icon: '✦', blurb: 'peek at their strongest card' },
  12: { name: 'WARD', icon: '⛨', blurb: 'lose with her, steal 1◆' },
  13: { name: 'COMMAND', icon: '♜', blurb: 'win with him, +1◆' },
  14: { name: 'CROWN', icon: '♛', blurb: 'win with it, +2◆' },
};

export const powerOf = (card) => POWERS[card.rank] || null;
export const isFace = (card) => card.rank >= 11;

// Gems a single card carries into the pot: its face gems, plus the Omen's
// blessing when it is a face card of the blessed suit.
export function potGemsOf(card, omenSuit) {
  return gemsOf(card) + (isFace(card) && card.suit === omenSuit ? 1 : 0);
}

export function potGems(cards, omenSuit) {
  return cards.reduce((sum, c) => sum + potGemsOf(c, omenSuit), 0);
}

// The Omen is a suit other than trump, chosen when the round is dealt so
// the two suits worth watching are never the same one.
export function pickOmenSuit(suits, trump, rng) {
  const rest = suits.filter((s) => s.id !== trump);
  return rest[Math.floor(rng() * rest.length)].id;
}

// Resolve everything a finished trick pays out. winner is 'you' or
// 'keeper'; streaks are each side's consecutive tricks won BEFORE this one.
// Returns the gems each side banks and short notes for the banner, so the
// table can say exactly why the pot grew.
export function resolveTrickPayout({ youCard, keeperCard, winner, omenSuit, streakYou, streakKeeper }) {
  const notes = [];
  const pot = potGems([youCard, keeperCard], omenSuit);
  const winnerCard = winner === 'you' ? youCard : keeperCard;
  const loserCard = winner === 'you' ? keeperCard : youCard;
  let winnerGems = pot;
  let loserGems = 0;

  if (winnerCard.rank === 14) { winnerGems += 2; notes.push('♛ Crown +2◆'); }
  if (winnerCard.rank === 13) { winnerGems += 1; notes.push('♜ Command +1◆'); }
  if (loserCard.rank === 12) { loserGems += 1; notes.push('⛨ Ward steals 1◆'); }
  if ([youCard, keeperCard].some((c) => isFace(c) && c.suit === omenSuit)) {
    notes.push(`${suitOf(omenSuit).glyph} Omen +1◆`);
  }

  const streak = (winner === 'you' ? streakYou : streakKeeper) + 1;
  if (streak >= 2 && pot > 0) {
    const bonus = Math.min(2, streak - 1);
    winnerGems += bonus;
    notes.push(`▲ streak ×${streak} +${bonus}◆`);
  }
  return {
    pot,
    youGems: winner === 'you' ? winnerGems : loserGems,
    keeperGems: winner === 'keeper' ? winnerGems : loserGems,
    streak,
    notes,
  };
}

// What a hovered card would do right now, in one line — the table previews
// the consequence before the click, never after it.
export function previewPlay(card, ledCard, trump, omenSuit) {
  const power = powerOf(card);
  const tags = [];
  if (card.suit === trump) tags.push('trump');
  if (isFace(card) && card.suit === omenSuit) tags.push('Omen face +1◆ if captured');
  if (power) tags.push(`${power.icon} ${power.name}: ${power.blurb}`);
  if (!ledCard) return tags.length ? `Lead it — ${tags.join(' · ')}` : 'Lead it';
  return tags.join(' · ');
}
