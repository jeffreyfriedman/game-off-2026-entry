/* render-listen-bell-sampled.js — The Outgoing Log: WITH-BELL variant
 * of the sampled listen copy. Identical to render-listen-sampled.js
 * (same schedules, same seeded wind, same per-stem RMS calibration,
 * same mix) with ONE addition, per Jeffrey's 2026-11-14 request to
 * hear the bell version: the fog bell that src/audio.js's
 * renderOffline schedules and render-listen.js's schedule omits.
 *
 * The bell as coded in src/audio.js (read from the code, not
 * guessed): bellStrike() is a synth struck-metal voice, base
 * 196 Hz (G3, MIDI 55), sine partials at ratios
 * [1, 2.02, 2.74, 3.76, 5.4] with amplitudes [1, .55, .38, .22, .1],
 * each partial decaying exponentially to 0.0004 over
 * (3.2 - ratio * 0.32) s. renderOffline() strikes it twice at the
 * night/dawn join: at seconds/2 (37.5 s for this 75 s copy) at
 * level 0.09, and at seconds/2 + 1.7 (39.2 s) at level 0.07.
 *
 * The bell as rendered here: a REAL tubular bell — VSCO 2 CE
 * TB_hit_C4 (CC0), downloaded FRESH on 2026-11-14 from the official
 * sgossner/VSCO-2-CE GitHub mirror into
 * ~/workspace/music-demo/samples-fresh/ (the pre-fault local sample
 * trees are refused by the sandbox write guard and are never read).
 * Per the Locktender lab registry of record, the tubular bells keep
 * their named strike pitches (an exception to the set's
 * octave-down naming trap, established there by modal analysis);
 * tonight's FFT probe of the fresh file agrees (strong modal peak
 * at 2.005 x the named C4). The C4 hit is shifted -5 semitones to
 * the coded G3 — disclosed: that is beyond the +-3.1 st window the
 * sustained voices use, accepted here because a bell is a one-shot
 * modal instrument and C4 is the closest real bell in the set.
 * The two strikes keep the coded relative levels (1.0 and 0.07/0.09)
 * and the stem is scaled by the same per-stem RMS method as every
 * other stem, against a synth reference stem built from
 * bellStrike()'s exact DSP at the coded levels — so the bell sits
 * at the game's own proportion. The real hit is left to ring and
 * faded over its last 5 s so the tail does not swamp the dawn loop.
 *
 * Everything else is unchanged from the approved bell-less copy:
 * pad chords -> cello / viola / violin sections, bass -> solo
 * contrabass, melody -> violin + viola sections in unison, wind ->
 * the game's own generated brown-noise bed (synth by design).
 *
 * WAV goes to stdout in chunks (the write-guard-safe route); the
 * caller loudnorms to about -15 LUFS and encodes the MP3.
 */
'use strict';
global.self = global;
require('../src/audio.js');
const fs = require('fs');
const path = require('path');

const S = global.OLAudio._score;
const SR = 44100;
const SECONDS = 75;
const N = Math.floor(SECONDS * SR);
const SMP = path.join(process.env.HOME, 'workspace/music-demo/samples-fresh');
const mf = (m) => 440 * Math.pow(2, (m - 69) / 12);
const lpCoef = (fc) => 1 - Math.exp(-2 * Math.PI * fc / SR);

/* ---------------- sample engine (fresh-authored) ---------------- */
function loadWav(p) {
  const b = fs.readFileSync(p);
  let off = 12, fmt = null, dataOff = -1, dataSz = 0;
  while (off + 8 <= b.length) {
    const id = b.toString('ascii', off, off + 4);
    const sz = b.readUInt32LE(off + 4);
    if (id === 'fmt ') {
      const base = off + 8;
      fmt = { format: b.readUInt16LE(base), channels: b.readUInt16LE(base + 2),
              sampleRate: b.readUInt32LE(base + 4), bits: b.readUInt16LE(base + 14) };
    } else if (id === 'data') { dataOff = off + 8; dataSz = sz; break; }
    off += 8 + sz + (sz % 2);
  }
  if (!fmt || dataOff < 0) throw new Error('bad wav: ' + p);
  if (fmt.sampleRate !== SR) throw new Error('sample rate ' + fmt.sampleRate + ' in ' + p);
  const bps = fmt.bits / 8, fb = bps * fmt.channels;
  const n = Math.floor(dataSz / fb);
  const L = new Float32Array(n), R = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < 2; c++) {
      const ch = Math.min(c, fmt.channels - 1);
      const o = dataOff + i * fb + ch * bps;
      let v;
      if (fmt.format === 3) v = b.readFloatLE(o);
      else if (fmt.bits === 16) v = b.readInt16LE(o) / 32768;
      else if (fmt.bits === 24) {
        let x = b[o] | (b[o + 1] << 8) | (b[o + 2] << 16);
        if (x & 0x800000) x -= 0x1000000;
        v = x / 8388608;
      } else if (fmt.bits === 32) v = b.readInt32LE(o) / 2147483648;
      else throw new Error('unsupported bits ' + fmt.bits);
      if (c === 0) L[i] = v; else R[i] = v;
    }
  }
  return { L, R };
}
function steadyRms(L, R) {
  const a = Math.floor(L.length * 0.4), b = Math.floor(L.length * 0.7);
  let s = 0;
  for (let i = a; i < b; i++) { const m = (L[i] + R[i]) / 2; s += m * m; }
  return Math.sqrt(s / Math.max(1, b - a)) + 1e-12;
}
const V_ = 'Strings__Violin Section__susVib__VlnEns_susVib_';
const A_ = 'Strings__Viola Section__susvib__ViolaEns_susvib_';
const C_ = 'Strings__Cello Section__susvib__susvib_';
const B_ = 'Strings__Solo Contrabass__SusNV__BKCtbss_SusNV_';
const REGS = {
  VIOLIN: { ref: 0.16, map: { 62: V_ + 'D3_v2.wav', 66: V_ + 'F#3_v2.wav', 69: V_ + 'A3_v2.wav', 72: V_ + 'C4_v2.wav', 76: V_ + 'E4_v2.wav', 79: V_ + 'G4_v2.wav', 83: V_ + 'B4_v2.wav', 86: V_ + 'D5_v2.wav' } },
  VIOLA:  { ref: 0.14, map: { 62: A_ + 'D3_v2_1.wav', 65: A_ + 'F3_v2_1.wav', 69: A_ + 'A3_v2_1.wav', 72: A_ + 'C4_v2_1.wav', 76: A_ + 'E4_v2_1.wav' } },
  CELLO:  { ref: 0.16, map: { 43: C_ + 'G1_v1_1.wav', 47: C_ + 'B1_v1_1.wav', 50: C_ + 'D2_v1_1.wav', 53: C_ + 'F2_v1_1.wav', 57: C_ + 'A2_v1_1.wav' } },
  BASS:   { ref: 0.18, map: { 31: B_ + 'G0_v1_rr1.wav', 34: B_ + 'A#0_v1_rr1.wav', 36: B_ + 'C1_v1_rr1.wav', 38: B_ + 'D1_v1_rr1.wav', 40: B_ + 'E1_v1_rr1.wav' } },
  /* Tubular bell, keyed by named strike pitch per the Locktender
   * registry of record (the bells are the set's documented
   * exception to the octave-down naming trap). No +-3.1 st gate:
   * the coded G3 (55) is served by the C4 hit at -5 st, disclosed
   * in the header. */
  BELL:   { ref: 0.16, map: { 60: 'Percussion__TB_hit_C4_v4_rr1.wav', 67: 'Percussion__TB_hit_G4_v4_rr1.wav', 72: 'Percussion__TB_hit_C5_v4_rr1.wav' } }
};
const noteCache = {};
function getNote(regName, target) {
  const key = regName + ':' + target;
  if (key in noteCache) return noteCache[key];
  const reg = REGS[regName];
  let src = null, best = 1e9;
  for (const k of Object.keys(reg.map)) {
    const d = Math.abs(Number(k) - target);
    if (d < best) { best = d; src = Number(k); }
  }
  if (regName !== 'BELL' && best > 3.1) { noteCache[key] = null; return null; }
  const raw = loadWav(path.join(SMP, reg.map[src]));
  const g = reg.ref / steadyRms(raw.L, raw.R);
  const ratio = Math.pow(2, (target - src) / 12);
  const n = Math.floor(raw.L.length / ratio);
  const L = new Float32Array(n), R = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const pos = i * ratio, i0 = Math.floor(pos), fr = pos - i0;
    const i1 = Math.min(i0 + 1, raw.L.length - 1);
    L[i] = (raw.L[i0] * (1 - fr) + raw.L[i1] * fr) * g;
    R[i] = (raw.R[i0] * (1 - fr) + raw.R[i1] * fr) * g;
  }
  const note = { L, R };
  noteCache[key] = note;
  if (regName === 'BELL') console.error('bell source: ' + reg.map[src] + ' (MIDI ' + src + ') shifted to MIDI ' + target + ' (' + (target - src) + ' st)');
  return note;
}
function makeStereo() { return { L: new Float32Array(N), R: new Float32Array(N) }; }
function place(buf, regName, target, t0, totalDur, gain, fadein, release) {
  const note = getNote(regName, target);
  if (!note) return false;
  const start = Math.floor(t0 * SR);
  if (start >= N) return true;
  const n = Math.min(note.L.length, Math.floor(totalDur * SR), N - start);
  if (n <= 0) return true;
  const fi = Math.min(Math.floor(fadein * SR), Math.floor(n / 2));
  const rel = Math.min(Math.floor(release * SR), n);
  for (let i = 0; i < n; i++) {
    let e = 1;
    if (fi > 0 && i < fi) e = i / fi;
    if (rel > 0 && i >= n - rel) e *= Math.pow((n - i) / rel, 1.5);
    buf.L[start + i] += note.L[i] * gain * e;
    buf.R[start + i] += note.R[i] * gain * e;
  }
  return true;
}
function rmsStereo(buf) {
  let s = 0;
  for (let i = 0; i < N; i++) s += buf.L[i] * buf.L[i];
  return Math.sqrt(s / N) + 1e-12;
}
function rmsMono(a) {
  let s = 0;
  for (let i = 0; i < N; i++) s += a[i] * a[i];
  return Math.sqrt(s / N) + 1e-12;
}

/* ------- synth reference voices (from render-listen.js, verbatim
 * DSP) — used ONLY to measure the game's own stem balance ------- */
function addTone(buf, t0, dur, fn) {
  const start = Math.floor(t0 * SR);
  const end = Math.min(N, Math.floor((t0 + dur) * SR));
  for (let i = start; i < end; i++) buf[i] += fn((i - start) / SR, i);
}
function envF(t, dur, peak, attack, release) {
  if (t < 0 || t > dur + 0.4) return 0;
  if (t < attack) return peak * (t / attack);
  if (t > dur - release) return peak * Math.max(0, (dur + 0.35 - t) / (release + 0.35));
  return peak;
}
function refPad(buf, chord, t0, dur) {
  const a = lpCoef(950);
  for (const m of chord.pad) {
    for (const cents of [-5, 4]) {
      const f = mf(m) * Math.pow(2, cents / 1200);
      let phase = 0, lp = 0;
      addTone(buf, t0, dur + 0.4, (t) => {
        phase += f / SR;
        const saw = 2 * (phase - Math.floor(phase + 0.5));
        lp += a * (saw - lp);
        return lp * envF(t, dur, 0.055, 0.9, 0.7) * 0.5;
      });
    }
    const f = mf(m);
    let phase = 0, lp = 0;
    addTone(buf, t0, dur + 0.4, (t) => {
      phase += f / SR;
      lp += a * (Math.sin(2 * Math.PI * phase) - lp);
      return lp * envF(t, dur, 0.055, 0.9, 0.7) * 0.5;
    });
  }
}
function refBass(buf, midi, t0, dur) {
  const f = mf(midi);
  let phase = 0;
  addTone(buf, t0, dur, (t) => {
    phase += f / SR;
    const e = t < 0.25 ? 0.16 * (t / 0.25) : (t > dur - 0.4 ? 0.16 * Math.max(0, (dur - t) / 0.4) : 0.16);
    return Math.sin(2 * Math.PI * phase) * e;
  });
}
function refMelody(buf, midi, t0, dur) {
  const f = mf(midi);
  const a = lpCoef(2100);
  let phase = 0, lp = 0;
  addTone(buf, t0, dur, (t) => {
    phase += f / SR;
    const tri = 2 * Math.abs(2 * (phase - Math.floor(phase + 0.5))) - 1;
    const x = tri + 0.6 * Math.sin(2 * Math.PI * phase);
    lp += a * (x - lp);
    const e = t < 0.14 ? 0.11 * (t / 0.14) : (t > dur - 0.22 ? 0.11 * Math.max(0, (dur - t) / 0.22) : 0.11);
    return lp * e;
  });
}
/* The fog bell, exactly as src/audio.js's bellStrike() defines it:
 * base 196 Hz, the five coded partials, each peaking at
 * level * amplitude and decaying exponentially to 0.0004 over
 * (3.2 - ratio * 0.32) s, voice stopping at +3.4 s. Used ONLY as
 * the calibration reference for the sampled bell stem. */
function refBellStrike(buf, t0, level) {
  const base = 196;
  const partials = [[1, 1], [2.02, 0.55], [2.74, 0.38], [3.76, 0.22], [5.4, 0.1]];
  for (const [ratio, amp] of partials) {
    const peak = level * amp;
    const T = 3.2 - ratio * 0.32;
    const f = base * ratio;
    const start = Math.floor(t0 * SR);
    const end = Math.min(N, Math.floor((t0 + 3.4) * SR));
    for (let i = start; i < end; i++) {
      const tau = (i - start) / SR;
      const g = tau <= T ? peak * Math.pow(0.0004 / peak, tau / T) : 0.0004;
      buf[i] += Math.sin(2 * Math.PI * f * tau) * g;
    }
  }
}
function scheduleRefBell(bell) {
  refBellStrike(bell, SECONDS / 2, 0.09);
  refBellStrike(bell, SECONDS / 2 + 1.7, 0.07);
}
/* The sampled bell: the coded strikes, at the coded times, keeping
 * the coded relative levels (second strike at 0.07/0.09 of the
 * first). Real hit left to ring 8 s with a 5 s release fade. */
function scheduleSampledBell(bell) {
  place(bell, 'BELL', 55, SECONDS / 2, 8, 1.0, 0, 5);
  place(bell, 'BELL', 55, SECONDS / 2 + 1.7, 8, 0.07 / 0.09, 0, 5);
}
/* deterministic RNG so the wind stem is reproducible */
let seed = 1234567;
function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }
function refWind(buf, t0, dur) {
  const a = lpCoef(420);
  let last = 0, lp = 0;
  addTone(buf, t0, dur, () => {
    const white = rnd() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    lp += a * (last * 3.2 - lp);
    return lp * 0.035;
  });
}

/* ---------------- schedules (render-listen.js structure) ---------------- */
function eachLoop(fn) {
  let t = 0;
  while (t < SECONDS - 1) {
    fn(t, t >= SECONDS / 2 ? 'dawn' : 'night');
    t += 8 * S.BAR;
  }
}
function scheduleRef(pad, bass, mel, wind) {
  eachLoop((t0, mood) => {
    const chords = mood === 'dawn' ? S.CHORDS_DAWN : S.CHORDS_NIGHT;
    const m = mood === 'dawn' ? S.MELODY_DAWN : S.MELODY_NIGHT;
    for (let bar = 0; bar < 8; bar++) {
      refPad(pad, chords[bar], t0 + bar * S.BAR, S.BAR);
      refBass(bass, chords[bar].bass, t0 + bar * S.BAR, S.BAR);
    }
    for (const n of m) refMelody(mel, n[2], t0 + n[0] * S.BAR + n[1] * S.BEAT, n[3] * S.BEAT * 0.96);
    refWind(wind, t0, 8 * S.BAR);
  });
}
const fallbacks = [];
function scheduleSampled(pad, bass, mel) {
  eachLoop((t0, mood) => {
    const chords = mood === 'dawn' ? S.CHORDS_DAWN : S.CHORDS_NIGHT;
    const m = mood === 'dawn' ? S.MELODY_DAWN : S.MELODY_NIGHT;
    for (let bar = 0; bar < 8; bar++) {
      const bt = t0 + bar * S.BAR, c = chords[bar];
      place(pad, 'CELLO', c.pad[0], bt, S.BAR + 1.6, 1.0, 0.6, 1.6);
      place(pad, 'VIOLA', c.pad[1], bt, S.BAR + 1.6, 1.0, 0.6, 1.6);
      place(pad, 'VIOLIN', c.pad[2], bt, S.BAR + 1.6, 1.0, 0.6, 1.6);
      place(bass, 'BASS', c.bass, bt, S.BAR + 1.2, 1.0, 0.25, 1.2);
    }
    for (const n of m) {
      const nt = t0 + n[0] * S.BAR + n[1] * S.BEAT, nd = n[3] * S.BEAT * 0.96;
      if (!place(mel, 'VIOLIN', n[2], nt, nd + 0.9, 1.0, 0.08, 0.9)) {
        fallbacks.push('melody midi ' + n[2] + ' violin failed');
      }
      place(mel, 'VIOLA', n[2], nt, nd + 0.9, 0.8, 0.08, 0.9);
    }
  });
}

function render() {
  const padR = new Float32Array(N), bassR = new Float32Array(N),
        melR = new Float32Array(N), windR = new Float32Array(N),
        bellR = new Float32Array(N);
  scheduleRef(padR, bassR, melR, windR);
  scheduleRefBell(bellR);
  const padS = makeStereo(), bassS = makeStereo(), melS = makeStereo(), bellS = makeStereo();
  scheduleSampled(padS, bassS, melS);
  scheduleSampledBell(bellS);
  const kPad = rmsMono(padR) / rmsStereo(padS);
  const kBass = rmsMono(bassR) / rmsStereo(bassS);
  const kMel = rmsMono(melR) / rmsStereo(melS);
  const kBell = rmsMono(bellR) / rmsStereo(bellS);
  console.error('stem scale factors: pad ' + kPad.toFixed(3) + ', bass ' + kBass.toFixed(3) + ', melody ' + kMel.toFixed(3) + ', bell ' + kBell.toFixed(3));
  for (const f of fallbacks) console.error('fallback: ' + f);
  const mix = makeStereo();
  for (let i = 0; i < N; i++) {
    mix.L[i] = padS.L[i] * kPad + bassS.L[i] * kBass + melS.L[i] * kMel + windR[i] + bellS.L[i] * kBell;
    mix.R[i] = padS.R[i] * kPad + bassS.R[i] * kBass + melS.R[i] * kMel + windR[i] + bellS.R[i] * kBell;
  }
  let peak = 0;
  for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(mix.L[i]), Math.abs(mix.R[i]));
  const scale = peak > 0.95 ? 0.95 / peak : 1;
  console.error('rendered ' + SECONDS + 's (with bell), raw peak ' + peak.toFixed(3) + ', scale ' + scale.toFixed(3));
  if (scale !== 1) for (let i = 0; i < N; i++) { mix.L[i] *= scale; mix.R[i] *= scale; }
  return mix;
}

if (require.main === module) {
  const mix = render();
  const data = Buffer.alloc(44 + N * 4);
  data.write('RIFF', 0); data.writeUInt32LE(36 + N * 4, 4); data.write('WAVE', 8);
  data.write('fmt ', 12); data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20);
  data.writeUInt16LE(2, 22); data.writeUInt32LE(SR, 24); data.writeUInt32LE(SR * 4, 28);
  data.writeUInt16LE(4, 32); data.writeUInt16LE(16, 34); data.write('data', 36); data.writeUInt32LE(N * 4, 40);
  for (let i = 0; i < N; i++) {
    data.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(mix.L[i] * 32767))), 44 + i * 4);
    data.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(mix.R[i] * 32767))), 46 + i * 4);
  }
  const CHUNK = 512 * 1024;
  for (let i = 0; i < data.length; i += CHUNK) process.stdout.write(data.subarray(i, i + CHUNK));
}
