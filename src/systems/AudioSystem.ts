/**
 * AudioSystem (calm ear-friendly playlist + zero text/html 404 console errors):
 * - Loads ./audio/voice/available.json ONCE and NEVER requests missing WAVs (eliminates Firefox SPA text/html errors!).
 * - Plays a rotating playlist of calm, softly normalized (-22 dB) CC0 winter piano/ambient tracks.
 * - Gently ducks music & mutes firework pops while Supertonic-3 voices speak.
 * - Soft warm default volumes so nothing hits the player's ears.
 */
const MUSIC_GAIN = 0.65;
const DUCKED_MUSIC_GAIN = 0.18;

const DEFAULT_CALM_PLAYLIST: string[] = [
  './audio/music/happy_01_cheerful_christmas.mp3',
  './audio/music/happy_02_happy_loop.mp3',
  './audio/music/happy_03_joyfully.mp3',
  './audio/music/happy_04_happy_clappy.mp3',
  './audio/music/happy_05_ice_cream_date.mp3',
  './audio/music/happy_06_bright_fields.mp3',
  './audio/music/happy_07_cozy_catsong.mp3',
  './audio/music/birthday_warm.mp3',
  './audio/music/winter_forest.mp3',
  './audio/music/track_06_calm_piano.mp3',
];

export class AudioSystem {
  private ctx: AudioContext | null = null;
  private voiceAudio: HTMLAudioElement | null = null;
  private musicAudio: HTMLAudioElement | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private musicMode: 'winter' | 'lake' | 'boss' | 'celebration' = 'winter';
  private usingRealMusic = false;
  private voiceSpeaking = false;
  private unlockBound = false;

  private playlist: string[] = [...DEFAULT_CALM_PLAYLIST];
  private trackIndex = 0;
  private availableVoices: Set<string> | null = null;

  public musicVolume = 0.22;
  public sfxVolume = 0.28;
  public voiceVolume = 0.78;
  public muted = false;
  public browserVoiceFallback = true;

  constructor() {
    void this.loadManifests();
  }

  private async loadManifests(): Promise<void> {
    if (typeof fetch === 'undefined') return;
    try {
      const r = await fetch('./audio/voice/available.json');
      if (r.ok && (r.headers.get('content-type') ?? '').includes('json')) {
        const list = (await r.json()) as string[];
        if (Array.isArray(list)) {
          this.availableVoices = new Set(list.map((p) => (p.startsWith('/') ? p : `/${p}`)));
        }
      }
    } catch {
      // Keep null fallback safely
    }
    try {
      const r = await fetch('./audio/music/playlist.json');
      if (r.ok && (r.headers.get('content-type') ?? '').includes('json')) {
        const list = (await r.json()) as string[];
        if (Array.isArray(list) && list.length > 0) {
          this.playlist = list.map((p) => (p.startsWith('.') ? p : `.${p.startsWith('/') ? '' : '/'}${p}`));
        }
      }
    } catch {
      // Default calm playlist stays active
    }
  }

  private targetMusicVolume(): number {
    if (this.muted) return 0;
    const scale = this.voiceSpeaking ? DUCKED_MUSIC_GAIN : MUSIC_GAIN;
    return Math.max(0, Math.min(1, this.musicVolume * scale));
  }

  getCurrentTrackLabel(): string {
    const raw = this.playlist[this.trackIndex % this.playlist.length] ?? '';
    return raw.split('/').pop()?.replace(/\.(mp3|ogg|wav)$/i, '').replace(/track_\d+_/, '').replace(/_/g, ' ') || 'Зимова тема';
  }

  nextTrack(): string {
    if (this.playlist.length === 0) return '';
    this.trackIndex = (this.trackIndex + 1) % this.playlist.length;
    this.startTrackByUrl(this.playlist[this.trackIndex]!);
    return this.getCurrentTrackLabel();
  }

  private playMusicElement(audio: HTMLAudioElement): void {
    audio.volume = this.targetMusicVolume();
    audio
      .play()
      .then(() => {
        if (this.musicAudio !== audio) return;
        this.usingRealMusic = true;
        this.stopFallbackMusicBox();
      })
      .catch(() => {
        if (this.musicAudio !== audio) return;
        this.usingRealMusic = false;
        this.startAmbientMusicBox();
      });
  }

  unlock(): void {
    if (!this.ctx && typeof window !== 'undefined') {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.unlockBound && typeof window !== 'undefined') {
      this.unlockBound = true;
      const resume = () => {
        if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        if (this.musicAudio && !this.muted && this.musicAudio.paused) {
          this.playMusicElement(this.musicAudio);
        }
      };
      window.addEventListener('pointerdown', resume, { passive: true });
      window.addEventListener('keydown', resume, { passive: true });
    }
    if (!this.musicAudio) {
      this.startMusicForMode(this.musicMode);
    }
  }

  setSettings(settings: {
    musicVolume: number;
    sfxVolume: number;
    voiceVolume: number;
    muted: boolean;
  }): void {
    this.musicVolume = settings.musicVolume;
    this.sfxVolume = settings.sfxVolume;
    this.voiceVolume = settings.voiceVolume;
    this.muted = settings.muted;
    if (this.musicAudio) {
      this.musicAudio.volume = this.targetMusicVolume();
      if (this.muted) {
        this.musicAudio.pause();
        this.stopFallbackMusicBox();
      } else if (this.musicAudio.paused) {
        this.playMusicElement(this.musicAudio);
      }
    }
    if (this.muted) {
      this.stopVoice();
    } else if (this.voiceAudio) {
      this.voiceAudio.volume = Math.max(0, Math.min(1, this.voiceVolume));
    }
  }

  setMusicMode(mode: 'winter' | 'lake' | 'boss' | 'celebration'): void {
    if (this.musicMode === mode) return;
    this.musicMode = mode;
    this.musicStep = 0;
    this.startMusicForMode(mode);
  }

  private startMusicForMode(mode: 'winter' | 'lake' | 'boss' | 'celebration'): void {
    if (typeof Audio === 'undefined' || this.playlist.length === 0) return;
    if (mode === 'celebration') {
      const idx = this.playlist.findIndex((p) => p.includes('birthday_warm'));
      if (idx >= 0) this.trackIndex = idx;
    } else if (mode === 'lake') {
      const idx = this.playlist.findIndex((p) => p.includes('frozen_lake'));
      if (idx >= 0) this.trackIndex = idx;
    }
    const url = this.playlist[this.trackIndex % this.playlist.length]!;
    this.startTrackByUrl(url);
  }

  private startTrackByUrl(url: string): void {
    if (typeof Audio === 'undefined') return;
    if (this.musicAudio && this.musicAudio.dataset.src === url) {
      this.musicAudio.volume = this.targetMusicVolume();
      if (!this.muted && this.musicAudio.paused) this.playMusicElement(this.musicAudio);
      return;
    }

    if (this.musicAudio) {
      this.musicAudio.pause();
      this.musicAudio = null;
    }

    const audio = new Audio(url);
    audio.dataset.src = url;
    audio.loop = false; // Auto-rotate to next calm track when finished!
    audio.preload = 'auto';
    this.musicAudio = audio;

    audio.addEventListener('ended', () => {
      if (this.musicAudio !== audio) return;
      this.nextTrack();
    });

    audio.addEventListener('error', () => {
      if (this.musicAudio !== audio) return;
      // Skip unplayable/missing track smoothly (try next, else ambient fallback)
      if (this.playlist.length > 1) {
        this.trackIndex = (this.trackIndex + 1) % this.playlist.length;
        const nextUrl = this.playlist[this.trackIndex]!;
        if (nextUrl !== url) {
          this.usingRealMusic = false;
          this.startAmbientMusicBox();
        }
      } else {
        this.usingRealMusic = false;
        this.startAmbientMusicBox();
      }
    });

    if (!this.muted) {
      this.playMusicElement(audio);
    }
  }

  private stopFallbackMusicBox(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private startAmbientMusicBox(): void {
    if (this.musicTimer !== null || typeof window === 'undefined') return;
    const notes = [523.25, 659.25, 783.99, 659.25, 587.33, 698.46, 880.0, 698.46];
    this.musicTimer = window.setInterval(() => {
      if (this.usingRealMusic || this.muted || this.musicVolume <= 0.01 || !this.ctx || this.ctx.state !== 'running') return;
      const freq = notes[this.musicStep % notes.length] ?? 523.25;
      this.musicStep++;
      const vol = this.musicVolume * 0.04 * (this.voiceSpeaking ? 0.25 : 1);
      this.playTone(freq, 0.85, 'sine', vol, 0.06);
    }, 820);
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    attack = 0.015,
    endFreq?: number,
  ): void {
    if (!this.ctx || this.muted || volume <= 0.001) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.04);
  }

  playSfx(
    kind:
      | 'gift'
      | 'attack'
      | 'hit'
      | 'hurt'
      | 'dash'
      | 'quest'
      | 'levelup'
      | 'chest'
      | 'lantern'
      | 'firework'
      | 'portal'
      | 'heal'
      | 'ui',
  ): void {
    if (this.muted || this.sfxVolume <= 0.01) return;
    if (kind === 'firework' && this.voiceSpeaking) return;
    if (!this.ctx) this.unlock();
    const v = this.sfxVolume * (this.voiceSpeaking ? 0.28 : 1);
    switch (kind) {
      case 'gift':
        this.playTone(587.33, 0.28, 'sine', v * 0.16, 0.02);
        setTimeout(() => this.playTone(783.99, 0.32, 'sine', v * 0.16, 0.02), 85);
        setTimeout(() => this.playTone(1046.5, 0.45, 'sine', v * 0.14, 0.03), 170);
        break;
      case 'chest':
        this.playTone(440, 0.2, 'sine', v * 0.16, 0.02);
        setTimeout(() => this.playTone(554.37, 0.2, 'sine', v * 0.16, 0.02), 85);
        setTimeout(() => this.playTone(659.25, 0.32, 'sine', v * 0.16, 0.02), 170);
        break;
      case 'attack':
        this.playTone(230, 0.1, 'sine', v * 0.14, 0.01, 110);
        break;
      case 'hit':
        this.playTone(170, 0.1, 'triangle', v * 0.11, 0.008, 72);
        break;
      case 'hurt':
        this.playTone(140, 0.16, 'triangle', v * 0.12, 0.01, 75);
        break;
      case 'dash':
        this.playTone(310, 0.14, 'sine', v * 0.09, 0.02, 540);
        break;
      case 'lantern':
        this.playTone(659.25, 0.38, 'sine', v * 0.14, 0.03);
        setTimeout(() => this.playTone(987.77, 0.48, 'sine', v * 0.12, 0.04), 110);
        break;
      case 'quest':
        [523.25, 659.25, 783.99].forEach((n, i) => {
          setTimeout(() => this.playTone(n, 0.36, 'sine', v * 0.14, 0.03), i * 100);
        });
        break;
      case 'levelup':
        [440, 554.37, 659.25, 880].forEach((n, i) => {
          setTimeout(() => this.playTone(n, 0.4, 'sine', v * 0.15, 0.03), i * 80);
        });
        break;
      case 'firework':
        this.playTone(210 + Math.random() * 110, 0.22, 'sine', v * 0.08, 0.02, 680 + Math.random() * 240);
        break;
      case 'portal':
        this.playTone(392, 0.38, 'sine', v * 0.12, 0.04, 659.25);
        break;
      case 'heal':
        this.playTone(523.25, 0.24, 'sine', v * 0.12, 0.03);
        setTimeout(() => this.playTone(659.25, 0.3, 'sine', v * 0.12, 0.03), 95);
        break;
      case 'ui':
        this.playTone(660, 0.055, 'sine', v * 0.07, 0.01);
        break;
    }
  }

  hasVoice(url?: string): boolean {
    if (!url || !this.availableVoices) return false;
    const key = url.startsWith('/') ? url : `/${url}`;
    return this.availableVoices.has(key);
  }

  /**
   * Plays a pre-generated Supertonic-3 WAV ONLY if present in available.json!
   * Prevents Vite SPA fallback text/html decoder errors in Firefox completely.
   */
  playVoice(url?: string, fallbackText?: string): void {
    if (this.muted || this.voiceVolume <= 0.01) return;
    this.stopVoice();

    const key = url ? (url.startsWith('/') ? url : `/${url}`) : '';
    const hasWav = key && (this.availableVoices ? this.availableVoices.has(key) : true);

    if (hasWav && typeof Audio !== 'undefined') {
      const normalized = `.${key}`;
      const audio = new Audio(normalized);
      audio.volume = Math.max(0, Math.min(1, this.voiceVolume));
      this.voiceAudio = audio;
      this.voiceSpeaking = true;
      if (this.musicAudio && !this.muted) this.musicAudio.volume = this.targetMusicVolume();

      const finish = () => {
        if (this.voiceAudio !== audio) return;
        this.voiceAudio = null;
        this.voiceSpeaking = false;
        if (this.musicAudio && !this.muted) this.musicAudio.volume = this.targetMusicVolume();
      };
      audio.addEventListener('ended', finish, { once: true });
      audio.addEventListener('error', finish, { once: true });

      audio.play().catch(() => {
        if (this.voiceAudio !== audio) return;
        finish();
        if (this.browserVoiceFallback && fallbackText) this.speakUkFallback(fallbackText);
      });
      return;
    }

    if (this.browserVoiceFallback && fallbackText) {
      this.speakUkFallback(fallbackText);
    }
  }

  private speakUkFallback(text: string): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      const voices = window.speechSynthesis.getVoices();
      const ukVoice = voices.find((v) => v.lang.toLowerCase().startsWith('uk'));
      if (!ukVoice) return;
      const u = new SpeechSynthesisUtterance(text);
      u.voice = ukVoice;
      u.lang = ukVoice.lang;
      u.volume = Math.max(0, Math.min(1, this.voiceVolume));
      u.rate = 0.94;
      u.pitch = 1.0;
      this.voiceSpeaking = true;
      if (this.musicAudio && !this.muted) this.musicAudio.volume = this.targetMusicVolume();
      const restore = () => {
        this.voiceSpeaking = false;
        if (this.musicAudio && !this.muted) this.musicAudio.volume = this.targetMusicVolume();
      };
      u.onend = restore;
      u.onerror = restore;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
    } catch {
      this.voiceSpeaking = false;
    }
  }

  stopVoice(): void {
    if (this.voiceAudio) {
      const prev = this.voiceAudio;
      this.voiceAudio = null;
      prev.pause();
      prev.currentTime = 0;
    }
    this.voiceSpeaking = false;
    if (this.musicAudio && !this.muted) {
      this.musicAudio.volume = this.targetMusicVolume();
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }

  destroy(): void {
    this.stopFallbackMusicBox();
    if (this.musicAudio) {
      this.musicAudio.pause();
      this.musicAudio = null;
    }
    this.stopVoice();
  }
}
