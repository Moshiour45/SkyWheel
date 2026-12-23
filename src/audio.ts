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
