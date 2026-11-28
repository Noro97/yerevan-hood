const MUTE_KEY = "yerevan-hood.muted";
const MUSIC_MUTE_KEY = "yerevan-hood.musicMuted";

// Compact 16-step procedural chapter grooves (frequencies in Hz, 0 = rest) + Armenian dhol percussion:
// Ch.1 Dusk (Phrygian/Hijaz Kond yard), Ch.2 Night (Market synth bass), Ch.3 Dawn (Gorge boss push).
const CHAPTER_TRACKS = {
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
    this.lastAlarmAt = -10;
    try {
      this.muted = localStorage.getItem(MUTE_KEY) === "1";
      this.musicMuted = localStorage.getItem(MUSIC_MUTE_KEY) === "1";
    } catch {
      // storage unavailable (private mode, sandboxed iframe): start unmuted
    }
  }

  setVolume(volume) {
    this.volume = volume;
    if (this.master) this.master.gain.value = this.muted ? 0 : volume;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : this.volume;
    try {
      localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
    } catch {
      // not persisted; the toggle still applies to this session
    }
  }

  setMusicVolume(volume) {
    this.musicVolume = volume;
    if (this.bgmGain) this.bgmGain.gain.value = this.musicMuted ? 0 : volume;
  }

  setMusicMuted(muted) {
    this.musicMuted = muted;
    if (this.bgmGain) this.bgmGain.gain.value = muted ? 0 : this.musicVolume;
    try {
      localStorage.setItem(MUSIC_MUTE_KEY, muted ? "1" : "0");
    } catch {
      // not persisted; the toggle still applies to this session
    }
  }

  setMusicPaused(paused) {
    this.musicPaused = paused;
    if (!paused && this.ctx) this.nextNoteTime = this.ctx.currentTime + 0.03;
  }

  ac() {
    try {
      if (!this.ctx) {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : this.volume;
        this.master.connect(this.ctx.destination);
        this.bgmGain = this.ctx.createGain();
        this.bgmGain.gain.value = this.musicMuted ? 0 : this.musicVolume;
        this.bgmGain.connect(this.master);
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume()?.catch(() => {});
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

  unlock() {
    this.ac();
  }

  /** Starts or switches the procedural chapter groove without allocating AudioContext before unlock(). */
  startMusic(chapter = 1) {
    const ch = CHAPTER_TRACKS[chapter] ? chapter : 1;
    if (this.desiredChapter === ch && this.bgmTimer !== null) return;
    this.stopMusic();
    this.desiredChapter = ch;
    this.bgmStep = 0;
    this.nextNoteTime = 0;
    const track = CHAPTER_TRACKS[ch];
    // Lookahead scheduler keeps dhol percussion tight without setInterval jitter or tab-resume bursts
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

  tickMusic(track, at = null) {
    if (!this.ctx || this.ctx.state !== "running" || this.muted || this.musicMuted || this.musicPaused) return;
    const t = at ?? this.ctx.currentTime;
    const i = this.bgmStep++ % track.bass.length;
    const bass = track.bass[i];
    const lead = track.lead[i];
    const dur = (track.stepMs / 1000) * 0.85;
    if (bass > 0) this.blip(bass, bass * 0.98, dur, "triangle", 0.08, this.bgmGain, t);
    if (lead > 0) this.blip(lead, lead, dur * 0.8, "sine", 0.042, this.bgmGain, t);
    // Armenian dhol percussion routed strictly into bgmGain so B mute silences drums too
    if (track.kick?.[i]) this.blip(118, 40, 0.11, "triangle", 0.12, this.bgmGain, t);
    if (track.snare?.[i]) {
      this.blip(210, 105, 0.055, "triangle", 0.05, this.bgmGain, t);
      this.noise(0.065, 0.055, 1900, this.bgmGain, "bandpass", t);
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
}

export const sfx = new SoundManager();
