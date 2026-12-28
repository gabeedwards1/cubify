// All sounds are made on the spot, so there are no audio files.
let ctx = null, on = true;
const NOTES = [392, 440, 494, 587, 659, 784, 880, 988, 1175, 1319];
export const setSound = v => { on = v; };
export function wake() {
  try { ctx ??= new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state !== 'running') ctx.resume().catch(() => {}); } catch { ctx = null; }
}
function tone(freq, at, len, vol, type = 'sine', to = freq) {
  if (!on || !ctx) return;
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(ctx.destination);
  o.start(t); o.stop(t + len + 0.02);
}
export const sounds = {
  slide(combo) { const f = NOTES[Math.min(combo, NOTES.length - 1)]; tone(f, 0, 0.28, 0.16, 'triangle'); tone(f * 2, 0.02, 0.18, 0.05); },
  park() { tone(330, 0, 0.12, 0.14, 'triangle', 262); },
  bump(delay) { tone(150, delay, 0.2, 0.3, 'triangle', 70); },
  win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.4, 0.15, 'triangle')); },
  lose() { [330, 277, 220].forEach((f, i) => tone(f, i * 0.14, 0.35, 0.15, 'triangle')); },
};
// Real taps need the iPhone app; browsers on iPhone have no vibration.
export function buzz(kind, enabled) {
  if (!enabled) return;
  const h = window.Capacitor?.Plugins?.Haptics;
  if (h) (kind === 'bad' ? h.notification({ type: 'ERROR' }) : h.impact({ style: 'LIGHT' })).catch(() => {});
  else try { navigator.vibrate?.(kind === 'bad' ? [30, 40, 30] : 8); } catch { /* not allowed */ }
}
