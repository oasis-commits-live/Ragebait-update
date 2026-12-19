import gymnopedie from "./music/gymnopedie-1.mp3";

type Preset = { filter: number; gain: number; hum: number };

const ZONE_PRESETS: Preset[] = [
  { filter: 380, gain: 0.05, hum: 0.02 },
  { filter: 280, gain: 0.03, hum: 0.008 },
  { filter: 950, gain: 0.07, hum: 0 },
  { filter: 650, gain: 0.065, hum: 0.012 },
  { filter: 1300, gain: 0.035, hum: 0 },
  // Street, building site, bare concrete shell, rooftop, client's quiet building.
  { filter: 1500, gain: 0.08, hum: 0 },
  { filter: 1100, gain: 0.07, hum: 0.01 },
  { filter: 700, gain: 0.05, hum: 0 },
  { filter: 1800, gain: 0.06, hum: 0 },
  { filter: 320, gain: 0.02, hum: 0.004 },
];

/**
 * The music: Satie's first Gymnopédie (see ./music/CREDITS.md), slow and
 * unbothered, under a game that is neither. Its level at full volume sits well
 * under the work, so a creak in the glass is always heard over the piano.
 */
const MUSIC_LEVEL = 0.42;
/** A breath of silence between one playing of the piece and the next. */
const MUSIC_GAP_MS = 8000;
/**
 * How the game's state shapes the music. A breakage only dips it: the piece
 * carrying on, indifferent, is the point. The ending has its own score.
 */
export type MusicMood = "play" | "paused" | "break" | "ending";
const MOOD: Record<MusicMood, { level: number; fade: number }> = {
  play: { level: 1, fade: 1.2 },
  paused: { level: 0.45, fade: 0.4 },
  break: { level: 0.3, fade: 0.08 },
  ending: { level: 0, fade: 1.4 },
};

/** Procedural Web Audio sound design. Everything is synthesised; nothing blocks gameplay. */
class AudioEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private ambientFilter!: BiquadFilterNode;
  private ambientGain!: GainNode;
  private humGain!: GainNode;
  private windGain!: GainNode;
  private windFilter!: BiquadFilterNode;
  private noise!: AudioBuffer;
  private muted = false;
  private lastCreak = 0;
  private lastTap = 0;
  private lastHorn = 0;
  private lastBeep = 0;
  private lastWarn = 0;
  private music: HTMLAudioElement | null = null;
  private musicGain!: GainNode;
  private moodGain!: GainNode;
  private musicVolume = 0.6;
  private mood: MusicMood = "play";
  /** Waiting out the silence between playings. */
  private musicGap = 0;
  /** The ending's fade-out, then a stop. */
  private musicStop = 0;

  ensure() {
    if (!this.ctx) {
      try {
        this.build();
      } catch {
        this.ctx = null;
        return;
      }
    }
    if (this.ctx && this.ctx.state === "suspended") void this.ctx.resume();
    this.syncMusic();
  }

  private build() {
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    this.master.connect(ctx.destination);

    const length = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;

    const ambient = ctx.createBufferSource();
    ambient.buffer = this.noise;
    ambient.loop = true;
    this.ambientFilter = ctx.createBiquadFilter();
    this.ambientFilter.type = "lowpass";
    this.ambientFilter.frequency.value = 380;
    this.ambientGain = ctx.createGain();
    this.ambientGain.gain.value = 0.05;
    ambient.connect(this.ambientFilter).connect(this.ambientGain).connect(this.master);
    ambient.start();

    const hum = ctx.createOscillator();
    hum.frequency.value = 58;
    this.humGain = ctx.createGain();
    this.humGain.gain.value = 0.02;
    hum.connect(this.humGain).connect(this.master);
    hum.start();

    const wind = ctx.createBufferSource();
    wind.buffer = this.noise;
    wind.loop = true;
    wind.playbackRate.value = 0.7;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = "bandpass";
    this.windFilter.frequency.value = 420;
    this.windFilter.Q.value = 0.8;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    wind.connect(this.windFilter).connect(this.windGain).connect(this.master);
    wind.start();

    this.buildMusic(ctx);
  }

  /**
   * Streamed from an audio element (three minutes decoded up front would be
   * tens of megabytes), and routed through the mix so mute and ducking apply.
   */
  private buildMusic(ctx: AudioContext) {
    const el = new Audio(gymnopedie);
    el.preload = "auto";
    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = MUSIC_LEVEL * this.musicVolume;
    this.moodGain = ctx.createGain();
    this.moodGain.gain.value = MOOD[this.mood].level;
    ctx.createMediaElementSource(el).connect(this.moodGain).connect(this.musicGain).connect(this.master);
    el.addEventListener("ended", () => {
      window.clearTimeout(this.musicGap);
      this.musicGap = window.setTimeout(() => {
        this.musicGap = 0;
        el.currentTime = 0;
        this.syncMusic();
      }, MUSIC_GAP_MS);
    });
    // Nobody wants a piano playing in a tab they have left.
    document.addEventListener("visibilitychange", () => this.syncMusic());
    this.music = el;
  }

  /** Plays or holds the music to match mute, volume, mood and the tab's visibility. */
  private syncMusic() {
    const el = this.music;
    if (!el) return;
    if (this.mood === "ending") {
      // Let the fade run its course under the ending's own score, then stop.
      if (!this.musicStop) this.musicStop = window.setTimeout(() => el.pause(), 6000);
      return;
    }
    const hold = this.muted || this.musicVolume <= 0 || document.hidden || this.musicGap !== 0;
    if (hold) {
      if (!el.paused) el.pause();
      return;
    }
    if (el.paused) void el.play().catch(() => undefined);
  }

  /** 0 to 1, from the settings. */
  setMusicVolume(volume: number) {
    this.musicVolume = Math.max(0, Math.min(1, volume));
    if (this.ctx && this.music) {
      this.musicGain.gain.setTargetAtTime(MUSIC_LEVEL * this.musicVolume, this.ctx.currentTime, 0.1);
    }
    this.syncMusic();
  }

  setMusicMood(mood: MusicMood) {
    if (mood === this.mood) return;
    const was = this.mood;
    this.mood = mood;
    const el = this.music;
    if (this.ctx && el) {
      const m = MOOD[mood];
      const t = this.ctx.currentTime;
      this.moodGain.gain.cancelScheduledValues(t);
      // After the ending, the piece starts again from its first bar, rising from silence.
      if (was === "ending") {
        window.clearTimeout(this.musicStop);
        this.musicStop = 0;
        el.currentTime = 0;
        window.clearTimeout(this.musicGap);
        this.musicGap = 0;
        this.moodGain.gain.setValueAtTime(0, t);
      }
      this.moodGain.gain.setTargetAtTime(m.level, t, m.fade);
    }
    this.syncMusic();
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.ctx) this.master.gain.setTargetAtTime(muted ? 0 : 0.9, this.ctx.currentTime, 0.05);
    this.syncMusic();
  }

  setZone(index: number) {
    if (!this.ctx) return;
    const p = ZONE_PRESETS[index] ?? ZONE_PRESETS[0];
    const t = this.ctx.currentTime;
    this.ambientFilter.frequency.setTargetAtTime(p.filter, t, 0.8);
    this.ambientGain.gain.setTargetAtTime(p.gain, t, 0.8);
    this.humGain.gain.setTargetAtTime(p.hum, t, 0.8);
  }

  setWind(strength: number) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.windGain.gain.setTargetAtTime(Math.min(1, strength) * 0.24, t, 0.15);
    this.windFilter.frequency.setTargetAtTime(300 + strength * 600, t, 0.2);
  }

  private burst(duration: number, type: BiquadFilterType, freq: number, gain: number, when = 0) {
    const ctx = this.ctx;
    if (!ctx || this.muted) return;
    const start = ctx.currentTime + when;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    const env = ctx.createGain();
    env.gain.setValueAtTime(gain, start);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    src.connect(filter).connect(env).connect(this.master);
    src.start(start, Math.random() * 1.5, duration + 0.05);
  }

  private tone(
    freq: number,
    duration: number,
    gain: number,
    type: OscillatorType = "sine",
    when = 0,
    endFreq?: number,
  ) {
    const ctx = this.ctx;
    if (!ctx || this.muted) return;
    const start = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, start + duration);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(gain, start + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(env).connect(this.master);
    osc.start(start);
    osc.stop(start + duration + 0.05);
  }

  footstep(weight = 1) {
    this.burst(0.09, "lowpass", 450 + Math.random() * 300, 0.14 * weight);
    this.tone(68 + Math.random() * 12, 0.08, 0.05 * weight);
  }

  /** Soft contact that does no damage, so the player still hears the touch. */
  tap(speed: number) {
    if (!this.ctx || this.ctx.currentTime - this.lastTap < 0.06) return;
    this.lastTap = this.ctx.currentTime;
    const g = Math.min(0.08, 0.02 + speed * 0.06);
    this.tone(2300 + Math.random() * 900, 0.35, g);
    this.tone(3900 + Math.random() * 600, 0.22, g * 0.6);
  }

  impact(severity: number) {
    const g = Math.min(0.4, 0.08 + severity / 70);
    this.burst(0.14, "lowpass", 320, g);
    this.tone(1850, 0.7, g * 0.5);
    this.tone(3120, 0.5, g * 0.35);
    this.tone(4630, 0.35, g * 0.25);
  }

  crack(severity: number) {
    const clicks = 3 + Math.min(10, Math.floor(severity / 6));
    for (let i = 0; i < clicks; i++) {
      const when = i * 0.014 + Math.random() * 0.03;
      this.burst(
        0.015 + Math.random() * 0.025,
        "highpass",
        2500 + Math.random() * 3500,
        0.16,
        when,
      );
    }
    this.tone(5200, 0.18, 0.05, "triangle", 0, 1700);
  }

  creak(amount: number) {
    if (!this.ctx || this.ctx.currentTime - this.lastCreak < 0.8) return;
    this.lastCreak = this.ctx.currentTime;
    const g = Math.min(0.022, 0.014 * amount);
    this.tone(240 + Math.random() * 40, 0.28, g, "triangle", 0, 185);
    this.burst(0.18, "bandpass", 900 + Math.random() * 300, g * 0.7);
  }

  /** Critically weakened glass under load: faint, dry ticks that thicken as it nears breaking. */
  stress(level: number) {
    if (!this.ctx) return;
    const ticks = 1 + Math.round(level * 3);
    for (let i = 0; i < ticks; i++) {
      this.burst(
        0.012,
        "highpass",
        4200 + Math.random() * 2400,
        0.05 + level * 0.06,
        i * 0.05 + Math.random() * 0.03,
      );
    }
    this.tone(6100 + Math.random() * 900, 0.08, 0.012 + level * 0.012, "sine", 0.02);
  }

  shatter() {
    this.burst(1.1, "highpass", 1700, 0.5);
    this.burst(0.35, "lowpass", 420, 0.4);
    for (let i = 0; i < 30; i++) {
      this.tone(
        2400 + Math.random() * 4800,
        0.1 + Math.random() * 0.35,
        0.03 + Math.random() * 0.05,
        "sine",
        Math.random() * 1.1,
      );
    }
  }

  /** Two-tone crane horn, rate-limited so the telegraph never becomes noise. */
  horn(volume = 1) {
    if (!this.ctx || this.ctx.currentTime - this.lastHorn < 1.6) return;
    this.lastHorn = this.ctx.currentTime;
    const g = 0.05 * volume;
    this.tone(330, 0.32, g, "square");
    this.tone(262, 0.42, g, "square", 0.34);
  }

  /** Rising rumble a second before a fan surge. */
  gustWarning(volume = 1) {
    if (!this.ctx || this.ctx.currentTime - this.lastWarn < 2.5) return;
    this.lastWarn = this.ctx.currentTime;
    this.tone(70, 1.1, 0.06 * volume, "sawtooth", 0, 140);
    this.burst(1.0, "bandpass", 600, 0.05 * volume);
    this.tone(880, 0.12, 0.03 * volume, "triangle", 0.05);
    this.tone(880, 0.12, 0.03 * volume, "triangle", 0.3);
  }

  /** A hand slipping off the edge: a squeak and a short gasp of air. */
  slip() {
    this.tone(1400, 0.16, 0.05, "triangle", 0, 700);
    this.burst(0.3, "bandpass", 1800, 0.08);
  }

  /** Low whoosh when time slows. */
  slowdown() {
    this.tone(220, 0.9, 0.05, "sine", 0, 55);
    this.burst(0.7, "lowpass", 260, 0.12);
  }

  /** One ratchet tooth of a manual mechanism: a pedal pump, a crank, a latch. */
  clank(level = 1) {
    this.burst(0.07, "highpass", 2600, 0.09 * level);
    this.tone(180 + level * 40, 0.09, 0.05 * level, "square");
  }

  /** Two short warning beeps: a lift about to move, a vehicle about to cross. */
  beep(volume = 1) {
    if (!this.ctx || this.ctx.currentTime - this.lastBeep < 0.9) return;
    this.lastBeep = this.ctx.currentTime;
    this.tone(1180, 0.12, 0.04 * volume, "square");
    this.tone(1180, 0.12, 0.04 * volume, "square", 0.22);
  }

  /** Heavy machinery starting or stopping: a motor whine and a thud. */
  motor(start: boolean) {
    this.burst(0.25, "lowpass", 180, 0.2);
    this.tone(start ? 90 : 160, 0.5, 0.05, "sawtooth", 0, start ? 160 : 70);
  }

  private score: OscillatorNode[] = [];
  private scoreBus: GainNode | null = null;

  /**
   * The ending: a slow, quiet progression under the storyboards and the
   * window, with the site noise ducked away beneath it.
   */
  endingScore(seconds: number) {
    const ctx = this.ctx;
    if (!ctx) return;
    this.stopScore();
    const t0 = ctx.currentTime + 0.3;
    const bus = ctx.createGain();
    bus.gain.value = 1;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 1500;
    bus.connect(filter).connect(this.master);
    this.scoreBus = bus;
    // F, A minor, D minor, B flat, then home to F with the fifth on top.
    const chords = [
      [174.6, 220.0, 261.6],
      [220.0, 261.6, 329.6],
      [146.8, 174.6, 220.0],
      [116.5, 233.1, 293.7, 349.2],
      [174.6, 261.6, 349.2, 523.3],
    ];
    const len = seconds / chords.length;
    chords.forEach((chord, i) => {
      const start = t0 + i * len;
      const end = start + len + 1.6;
      chord.forEach((f, k) => {
        for (const detune of [-4, 4]) {
          const osc = ctx.createOscillator();
          osc.type = k === 0 ? "triangle" : "sine";
          osc.frequency.value = f;
          osc.detune.value = detune;
          const env = ctx.createGain();
          const peak = (k === 0 ? 0.03 : 0.018) * (i === chords.length - 1 ? 1.2 : 1);
          env.gain.setValueAtTime(0.0001, start);
          env.gain.exponentialRampToValueAtTime(peak, start + 1.8);
          env.gain.setValueAtTime(peak, end - 2.2);
          env.gain.exponentialRampToValueAtTime(0.0001, end);
          osc.connect(env).connect(bus);
          osc.start(start);
          osc.stop(end + 0.05);
          this.score.push(osc);
        }
      });
    });
    const t = ctx.currentTime;
    this.ambientGain.gain.setTargetAtTime(0.012, t, 2);
    this.humGain.gain.setTargetAtTime(0.003, t, 2);
    this.windGain.gain.setTargetAtTime(0, t, 1);
  }

  stopScore() {
    const ctx = this.ctx;
    if (!ctx) return;
    this.scoreBus?.gain.setTargetAtTime(0, ctx.currentTime, 0.25);
    const playing = this.score;
    this.score = [];
    for (const osc of playing) {
      try {
        osc.stop(ctx.currentTime + 1);
      } catch {
        // Already stopped.
      }
    }
  }

  /** A storyboard panel turning over: a dry paper flick. */
  paper() {
    this.burst(0.05, "highpass", 2600, 0.05);
    this.burst(0.14, "bandpass", 700, 0.025, 0.03);
  }

  /** The channel clamps engage: a soft thunk and a bright confirmation chord. */
  install() {
    this.burst(0.18, "lowpass", 260, 0.25);
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 1.4 - i * 0.15, 0.05, "sine", i * 0.09));
  }
}

export const audio = new AudioEngine();
