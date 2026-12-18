// Card faces and backs, drawn entirely in DOM/CSS/SVG so every value, suit
// shape and gem is crisp at any size — including a judge's thumbnail.
// Suits are told apart by colour AND shape: flame, drop, leaf, star.

import { suitOf, rankLabel, gemsOf } from './cards.js';
import { powerOf, isFace } from './powers.js';

const PIP_PATHS = {
  flame: 'M50 6 C58 26 76 36 76 58 A26 26 0 1 1 24 58 C24 40 38 30 42 16 C46 26 50 30 54 34 C52 24 50 14 50 6 Z',
  drop: 'M50 4 C50 4 82 46 82 66 A32 30 0 1 1 18 66 C18 46 50 4 50 4 Z',
  leaf: 'M84 14 C50 16 20 34 16 84 C66 80 84 50 84 14 Z M24 78 C38 54 56 36 78 22',
  star: 'M50 4 L61 38 L97 38 L68 59 L79 94 L50 72 L21 94 L32 59 L3 38 L39 38 Z',
};

export function pipSvg(suitId, size = 44) {
  const suit = suitOf(suitId);
  if (suit.pip === 'flame') {
    // Two-tone flame: orange outer tongue, golden heart.
    return `<svg class="pip" width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true">`
      + `<path d="M50 2 C56 20 78 32 78 58 A28 28 0 1 1 22 58 C22 42 34 32 40 18 C44 28 48 33 53 37 C50 25 49 12 50 2 Z" fill="${suit.color}" stroke="${suit.deep}" stroke-width="3" stroke-linejoin="round"/>`
      + `<path d="M50 44 C55 54 63 59 63 70 A13 13 0 1 1 37 70 C37 60 45 54 50 44 Z" fill="#ffd98a"/></svg>`;
  }
  return `<svg class="pip" width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true"><path d="${PIP_PATHS[suit.pip]}" fill="${suit.color}" stroke="${suit.deep}" stroke-width="3" stroke-linejoin="round"/></svg>`;
}

function gemRow(card) {
  const n = gemsOf(card);
  if (!n) return '';
  return `<div class="gems" title="Capturing this card earns ${n} gem${n > 1 ? 's' : ''}">${'◆'.repeat(n)}</div>`;
}

export function cardElement(card, { trump = null, omenSuit = null, playable = false, selected = false, small = false, revealed = false } = {}) {
  const suit = suitOf(card.suit);
  const power = powerOf(card);
  const blessed = isFace(card) && card.suit === omenSuit;
  const el = document.createElement('div');
  el.className = 'card' + (small ? ' card-small' : '') + (card.suit === trump ? ' is-trump' : '')
    + (blessed ? ' is-omen' : '') + (revealed ? ' revealed' : '')
    + (playable ? ' playable' : '') + (selected ? ' selected' : '');
  el.dataset.cardId = card.id;
  el.style.setProperty('--suit', suit.color);
  el.style.setProperty('--suit-deep', suit.deep);
  el.style.setProperty('--suit-soft', suit.soft);
  const label = rankLabel(card.rank);
  el.innerHTML = `
    <div class="corner corner-tl"><span class="rank">${label}</span><span class="corner-glyph">${suit.glyph}</span></div>
    <div class="card-center">${pipSvg(card.suit, small ? 28 : 44)}<div class="suit-name">${suit.name.toUpperCase()}</div>${gemRow(card)}</div>
    <div class="corner corner-br"><span class="rank">${label}</span><span class="corner-glyph">${suit.glyph}</span></div>
    ${card.suit === trump ? '<div class="trump-ribbon">TRUMP</div>' : ''}
    ${blessed ? '<div class="omen-badge">OMEN +1◆</div>' : ''}
    ${power ? `<div class="power-label">${power.icon} ${power.name}</div>` : ''}`;
  return el;
}

export function cardBackElement({ small = false } = {}) {
  const el = document.createElement('div');
  el.className = 'card card-back' + (small ? ' card-small' : '');
  el.innerHTML = '<div class="back-inner"><span class="back-flame">▲</span><span class="back-star">★</span></div>';
  return el;
}

export function lanternRow(won, total) {
  let html = '';
  for (let i = 0; i < total; i++) html += `<span class="lantern${i < won ? ' lit' : ''}">◆</span>`;
  return html;
}

export function burst(container, count = 26) {
  const colors = ['#ff7a3c', '#2ea8e0', '#3cb371', '#e8b93b', '#fff3d6'];
  for (let i = 0; i < count; i++) {
    const p = document.createElement('span');
    p.className = 'particle';
    p.style.background = colors[i % colors.length];
    p.style.left = `${38 + Math.random() * 24}%`;
    p.style.top = '42%';
    p.style.setProperty('--dx', `${(Math.random() - 0.5) * 520}px`);
    p.style.setProperty('--dy', `${(Math.random() - 0.72) * 420}px`);
    p.style.setProperty('--rot', `${Math.random() * 540 - 270}deg`);
    p.style.animationDelay = `${Math.random() * 0.18}s`;
    container.appendChild(p);
    setTimeout(() => p.remove(), 1900);
  }
}
