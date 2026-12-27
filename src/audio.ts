import type { PowerUpKind } from './types.ts';

/**
 * Pure Web Audio API procedural sound synthesizer for SkyWheel.
 * Zero external audio assets; safely handles suspended AudioContext until first user gesture.
 */

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  // Continuous wooden rolling nodes
  private rollBandpass: BiquadFilterNode | null = null;
  private rollLowpass: BiquadFilterNode | null = null;
  private rollGain: GainNode | null = null;
  private rollLfo: OscillatorNode | null = null;
  private rollLfoGain: GainNode | null = null;

  // Continuous jump-charge elastic stretch hum nodes
  private chargeOscMain: OscillatorNode | null = null;
  private chargeOscSub: OscillatorNode | null = null;
  private chargeFilter: BiquadFilterNode | null = null;
  private chargeGain: GainNode | null = null;

  // Adaptive procedural music bus & scheduler state (~124 BPM, 16th-note grid)
  private musicGain: GainNode | null = null;
  private musicEnabled = true;
  private musicStepAccum = 0;
  private musicStepIndex = 0;

  private muted = false;
  private initialized = false;
  private smoothedSpeed = 0;

  /**
   * Call on the first user gesture (click / pointerdown / keydown) to initialize and resume Web Audio.
   */
  public unlock(): void {
    if (!this.initialized) {
      this.initAudioGraph();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {
        // Browser may still block until a trusted user gesture occurs.
      });
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.85, now, 0.02);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    if (this.ctx && this.musicGain && !enabled) {
      const now = this.ctx.currentTime;
      this.musicGain.gain.cancelScheduledValues(now);
      this.musicGain.gain.setTargetAtTime(0, now, 0.04);
    }
  }

  public isMusicEnabled(): boolean {
    return this.musicEnabled;
  }

  /**
   * Adaptive procedural Web Audio music loop (~124 BPM cozy marimba / plucked-bass / shaker).
   * - Layer 1 (1.0x+): warm plucked bass + soft chord stabs
   * - Layer 2 (1.5x+): bouncy marimba melody
   * - Layer 3 (2.5x-3.0x): bright sparkle arpeggio + shaker
   * Smoothly ducks on stumbling and silences when muted or music disabled.
   */
  public updateMusic(
    dt: number,
    active: boolean,
    multiplier: number,
    stumbling: boolean,
  ): void {
    if (!this.isReady() || !this.ctx || !this.musicGain) return;

    const now = this.ctx.currentTime;
    if (!active || !this.musicEnabled || this.muted) {
      this.musicGain.gain.setTargetAtTime(0, now, 0.08);
      if (!active) {
        this.musicStepAccum = 0;
        this.musicStepIndex = 0;
      }
      return;
    }

    const targetVol = stumbling ? 0.2 : 0.72;
    this.musicGain.gain.setTargetAtTime(targetVol, now, 0.11);

    const safeDt = clamp(dt, 0, 0.08);
    const stepSec = 60 / 124 / 4; // 124 BPM 16th-note (~0.12097s)
    this.musicStepAccum += safeDt;

    // Schedule at most 2 steps per frame to avoid bursts after tab throttling
    let steps = 0;
    while (this.musicStepAccum >= stepSec && steps < 2) {
      this.musicStepAccum -= stepSec;
      this.scheduleMusicStep(this.musicStepIndex, multiplier, now + 0.012 + steps * 0.02);
      this.musicStepIndex = (this.musicStepIndex + 1) % 32;
      steps++;
    }
    if (this.musicStepAccum > stepSec * 2) {
      this.musicStepAccum = 0;
    }
  }

  /**
   * Updates continuous wooden rolling rumble and jump-charge elastic stretch hum.
   */
  public updateRolling(
    dt: number,
    speed: number,
    grounded: boolean,
    chargeRatio: number,
  ): void {
    if (!this.isReady() || !this.ctx) return;

    const now = this.ctx.currentTime;
    const safeDt = clamp(dt, 0, 0.1);
    const targetSpeed = grounded ? Math.max(0, speed) : 0;

    // Smooth wheel speed slightly to prevent jittery audio modulation
    const alpha = 1 - Math.exp(-safeDt * 14);
    this.smoothedSpeed += (targetSpeed - this.smoothedSpeed) * alpha;

    // 1. Soft wooden rolling rumble (fades cleanly to silence in air or when stopped)
    if (this.rollGain && this.rollBandpass && this.rollLowpass && this.rollLfo && this.rollLfoGain) {
      const speedNorm = clamp((this.smoothedSpeed - 0.15) / 12.5, 0, 1);
      const rollGainTarget = grounded && speed > 0.12 ? Math.pow(speedNorm, 0.82) * 0.22 : 0;
      const centerFreq = 82 + speedNorm * 235;
      const lowpassFreq = 440 + speedNorm * 560;
      const plankLfoRate = 2.2 + this.smoothedSpeed * 1.45;
      const plankLfoDepth = 45 + speedNorm * 140;

      const gainTau = grounded ? 0.055 : 0.08;
      this.rollGain.gain.setTargetAtTime(rollGainTarget, now, gainTau);
      this.rollBandpass.frequency.setTargetAtTime(centerFreq, now, 0.05);
      this.rollLowpass.frequency.setTargetAtTime(lowpassFreq, now, 0.06);
      this.rollLfo.frequency.setTargetAtTime(plankLfoRate, now, 0.06);
      this.rollLfoGain.gain.setTargetAtTime(plankLfoDepth, now, 0.06);
    }

    // 2. Subtle rising elastic stretch hum while holding jump charge
    if (this.chargeGain && this.chargeOscMain && this.chargeOscSub && this.chargeFilter) {
      const clampedCharge = clamp(chargeRatio, 0, 1);
      if (clampedCharge > 0.02) {
        const baseFreq = 160 * Math.pow(2.55, clampedCharge);
        const subFreq = baseFreq * 1.498; // Warm fifth shimmer
        const gainTarget = 0.016 + clampedCharge * 0.072;
        const filterCutoff = 520 + clampedCharge * 1400;

        this.chargeOscMain.frequency.setTargetAtTime(baseFreq, now, 0.03);
        this.chargeOscSub.frequency.setTargetAtTime(subFreq, now, 0.03);
        this.chargeFilter.frequency.setTargetAtTime(filterCutoff, now, 0.03);
        this.chargeGain.gain.setTargetAtTime(gainTarget, now, 0.03);
      } else {
        this.chargeGain.gain.setTargetAtTime(0, now, 0.025);
      }
    }
  }

  /**
   * Bouncy crisp pop pitched higher with charge ratio.
   */
  public playHop(chargeRatio: number): void {
    if (!this.isReady() || !this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;
    const c = clamp(chargeRatio, 0, 1);

    // Elastic tonal pop sweep
    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    osc.type = 'triangle';
    const startFreq = 220 + c * 185;
    const peakFreq = 510 + c * 460;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(peakFreq, now + 0.085);
    osc.frequency.exponentialRampToValueAtTime(peakFreq * 0.84, now + 0.14);

    oscGain.gain.setValueAtTime(0.0001, now);
    oscGain.gain.linearRampToValueAtTime(0.2 + c * 0.09, now + 0.012);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);

    osc.connect(oscGain);
    oscGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.16);

    // Crisp harmonic snap overtone
    const snapOsc = this.ctx.createOscillator();
    const snapGain = this.ctx.createGain();
    snapOsc.type = 'sine';
    snapOsc.frequency.setValueAtTime(startFreq * 2.0, now);
    snapOsc.frequency.exponentialRampToValueAtTime(peakFreq * 2.15, now + 0.065);

    snapGain.gain.setValueAtTime(0.0001, now);
    snapGain.gain.linearRampToValueAtTime(0.09 + c * 0.06, now + 0.008);
    snapGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);

    snapOsc.connect(snapGain);
    snapGain.connect(this.masterGain);
    snapOsc.start(now);
    snapOsc.stop(now + 0.09);

    // Short airy pop transient
    if (this.noiseBuffer) {
      const puff = this.ctx.createBufferSource();
      puff.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(900 + c * 900, now);
      bp.Q.setValueAtTime(2.2, now);

      const puffGain = this.ctx.createGain();
      puffGain.gain.setValueAtTime(0.0001, now);
      puffGain.gain.linearRampToValueAtTime(0.08 + c * 0.05, now + 0.006);
      puffGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);

      puff.connect(bp);
      bp.connect(puffGain);
      puffGain.connect(this.masterGain);
      puff.start(now, Math.random() * 0.8, 0.06);
    }
  }

  /**
   * Warm hollow wooden deck thud scaled by impact velocity.
   */
  public playLand(impact: number): void {
    if (!this.isReady() || !this.ctx || !this.masterGain) return;
    if (impact <= 0.05) return;

    const now = this.ctx.currentTime;
    // Gracefully support both raw impact speed (m/s) and normalized [0..1] values
    const intensity = impact > 1.5 ? clamp(impact / 13, 0.16, 1) : clamp(impact, 0.14, 1);

    // Warm low thud body
    const bodyOsc = this.ctx.createOscillator();
    const bodyGain = this.ctx.createGain();
    bodyOsc.type = 'sine';
    bodyOsc.frequency.setValueAtTime(128 + intensity * 38, now);
    bodyOsc.frequency.exponentialRampToValueAtTime(48, now + 0.13);

    bodyGain.gain.setValueAtTime(0.0001, now);
    bodyGain.gain.linearRampToValueAtTime(0.14 + intensity * 0.24, now + 0.007);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15 + intensity * 0.05);

    bodyOsc.connect(bodyGain);
    bodyGain.connect(this.masterGain);
    bodyOsc.start(now);
    bodyOsc.stop(now + 0.22);

    // Hollow wooden plank knock resonance
    const woodOsc = this.ctx.createOscillator();
    const woodFilter = this.ctx.createBiquadFilter();
    const woodGain = this.ctx.createGain();
    woodOsc.type = 'triangle';
    woodOsc.frequency.setValueAtTime(235 + intensity * 45, now);
    woodOsc.frequency.exponentialRampToValueAtTime(145, now + 0.08);

    woodFilter.type = 'bandpass';
    woodFilter.frequency.setValueAtTime(290, now);
    woodFilter.Q.setValueAtTime(3.0, now);

    woodGain.gain.setValueAtTime(0.0001, now);
    woodGain.gain.linearRampToValueAtTime(0.09 + intensity * 0.14, now + 0.004);
    woodGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);

    woodOsc.connect(woodFilter);
    woodFilter.connect(woodGain);
    woodGain.connect(this.masterGain);
    woodOsc.start(now);
    woodOsc.stop(now + 0.11);

    // Short wooden surface slap noise
    if (this.noiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(520 + intensity * 650, now);

      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.0001, now);
      nGain.gain.linearRampToValueAtTime(0.07 + intensity * 0.12, now + 0.004);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);

      noise.connect(lp);
      lp.connect(nGain);
      nGain.connect(this.masterGain);
      noise.start(now, Math.random() * 0.8, 0.07);
    }
  }

  /**
   * Cute high-pitched mouse squeak + descending slide whistle / tumble thud.
   */
  public playWipeout(): void {
    if (!this.isReady() || !this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;

    // 1. Cute mouse double-squeak chirp
    const squeakChirps = [
      { offset: 0.0, f0: 1680, fPeak: 2720, fEnd: 1950, dur: 0.095, amp: 0.11 },
      { offset: 0.105, f0: 1850, fPeak: 2480, fEnd: 1580, dur: 0.085, amp: 0.085 },
    ];
    for (const c of squeakChirps) {
      const t = now + c.offset;
      const sq = this.ctx.createOscillator();
      const sqGain = this.ctx.createGain();
      sq.type = 'sine';
      sq.frequency.setValueAtTime(c.f0, t);
      sq.frequency.exponentialRampToValueAtTime(c.fPeak, t + c.dur * 0.45);
      sq.frequency.exponentialRampToValueAtTime(c.fEnd, t + c.dur);

      sqGain.gain.setValueAtTime(0.0001, t);
      sqGain.gain.linearRampToValueAtTime(c.amp, t + 0.014);
      sqGain.gain.exponentialRampToValueAtTime(0.0001, t + c.dur);

      sq.connect(sqGain);
      sqGain.connect(this.masterGain);
      sq.start(t);
      sq.stop(t + c.dur + 0.02);
    }

    // 2. Comedic descending slide whistle
    const slideStart = now + 0.08;
    const slideOsc = this.ctx.createOscillator();
    const slideFilter = this.ctx.createBiquadFilter();
    const slideGain = this.ctx.createGain();
    slideOsc.type = 'triangle';
    slideOsc.frequency.setValueAtTime(980, slideStart);
    slideOsc.frequency.exponentialRampToValueAtTime(215, slideStart + 0.42);

    slideFilter.type = 'lowpass';
    slideFilter.frequency.setValueAtTime(1900, slideStart);
    slideFilter.frequency.exponentialRampToValueAtTime(520, slideStart + 0.42);

    slideGain.gain.setValueAtTime(0.0001, slideStart);
    slideGain.gain.linearRampToValueAtTime(0.115, slideStart + 0.03);
    slideGain.gain.setValueAtTime(0.1, slideStart + 0.28);
    slideGain.gain.exponentialRampToValueAtTime(0.0001, slideStart + 0.44);

    slideOsc.connect(slideFilter);
    slideFilter.connect(slideGain);
    slideGain.connect(this.masterGain);
    slideOsc.start(slideStart);
    slideOsc.stop(slideStart + 0.46);

    // 3. Soft wooden tumble thud
    const thudTime = now + 0.16;
    const thudOsc = this.ctx.createOscillator();
    const thudGain = this.ctx.createGain();
    thudOsc.type = 'sine';
    thudOsc.frequency.setValueAtTime(132, thudTime);
    thudOsc.frequency.exponentialRampToValueAtTime(44, thudTime + 0.17);

    thudGain.gain.setValueAtTime(0.0001, thudTime);
    thudGain.gain.linearRampToValueAtTime(0.22, thudTime + 0.01);
    thudGain.gain.exponentialRampToValueAtTime(0.0001, thudTime + 0.19);

    thudOsc.connect(thudGain);
    thudGain.connect(this.masterGain);
    thudOsc.start(thudTime);
    thudOsc.stop(thudTime + 0.21);
  }

  /**
   * Bright warm two-note marimba / bell chime.
   */
  public playCheckpoint(): void {
    if (!this.isReady() || !this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;
    const notes = [
      { freq: 523.25, delay: 0, dur: 0.36, amp: 0.17 }, // C5
      { freq: 783.99, delay: 0.11, dur: 0.52, amp: 0.2 }, // G5
    ];

    for (const note of notes) {
      const t = now + note.delay;

      // Warm marimba fundamental
      const fund = this.ctx.createOscillator();
      const fundGain = this.ctx.createGain();
      fund.type = 'sine';
      fund.frequency.setValueAtTime(note.freq, t);

      fundGain.gain.setValueAtTime(0.0001, t);
      fundGain.gain.linearRampToValueAtTime(note.amp, t + 0.01);
      fundGain.gain.exponentialRampToValueAtTime(0.0001, t + note.dur);

      fund.connect(fundGain);
      fundGain.connect(this.masterGain);
      fund.start(t);
      fund.stop(t + note.dur + 0.03);

      // Bright bell overtone (2x harmonic, faster decay)
      const overtone = this.ctx.createOscillator();
      const overGain = this.ctx.createGain();
      overtone.type = 'triangle';
      overtone.frequency.setValueAtTime(note.freq * 2, t);

      overGain.gain.setValueAtTime(0.0001, t);
      overGain.gain.linearRampToValueAtTime(note.amp * 0.42, t + 0.006);
      overGain.gain.exponentialRampToValueAtTime(0.0001, t + note.dur * 0.48);

      overtone.connect(overGain);
      overGain.connect(this.masterGain);
      overtone.start(t);
      overtone.stop(t + note.dur * 0.52);
    }
  }

  /**
   * Sparkling golden coin / cheese wedge ding.
   */
  public playCollectWedge(): void {
    if (!this.isReady() || !this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;
    const tones = [
      { freq: 987.77, delay: 0.0, dur: 0.11, amp: 0.14 }, // B5
      { freq: 1318.51, delay: 0.065, dur: 0.34, amp: 0.16 }, // E6
    ];

    for (const tone of tones) {
      const t = now + tone.delay;
      const osc = this.ctx.createOscillator();
      const oscGain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(tone.freq, t);

      oscGain.gain.setValueAtTime(0.0001, t);
      oscGain.gain.linearRampToValueAtTime(tone.amp, t + 0.006);
      oscGain.gain.exponentialRampToValueAtTime(0.0001, t + tone.dur);

      osc.connect(oscGain);
      oscGain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + tone.dur + 0.02);

      // Shimmering sparkle overtone
      const sparkle = this.ctx.createOscillator();
      const sparkleGain = this.ctx.createGain();
      sparkle.type = 'triangle';
      sparkle.frequency.setValueAtTime(tone.freq * 2, t);

      sparkleGain.gain.setValueAtTime(0.0001, t);
      sparkleGain.gain.linearRampToValueAtTime(tone.amp * 0.28, t + 0.004);
      sparkleGain.gain.exponentialRampToValueAtTime(0.0001, t + tone.dur * 0.55);

      sparkle.connect(sparkleGain);
      sparkleGain.connect(this.masterGain);
      sparkle.start(t);
      sparkle.stop(t + tone.dur * 0.6);
    }
  }

  /**
   * Joyful 5-note ascending major fanfare arpeggio.
   */
  public playVictory(): void {
    if (!this.isReady() || !this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;
    // C5 - E5 - G5 - C6 - E6 ascending major arpeggio
    const arpeggio = [
      { freq: 523.25, delay: 0.0, dur: 0.28, amp: 0.16 },
      { freq: 659.25, delay: 0.095, dur: 0.28, amp: 0.17 },
      { freq: 783.99, delay: 0.19, dur: 0.3, amp: 0.18 },
      { freq: 1046.5, delay: 0.285, dur: 0.42, amp: 0.19 },
      { freq: 1318.51, delay: 0.385, dur: 0.85, amp: 0.21 },
    ];

    for (const note of arpeggio) {
      const t = now + note.delay;

      const lead = this.ctx.createOscillator();
      const leadFilter = this.ctx.createBiquadFilter();
      const leadGain = this.ctx.createGain();
      lead.type = 'triangle';
      lead.frequency.setValueAtTime(note.freq, t);

      leadFilter.type = 'lowpass';
      leadFilter.frequency.setValueAtTime(3600, t);

      leadGain.gain.setValueAtTime(0.0001, t);
      leadGain.gain.linearRampToValueAtTime(note.amp, t + 0.012);
      leadGain.gain.exponentialRampToValueAtTime(0.0001, t + note.dur);

      lead.connect(leadFilter);
      leadFilter.connect(leadGain);
      leadGain.connect(this.masterGain);
      lead.start(t);
      lead.stop(t + note.dur + 0.04);

      // Warm bell harmonic
      const bell = this.ctx.createOscillator();
      const bellGain = this.ctx.createGain();
      bell.type = 'sine';
      bell.frequency.setValueAtTime(note.freq * 2, t);

      bellGain.gain.setValueAtTime(0.0001, t);
      bellGain.gain.linearRampToValueAtTime(note.amp * 0.26, t + 0.008);
      bellGain.gain.exponentialRampToValueAtTime(0.0001, t + note.dur * 0.65);

      bell.connect(bellGain);
      bellGain.connect(this.masterGain);
      bell.start(t);
      bell.stop(t + note.dur * 0.7);
    }

    // Celebratory sustained warm triad shimmer underneath final note
    const chordStart = now + 0.385;
    for (const freq of [523.25, 783.99, 1046.5]) {
      const pad = this.ctx.createOscillator();
      const padGain = this.ctx.createGain();
      pad.type = 'sine';
      pad.frequency.setValueAtTime(freq, chordStart);

      padGain.gain.setValueAtTime(0.0001, chordStart);
      padGain.gain.linearRampToValueAtTime(0.065, chordStart + 0.05);
      padGain.gain.exponentialRampToValueAtTime(0.0001, chordStart + 0.95);

      pad.connect(padGain);
      padGain.connect(this.masterGain);
      pad.start(chordStart);
      pad.stop(chordStart + 1.0);
    }
  }

  /**
   * Crisp warm marimba / wood-chime ping that rises subtly in pitch with streak multiplier.
   */
  public playStepScore(multiplier: number): void {
    if (!this.isReady() || !this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;
    const m = clamp(multiplier, 1, 3);
    // Rises smoothly from 1.0x up to ~a fifth higher at 3.0x
    const pitchScale = Math.pow(2, ((m - 1) * 3.5) / 12);
    const baseFreq = 587.33 * pitchScale; // D5 base

    // Warm marimba fundamental
    const fund = this.ctx.createOscillator();
    const fundGain = this.ctx.createGain();
    fund.type = 'sine';
    fund.frequency.setValueAtTime(baseFreq, now);
    fund.frequency.exponentialRampToValueAtTime(baseFreq * 1.015, now + 0.035);

    fundGain.gain.setValueAtTime(0.0001, now);
    fundGain.gain.linearRampToValueAtTime(0.145, now + 0.006);
    fundGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.21);

    fund.connect(fundGain);
    fundGain.connect(this.masterGain);
    fund.start(now);
    fund.stop(now + 0.23);

    // Woody 4th harmonic mallet click overtone
    const wood = this.ctx.createOscillator();
    const woodGain = this.ctx.createGain();
    wood.type = 'triangle';
    wood.frequency.setValueAtTime(baseFreq * 2.0, now);

    woodGain.gain.setValueAtTime(0.0001, now);
    woodGain.gain.linearRampToValueAtTime(0.06, now + 0.004);
    woodGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);

    wood.connect(woodGain);
    woodGain.connect(this.masterGain);
    wood.start(now);
    wood.stop(now + 0.09);
  }

  /**
   * Satisfying percussive wooden bowling pin clatter!
   */
  public playPinStrike(): void {
    if (!this.isReady() || !this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;
    const knocks = [
      { offset: 0.0, freq: 860, dur: 0.065, amp: 0.16 },
      { offset: 0.036, freq: 1120, dur: 0.055, amp: 0.13 },
      { offset: 0.074, freq: 720, dur: 0.06, amp: 0.11 },
      { offset: 0.118, freq: 980, dur: 0.05, amp: 0.085 },
    ];

    for (const k of knocks) {
      const t = now + k.offset;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(k.freq, t);
      osc.frequency.exponentialRampToValueAtTime(k.freq * 0.68, t + k.dur);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(k.freq * 1.15, t);
      filter.Q.setValueAtTime(3.6, t);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(k.amp, t + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + k.dur);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + k.dur + 0.015);
    }

    // Short crisp wooden clack burst
    if (this.noiseBuffer) {
      const clack = this.ctx.createBufferSource();
      clack.buffer = this.noiseBuffer;

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1650, now);
      bp.Q.setValueAtTime(1.8, now);

      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.0001, now);
      nGain.gain.linearRampToValueAtTime(0.14, now + 0.004);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);

      clack.connect(bp);
      bp.connect(nGain);
      nGain.connect(this.masterGain);
      clack.start(now, Math.random() * 0.8, 0.11);
    }
  }

  /**
   * Playful short descending boing/squeak when tumbling off the cheese wheel (distinct from sky fall).
   */
  public playTumble(): void {
    if (!this.isReady() || !this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;

    // 1. Short playful mouse squeak
    const sq = this.ctx.createOscillator();
    const sqGain = this.ctx.createGain();
    sq.type = 'sine';
    sq.frequency.setValueAtTime(1750, now);
    sq.frequency.exponentialRampToValueAtTime(2420, now + 0.04);
    sq.frequency.exponentialRampToValueAtTime(1480, now + 0.1);

    sqGain.gain.setValueAtTime(0.0001, now);
    sqGain.gain.linearRampToValueAtTime(0.105, now + 0.012);
    sqGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

    sq.connect(sqGain);
    sqGain.connect(this.masterGain);
    sq.start(now);
    sq.stop(now + 0.12);

    // 2. Springy descending comic boing
    const boingStart = now + 0.04;
    const boing = this.ctx.createOscillator();
    const boingLfo = this.ctx.createOscillator();
    const boingLfoGain = this.ctx.createGain();
    const boingGain = this.ctx.createGain();

    boing.type = 'triangle';
    boing.frequency.setValueAtTime(410, boingStart);
    boing.frequency.exponentialRampToValueAtTime(165, boingStart + 0.28);

    boingLfo.type = 'sine';
    boingLfo.frequency.setValueAtTime(22, boingStart);
    boingLfoGain.gain.setValueAtTime(34, boingStart);
    boingLfoGain.gain.exponentialRampToValueAtTime(6, boingStart + 0.28);

    boingLfo.connect(boingLfoGain);
    boingLfoGain.connect(boing.frequency);

    boingGain.gain.setValueAtTime(0.0001, boingStart);
    boingGain.gain.linearRampToValueAtTime(0.15, boingStart + 0.015);
    boingGain.gain.exponentialRampToValueAtTime(0.0001, boingStart + 0.3);

    boing.connect(boingGain);
    boingGain.connect(this.masterGain);
    boing.start(boingStart);
    boingLfo.start(boingStart);
    boing.stop(boingStart + 0.32);
    boingLfo.stop(boingStart + 0.32);

    // 3. Soft padded deck flop
    const flopTime = now + 0.12;
    const flop = this.ctx.createOscillator();
    const flopGain = this.ctx.createGain();
    flop.type = 'sine';
    flop.frequency.setValueAtTime(155, flopTime);
    flop.frequency.exponentialRampToValueAtTime(62, flopTime + 0.12);

    flopGain.gain.setValueAtTime(0.0001, flopTime);
    flopGain.gain.linearRampToValueAtTime(0.14, flopTime + 0.008);
    flopGain.gain.exponentialRampToValueAtTime(0.0001, flopTime + 0.13);

    flop.connect(flopGain);
    flopGain.connect(this.masterGain);
    flop.start(flopTime);
    flop.stop(flopTime + 0.14);
  }

  /**
   * Cheerful little upward pop chirp when remounting the wheel.
   */
  public playGetUp(): void {
    if (!this.isReady() || !this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;

    // Bouncy upward hop pop
    const hop = this.ctx.createOscillator();
    const hopGain = this.ctx.createGain();
    hop.type = 'triangle';
    hop.frequency.setValueAtTime(310, now);
    hop.frequency.exponentialRampToValueAtTime(660, now + 0.095);

    hopGain.gain.setValueAtTime(0.0001, now);
    hopGain.gain.linearRampToValueAtTime(0.14, now + 0.01);
    hopGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);

    hop.connect(hopGain);
    hopGain.connect(this.masterGain);
    hop.start(now);
    hop.stop(now + 0.13);

    // Cheerful two-note mini chirp (E5 -> A5)
    const chirps = [
      { freq: 659.25, delay: 0.055, dur: 0.11, amp: 0.11 },
      { freq: 880.0, delay: 0.11, dur: 0.18, amp: 0.13 },
    ];
    for (const c of chirps) {
      const t = now + c.delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(c.freq, t);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(c.amp, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + c.dur);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + c.dur + 0.02);
    }
  }

  /**
   * Dramatic falling whistle + soft cloud thud when falling from the sky.
   */
  public playGameOver(): void {
    if (!this.isReady() || !this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;

    // 1. Dramatic descending cartoon sky-fall whistle
    const whistle = this.ctx.createOscillator();
    const whistleFilter = this.ctx.createBiquadFilter();
    const whistleGain = this.ctx.createGain();
    whistle.type = 'sine';
    whistle.frequency.setValueAtTime(1180, now);
    whistle.frequency.exponentialRampToValueAtTime(520, now + 0.28);
    whistle.frequency.exponentialRampToValueAtTime(175, now + 0.62);

    whistleFilter.type = 'lowpass';
    whistleFilter.frequency.setValueAtTime(2200, now);
    whistleFilter.frequency.exponentialRampToValueAtTime(480, now + 0.62);

    whistleGain.gain.setValueAtTime(0.0001, now);
    whistleGain.gain.linearRampToValueAtTime(0.14, now + 0.04);
    whistleGain.gain.setValueAtTime(0.125, now + 0.42);
    whistleGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.64);

    whistle.connect(whistleFilter);
    whistleFilter.connect(whistleGain);
    whistleGain.connect(this.masterGain);
    whistle.start(now);
    whistle.stop(now + 0.66);

    // Soft wind-rush air layer during descent
    if (this.noiseBuffer) {
      const wind = this.ctx.createBufferSource();
      wind.buffer = this.noiseBuffer;

      const windBp = this.ctx.createBiquadFilter();
      windBp.type = 'bandpass';
      windBp.frequency.setValueAtTime(950, now);
      windBp.frequency.exponentialRampToValueAtTime(240, now + 0.62);
      windBp.Q.setValueAtTime(1.4, now);

      const windGain = this.ctx.createGain();
      windGain.gain.setValueAtTime(0.0001, now);
      windGain.gain.linearRampToValueAtTime(0.075, now + 0.08);
      windGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.64);

      wind.connect(windBp);
      windBp.connect(windGain);
      windGain.connect(this.masterGain);
      wind.start(now, Math.random() * 0.8, 0.66);
    }

    // 2. Soft puffy cloud thud at bottom of fall
    const cloudTime = now + 0.56;
    const thud = this.ctx.createOscillator();
    const thudGain = this.ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(112, cloudTime);
    thud.frequency.exponentialRampToValueAtTime(38, cloudTime + 0.24);

    thudGain.gain.setValueAtTime(0.0001, cloudTime);
    thudGain.gain.linearRampToValueAtTime(0.24, cloudTime + 0.015);
    thudGain.gain.exponentialRampToValueAtTime(0.0001, cloudTime + 0.28);

    thud.connect(thudGain);
    thudGain.connect(this.masterGain);
    thud.start(cloudTime);
    thud.stop(cloudTime + 0.3);

    if (this.noiseBuffer) {
      const poof = this.ctx.createBufferSource();
      poof.buffer = this.noiseBuffer;

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(420, cloudTime);
      lp.frequency.exponentialRampToValueAtTime(120, cloudTime + 0.26);

      const poofGain = this.ctx.createGain();
      poofGain.gain.setValueAtTime(0.0001, cloudTime);
      poofGain.gain.linearRampToValueAtTime(0.16, cloudTime + 0.018);
      poofGain.gain.exponentialRampToValueAtTime(0.0001, cloudTime + 0.28);

      poof.connect(lp);
      lp.connect(poofGain);
      poofGain.connect(this.masterGain);
      poof.start(cloudTime, Math.random() * 0.8, 0.3);
    }
  }

  /**
   * Joyful cute mouse squeak scaled by excitement (0..1).
   */
  public playSqueak(excitement = 0.5): void {
    if (!this.isReady() || !this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;
    const ex = clamp(excitement, 0, 1);
    const baseFreq = 1650 + ex * 520;
    const chirps =
      ex > 0.55
        ? [
            { offset: 0, dur: 0.068, f0: baseFreq, fPeak: baseFreq * 1.48, amp: 0.085 + ex * 0.03 },
            {
              offset: 0.072,
              dur: 0.075,
              f0: baseFreq * 1.12,
              fPeak: baseFreq * 1.68,
              amp: 0.09 + ex * 0.035,
            },
          ]
        : [{ offset: 0, dur: 0.078, f0: baseFreq, fPeak: baseFreq * 1.42, amp: 0.08 + ex * 0.03 }];

    for (const c of chirps) {
      const t = now + c.offset;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(c.f0, t);
      osc.frequency.exponentialRampToValueAtTime(c.fPeak, t + c.dur * 0.55);
      osc.frequency.exponentialRampToValueAtTime(c.f0 * 1.08, t + c.dur);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(c.amp, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + c.dur);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + c.dur + 0.015);
    }
  }

  /**
   * Zippy ascending whoosh + bright synth speed shimmer for butter boost pads.
   */
  public playBoostPad(): void {
    if (!this.isReady() || !this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;

    // Rising synth turbo sweep
    const sweep = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    sweep.type = 'sawtooth';
    sweep.frequency.setValueAtTime(240, now);
    sweep.frequency.exponentialRampToValueAtTime(980, now + 0.24);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(3400, now + 0.22);
    filter.Q.setValueAtTime(2.5, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.13, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

    sweep.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    sweep.start(now);
    sweep.stop(now + 0.3);

    // Bright dual chime sparkle (G5 -> D6)
    const tones = [
      { freq: 783.99, offset: 0.02, dur: 0.14 },
      { freq: 1174.66, offset: 0.08, dur: 0.24 },
    ];
    for (const tone of tones) {
      const t = now + tone.offset;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(tone.freq, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.11, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + tone.dur);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + tone.dur + 0.02);
    }

    // Airy butter-slide whoosh
    if (this.noiseBuffer) {
      const whoosh = this.ctx.createBufferSource();
      whoosh.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(600, now);
      bp.frequency.exponentialRampToValueAtTime(2600, now + 0.22);
      bp.Q.setValueAtTime(1.6, now);

      const wg = this.ctx.createGain();
      wg.gain.setValueAtTime(0.0001, now);
      wg.gain.linearRampToValueAtTime(0.11, now + 0.03);
      wg.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);

      whoosh.connect(bp);
      bp.connect(wg);
      wg.connect(this.masterGain);
      whoosh.start(now, Math.random() * 0.8, 0.27);
    }
  }

  /**
   * Juicy springy cracker trampoline bounce with playful upward pitch bend.
   */
  public playBouncePad(): void {
    if (!this.isReady() || !this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;

    // Elastic spring body sweep
    const spring = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const gain = this.ctx.createGain();

    spring.type = 'triangle';
    spring.frequency.setValueAtTime(165, now);
    spring.frequency.exponentialRampToValueAtTime(590, now + 0.16);
    spring.frequency.exponentialRampToValueAtTime(460, now + 0.3);

    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(28, now);
    lfoGain.gain.setValueAtTime(42, now);
    lfoGain.gain.exponentialRampToValueAtTime(6, now + 0.28);

    lfo.connect(lfoGain);
    lfoGain.connect(spring.frequency);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);

    spring.connect(gain);
    gain.connect(this.masterGain);
    spring.start(now);
    lfo.start(now);
    spring.stop(now + 0.34);
    lfo.stop(now + 0.34);

    // Crisp upward pop transient
    const pop = this.ctx.createOscillator();
    const popGain = this.ctx.createGain();
    pop.type = 'sine';
    pop.frequency.setValueAtTime(340, now);
    pop.frequency.exponentialRampToValueAtTime(920, now + 0.09);

    popGain.gain.setValueAtTime(0.0001, now);
    popGain.gain.linearRampToValueAtTime(0.14, now + 0.006);
    popGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

    pop.connect(popGain);
    popGain.connect(this.masterGain);
    pop.start(now);
    pop.stop(now + 0.12);
  }

  /**
   * Energetic bowling STRIKE scatter + celebratory major chord fanfare!
   */
  public playStrike(): void {
    if (!this.isReady() || !this.ctx || !this.masterGain) return;

    this.playPinStrike();
    const now = this.ctx.currentTime;

    // Triumphant celebratory chord stabs (C5 - E5 - G5 - C6)
    const chord = [
      { freq: 523.25, delay: 0.05, dur: 0.42, amp: 0.14 },
      { freq: 659.25, delay: 0.095, dur: 0.42, amp: 0.14 },
      { freq: 783.99, delay: 0.14, dur: 0.46, amp: 0.15 },
      { freq: 1046.5, delay: 0.185, dur: 0.62, amp: 0.18 },
    ];

    for (const note of chord) {
      const t = now + note.delay;
      const osc = this.ctx.createOscillator();
      const over = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(note.freq, t);

      over.type = 'sine';
      over.frequency.setValueAtTime(note.freq * 2, t);

      const overMix = this.ctx.createGain();
      overMix.gain.setValueAtTime(0.35, t);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(note.amp, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + note.dur);

      osc.connect(gain);
      over.connect(overMix);
      overMix.connect(gain);
      gain.connect(this.masterGain);

      osc.start(t);
      over.start(t);
      osc.stop(t + note.dur + 0.03);
      over.stop(t + note.dur + 0.03);
    }
  }

  /**
   * Crisp exhilarating near-miss tick + bright relief sparkle ding.
   */
  public playCloseCall(): void {
    if (!this.isReady() || !this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;

    // Quick breathless tension zip
    const zip = this.ctx.createOscillator();
    const zipGain = this.ctx.createGain();
    zip.type = 'triangle';
    zip.frequency.setValueAtTime(540, now);
    zip.frequency.exponentialRampToValueAtTime(1120, now + 0.065);

    zipGain.gain.setValueAtTime(0.0001, now);
    zipGain.gain.linearRampToValueAtTime(0.11, now + 0.008);
    zipGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);

    zip.connect(zipGain);
    zipGain.connect(this.masterGain);
    zip.start(now);
    zip.stop(now + 0.085);

    // Bright relief sparkle (A5 -> E6)
    const bells = [
      { freq: 880.0, delay: 0.05, dur: 0.16, amp: 0.13 },
      { freq: 1318.51, delay: 0.105, dur: 0.34, amp: 0.16 },
    ];
    for (const b of bells) {
      const t = now + b.delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(b.freq, t);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(b.amp, t + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + b.dur);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + b.dur + 0.02);
    }
  }

  /**
   * Airy celestial swell + warm ascending pentatonic harp chime on sky biome transitions.
   */
  public playBiomeShift(): void {
    if (!this.isReady() || !this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;
    const harpNotes = [523.25, 587.33, 783.99, 880.0, 1046.5]; // C5 D5 G5 A5 C6

    for (let i = 0; i < harpNotes.length; i++) {
      const t = now + i * 0.075;
      const freq = harpNotes[i];
      const osc = this.ctx.createOscillator();
      const shimmer = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const shimmerMix = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      shimmer.type = 'triangle';
      shimmer.frequency.setValueAtTime(freq * 2, t);
      shimmerMix.gain.setValueAtTime(0.22, t);

      const dur = 0.45 + i * 0.08;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      osc.connect(gain);
      shimmer.connect(shimmerMix);
      shimmerMix.connect(gain);
      gain.connect(this.masterGain);

      osc.start(t);
      shimmer.start(t);
      osc.stop(t + dur + 0.03);
      shimmer.stop(t + dur + 0.03);
    }

    // Gentle airy breeze swell
    if (this.noiseBuffer) {
      const breeze = this.ctx.createBufferSource();
      breeze.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(750, now);
      bp.frequency.exponentialRampToValueAtTime(1850, now + 0.48);
      bp.Q.setValueAtTime(1.8, now);

      const bg = this.ctx.createGain();
      bg.gain.setValueAtTime(0.0001, now);
      bg.gain.linearRampToValueAtTime(0.07, now + 0.16);
      bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.58);

      breeze.connect(bp);
      bp.connect(bg);
      bg.connect(this.masterGain);
      breeze.start(now, Math.random() * 0.8, 0.6);
    }
  }

  /**
   * Snappy acrobatic mid-air spin/flip whoosh + crisp ascending synth zip.
   */
  public playTrickStart(): void {
    if (!this.isReady() || !this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;

    // Crisp upward pitch flick
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(1040, now + 0.14);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.15, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.18);

    // Aerodynamic spin whoosh
    if (this.noiseBuffer) {
      const whoosh = this.ctx.createBufferSource();
      whoosh.buffer = this.noiseBuffer;

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(750, now);
      bp.frequency.exponentialRampToValueAtTime(2400, now + 0.14);
      bp.Q.setValueAtTime(2.0, now);

      const wg = this.ctx.createGain();
      wg.gain.setValueAtTime(0.0001, now);
      wg.gain.linearRampToValueAtTime(0.11, now + 0.02);
      wg.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

      whoosh.connect(bp);
      bp.connect(wg);
      wg.connect(this.masterGain);
      whoosh.start(now, Math.random() * 0.8, 0.2);
    }
  }

  /**
   * Crisp celebratory trick landing chime (scales up with multi-trick count).
   */
  public playTrickLand(count: number): void {
    if (!this.isReady() || !this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;
    const isDouble = count >= 2;
    const notes = isDouble
      ? [
          { freq: 659.25, delay: 0.0, dur: 0.2, amp: 0.14 },  // E5
          { freq: 880.0, delay: 0.055, dur: 0.22, amp: 0.15 }, // A5
          { freq: 1174.66, delay: 0.11, dur: 0.26, amp: 0.16 }, // D6
          { freq: 1567.98, delay: 0.165, dur: 0.44, amp: 0.18 }, // G6
        ]
      : [
          { freq: 659.25, delay: 0.0, dur: 0.18, amp: 0.14 },  // E5
          { freq: 987.77, delay: 0.065, dur: 0.3, amp: 0.16 }, // B5
        ];

    for (const n of notes) {
      const t = now + n.delay;
      const osc = this.ctx.createOscillator();
      const sparkle = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const sparkleMix = this.ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.freq, t);

      sparkle.type = 'sine';
      sparkle.frequency.setValueAtTime(n.freq * 2, t);
      sparkleMix.gain.setValueAtTime(0.32, t);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(n.amp, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + n.dur);

      osc.connect(gain);
      sparkle.connect(sparkleMix);
      sparkleMix.connect(gain);
      gain.connect(this.masterGain);

      osc.start(t);
      sparkle.start(t);
      osc.stop(t + n.dur + 0.02);
      sparkle.stop(t + n.dur + 0.02);
    }
  }

  /**
   * Distinct crisp pickup SFX per power-up kind (umbrella / magnet / mega).
   */
  public playPowerUp(kind: PowerUpKind): void {
    if (!this.isReady() || !this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;

    if (kind === 'umbrella') {
      // Breezy ascending sky-chime (C5 - G5 - C6) + airy fabric pop
      const notes = [523.25, 783.99, 1046.5];
      notes.forEach((freq, i) => {
        if (!this.ctx || !this.masterGain) return;
        const t = now + i * 0.06;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.15, t + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.3);
      });
      return;
    }

    if (kind === 'magnet') {
      // Electric magnetic zing with fast shimmer vibrato
      const osc = this.ctx.createOscillator();
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      const gain = this.ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(360, now);
      osc.frequency.exponentialRampToValueAtTime(1180, now + 0.24);

      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(36, now);
      lfoGain.gain.setValueAtTime(55, now);
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.16, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      lfo.start(now);
      osc.stop(now + 0.34);
      lfo.stop(now + 0.34);
      return;
    }

    // 'mega' -> Bold golden heroic power swell + deep punch + triumphant octave chime
    const bass = this.ctx.createOscillator();
    const bassGain = this.ctx.createGain();
    bass.type = 'sawtooth';
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(420, now);
    lp.frequency.exponentialRampToValueAtTime(1800, now + 0.22);

    bass.frequency.setValueAtTime(130.81, now);
    bass.frequency.exponentialRampToValueAtTime(261.63, now + 0.24);
    bassGain.gain.setValueAtTime(0.0001, now);
    bassGain.gain.linearRampToValueAtTime(0.15, now + 0.02);
    bassGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);

    bass.connect(lp);
    lp.connect(bassGain);
    bassGain.connect(this.masterGain);
    bass.start(now);
    bass.stop(now + 0.4);

    const chord = [523.25, 659.25, 1046.5];
    chord.forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + 0.05 + i * 0.055;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.36);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  /**
   * Canopy *WHOOMP-POP* open + buoyant angelic sky-float chord on umbrella rescue.
   */
  public playUmbrellaSave(): void {
    if (!this.isReady() || !this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;

    // 1. Crisp umbrella canopy pop
    const pop = this.ctx.createOscillator();
    const popGain = this.ctx.createGain();
    pop.type = 'sine';
    pop.frequency.setValueAtTime(180, now);
    pop.frequency.exponentialRampToValueAtTime(520, now + 0.08);
    popGain.gain.setValueAtTime(0.0001, now);
    popGain.gain.linearRampToValueAtTime(0.22, now + 0.01);
    popGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    pop.connect(popGain);
    popGain.connect(this.masterGain);
    pop.start(now);
    pop.stop(now + 0.16);

    if (this.noiseBuffer) {
      const puff = this.ctx.createBufferSource();
      puff.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(620, now);
      bp.frequency.exponentialRampToValueAtTime(1500, now + 0.14);
      bp.Q.setValueAtTime(1.4, now);
      const pg = this.ctx.createGain();
      pg.gain.setValueAtTime(0.0001, now);
      pg.gain.linearRampToValueAtTime(0.16, now + 0.015);
      pg.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      puff.connect(bp);
      bp.connect(pg);
      pg.connect(this.masterGain);
      puff.start(now, Math.random() * 0.8, 0.24);
    }

    // 2. Buoyant floating sky-rescue triad shimmer (F5 - A5 - C6 - F6)
    const rescueNotes = [698.46, 880.0, 1046.5, 1396.91];
    rescueNotes.forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + 0.06 + i * 0.07;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.48);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.5);
    });
  }

  /**
   * Swooshing crosswind gust with airy whistle overtone.
   */
  public playWindGust(): void {
    if (!this.isReady() || !this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;

    if (this.noiseBuffer) {
      const gust = this.ctx.createBufferSource();
      gust.buffer = this.noiseBuffer;

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(340, now);
      bp.frequency.exponentialRampToValueAtTime(1450, now + 0.35);
      bp.frequency.exponentialRampToValueAtTime(520, now + 0.85);
      bp.Q.setValueAtTime(2.6, now);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.16, now + 0.22);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);

      gust.connect(bp);
      bp.connect(gain);
      gain.connect(this.masterGain);
      gust.start(now, Math.random() * 0.6, 0.94);
    }

    // Soft whistling wind resonance
    const whistle = this.ctx.createOscillator();
    const wGain = this.ctx.createGain();
    whistle.type = 'sine';
    whistle.frequency.setValueAtTime(520, now);
    whistle.frequency.exponentialRampToValueAtTime(860, now + 0.32);
    whistle.frequency.exponentialRampToValueAtTime(480, now + 0.78);

    wGain.gain.setValueAtTime(0.0001, now);
    wGain.gain.linearRampToValueAtTime(0.045, now + 0.2);
    wGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.82);

    whistle.connect(wGain);
    wGain.connect(this.masterGain);
    whistle.start(now);
    whistle.stop(now + 0.85);
  }

  /**
   * Rewarding 4-note ascending arcade badge fanfare when completing a mission.
   */
  public playMissionComplete(): void {
    if (!this.isReady() || !this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;
    const notes = [
      { freq: 659.25, delay: 0.0, dur: 0.22, amp: 0.14 },   // E5
      { freq: 830.61, delay: 0.08, dur: 0.24, amp: 0.15 },  // G#5
      { freq: 987.77, delay: 0.16, dur: 0.26, amp: 0.16 },  // B5
      { freq: 1318.51, delay: 0.24, dur: 0.54, amp: 0.19 }, // E6
    ];

    for (const n of notes) {
      const t = now + n.delay;
      const fund = this.ctx.createOscillator();
      const bell = this.ctx.createOscillator();
      const bellMix = this.ctx.createGain();
      const gain = this.ctx.createGain();

      fund.type = 'triangle';
      fund.frequency.setValueAtTime(n.freq, t);

      bell.type = 'sine';
      bell.frequency.setValueAtTime(n.freq * 2, t);
      bellMix.gain.setValueAtTime(0.3, t);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(n.amp, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + n.dur);

      fund.connect(gain);
      bell.connect(bellMix);
      bellMix.connect(gain);
      gain.connect(this.masterGain);

      fund.start(t);
      bell.start(t);
      fund.stop(t + n.dur + 0.03);
      bell.stop(t + n.dur + 0.03);
    }
  }

  /**
   * Joyful circus-hoop clear bell ring + sparkling firework pop.
   */
  public playHoopRing(): void {
    if (!this.isReady() || !this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;
    const ringNotes = [
      { freq: 1046.5, delay: 0.0, dur: 0.34, amp: 0.16 },  // C6
      { freq: 1567.98, delay: 0.055, dur: 0.42, amp: 0.15 }, // G6
    ];

    for (const r of ringNotes) {
      const t = now + r.delay;
      const osc = this.ctx.createOscillator();
      const over = this.ctx.createOscillator();
      const overMix = this.ctx.createGain();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(r.freq, t);

      over.type = 'triangle';
      over.frequency.setValueAtTime(r.freq * 2.4, t); // Bright metallic bell partial
      overMix.gain.setValueAtTime(0.24, t);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(r.amp, t + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + r.dur);

      osc.connect(gain);
      over.connect(overMix);
      overMix.connect(gain);
      gain.connect(this.masterGain);

      osc.start(t);
      over.start(t);
      osc.stop(t + r.dur + 0.02);
      over.stop(t + r.dur + 0.02);
    }

    // Subtle celebratory firework crackle puff
    if (this.noiseBuffer) {
      const pop = this.ctx.createBufferSource();
      pop.buffer = this.noiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(3200, now + 0.04);

      const pg = this.ctx.createGain();
      pg.gain.setValueAtTime(0.0001, now + 0.04);
      pg.gain.linearRampToValueAtTime(0.08, now + 0.055);
      pg.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

      pop.connect(hp);
      hp.connect(pg);
      pg.connect(this.masterGain);
      pop.start(now + 0.04, Math.random() * 0.8, 0.16);
    }
  }

  private scheduleMusicStep(step: number, multiplier: number, t: number): void {
    if (!this.ctx || !this.musicGain) return;

    // 4-chord 2-bar cozy progression: Cmaj7 (0-7), Am7 (8-15), Fmaj7 (16-23), G6 (24-31)
    const chordIdx = Math.floor(step / 8);
    const subStep = step % 8;

    // Layer 1 (1.0x+): Warm plucked bass + soft chord pad stabs
    const bassRoots = [130.81, 110.0, 87.31, 98.0]; // C3, A2, F2, G2
    const bassFifths = [196.0, 164.81, 130.81, 146.83]; // G3, E3, C3, D3
    if (subStep === 0 || subStep === 3 || subStep === 6) {
      const freq = subStep === 3 ? bassFifths[chordIdx] : bassRoots[chordIdx];
      this.playMusicPluckBass(freq, t, subStep === 0 ? 0.2 : 0.14);
    }

    if (subStep === 0) {
      const chordDyads: readonly [number, number][] = [
        [261.63, 329.63], // C4, E4
        [220.0, 329.63], // A3, E4
        [261.63, 349.23], // C4, F4
        [293.66, 392.0], // D4, G4
      ];
      const [n1, n2] = chordDyads[chordIdx];
      this.playMusicPadNote(n1, t, 0.42, 0.042);
      this.playMusicPadNote(n2, t, 0.42, 0.036);
    }

    // Layer 2 (1.5x+): Bouncy playful marimba melody
    if (multiplier >= 1.5) {
      // 32-step sunny pentatonic marimba motif (0 = rest)
      const melody: readonly number[] = [
        523.25, 0, 659.25, 0, 783.99, 0, 659.25, 587.33,
        523.25, 0, 440.0, 0, 523.25, 0, 659.25, 0,
        698.46, 0, 659.25, 0, 587.33, 0, 523.25, 440.0,
        587.33, 0, 659.25, 0, 783.99, 0, 880.0, 0,
      ];
      const noteFreq = melody[step];
      if (noteFreq > 0) {
        const layer2Amp = multiplier >= 2.0 ? 0.088 : 0.068;
        this.playMusicMarimba(noteFreq, t, layer2Amp);
      }
    }

    // Layer 3 (2.5x - 3.0x): Bright sparkle arpeggio + crisp soft shaker
    if (multiplier >= 2.5) {
      const isFever = multiplier >= 3.0;
      const arpScale: readonly number[] = [
        1046.5, 1318.51, 1567.98, 1318.51, // C6 E6 G6 E6
        880.0, 1046.5, 1318.51, 1046.5,    // A5 C6 E6 C6
        1046.5, 1396.91, 1567.98, 1396.91, // C6 F6 G6 F6
        1174.66, 1567.98, 1760.0, 1567.98, // D6 G6 A6 G6
      ];
      if (step % 2 === 0) {
        const arpFreq = arpScale[(step >> 1) % arpScale.length];
        this.playMusicSparkle(arpFreq, t, isFever ? 0.06 : 0.044);
      }

      // Soft shaker on off-beats (and light ghost hits at 3.0x Fever)
      if (subStep === 2 || subStep === 6) {
        this.playMusicShaker(t, isFever ? 0.05 : 0.038);
      } else if (isFever && (subStep === 4 || subStep === 7)) {
        this.playMusicShaker(t, 0.022);
      }
    }
  }

  private playMusicPluckBass(freq: number, t: number, dur: number): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const lp = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(480, t);
    lp.frequency.exponentialRampToValueAtTime(210, t + dur);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.115, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(this.musicGain);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private playMusicPadNote(freq: number, t: number, dur: number, amp: number): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(amp, t + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  private playMusicMarimba(freq: number, t: number, amp: number): void {
    if (!this.ctx || !this.musicGain) return;
    const fund = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    fund.type = 'sine';
    fund.frequency.setValueAtTime(freq, t);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(amp, t + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);

    fund.connect(gain);
    gain.connect(this.musicGain);
    fund.start(t);
    fund.stop(t + 0.18);

    const over = this.ctx.createOscillator();
    const overGain = this.ctx.createGain();
    over.type = 'triangle';
    over.frequency.setValueAtTime(freq * 2, t);
    overGain.gain.setValueAtTime(0.0001, t);
    overGain.gain.linearRampToValueAtTime(amp * 0.35, t + 0.004);
    overGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.065);
    over.connect(overGain);
    overGain.connect(this.musicGain);
    over.start(t);
    over.stop(t + 0.08);
  }

  private playMusicSparkle(freq: number, t: number, amp: number): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(amp, t + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);

    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(t);
    osc.stop(t + 0.15);
  }

  private playMusicShaker(t: number, amp: number): void {
    if (!this.ctx || !this.musicGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(4800, t);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(amp, t + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.042);

    src.connect(hp);
    hp.connect(gain);
    gain.connect(this.musicGain);
    src.start(t, Math.random() * 0.8, 0.05);
  }

  private isReady(): boolean {
    return this.initialized && this.ctx !== null && this.ctx.state === 'running';
  }

  private initAudioGraph(): void {
    const AudioCtxCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtxCtor) return;

    try {
      const ctx = new AudioCtxCtor();
      this.ctx = ctx;

      // Gentle master limiter/compressor + master gain
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-12, ctx.currentTime);
      compressor.knee.setValueAtTime(18, ctx.currentTime);
      compressor.ratio.setValueAtTime(4, ctx.currentTime);
      compressor.attack.setValueAtTime(0.004, ctx.currentTime);
      compressor.release.setValueAtTime(0.12, ctx.currentTime);
      compressor.connect(ctx.destination);

      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(this.muted ? 0 : 0.85, ctx.currentTime);
      masterGain.connect(compressor);
      this.masterGain = masterGain;

      const musicGain = ctx.createGain();
      musicGain.gain.setValueAtTime(0, ctx.currentTime);
      musicGain.connect(masterGain);
      this.musicGain = musicGain;

      // Generate warm filtered noise buffer (2 seconds seamless loop)
      this.noiseBuffer = this.createWarmNoiseBuffer(ctx, 2.0);

      // Continuous wooden rolling graph:
      // looping noise -> bandpass -> warm lowpass (modulated by subtle LFO) -> rollGain -> master
      const rollSource = ctx.createBufferSource();
      rollSource.buffer = this.noiseBuffer;
      rollSource.loop = true;

      const rollBandpass = ctx.createBiquadFilter();
      rollBandpass.type = 'bandpass';
      rollBandpass.frequency.setValueAtTime(110, ctx.currentTime);
      rollBandpass.Q.setValueAtTime(1.35, ctx.currentTime);

      const rollLowpass = ctx.createBiquadFilter();
      rollLowpass.type = 'lowpass';
      rollLowpass.frequency.setValueAtTime(520, ctx.currentTime);
      rollLowpass.Q.setValueAtTime(0.7, ctx.currentTime);

      const rollLfo = ctx.createOscillator();
      rollLfo.type = 'sine';
      rollLfo.frequency.setValueAtTime(4.0, ctx.currentTime);

      const rollLfoGain = ctx.createGain();
      rollLfoGain.gain.setValueAtTime(60, ctx.currentTime);
      rollLfo.connect(rollLfoGain);
      rollLfoGain.connect(rollLowpass.frequency);

      const rollGain = ctx.createGain();
      rollGain.gain.setValueAtTime(0, ctx.currentTime);

      rollSource.connect(rollBandpass);
      rollBandpass.connect(rollLowpass);
      rollLowpass.connect(rollGain);
      rollGain.connect(masterGain);

      rollSource.start();
      rollLfo.start();

      this.rollBandpass = rollBandpass;
      this.rollLowpass = rollLowpass;
      this.rollLfo = rollLfo;
      this.rollLfoGain = rollLfoGain;
      this.rollGain = rollGain;

      // Continuous elastic jump-charge hum graph
      const chargeOscMain = ctx.createOscillator();
      chargeOscMain.type = 'triangle';
      chargeOscMain.frequency.setValueAtTime(160, ctx.currentTime);

      const chargeOscSub = ctx.createOscillator();
      chargeOscSub.type = 'sine';
      chargeOscSub.frequency.setValueAtTime(240, ctx.currentTime);

      const chargeSubMix = ctx.createGain();
      chargeSubMix.gain.setValueAtTime(0.32, ctx.currentTime);

      const chargeFilter = ctx.createBiquadFilter();
      chargeFilter.type = 'lowpass';
      chargeFilter.frequency.setValueAtTime(650, ctx.currentTime);
      chargeFilter.Q.setValueAtTime(1.8, ctx.currentTime);

      const chargeGain = ctx.createGain();
      chargeGain.gain.setValueAtTime(0, ctx.currentTime);

      chargeOscMain.connect(chargeFilter);
      chargeOscSub.connect(chargeSubMix);
      chargeSubMix.connect(chargeFilter);
      chargeFilter.connect(chargeGain);
      chargeGain.connect(masterGain);

      chargeOscMain.start();
      chargeOscSub.start();

      this.chargeOscMain = chargeOscMain;
      this.chargeOscSub = chargeOscSub;
      this.chargeFilter = chargeFilter;
      this.chargeGain = chargeGain;

      this.initialized = true;
    } catch {
      // Web Audio unavailable or restricted; remain silent gracefully.
      this.ctx = null;
      this.initialized = false;
    }
  }

  private createWarmNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    // Pink-ish warm noise via 1-pole + subtle brownian smoothing for natural wood texture
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = clamp((b0 + b1 + b2 + white * 0.18) * 1.45, -1, 1);
    }

    // Crossfade ends gently so looping has zero seam click
    const fadeSamples = Math.min(512, Math.floor(length / 8));
    for (let i = 0; i < fadeSamples; i++) {
      const t = i / fadeSamples;
      const tailIndex = length - fadeSamples + i;
      data[tailIndex] = data[tailIndex] * (1 - t) + data[i] * t;
    }

    return buffer;
  }
}
