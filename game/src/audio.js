// Tiny synthesized sound: card swishes, a soft thock on the felt, gem chimes,
// and a little lantern-lit arpeggio when a contract lands exactly. No assets.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, { type = 'sine', dur = 0.15, gain = 0.08, delay = 0, slide = 0 } = {}) {
  if (muted || !ensure()) return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
  amp.gain.setValueAtTime(0, t);
  amp.gain.linearRampToValueAtTime(gain, t + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

function swish(dur = 0.16, gain = 0.05) {
  if (muted || !ensure()) return;
  const t = ctx.currentTime;
  const len = Math.floor(ctx.sampleRate * dur);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(900, t);
  filter.frequency.exponentialRampToValueAtTime(2600, t + dur);
  const amp = ctx.createGain();
  amp.gain.value = gain;
  src.connect(filter).connect(amp).connect(ctx.destination);
  src.start(t);
}

export const sfx = {
  deal: () => swish(0.12, 0.035),
  play: () => { swish(0.14, 0.05); tone(180, { type: 'triangle', dur: 0.09, gain: 0.05, delay: 0.08 }); },
  flip: () => swish(0.2, 0.04),
  winTrick: () => { tone(523, { dur: 0.14, gain: 0.06 }); tone(784, { dur: 0.2, gain: 0.06, delay: 0.09 }); },
  loseTrick: () => tone(330, { type: 'triangle', dur: 0.22, gain: 0.05, slide: -90 }),
  gem: (n = 1) => { for (let i = 0; i < n; i++) tone(1046 + i * 262, { dur: 0.18, gain: 0.045, delay: i * 0.07 }); },
  bid: () => tone(440, { type: 'triangle', dur: 0.12, gain: 0.06 }),
  exact: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, { dur: 0.32, gain: 0.07, delay: i * 0.11 })),
  broken: () => [392, 330, 262].forEach((f, i) => tone(f, { type: 'triangle', dur: 0.3, gain: 0.06, delay: i * 0.13 })),
  victory: () => [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => tone(f, { dur: 0.42, gain: 0.075, delay: i * 0.15 })),
  defeat: () => [440, 415, 349, 262].forEach((f, i) => tone(f, { type: 'triangle', dur: 0.45, gain: 0.065, delay: i * 0.2 })),
  denied: () => tone(160, { type: 'square', dur: 0.1, gain: 0.025 }),
  power: () => { tone(880, { dur: 0.16, gain: 0.055 }); tone(1318, { dur: 0.24, gain: 0.05, delay: 0.08 }); },
  streak: (n = 2) => [659, 880, 1108].slice(0, Math.min(3, n)).forEach((f, i) => tone(f, { dur: 0.2, gain: 0.05, delay: i * 0.07 })),
  peek: () => tone(1568, { dur: 0.28, gain: 0.04, slide: -420 }),
};
