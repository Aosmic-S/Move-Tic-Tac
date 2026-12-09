import type { DeskObjectId } from '../../shared';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playNoise(
    ctx: AudioContext,
    duration: number,
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    q: number,
    gainPeak: number,
  ): void {
    const sampleRate = ctx.sampleRate;
    const frameCount = Math.max(1, Math.floor(sampleRate * duration));
    const buffer = ctx.createBuffer(1, frameCount, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frameCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    const now = ctx.currentTime;
    filter.frequency.setValueAtTime(freqStart, now);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(40, freqEnd),
      now + duration,
    );

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  private playTone(
    ctx: AudioContext,
    type: OscillatorType,
    freqStart: number,
    freqEnd: number,
    duration: number,
    gainPeak: number,
    delay = 0,
  ): void {
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(30, freqEnd),
      now + duration,
    );

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playObjectAction(
    objectId: DeskObjectId,
    action: 'place' | 'slide',
  ): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const pitchJitter = 0.94 + Math.random() * 0.12;

    switch (objectId) {
      case 'eraser': {
        // Rubbery skid / thump
        this.playTone(ctx, 'triangle', 120 * pitchJitter, 62, 0.09, 0.18);
        if (action === 'slide') {
          this.playNoise(ctx, 0.16, 'bandpass', 500, 260, 2.2, 0.16);
        }
        break;
      }
      case 'pen_cap': {
        // Crisp plastic click/snap
        this.playTone(ctx, 'square', 1100 * pitchJitter, 420, 0.045, 0.09);
        this.playTone(ctx, 'triangle', 1800 * pitchJitter, 700, 0.035, 0.11, 0.012);
        if (action === 'slide') {
          this.playNoise(ctx, 0.09, 'highpass', 1800, 1100, 1.5, 0.07);
        }
        break;
      }
      case 'sharpener': {
        // Solid brass slide + clunk
        this.playTone(ctx, 'sawtooth', 260 * pitchJitter, 140, 0.08, 0.08);
        this.playTone(ctx, 'sine', 680 * pitchJitter, 480, 0.11, 0.1, 0.01);
        if (action === 'slide') {
          this.playNoise(ctx, 0.14, 'bandpass', 1200, 850, 3.5, 0.09);
        }
        break;
      }
      case 'marble': {
        // Glassy clink + subtle roll
        this.playTone(ctx, 'sine', 2400 * pitchJitter, 2150, 0.16, 0.12);
        this.playTone(ctx, 'sine', 3750 * pitchJitter, 3300, 0.12, 0.08, 0.008);
        if (action === 'slide') {
          this.playNoise(ctx, 0.18, 'lowpass', 420, 220, 1.0, 0.08);
        }
        break;
      }
      case 'coin': {
        // Bright metallic chime + spin rattle
        this.playTone(ctx, 'sine', 1950 * pitchJitter, 1920, 0.24, 0.11);
        this.playTone(ctx, 'sine', 2980 * pitchJitter, 2940, 0.2, 0.07, 0.01);
        if (action === 'slide') {
          this.playTone(ctx, 'triangle', 1100, 1450, 0.08, 0.05, 0.04);
        }
        break;
      }
      case 'chalk': {
        // Powdery chalk tap & scrape
        this.playTone(ctx, 'triangle', 480 * pitchJitter, 240, 0.06, 0.1);
        this.playNoise(
          ctx,
          action === 'slide' ? 0.18 : 0.07,
          'bandpass',
          2400,
          1700,
          2.8,
          0.11,
        );
        break;
      }
      case 'bottle_cap': {
        // Crimped tin clack
        this.playTone(ctx, 'square', 920 * pitchJitter, 360, 0.05, 0.08);
        this.playTone(ctx, 'sine', 1620 * pitchJitter, 1240, 0.09, 0.1, 0.005);
        break;
      }
      case 'paper_ball': {
        // Light crinkled rustle
        this.playNoise(
          ctx,
          action === 'slide' ? 0.14 : 0.09,
          'highpass',
          2600,
          1400,
          1.2,
          0.1,
        );
        this.playTone(ctx, 'sine', 210 * pitchJitter, 130, 0.05, 0.06);
        break;
      }
    }
  }

  public playUiTick(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    this.playTone(ctx, 'sine', 660, 520, 0.04, 0.05);
  }

  public playLockIn(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    this.playTone(ctx, 'triangle', 520, 780, 0.12, 0.12);
    this.playTone(ctx, 'sine', 1040, 1040, 0.18, 0.09, 0.05);
  }

  public playShiftBoard(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    this.playNoise(ctx, 0.25, 'lowpass', 380, 140, 1.4, 0.16);
    this.playTone(ctx, 'triangle', 140, 95, 0.22, 0.14);
  }

  public playWin(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      this.playTone(ctx, 'triangle', freq, freq, 0.24, 0.12, i * 0.075);
    });
  }

  public playDraw(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    this.playTone(ctx, 'sine', 440, 392, 0.18, 0.1);
    this.playTone(ctx, 'sine', 392, 349.23, 0.22, 0.09, 0.15);
  }
}

export const soundEngine = new SoundEngine();
