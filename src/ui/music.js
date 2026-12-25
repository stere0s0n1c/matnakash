// Музыка игры сделана из хлеба: ноты это борозды, которые игрок провёл для скрипача, вместе с дрожью руки.
// Под мелодией дам, долгий тон на двух нотах, и доол, армянский барабан. Счёт на шесть восьмых.
import { voices, pluck, ROOT } from './audio.js';

const state = { notes: null, tempo: 1, beat: 0, lead: 'pluck', on: false, step: 0, next: 0, last: 0 };
const PHRASES = [
  { 0: 0, 2: 1, 3: 2, 5: 1, 6: 3, 9: 2, 11: 1 },
  { 0: 0, 2: 1, 3: 2, 5: 3, 6: 0, 9: 2 },
  { 0: 3, 1: 2, 3: 3, 4: 2, 6: 1, 8: 0, 9: 1 },
  { 0: 2, 2: 1, 3: 0, 5: 1, 6: 0 },
];
const SLOW = [[0, 2.2], [1, 1.1], [2, 2.6], [1, 1.1], [3, 3.2]];
const DHOL = { 0: 'dum', 2: 'ka', 3: 'tek', 5: 'ka', 6: 'dum', 8: 'ka', 9: 'tek', 11: 'ka' };

const note = (i) => { const { notes } = state; return { ...notes[i % notes.length], up: i >= notes.length ? 2 : 1 }; };

export const music = {
  theme(notes) { if (notes.length) state.notes = notes; state.on = true; state.lead = 'pluck'; state.step = 0; state.next = 0; state.beat = 0.55; },
  tempo(tempo, beat) { state.tempo = tempo; state.beat = beat; },
  slow() { state.lead = 'duduk'; state.beat = 0; state.step = 0; state.next = 0; },
  stop() { state.on = false; },
  start() { state.on = true; },
  // Зовётся каждый кадр и расписывает ноты чуть вперёд
  tick(now) {
    if (!state.on || !state.notes || !now) return;
    if (state.next < now) state.next = now + 0.06;
    while (state.next < now + 0.22) {
      const at = state.next - now;
      if (state.lead === 'duduk') {
        const [i, long] = SLOW[state.step % SLOW.length], n = note(i);
        voices.duduk(n.freq * n.up * (n.freq < 180 ? 2 : 1), { at, len: long * 0.96, bend: n.bend, from: state.last });
        state.last = n.freq * n.up * (n.freq < 180 ? 2 : 1);
        state.next += long; state.step += 1;
        continue;
      }
      const step = state.step % 12, phrase = PHRASES[Math.floor(state.step / 12) % 4], i = phrase[step];
      if (i !== undefined) { const n = note(i); pluck(n.freq * 2 * n.up, { at, gain: step % 6 ? 0.16 : 0.24, bend: n.bend, len: 1.3 }); }
      if (state.beat > 0 && DHOL[step]) voices[DHOL[step]](at, state.beat * (step % 6 ? 0.8 : 1));
      if (step === 0) voices.bass(ROOT / 2, at, 0.16);
      state.next += 0.212 / state.tempo; state.step += 1;
    }
  },
};
