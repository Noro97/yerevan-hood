const MUTE_KEY = "yerevan-hood.muted";
const MUSIC_MUTE_KEY = "yerevan-hood.musicMuted";
const VOLUME_KEY = "yerevan-hood.volume";
const MUSIC_VOLUME_KEY = "yerevan-hood.musicVolume";

// Compact procedural chapter & boss grooves (frequencies in Hz, 0 = rest) + Armenian dhol & duduk:
// Ch.1 Dusk (Kond yard), Ch.2 Night (Market), Ch.3 Dawn (Gorge), Boss (Hijaz duduk + battle dhol),
// Boss Enraged (faster frantic phase-2 duduk + relentless double-dhol).
export const BGM_TRACKS = {
  1: {
    stepMs: 150,
    bass: [110, 0, 110, 0, 116.5, 0, 110, 0, 98, 0, 110, 0, 146.8, 0, 138.6, 116.5],
    lead: [440, 0, 0, 466.2, 554.4, 0, 466.2, 0, 440, 0, 392, 0, 440, 0, 0, 0],
    kick: [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0],
    snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1],
    hat: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0, 1],
  },
  2: {
    stepMs: 136,
    bass: [98, 0, 98, 116.5, 130.8, 0, 98, 0, 87.3, 0, 98, 0, 116.5, 110, 98, 0],
    lead: [392, 0, 466.2, 0, 440, 0, 392, 0, 349.2, 0, 392, 466.2, 523.3, 0, 466.2, 0],
    kick: [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0],
    snare: [0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 0],
    hat: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1],
  },
  3: {
    stepMs: 120,
    bass: [123.5, 123.5, 0, 130.8, 146.8, 0, 130.8, 123.5, 110, 110, 0, 123.5, 164.8, 0, 155.6, 130.8],
    lead: [493.9, 0, 523.3, 622.3, 659.3, 0, 622.3, 523.3, 493.9, 0, 440, 493.9, 659.3, 0, 622.3, 0],
    kick: [1, 0, 1, 0, 0, 1, 1, 0, 1, 0, 1, 0, 0, 1, 0, 1],
    snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0],
    hat: [1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 1],
  },
  boss: {
    stepMs: 112,
    bass: [
      110, 0, 110, 110, 116.5, 0, 110, 0, 138.6, 0, 116.5, 0, 110, 0, 98, 110,
      110, 0, 110, 110, 146.8, 0, 138.6, 0, 116.5, 0, 110, 98, 110, 0, 116.5, 0,
    ],
    // Expressive Armenian Hijaz duduk phrase: [freqHz, holdSteps]
    duduk: [
      [440, 3], 0, 0, [466.2, 2], 0, [554.4, 3], 0, 0,
      [587.3, 2], 0, [554.4, 2], 0, [466.2, 2], 0, [440, 2], 0,
      [392, 2], 0, [440, 2], 0, [466.2, 2], 0, [554.4, 2], 0,
      [659.3, 3], 0, 0, [587.3, 1], [554.4, 2], 0, [466.2, 2], 0,
    ],
    // Traditional low Armenian dam drone beneath the solo duduk
    drone: [
      [110, 16], 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
      [116.5, 8], 0, 0, 0, 0, 0, 0, 0, [110, 8], 0, 0, 0, 0, 0, 0, 0,
    ],
    kick: [
      1, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0,
      1, 0, 1, 0, 0, 1, 1, 0, 1, 0, 1, 0, 0, 0, 1, 0,
    ],
    snare: [
      0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1,
      0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 1, 0, 1,
    ],
    tom: [
      0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1,
      0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1,
    ],
    hat: [
      1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1,
      1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1,
    ],
    dudukBright: 1.0,
  },
  bossEnraged: {
    stepMs: 96,
    bass: [
      110, 110, 0, 116.5, 138.6, 0, 116.5, 110, 146.8, 0, 138.6, 116.5, 110, 110, 98, 116.5,
      110, 110, 0, 146.8, 164.8, 0, 146.8, 138.6, 116.5, 116.5, 0, 110, 138.6, 116.5, 110, 98,
    ],
    duduk: [
      [554.4, 2], 0, [587.3, 2], 0, [659.3, 2], 0, [698.5, 2], 0,
      [659.3, 2], 0, [587.3, 1], [554.4, 1], [466.2, 2], 0, [440, 2], 0,
      [554.4, 2], 0, [659.3, 2], 0, [698.5, 2], 0, [880, 2], 0,
      [698.5, 2], 0, [659.3, 2], 0, [587.3, 2], 0, [554.4, 2], 0,
    ],
    drone: [
      [110, 8], 0, 0, 0, 0, 0, 0, 0, [116.5, 8], 0, 0, 0, 0, 0, 0, 0,
      [138.6, 8], 0, 0, 0, 0, 0, 0, 0, [110, 8], 0, 0, 0, 0, 0, 0, 0,
    ],
    kick: [
      1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 0,
      1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1,
    ],
    snare: [
      0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 1, 1,
      0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 1, 0, 1, 1, 1, 1,
    ],
    tom: [
      0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1,
      0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1,
    ],
    hat: [
      1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1,
      1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1,
    ],
    dudukBright: 1.35,
  },
  // Atmospheric Yerevan Night Courtyard groove (Survival & 1v1 Duel): deep warm synth bass,
  // lyrical Hijaz Armenian duduk phrases, and crisp dhol street groove.
  yard: {
    stepMs: 130,
    bass: [
      98, 0, 98, 0, 116.5, 0, 98, 0, 130.8, 0, 116.5, 0, 98, 0, 87.3, 98,
      98, 0, 98, 116.5, 130.8, 0, 146.8, 0, 130.8, 0, 116.5, 0, 98, 0, 87.3, 0,
    ],
    duduk: [
      [392, 3], 0, 0, [440, 2], 0, [466.2, 3], 0, 0,
      [523.3, 2], 0, [466.2, 2], 0, [440, 2], 0, [392, 2], 0,
      [349.2, 3], 0, 0, [392, 2], 0, [440, 2], 0, [466.2, 2],
      0, [523.3, 2], 0, [466.2, 2], 0, [392, 3], 0, 0,
    ],
    drone: [
      [98, 16], 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
      [87.3, 8], 0, 0, 0, 0, 0, 0, 0, [98, 8], 0, 0, 0, 0, 0, 0, 0,
    ],
    kick: [
      1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0,
      1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0, 1, 0,
    ],
    snare: [
      0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1,
      0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 0,
    ],
    tom: [
      0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1,
      0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1,
    ],
    hat: [
      1, 0, 1, 0, 1, 0, 1, 1, 1, 0, 1, 0, 1, 0, 1, 1,
      1, 0, 1, 0, 1, 0, 1, 1, 1, 0, 1, 0, 1, 1, 1, 1,
    ],
    dudukBright: 0.92,
  },
};

export class SoundManager {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.bgmGain = null;
    this.muted = false;
    this.musicMuted = false;
    this.volume = 1;
    this.musicVolume = 0.55;
    this.musicPaused = false;
    this.desiredChapter = null;
    this.bgmTimer = null;
    this.bgmStep = 0;
    this.nextNoteTime = 0;
    this.ambienceNodes = null;
    this.ambienceChapter = 1;
    this.ambienceActive = false;
    this.ambienceBuf = null;
    this.unlockedOnce = false;
    this.lastAlarmAt = -10;
    if (typeof globalThis.window !== "undefined") {
      try {
        this.muted = globalThis.window.localStorage?.getItem(MUTE_KEY) === "1";
        this.musicMuted = globalThis.window.localStorage?.getItem(MUSIC_MUTE_KEY) === "1";
        const savedVol = Number.parseFloat(globalThis.window.localStorage?.getItem(VOLUME_KEY) ?? "");
        if (Number.isFinite(savedVol)) this.volume = Math.max(0, Math.min(1, savedVol));
        const savedMusicVol = Number.parseFloat(globalThis.window.localStorage?.getItem(MUSIC_VOLUME_KEY) ?? "");
        if (Number.isFinite(savedMusicVol)) this.musicVolume = Math.max(0, Math.min(1, savedMusicVol));
      } catch {
        // storage unavailable (private mode, sandboxed iframe): start unmuted
      }
    }
  }

  applyGain(param, value) {
    if (!param) return;
    if (this.ctx) {
      try {
        param.cancelScheduledValues(this.ctx.currentTime);
        param.setValueAtTime(value, this.ctx.currentTime);
      } catch { /* fallback below */ }
    }
    param.value = value;
  }

  setVolume(volume) {
    const v = Math.max(0, Math.min(1, Math.round(volume * 100) / 100));
    this.volume = v;
    if (v > 0 && this.muted) this.muted = false;
    if (v > 0) this.unlock();
    this.applyGain(this.master?.gain, this.muted ? 0 : v);
    this.syncAmbienceGain();
    try {
      localStorage.setItem(VOLUME_KEY, String(v));
      if (v > 0) localStorage.setItem(MUTE_KEY, "0");
    } catch { /* ignore */ }
  }

  stepVolume(delta) {
    this.setVolume(this.volume + delta);
  }

  setMuted(muted) {
    this.muted = muted;
    if (!muted && this.volume <= 0) {
      this.volume = 1;
      try { localStorage.setItem(VOLUME_KEY, "1"); } catch { /* ignore */ }
    }
    if (!muted) this.unlock();
    this.applyGain(this.master?.gain, muted ? 0 : this.volume);
    this.syncAmbienceGain();
    try {
      localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
    } catch {
      // not persisted; the toggle still applies to this session
    }
  }

  setMusicVolume(volume) {
    const v = Math.max(0, Math.min(1, Math.round(volume * 100) / 100));
    this.musicVolume = v;
    if (v > 0 && this.musicMuted) this.musicMuted = false;
    if (v > 0) this.unlock();
    this.applyGain(this.bgmGain?.gain, this.musicMuted ? 0 : v);
    try {
      localStorage.setItem(MUSIC_VOLUME_KEY, String(v));
      if (v > 0) localStorage.setItem(MUSIC_MUTE_KEY, "0");
    } catch { /* ignore */ }
  }

  stepMusicVolume(delta) {
    this.setMusicVolume(this.musicVolume + delta);
  }

  setMusicMuted(muted) {
    this.musicMuted = muted;
    if (!muted && this.musicVolume <= 0) {
      this.musicVolume = 0.55;
      try { localStorage.setItem(MUSIC_VOLUME_KEY, "0.55"); } catch { /* ignore */ }
    }
    if (!muted) this.unlock();
    this.applyGain(this.bgmGain?.gain, muted ? 0 : this.musicVolume);
    try {
      localStorage.setItem(MUSIC_MUTE_KEY, muted ? "1" : "0");
    } catch {
      // not persisted; the toggle still applies to this session
    }
  }

  setMusicPaused(paused) {
    this.musicPaused = paused;
    if (!paused && this.ctx) this.nextNoteTime = this.ctx.currentTime + 0.03;
    this.syncAmbienceGain();
  }

  onRunning() {
    if (!this.ctx || this.ctx.state !== "running") return;
    this.applyGain(this.master?.gain, this.muted ? 0 : this.volume);
    this.applyGain(this.bgmGain?.gain, this.musicMuted ? 0 : this.musicVolume);
    if (this.ambienceActive) {
      this.ensureAmbienceNodes();
      this.syncAmbienceGain();
    }
    if (this.bgmTimer !== null) {
      this.nextNoteTime = 0;
    }
  }

  ac() {
    try {
      const AudioCtx = globalThis.window?.AudioContext || globalThis.window?.webkitAudioContext;
      if (!AudioCtx) return null;
      if (!this.ctx || this.ctx.state === "closed") {
        this.ctx = new AudioCtx();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : this.volume;
        this.master.connect(this.ctx.destination);
        this.bgmGain = this.ctx.createGain();
        this.bgmGain.gain.value = this.musicMuted ? 0 : this.musicVolume;
        this.bgmGain.connect(this.master);
        this.ctx.onstatechange = () => {
          if (this.ctx?.state === "running") this.onRunning();
        };
      }
      if (this.ctx.state !== "running") {
        this.ctx.resume?.()?.then(() => this.onRunning()).catch(() => {});
      }
    } catch {
      this.ctx = null;
    }
    return this.ctx;
  }

  /** Returns a running AudioContext only when unmuted (prevents Safari queued burst on resume). */
  liveCtx() {
    if (this.muted) return null;
    const a = this.ac();
    return a && a.state === "running" ? a : null;
  }

  /** Unlocks/resumes WebAudio inside a user gesture (including Safari/WebKit 1-sample silent kick). */
  unlock() {
    const a = this.ac();
    if (!a) return;
    if (!this.unlockedOnce) {
      this.unlockedOnce = true;
      try {
        const buf = a.createBuffer(1, 1, 22050);
        const src = a.createBufferSource();
        src.buffer = buf;
        src.connect(a.destination);
        src.start(0);
      } catch { /* ignore */ }
    }
    if (a.state === "running") {
      this.onRunning();
    }
  }

  /** Starts or retunes the whisper-soft procedural Kond evening air / gorge breeze ambience bed. */
  startAmbience(chapter = 1) {
    this.ambienceChapter = chapter === 2 || chapter === 3 ? chapter : 1;
    this.ambienceActive = true;
    this.ensureAmbienceNodes();
    this.syncAmbienceGain();
  }

  stopAmbience() {
    this.ambienceActive = false;
    if (this.ambienceNodes) {
      const { src, lfo, gain, rainSrc, rainGain } = this.ambienceNodes;
      try {
        const stopAt = this.ctx ? this.ctx.currentTime + 0.12 : 0;
        if (this.ctx) {
          gain?.gain?.setTargetAtTime(0.0001, this.ctx.currentTime, 0.05);
          rainGain?.gain?.setTargetAtTime(0.0001, this.ctx.currentTime, 0.05);
        }
        src?.stop(stopAt);
        lfo?.stop(stopAt);
        rainSrc?.stop(stopAt);
      } catch { /* ignore already stopped */ }
      this.ambienceNodes = null;
    }
  }

  ensureAmbienceNodes() {
    const a = this.liveCtx();
    if (!a || this.ambienceNodes) return;
    if (!this.ambienceBuf) {
      const len = Math.floor(a.sampleRate * 3.0);
      const buf = a.createBuffer(1, len, a.sampleRate);
      const data = buf.getChannelData(0);
      // Soft pink-weighted noise (3-pole running average) for smooth warm evening breeze
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.015) * 1.4));
      }
      this.ambienceBuf = buf;
    }
    const src = a.createBufferSource();
    src.buffer = this.ambienceBuf;
    src.loop = true;

    const filter = a.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = 1.6;
    filter.frequency.value = 360;

    const lfo = a.createOscillator();
    const lfoGain = a.createGain();
    lfo.type = "sine";
    lfo.frequency.value = 0.14;
    lfoGain.gain.value = 85;
    lfo.connect(lfoGain).connect(filter.frequency);

    const gain = a.createGain();
    gain.gain.value = 0.0001;
    src.connect(filter).connect(gain).connect(this.master);
    src.start();
    lfo.start();

    // Gentle high-passed rain patter bed (fades in smoothly during Chapter 2 Kond Night rain)
    const rainSrc = a.createBufferSource();
    rainSrc.buffer = this.ambienceBuf;
    rainSrc.loop = true;
    rainSrc.playbackRate.value = 1.65;
    const rainHp = a.createBiquadFilter();
    rainHp.type = "highpass";
    rainHp.frequency.value = 2400;
    const rainLp = a.createBiquadFilter();
    rainLp.type = "lowpass";
    rainLp.frequency.value = 6200;
    const rainGain = a.createGain();
    rainGain.gain.value = 0.0001;
    rainSrc.connect(rainHp).connect(rainLp).connect(rainGain).connect(this.master);
    rainSrc.start();

    this.ambienceNodes = { src, filter, lfo, lfoGain, gain, rainSrc, rainGain };
  }

  syncAmbienceGain() {
    if (!this.ambienceNodes || !this.ctx) return;
    const ch = this.ambienceChapter;
    const targetFreq = ch === 3 ? 460 : (ch === 2 ? 290 : 360);
    const active = this.ambienceActive && !this.muted && !this.musicPaused;
    const targetGain = !active ? 0.0001 : (ch === 3 ? 0.032 : (ch === 2 ? 0.018 : 0.022));
    const targetRain = (active && ch === 2) ? 0.028 : 0.0001;
    const now = this.ctx.currentTime;
    this.ambienceNodes.filter.frequency.setTargetAtTime(targetFreq, now, 0.25);
    this.ambienceNodes.gain.gain.setTargetAtTime(targetGain, now, 0.18);
    if (this.ambienceNodes.rainGain) {
      this.ambienceNodes.rainGain.gain.setTargetAtTime(targetRain, now, 0.35);
    }
  }

  /** Starts or switches procedural chapter or boss groove (`1|2|3|"boss"|"bossEnraged"`). */
  startMusic(trackId = 1) {
    const key = BGM_TRACKS[trackId] ? trackId : 1;
    if (this.desiredChapter === key && this.bgmTimer !== null) return;
    this.stopMusic();
    this.desiredChapter = key;
    this.bgmStep = 0;
    this.nextNoteTime = 0;
    const track = BGM_TRACKS[key];
    // Lookahead scheduler keeps dhol percussion & duduk tight without setInterval jitter
    this.bgmTimer = setInterval(() => this.scheduleMusic(track), 40);
  }

  stopMusic() {
    if (this.bgmTimer !== null) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    this.desiredChapter = null;
    this.nextNoteTime = 0;
  }

  scheduleMusic(track) {
    if (!this.ctx || this.ctx.state !== "running" || this.muted || this.musicMuted || this.musicPaused) {
      this.nextNoteTime = 0;
      return;
    }
    const now = this.ctx.currentTime;
    const stepSec = track.stepMs / 1000;
    if (this.nextNoteTime <= 0 || now - this.nextNoteTime > 0.25) {
      this.nextNoteTime = now + 0.02;
    }
    while (this.nextNoteTime < now + 0.12) {
      this.tickMusic(track, this.nextNoteTime);
      this.nextNoteTime += stepSec;
    }
  }

  /** Warm apricot-wood Armenian duduk double-reed synth (sawtooth + sub triangle + formant + vibrato). */
  playDuduk(freq, dur, vol = 0.075, dest = null, at = null, { bright = 1, drone = false } = {}) {
    const a = this.liveCtx();
    if (!a) return;
    const t = at ?? a.currentTime;
    const safeDur = Math.max(0.08, dur);

    // Double-reed harmonic core (sawtooth reed + warm body triangle)
    const reed = a.createOscillator();
    reed.type = "sawtooth";
    const body = a.createOscillator();
    body.type = "triangle";

    if (drone) {
      reed.frequency.setValueAtTime(freq, t);
      body.frequency.setValueAtTime(freq * 0.5, t);
    } else {
      // Subtle upward grace-note scoop characteristic of Armenian duduk phrasing
      reed.frequency.setValueAtTime(freq * 0.968, t);
      reed.frequency.exponentialRampToValueAtTime(freq, t + Math.min(0.045, safeDur * 0.25));
      body.frequency.setValueAtTime(freq * 0.968, t);
      body.frequency.exponentialRampToValueAtTime(freq, t + Math.min(0.045, safeDur * 0.25));

      // Gentle expressive vibrato LFO ramping in after attack
      const lfo = a.createOscillator();
      const lfoGain = a.createGain();
      lfo.type = "sine";
      lfo.frequency.setValueAtTime(bright > 1.1 ? 6.2 : 5.3, t);
      lfoGain.gain.setValueAtTime(0.01, t);
      lfoGain.gain.linearRampToValueAtTime(freq * (bright > 1.1 ? 0.017 : 0.013), t + Math.min(0.11, safeDur * 0.45));
      lfo.connect(lfoGain);
      lfoGain.connect(reed.frequency);
      lfoGain.connect(body.frequency);
      lfo.start(t);
      lfo.stop(t + safeDur + 0.05);
    }

    // Warm apricot-wood resonant lowpass + gentle vocal formant peaking filter
    const lp = a.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime((drone ? 420 : 1280) * bright, t);
    lp.Q.value = drone ? 1.2 : 2.1;

    const formant = a.createBiquadFilter();
    formant.type = "peaking";
    formant.frequency.setValueAtTime(drone ? 280 : 860, t);
    formant.Q.value = 2.4;
    formant.gain.value = drone ? 3.5 : 5.5;

    const reedMix = a.createGain();
    reedMix.gain.value = drone ? 0.35 : 0.65;
    const bodyMix = a.createGain();
    bodyMix.gain.value = drone ? 0.75 : 0.55;

    const env = a.createGain();
    const attack = Math.min(drone ? 0.09 : 0.038, safeDur * 0.3);
    const release = Math.min(drone ? 0.16 : 0.085, safeDur * 0.35);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(Math.max(vol, 0.0002), t + attack);
    env.gain.setValueAtTime(Math.max(vol * 0.88, 0.0002), t + Math.max(attack, safeDur - release));
    env.gain.exponentialRampToValueAtTime(0.0001, t + safeDur);

    reed.connect(reedMix).connect(lp);
    body.connect(bodyMix).connect(lp);
    lp.connect(formant).connect(env).connect(dest ?? this.master);

    reed.start(t);
    body.start(t);
    reed.stop(t + safeDur + 0.04);
    body.stop(t + safeDur + 0.04);
  }

  tickMusic(track, at = null) {
    if (!this.ctx || this.ctx.state !== "running" || this.muted || this.musicMuted || this.musicPaused) return;
    const t = at ?? this.ctx.currentTime;
    const stepSec = track.stepMs / 1000;
    const i = this.bgmStep++ % track.bass.length;
    const bass = track.bass[i];
    const lead = track.lead?.[i];
    const duduk = track.duduk?.[i];
    const drone = track.drone?.[i];
    const dur = stepSec * 0.85;
    if (bass > 0) this.blip(bass, bass * 0.98, dur, "triangle", 0.085, this.bgmGain, t);
    if (lead > 0) this.blip(lead, lead, dur * 0.8, "sine", 0.042, this.bgmGain, t);
    if (Array.isArray(duduk)) {
      this.playDuduk(duduk[0], duduk[1] * stepSec * 0.96, 0.078, this.bgmGain, t, { bright: track.dudukBright ?? 1 });
    }
    if (Array.isArray(drone)) {
      this.playDuduk(drone[0], drone[1] * stepSec * 0.98, 0.048, this.bgmGain, t, { drone: true });
    }
    // Armenian dhol percussion routed strictly into bgmGain so B mute silences drums too
    if (track.kick?.[i]) this.blip(126, 38, 0.115, "triangle", 0.135, this.bgmGain, t);
    if (track.snare?.[i]) {
      this.blip(220, 108, 0.055, "triangle", 0.055, this.bgmGain, t);
      this.noise(0.065, 0.058, 1950, this.bgmGain, "bandpass", t);
    }
    if (track.tom?.[i]) {
      this.blip(185, 88, 0.085, "triangle", 0.085, this.bgmGain, t);
    }
    if (track.hat?.[i]) this.noise(0.032, 0.028, 6800, this.bgmGain, "highpass", t);
  }

  blip(f0, f1, dur, type = "square", vol = 0.15, dest = null, at = null) {
    const a = this.liveCtx();
    if (!a) return;
    const t = at ?? a.currentTime;
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(f0, 1), t);
    o.frequency.exponentialRampToValueAtTime(Math.max(f1, 1), t + dur);
    g.gain.setValueAtTime(Math.max(vol, 0.0001), t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest ?? this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  /** One second of white noise, generated once; each sound plays a random slice of it. */
  noiseBuffer(a) {
    if (!this.noiseBuf) {
      this.noiseBuf = a.createBuffer(1, a.sampleRate, a.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    return this.noiseBuf;
  }

  noise(dur, vol = 0.1, freq = 1000, dest = null, filterType = "bandpass", at = null) {
    const a = this.liveCtx();
    if (!a) return;
    const t = at ?? a.currentTime;
    const safeDur = Math.min(dur, 0.99);
    const src = a.createBufferSource();
    src.buffer = this.noiseBuffer(a);
    const filt = a.createBiquadFilter();
    filt.type = filterType;
    filt.frequency.value = Math.max(freq, 20);
    const g = a.createGain();
    g.gain.setValueAtTime(Math.max(vol, 0.0001), t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + safeDur);
    src.connect(filt).connect(g).connect(dest ?? this.master);
    src.start(t, Math.random() * Math.max(0, 1 - safeDur), safeDur);
  }

  swing() {
    this.noise(0.07, 0.09, 1400);
  }

  hit() {
    this.blip(220, 80, 0.09, "square", 0.18);
    this.noise(0.05, 0.14, 700);
  }

  heavyHit() {
    this.blip(130, 35, 0.18, "sawtooth", 0.28);
    this.noise(0.12, 0.22, 450);
  }

  /** Dense hollow wooden crack for baseball-bat strikes. */
  woodHit() {
    this.blip(340, 110, 0.085, "triangle", 0.24);
    this.blip(180, 75, 0.11, "square", 0.13);
    this.noise(0.06, 0.18, 950);
  }

  /** Crisp glass clink + blunt thud for melee bottle impacts. */
  bottleHit() {
    this.blip(1650, 920, 0.09, "sine", 0.14);
    this.blip(240, 70, 0.11, "triangle", 0.2);
    this.noise(0.07, 0.16, 2600);
  }

  /** Short cloth/collar clinch catch. */
  grab() {
    this.blip(160, 240, 0.06, "triangle", 0.14);
    this.noise(0.055, 0.12, 900);
  }

  /** Shoulder-throw whoosh + heavy launch thump. */
  grabThrow() {
    this.noise(0.14, 0.17, 1100);
    this.blip(210, 62, 0.18, "triangle", 0.24);
  }

  /** Heavy crowd bowling collision punch. */
  bowling() {
    this.blip(150, 38, 0.2, "sawtooth", 0.26);
    this.blip(290, 95, 0.12, "triangle", 0.16);
    this.noise(0.12, 0.22, 550);
  }

  clang() {
    const a = this.liveCtx();
    if (!a) return;
    const now = a.currentTime;

    // Dual ringing metallic tones
    for (const freq of [840, 1420]) {
      const osc = a.createOscillator();
      const gain = a.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.92, now + 0.22);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      osc.connect(gain).connect(this.master);
      osc.start(now);
      osc.stop(now + 0.24);
    }
    // High-frequency metallic scrape transient
    this.noise(0.06, 0.15, 3200);
  }

  gunshot() {
    const a = this.liveCtx();
    if (!a) return;
    const now = a.currentTime;

    // Sub kick punch
    const osc = a.createOscillator();
    const gain = a.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(170, now);
    osc.frequency.exponentialRampToValueAtTime(30, now + 0.24);
    gain.gain.setValueAtTime(0.35, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    osc.connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.26);

    // Explosive crackle noise
    this.noise(0.18, 0.28, 1800);
  }

  crateBreak() {
    this.blip(140, 45, 0.16, "triangle", 0.2);
    this.noise(0.14, 0.24, 600);
    this.noise(0.08, 0.16, 1200);
  }

  glassBreak() {
    const a = this.liveCtx();
    if (!a) return;
    const now = a.currentTime;
    for (const freq of [2200, 3400, 4100]) {
      const osc = a.createOscillator();
      const gain = a.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.7, now + 0.18);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      osc.connect(gain).connect(this.master);
      osc.start(now);
      osc.stop(now + 0.2);
    }
    this.noise(0.12, 0.18, 3800);
  }

  coin() {
    const a = this.liveCtx();
    if (!a) return;
    const now = a.currentTime;
    // B5 (987Hz) then E6 (1318Hz) arcade chime
    const tones = [{ f: 987, t: 0, d: 0.09 }, { f: 1318, t: 0.08, d: 0.24 }];
    for (const tone of tones) {
      const osc = a.createOscillator();
      const gain = a.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(tone.f, now + tone.t);
      gain.gain.setValueAtTime(0.18, now + tone.t);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + tone.t + tone.d);
      osc.connect(gain).connect(this.master);
      osc.start(now + tone.t);
      osc.stop(now + tone.t + tone.d + 0.02);
    }
  }

  super() {
    this.blip(120, 480, 0.35, "sawtooth", 0.25);
    this.blip(300, 60, 0.45, "triangle", 0.3);
    this.noise(0.35, 0.25, 800);
  }

  hurt() {
    this.blip(170, 70, 0.16, "sawtooth", 0.14);
  }

  ko() {
    this.blip(320, 40, 0.45, "triangle", 0.22);
    this.noise(0.2, 0.12, 300);
  }

  pickup() {
    this.blip(440, 990, 0.14, "sine", 0.16);
  }

  wave() {
    this.blip(330, 660, 0.25, "triangle", 0.13);
  }

  /** Punchy 3rd-hit J·J·J hook & Sprint Blitz finisher accent. */
  comboFinisher() {
    const a = this.liveCtx();
    if (!a) return;
    const now = a.currentTime;
    this.blip(260, 52, 0.21, "sawtooth", 0.27, this.master, now);
    this.blip(640, 290, 0.11, "triangle", 0.16, this.master, now);
    this.noise(0.11, 0.22, 1250, this.master, "bandpass", now);
  }

  /** Cinematic sub-bass time-drop on final-wave & boss KO slow-motion. */
  koSlowMo(isBoss = false) {
    const a = this.liveCtx();
    if (!a) return;
    const now = a.currentTime;
    const dur = isBoss ? 0.72 : 0.5;
    this.blip(isBoss ? 128 : 108, 26, dur, "sine", isBoss ? 0.36 : 0.3, this.master, now);
    this.blip(isBoss ? 220 : 185, 42, dur * 0.75, "triangle", 0.2, this.master, now);
    this.noise(dur * 0.65, 0.18, 420, this.master, "lowpass", now);
    if (isBoss) {
      this.playDuduk(220, 0.55, 0.11, this.master, now + 0.05, { bright: 1.2 });
    }
  }

  /** Boss enrage phase-2 sting: low growl swell + tense Hijaz duduk flare + dhol flam. */
  enrageRoar() {
    const a = this.liveCtx();
    if (!a) return;
    const now = a.currentTime;
    this.blip(78, 155, 0.24, "sawtooth", 0.22, this.master, now);
    this.blip(155, 58, 0.3, "sawtooth", 0.2, this.master, now + 0.22);
    this.playDuduk(466.2, 0.42, 0.12, this.master, now + 0.04, { bright: 1.4 });
    this.blip(135, 42, 0.14, "triangle", 0.26, this.master, now);
    this.blip(135, 42, 0.16, "triangle", 0.28, this.master, now + 0.11);
  }

  /** Crisp clinch escape / shove break sound. */
  grabBreak() {
    this.noise(0.08, 0.14, 1300);
    this.blip(190, 82, 0.09, "triangle", 0.14);
  }

  /** Bright high-harmonic steel ring for perfect lid parries & bullet ricochets. */
  parry() {
    const a = this.liveCtx();
    if (!a) return;
    const now = a.currentTime;
    const tones = [
      { f0: 1180, f1: 1240, d: 0.28, v: 0.2 },
      { f0: 1780, f1: 1860, d: 0.24, v: 0.16 },
      { f0: 2640, f1: 2480, d: 0.18, v: 0.12 },
    ];
    for (const tone of tones) {
      const osc = a.createOscillator();
      const gain = a.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(tone.f0, now);
      osc.frequency.exponentialRampToValueAtTime(tone.f1, now + tone.d);
      gain.gain.setValueAtTime(tone.v, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + tone.d);
      osc.connect(gain).connect(this.master);
      osc.start(now);
      osc.stop(now + tone.d + 0.02);
    }
    this.blip(340, 140, 0.09, "triangle", 0.22, this.master, now);
    this.noise(0.07, 0.18, 4200, this.master, "highpass", now);
  }

  /** Hollow galvanized steel thwack & rattle when kicking a street trash bin. */
  binKick() {
    const a = this.liveCtx();
    if (!a) return;
    const now = a.currentTime;
    this.blip(185, 68, 0.16, "triangle", 0.26, this.master, now);
    this.blip(540, 410, 0.14, "square", 0.11, this.master, now);
    this.blip(910, 740, 0.11, "sine", 0.12, this.master, now + 0.03);
    this.noise(0.11, 0.19, 1850, this.master, "bandpass", now);
  }

  /** Crisp dry click/creak cue warning that the held weapon has 1 charge or round left. */
  weaponLow() {
    const a = this.liveCtx();
    if (!a) return;
    const now = a.currentTime;
    this.blip(1480, 920, 0.045, "triangle", 0.12, this.master, now);
    this.blip(980, 620, 0.055, "sine", 0.09, this.master, now + 0.05);
  }

  /** Classic twin-tone parked Lada car alarm (throttled so rapid gunfire never stacks sirens). */
  carAlarm() {
    const a = this.liveCtx();
    if (!a) return;
    const now = a.currentTime;
    if (now - this.lastAlarmAt < 1.35) return;
    this.lastAlarmAt = now;
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.42;
      this.blip(880, 920, 0.14, "square", 0.08, this.master, t);
      this.blip(660, 640, 0.14, "square", 0.07, this.master, t + 0.16);
    }
  }

  /** Hot charcoal mangal sear + crackling ember pop when slamming an enemy into the shawarma grill. */
  sizzle() {
    const a = this.liveCtx();
    if (!a) return;
    const now = a.currentTime;
    this.noise(0.36, 0.24, 3400, this.master, "bandpass", now);
    this.noise(0.24, 0.16, 5600, this.master, "highpass", now + 0.04);
    this.blip(190, 64, 0.15, "triangle", 0.24, this.master, now);
    this.blip(980, 520, 0.07, "sine", 0.09, this.master, now + 0.08);
  }

  /** Procedural dual-formant vocal combat kiai ("HAA!") layered on finishers & blitz tackles. */
  voiceKiai(pitch = 1) {
    const a = this.liveCtx();
    if (!a) return;
    const now = a.currentTime;
    const dur = 0.16;
    const osc = a.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(148 * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(215 * pitch, now + 0.045);
    osc.frequency.exponentialRampToValueAtTime(118 * pitch, now + dur);

    // Dual parallel vowel formants shaping an energetic "AH!" shout
    const f1 = a.createBiquadFilter();
    f1.type = "bandpass";
    f1.frequency.setValueAtTime(760, now);
    f1.Q.value = 5.5;
    const f2 = a.createBiquadFilter();
    f2.type = "bandpass";
    f2.frequency.setValueAtTime(1280, now);
    f2.Q.value = 6.5;

    const env = a.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.18, now + 0.018);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(f1).connect(env);
    osc.connect(f2).connect(env);
    env.connect(this.master);
    osc.start(now);
    osc.stop(now + dur + 0.02);
    this.noise(0.09, 0.06, 2200, this.master, "bandpass", now);
  }

  /** Heroic rising formant cry layered beneath Davo's ԿԱՅԾԱԿ Lightning Super. */
  voiceSuper() {
    const a = this.liveCtx();
    if (!a) return;
    const now = a.currentTime;
    const dur = 0.34;
    const osc = a.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(310, now + 0.14);
    osc.frequency.exponentialRampToValueAtTime(235, now + dur);

    const f1 = a.createBiquadFilter();
    f1.type = "bandpass";
    f1.frequency.setValueAtTime(840, now);
    f1.Q.value = 4.5;
    const f2 = a.createBiquadFilter();
    f2.type = "bandpass";
    f2.frequency.setValueAtTime(1580, now);
    f2.Q.value = 6;

    const env = a.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.22, now + 0.03);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(f1).connect(env);
    osc.connect(f2).connect(env);
    env.connect(this.master);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  /** Exhilarating ascending arcade triad + shimmer when hitting ×5 / ×10 / ×15 style milestones. */
  voiceMilestone(tier = 1) {
    const a = this.liveCtx();
    if (!a) return;
    const now = a.currentTime;
    const base = tier >= 3 ? 587.3 : tier === 2 ? 523.3 : 440;
    const ratios = [1, 1.25, 1.5, 2];
    ratios.forEach((r, i) => {
      this.blip(base * r, base * r * 1.02, 0.13, "triangle", 0.12, this.master, now + i * 0.045);
    });
  }

  /** Pressurized fire hydrant cap pop + surging cyan water geyser spray. */
  waterJet() {
    const a = this.liveCtx();
    if (!a) return;
    const now = a.currentTime;
    // Metallic cap snap
    this.blip(320, 1080, 0.07, "triangle", 0.2, this.master, now);
    this.blip(680, 140, 0.09, "sine", 0.18, this.master, now + 0.02);
    // Filtered pressurized water roar
    const dur = 0.65;
    const len = Math.floor(a.sampleRate * dur);
    const buf = a.createBuffer(1, len, a.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = a.createBufferSource();
    src.buffer = buf;
    const bp = a.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = 1.4;
    bp.frequency.setValueAtTime(1100, now);
    bp.frequency.exponentialRampToValueAtTime(2600, now + 0.16);
    bp.frequency.exponentialRampToValueAtTime(1450, now + dur);
    const env = a.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.24, now + 0.04);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(bp).connect(env).connect(this.master);
    src.start(now);
    src.stop(now + dur + 0.02);
  }

  /** Heavy volcanic tuff brick crunch + crumbling stone pebbles (Tuff Brick melee/throw & Guard Break). */
  stoneImpact(guardBreak = false) {
    const a = this.liveCtx();
    if (!a) return;
    const now = a.currentTime;
    // Deep low rocky thud
    this.blip(guardBreak ? 145 : 120, 42, 0.16, "triangle", guardBreak ? 0.34 : 0.28, this.master, now);
    // Crisp gritty tuff shatter noise bursts
    this.noise(0.14, guardBreak ? 0.28 : 0.22, 950, this.master, "bandpass", now);
    this.noise(0.18, 0.16, 2200, this.master, "highpass", now + 0.03);
    if (guardBreak) {
      // Metallic lid ring shattering open under the tuff stone
      this.blip(780, 310, 0.14, "sawtooth", 0.14, this.master, now + 0.01);
      this.blip(1420, 520, 0.11, "triangle", 0.12, this.master, now + 0.025);
    }
  }

  /** Crisp wooden bat homerun crack + rising air-launch whistle swoosh. */
  homerunCrack() {
    const a = this.liveCtx();
    if (!a) return;
    const now = a.currentTime;
    // Sharp wooden sweet-spot crack
    this.blip(540, 175, 0.09, "triangle", 0.32, this.master, now);
    this.blip(1180, 420, 0.06, "square", 0.16, this.master, now);
    this.noise(0.08, 0.24, 1650, this.master, "bandpass", now);
    // Rising cartoon-arcade launch whistle
    this.blip(340, 980, 0.22, "sine", 0.14, this.master, now + 0.045);
  }

  /** Deep pavement sub-bass heel impact thud for Ground Stomp (OTG). */
  stompThud() {
    const a = this.liveCtx();
    if (!a) return;
    const now = a.currentTime;
    this.blip(135, 36, 0.17, "sine", 0.36, this.master, now);
    this.blip(220, 68, 0.1, "triangle", 0.2, this.master, now);
    this.noise(0.09, 0.18, 620, this.master, "lowpass", now);
  }
}

export const sfx = new SoundManager();
