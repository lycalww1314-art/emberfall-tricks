// Emberfall Tricks — the deck: four original suits, readable by colour AND shape.
// Ember (flame), Tide (drop), Thorn (leaf) and Star. Face cards carry gems (◆):
// capturing an Ace is worth 3, a King 2, a Queen 1 — so some tricks are worth
// fighting for and others are worth ducking, which is where the game lives.

export const SUITS = [
  { id: 'ember', name: 'Ember', glyph: '▲', pip: 'flame', color: '#ff7a3c', deep: '#c2410c', soft: '#fff1e6' },
  { id: 'tide', name: 'Tide', glyph: '●', pip: 'drop', color: '#2ea8e0', deep: '#0369a1', soft: '#e6f5fd' },
  { id: 'thorn', name: 'Thorn', glyph: '◆', pip: 'leaf', color: '#3cb371', deep: '#166534', soft: '#e9f7ee' },
  { id: 'star', name: 'Star', glyph: '★', pip: 'star', color: '#e8b93b', deep: '#92600a', soft: '#fdf6e0' },
];

export const RANKS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
export const rankLabel = (r) => ({ 11: 'J', 12: 'Q', 13: 'K', 14: 'A' })[r] || String(r);
export const rankName = (r) => ({ 11: 'Jack', 12: 'Queen', 13: 'King', 14: 'Ace' })[r] || String(r);
export const gemsOf = (card) => (card.rank === 14 ? 3 : card.rank === 13 ? 2 : card.rank === 12 ? 1 : 0);
export const suitOf = (id) => SUITS.find((s) => s.id === id);
export const cardName = (card) => `${rankName(card.rank)} of ${suitOf(card.suit).name}`;

export function buildDeck() {
  const deck = [];
  for (const suit of SUITS) for (const rank of RANKS) deck.push({ suit: suit.id, rank, id: `${suit.id}-${rank}` });
  return deck;
}

// Deterministic RNG so screenshot poses and tests are reproducible.
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function shuffle(deck, rng) {
  const a = [...deck];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Hands are always shown sorted: trump first (it is the suit that matters),
// then by suit, high to low — a player should read a hand at a glance.
export function sortHand(hand, trump) {
  const order = (c) => (c.suit === trump ? -1 : SUITS.findIndex((s) => s.id === c.suit));
  return [...hand].sort((a, b) => order(a) - order(b) || b.rank - a.rank);
}
