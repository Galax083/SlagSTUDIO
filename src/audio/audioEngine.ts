import type {
  AudioMeterSnapshot,
  Channel,
  DrumKind,
  MasterEffects,
  ProjectData,
  TransportMode,
} from '../types/daw';
import {
  encodePcmChannelsToWav,
  getActiveClipsAtBar,
  getSwingOffsetSeconds,
  getTotalSongBars,
  midiToFrequency,
  stepDurationSeconds,
} from './musicTheory';
import { hasAnySolo, isChannelAudible } from '../utils/storage';

interface ChannelBus {
  input: GainNode;
  drive: WaveShaperNode;
  hpFilter: BiquadFilterNode;
  lpFilter: BiquadFilterNode;
  eqLow: BiquadFilterNode;
  eqMid: BiquadFilterNode;
  eqHigh: BiquadFilterNode;
  panner: StereoPannerNode;
  gain: GainNode;
  delaySend: GainNode;
  reverbSend: GainNode;
  analyser: AnalyserNode;
  meterData: Float32Array<ArrayBuffer>;
}

function createNoiseBuffer(ctx: BaseAudioContext, seconds = 1.6): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

function createImpulseBuffer(ctx: BaseAudioContext, duration = 1.8): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const channelData = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      const env = Math.pow(1 - i / length, 2.4);
      channelData[i] = (Math.random() * 2 - 1) * env * 0.65;
    }
  }
  return impulse;
}

function createDriveCurve(amount: number): Float32Array<ArrayBuffer> {
  const k = Math.max(0, amount) * 38;
  const samples = 512;
  const curve = new Float32Array(new ArrayBuffer(samples * 4));
  if (k <= 0.01) {
    for (let i = 0; i < samples; i++) {
      curve[i] = (i * 2) / (samples - 1) - 1;
    }
    return curve;
  }
  const deg = Math.PI / 180;
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    curve[i] = ((3 + k) * x * 20 * deg) / (Math.PI + k * Math.abs(x));
  }
  return curve;
}

function resolveDrumHitForPitch(
  channel: Channel,
  midiPitch: number
): { kind: DrumKind; pitchOffset: number } {
  const baseKind: DrumKind = channel.drumKind ?? 'kick';
  const isMultiPadKit =
    /(\bfpc\b|\bkit\b|batteria|drum\s*machine|gm\s*drum|\bdrums\b|drumaxx|drumpad)/i.test(
      channel.name
    );
  if (!isMultiPadKit || midiPitch < 35 || midiPitch > 59) {
    return { kind: baseKind, pitchOffset: midiPitch - 60 };
  }
  if (midiPitch === 35 || midiPitch === 36) return { kind: 'kick', pitchOffset: 0 };
  if (midiPitch === 37) return { kind: 'rim', pitchOffset: 0 };
  if (midiPitch === 38 || midiPitch === 40) return { kind: 'snare', pitchOffset: 0 };
  if (midiPitch === 39) return { kind: 'clap', pitchOffset: 0 };
  if (midiPitch === 42 || midiPitch === 44) return { kind: 'hihat', pitchOffset: 0 };
  if (midiPitch === 46) return { kind: 'openhat', pitchOffset: 0 };
  if (
    midiPitch === 41 ||
    midiPitch === 43 ||
    midiPitch === 45 ||
    midiPitch === 47 ||
    midiPitch === 48 ||
    midiPitch === 50
  ) {
    return { kind: 'tom', pitchOffset: (midiPitch - 45) * 1.2 };
  }
  return { kind: 'crash', pitchOffset: 0 };
}

function triggerDrumVoice(
  ctx: BaseAudioContext,
  destination: AudioNode,
  noiseBuffer: AudioBuffer,
  drumKind: DrumKind,
  when: number,
  velocity: number,
  pitchOffset: number,
  channel: Channel
) {
  const tone = channel.synth.drumTone * Math.pow(2, pitchOffset / 12);
  const decayMult = channel.synth.drumDecay;
  const snap = channel.synth.drumSnap;
  const vel = Math.max(0.05, Math.min(1.0, velocity));

  if (drumKind === 'kick') {
    const osc = ctx.createOscillator();
    const click = ctx.createOscillator();
    const gain = ctx.createGain();
    const clickGain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(165 * tone, when);
    osc.frequency.exponentialRampToValueAtTime(46 * tone, when + 0.085);
    osc.frequency.exponentialRampToValueAtTime(34 * tone, when + 0.36 * decayMult);

    gain.gain.setValueAtTime(0.001, when);
    gain.gain.linearRampToValueAtTime(1.1 * vel, when + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.001, when + 0.42 * decayMult);

    click.type = 'triangle';
    click.frequency.setValueAtTime(1400 * tone, when);
    click.frequency.exponentialRampToValueAtTime(120, when + 0.02);
    clickGain.gain.setValueAtTime(0.32 * snap * vel, when);
    clickGain.gain.exponentialRampToValueAtTime(0.001, when + 0.025);

    osc.connect(gain);
    click.connect(clickGain);
    clickGain.connect(gain);
    gain.connect(destination);

    osc.start(when);
    click.start(when);
    osc.stop(when + 0.48 * decayMult);
    click.stop(when + 0.04);
    return;
  }

  if (drumKind === 'snare') {
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(1200 * tone, when);
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.65 * vel, when);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, when + 0.2 * decayMult);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(destination);

    const body = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(220 * tone, when);
    body.frequency.exponentialRampToValueAtTime(115 * tone, when + 0.07);
    bodyGain.gain.setValueAtTime(0.55 * vel, when);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, when + 0.14 * decayMult);

    body.connect(bodyGain);
    bodyGain.connect(destination);

    noise.start(when);
    body.start(when);
    noise.stop(when + 0.24 * decayMult);
    body.stop(when + 0.18 * decayMult);
    return;
  }

  if (drumKind === 'clap') {
    const offsets = [0, 0.012, 0.024, 0.036];
    offsets.forEach((off, i) => {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1350 * tone, when + off);
      filter.Q.setValueAtTime(1.1, when + off);
      const gain = ctx.createGain();
      const tail = i === offsets.length - 1 ? 0.24 * decayMult : 0.045;
      gain.gain.setValueAtTime(0.001, when + off);
      gain.gain.linearRampToValueAtTime((i === 3 ? 0.56 : 0.34) * vel, when + off + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.001, when + off + tail);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(destination);
      src.start(when + off);
      src.stop(when + off + tail + 0.02);
    });
    return;
  }

  if (drumKind === 'hihat' || drumKind === 'openhat' || drumKind === 'crash') {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(
      (drumKind === 'crash' ? 4200 : drumKind === 'openhat' ? 6200 : 7600) * tone,
      when
    );
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(drumKind === 'crash' ? 7500 : 10200, when);
    bp.Q.setValueAtTime(0.8, when);

    const dur =
      (drumKind === 'crash' ? 1.15 : drumKind === 'openhat' ? 0.32 : 0.068) * decayMult;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, when);
    gain.gain.linearRampToValueAtTime((drumKind === 'crash' ? 0.42 : 0.48) * vel, when + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.001, when + dur);

    src.connect(hp);
    hp.connect(bp);
    bp.connect(gain);
    gain.connect(destination);
    src.start(when);
    src.stop(when + dur + 0.02);
    return;
  }

  if (drumKind === 'rim') {
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1680 * tone, when);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1850 * tone, when);
    filter.Q.setValueAtTime(4.0, when);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.55 * vel, when);
    gain.gain.exponentialRampToValueAtTime(0.001, when + 0.045 * decayMult);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(destination);
    osc.start(when);
    osc.stop(when + 0.06 * decayMult);
    return;
  }

  // Tom
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(195 * tone, when);
  osc.frequency.exponentialRampToValueAtTime(78 * tone, when + 0.22 * decayMult);
  gain.gain.setValueAtTime(0.75 * vel, when);
  gain.gain.exponentialRampToValueAtTime(0.001, when + 0.28 * decayMult);
  osc.connect(gain);
  gain.connect(destination);
  osc.start(when);
  osc.stop(when + 0.34 * decayMult);
}

function triggerSynthVoice(
  ctx: BaseAudioContext,
  destination: AudioNode,
  channel: Channel,
  midiPitch: number,
  when: number,
  durationSeconds: number,
  velocity: number
) {
  const s = channel.synth;
  const freq = midiToFrequency(midiPitch);
  const vel = Math.max(0.05, Math.min(1.0, velocity));

  const voiceGain = ctx.createGain();
  const filter = ctx.createBiquadFilter();
  filter.type = s.filterType;
  filter.Q.setValueAtTime(Math.max(0.1, Math.min(18, s.filterResonance)), when);

  const baseCutoff = Math.max(60, Math.min(18000, s.filterCutoff));
  const peakCutoff = Math.max(60, Math.min(19000, baseCutoff + s.filterEnvAmount * vel));
  filter.frequency.setValueAtTime(baseCutoff, when);
  filter.frequency.linearRampToValueAtTime(peakCutoff, when + Math.max(0.004, s.attack));
  filter.frequency.exponentialRampToValueAtTime(
    Math.max(60, baseCutoff),
    when + Math.max(0.02, s.attack + s.decay)
  );

  // LFO modulating filter cutoff
  let lfo: OscillatorNode | null = null;
  if (s.lfoAmount > 0.01) {
    lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.setValueAtTime(Math.max(0.1, s.lfoRate), when);
    lfoGain.gain.setValueAtTime(baseCutoff * s.lfoAmount * 0.45, when);
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start(when);
  }

  // Osc 1
  const osc1 = ctx.createOscillator();
  osc1.type = s.osc1Wave;
  osc1.frequency.setValueAtTime(freq, when);
  const osc1Gain = ctx.createGain();
  osc1Gain.gain.setValueAtTime(0.42 * (1 - s.osc2Mix * 0.38), when);
  osc1.connect(osc1Gain);
  osc1Gain.connect(filter);

  // Osc 2
  const osc2 = ctx.createOscillator();
  osc2.type = s.osc2Wave;
  osc2.frequency.setValueAtTime(freq * Math.pow(2, s.osc2Octave), when);
  osc2.detune.setValueAtTime(s.osc2Detune, when);
  const osc2Gain = ctx.createGain();
  osc2Gain.gain.setValueAtTime(0.36 * s.osc2Mix, when);
  osc2.connect(osc2Gain);
  osc2Gain.connect(filter);

  // Sub Osc
  let subOsc: OscillatorNode | null = null;
  if (s.subLevel > 0.01) {
    subOsc = ctx.createOscillator();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(freq * 0.5, when);
    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.35 * s.subLevel, when);
    subOsc.connect(subGain);
    subGain.connect(filter);
    subOsc.start(when);
  }

  // FM Modulator into Osc 1 frequency
  let fmOsc: OscillatorNode | null = null;
  if (s.fmAmount > 0.01) {
    fmOsc = ctx.createOscillator();
    fmOsc.type = 'sine';
    fmOsc.frequency.setValueAtTime(freq * Math.max(1, s.fmRatio), when);
    const fmGain = ctx.createGain();
    fmGain.gain.setValueAtTime(freq * s.fmAmount * 2.2, when);
    fmOsc.connect(fmGain);
    fmGain.connect(osc1.frequency);
    fmOsc.start(when);
  }

  // ADSR amplitude envelope
  const atk = Math.max(0.003, s.attack);
  const dec = Math.max(0.015, s.decay);
  const sus = Math.max(0.001, Math.min(1, s.sustain));
  const rel = Math.max(0.02, s.release);
  const noteEnd = when + Math.max(0.03, durationSeconds);

  voiceGain.gain.setValueAtTime(0.0001, when);
  voiceGain.gain.linearRampToValueAtTime(vel * 0.72, when + atk);
  voiceGain.gain.linearRampToValueAtTime(vel * 0.72 * sus, when + atk + dec);
  voiceGain.gain.setValueAtTime(vel * 0.72 * sus, Math.max(when + atk + dec, noteEnd));
  voiceGain.gain.exponentialRampToValueAtTime(0.0001, Math.max(when + atk + dec, noteEnd) + rel);

  filter.connect(voiceGain);
  voiceGain.connect(destination);

  const stopAt = Math.max(when + atk + dec, noteEnd) + rel + 0.04;
  osc1.start(when);
  osc2.start(when);
  osc1.stop(stopAt);
  osc2.stop(stopAt);
  if (subOsc) subOsc.stop(stopAt);
  if (fmOsc) fmOsc.stop(stopAt);
  if (lfo) lfo.stop(stopAt);
}

class SlagAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private masterGain: GainNode | null = null;
  private masterComp: DynamicsCompressorNode | null = null;
  private masterAnalyser: AnalyserNode | null = null;
  private masterSplitter: ChannelSplitterNode | null = null;
  private masterAnalyserL: AnalyserNode | null = null;
  private masterAnalyserR: AnalyserNode | null = null;
  private delayNode: DelayNode | null = null;
  private delayFeedback: GainNode | null = null;
  private delayReturn: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbReturn: GainNode | null = null;
  private lastReverbSize = 1.8;
  private channelBuses: Map<string, ChannelBus> = new Map();
  private waveData = new Float32Array(new ArrayBuffer(512 * 4));
  private freqData = new Uint8Array(new ArrayBuffer(256));
  private meterLData = new Float32Array(new ArrayBuffer(256 * 4));
  private meterRData = new Float32Array(new ArrayBuffer(256 * 4));

  // Scheduler state
  private isPlaying = false;
  private schedulerTimer: number | null = null;
  private nextNoteTime = 0;
  private currentStepFloat = 0;
  private currentPatternId = '';
  private transportMode: TransportMode = 'pattern';
  private projectRef: ProjectData | null = null;
  private metronomeEnabled = false;
  private cycleEnabled = true;
  private onStepCallback: ((step: number, bar: number) => void) | null = null;
  private visualQueue: { time: number; step: number; bar: number }[] = [];
  private visualRafId: number | null = null;
  private clockBaseMs = 0;
  private clockBaseSec = 0;
  private lastCtxTime = 0;
  private lastCtxMoveMs = 0;

  private getClockSeconds(): number {
    const perfNow = performance.now();
    if (this.ctx) {
      const ct = this.ctx.currentTime;
      if (ct > this.lastCtxTime + 0.0005) {
        this.lastCtxTime = ct;
        this.lastCtxMoveMs = perfNow;
        this.clockBaseSec = ct;
        this.clockBaseMs = perfNow;
        return ct;
      }
      if (perfNow - this.lastCtxMoveMs < 160) {
        return ct;
      }
    }
    return this.clockBaseSec + (perfNow - this.clockBaseMs) / 1000;
  }

  public ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.noiseBuffer = createNoiseBuffer(this.ctx, 1.6);

      // Master FX chain
      this.masterComp = this.ctx.createDynamicsCompressor();
      this.masterGain = this.ctx.createGain();
      this.masterAnalyser = this.ctx.createAnalyser();
      this.masterAnalyser.fftSize = 512;

      this.masterSplitter = this.ctx.createChannelSplitter(2);
      this.masterAnalyserL = this.ctx.createAnalyser();
      this.masterAnalyserR = this.ctx.createAnalyser();
      this.masterAnalyserL.fftSize = 256;
      this.masterAnalyserR.fftSize = 256;

      // Global Delay Send Bus
      this.delayNode = this.ctx.createDelay(2.0);
      this.delayFeedback = this.ctx.createGain();
      this.delayReturn = this.ctx.createGain();
      this.delayNode.connect(this.delayFeedback);
      this.delayFeedback.connect(this.delayNode);
      this.delayNode.connect(this.delayReturn);
      this.delayReturn.connect(this.masterComp);

      // Global Reverb Send Bus
      this.reverbNode = this.ctx.createConvolver();
      this.reverbNode.buffer = createImpulseBuffer(this.ctx, this.lastReverbSize);
      this.reverbReturn = this.ctx.createGain();
      this.reverbNode.connect(this.reverbReturn);
      this.reverbReturn.connect(this.masterComp);

      // Wire Master
      this.masterComp.connect(this.masterGain);
      this.masterGain.connect(this.masterAnalyser);
      this.masterGain.connect(this.masterSplitter);
      this.masterSplitter.connect(this.masterAnalyserL, 0);
      this.masterSplitter.connect(this.masterAnalyserR, 1);
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private getOrCreateChannelBus(channel: Channel): ChannelBus {
    const ctx = this.ensureContext();
    let bus = this.channelBuses.get(channel.id);
    if (!bus) {
      const input = ctx.createGain();
      const drive = ctx.createWaveShaper();
      const hpFilter = ctx.createBiquadFilter();
      hpFilter.type = 'highpass';
      const lpFilter = ctx.createBiquadFilter();
      lpFilter.type = 'lowpass';
      const eqLow = ctx.createBiquadFilter();
      eqLow.type = 'lowshelf';
      eqLow.frequency.value = 180;
      const eqMid = ctx.createBiquadFilter();
      eqMid.type = 'peaking';
      eqMid.frequency.value = 1100;
      eqMid.Q.value = 1.0;
      const eqHigh = ctx.createBiquadFilter();
      eqHigh.type = 'highshelf';
      eqHigh.frequency.value = 5200;
      const panner = ctx.createStereoPanner();
      const gain = ctx.createGain();
      const delaySend = ctx.createGain();
      const reverbSend = ctx.createGain();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;

      input.connect(drive);
      drive.connect(hpFilter);
      hpFilter.connect(lpFilter);
      lpFilter.connect(eqLow);
      eqLow.connect(eqMid);
      eqMid.connect(eqHigh);
      eqHigh.connect(panner);
      panner.connect(gain);
      gain.connect(analyser);
      if (this.masterComp) gain.connect(this.masterComp);
      if (this.delayNode) {
        gain.connect(delaySend);
        delaySend.connect(this.delayNode);
      }
      if (this.reverbNode) {
        gain.connect(reverbSend);
        reverbSend.connect(this.reverbNode);
      }

      bus = {
        input,
        drive,
        hpFilter,
        lpFilter,
        eqLow,
        eqMid,
        eqHigh,
        panner,
        gain,
        delaySend,
        reverbSend,
        analyser,
        meterData: new Float32Array(new ArrayBuffer(128 * 4)),
      };
      this.channelBuses.set(channel.id, bus);
    }
    this.applyChannelParams(bus, channel);
    return bus;
  }

  private applyChannelParams(bus: ChannelBus, channel: Channel) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    bus.drive.curve = createDriveCurve(channel.fx.drive);
    bus.hpFilter.frequency.setTargetAtTime(Math.max(20, channel.fx.hpFilter), now, 0.015);
    bus.lpFilter.frequency.setTargetAtTime(Math.min(20000, Math.max(200, channel.fx.lpFilter)), now, 0.015);
    bus.eqLow.gain.setTargetAtTime(channel.fx.eqLow, now, 0.02);
    bus.eqMid.gain.setTargetAtTime(channel.fx.eqMid, now, 0.02);
    bus.eqHigh.gain.setTargetAtTime(channel.fx.eqHigh, now, 0.02);
    bus.panner.pan.setTargetAtTime(Math.max(-1, Math.min(1, channel.pan)), now, 0.015);
    bus.gain.gain.setTargetAtTime(Math.max(0, Math.min(1.5, channel.volume)), now, 0.015);
    bus.delaySend.gain.setTargetAtTime(channel.fx.delaySend, now, 0.02);
    bus.reverbSend.gain.setTargetAtTime(channel.fx.reverbSend, now, 0.02);
  }

  public syncMaster(master: MasterEffects, bpm: number) {
    if (!this.ctx || !this.masterGain || !this.masterComp) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(master.volume, now, 0.02);
    this.masterComp.threshold.setTargetAtTime(
      master.limiterEnabled ? master.compressorThreshold : 0,
      now,
      0.02
    );
    this.masterComp.ratio.setTargetAtTime(
      master.limiterEnabled ? master.compressorRatio : 1,
      now,
      0.02
    );
    if (this.delayNode && this.delayFeedback && this.delayReturn) {
      const beatSec = 60 / Math.max(40, bpm);
      this.delayNode.delayTime.setTargetAtTime(
        Math.max(0.05, Math.min(1.5, beatSec * master.delayTime)),
        now,
        0.04
      );
      this.delayFeedback.gain.setTargetAtTime(
        Math.max(0, Math.min(0.85, master.delayFeedback)),
        now,
        0.02
      );
      this.delayReturn.gain.setTargetAtTime(0.42, now, 0.02);
    }
    if (this.reverbReturn && this.reverbNode) {
      this.reverbReturn.gain.setTargetAtTime(master.reverbMix, now, 0.02);
      if (Math.abs(master.reverbSize - this.lastReverbSize) > 0.25) {
        this.lastReverbSize = master.reverbSize;
        this.reverbNode.buffer = createImpulseBuffer(this.ctx, master.reverbSize);
      }
    }
  }

  public updateProject(
    project: ProjectData,
    activePatternId: string,
    mode: TransportMode,
    metronome: boolean,
    cycleEnabled = true
  ) {
    this.projectRef = project;
    this.currentPatternId = activePatternId;
    this.transportMode = mode;
    this.metronomeEnabled = metronome;
    this.cycleEnabled = cycleEnabled;
    if (this.ctx) {
      const validIds = new Set(project.channels.map((c) => c.id));
      for (const [id, bus] of this.channelBuses.entries()) {
        if (!validIds.has(id)) {
          try {
            bus.input.disconnect();
            bus.gain.disconnect();
            bus.delaySend.disconnect();
            bus.reverbSend.disconnect();
          } catch {
            // Node already disconnected
          }
          this.channelBuses.delete(id);
        }
      }
      this.syncMaster(project.master, project.bpm);
      for (const ch of project.channels) {
        const bus = this.channelBuses.get(ch.id);
        if (bus) this.applyChannelParams(bus, ch);
      }
    }
  }

  public previewNote(channel: Channel, midiPitch = 60, velocity = 0.85, durationSec = 0.32) {
    const ctx = this.ensureContext();
    if (!this.noiseBuffer) return;
    if (this.projectRef) {
      this.syncMaster(this.projectRef.master, this.projectRef.bpm);
    }
    const bus = this.getOrCreateChannelBus(channel);
    if (channel.type === 'drum' && channel.drumKind) {
      const hit = resolveDrumHitForPitch(channel, midiPitch);
      triggerDrumVoice(ctx, bus.input, this.noiseBuffer, hit.kind, ctx.currentTime, velocity, hit.pitchOffset, channel);
    } else {
      triggerSynthVoice(ctx, bus.input, channel, midiPitch, ctx.currentTime, durationSec, velocity);
    }
  }

  private scheduleMetronome(when: number, isDownbeat: boolean) {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isDownbeat ? 1480 : 960, when);
    gain.gain.setValueAtTime(0.001, when);
    gain.gain.linearRampToValueAtTime(isDownbeat ? 0.16 : 0.09, when + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.045);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(when);
    osc.stop(when + 0.05);
  }

  private scheduleStep(stepIndex: number, when: number, nowClock: number) {
    const project = this.projectRef;
    const ctx = this.ctx;
    if (!project || !ctx || !this.noiseBuffer) return;

    const anySolo = hasAnySolo(project.channels);
    const stepDur = stepDurationSeconds(project.bpm);
    const swingOff = getSwingOffsetSeconds(stepIndex, project.bpm, project.swing);
    const swungClock = when + swingOff;
    const audioWhen = ctx.currentTime + Math.max(0.005, swungClock - nowClock);

    if (this.metronomeEnabled && stepIndex % 4 === 0) {
      this.scheduleMetronome(ctx.currentTime + Math.max(0.005, when - nowClock), stepIndex % 16 === 0);
    }

    if (this.transportMode === 'pattern') {
      const pattern =
        project.patterns.find((p) => p.id === this.currentPatternId) ?? project.patterns[0];
      if (!pattern) return;
      const localStep = stepIndex % pattern.lengthSteps;
      this.triggerPatternStep(pattern, localStep, project, anySolo, audioWhen, stepDur);
      this.visualQueue.push({
        time: swungClock,
        step: localStep,
        bar: Math.floor(localStep / 16),
      });
    } else {
      const barFloat = stepIndex / 16;
      const activeClips = getActiveClipsAtBar(project.playlist, barFloat);
      for (const clip of activeClips) {
        const pattern = project.patterns.find((p) => p.id === clip.patternId);
        if (!pattern) continue;
        const stepInClip = (stepIndex - Math.round(clip.startBar * 16)) % pattern.lengthSteps;
        if (stepInClip >= 0) {
          this.triggerPatternStep(pattern, stepInClip, project, anySolo, audioWhen, stepDur);
        }
      }
      this.visualQueue.push({
        time: swungClock,
        step: stepIndex % 16,
        bar: barFloat,
      });
    }
  }

  private triggerPatternStep(
    pattern: ProjectData['patterns'][number],
    localStep: number,
    project: ProjectData,
    anySolo: boolean,
    when: number,
    stepDur: number
  ) {
    const ctx = this.ctx;
    if (!ctx || !this.noiseBuffer) return;

    for (const channel of project.channels) {
      if (!isChannelAudible(channel, anySolo)) continue;
      const data = pattern.channels[channel.id];
      if (!data) continue;
      const bus = this.getOrCreateChannelBus(channel);

      // Step sequencer trigger
      const stepObj = data.steps[localStep];
      if (stepObj && stepObj.active) {
        if (channel.type === 'drum' && channel.drumKind) {
          triggerDrumVoice(
            ctx,
            bus.input,
            this.noiseBuffer,
            channel.drumKind,
            when,
            stepObj.velocity,
            stepObj.pitchOffset,
            channel
          );
        } else {
          triggerSynthVoice(
            ctx,
            bus.input,
            channel,
            60 + stepObj.pitchOffset,
            when,
            stepDur * 0.9,
            stepObj.velocity
          );
        }
      }

      // Piano roll notes starting at this step
      for (const note of data.notes) {
        if (note.startStep >= localStep && note.startStep < localStep + 1) {
          const offsetSec = (note.startStep - localStep) * stepDur;
          if (channel.type === 'drum' && channel.drumKind) {
            const hit = resolveDrumHitForPitch(channel, note.pitch);
            triggerDrumVoice(
              ctx,
              bus.input,
              this.noiseBuffer,
              hit.kind,
              when + offsetSec,
              note.velocity,
              hit.pitchOffset,
              channel
            );
          } else {
            triggerSynthVoice(
              ctx,
              bus.input,
              channel,
              note.pitch,
              when + offsetSec,
              Math.max(0.05, note.duration * stepDur),
              note.velocity
            );
          }
        }
      }
    }
  }

  private schedulerTick = () => {
    if (!this.isPlaying || !this.ctx || !this.projectRef) return;
    const lookahead = 0.11;
    const stepDur = stepDurationSeconds(this.projectRef.bpm);
    const nowClock = this.getClockSeconds();

    // Prevent runaway catch-up if tab was backgrounded
    if (this.nextNoteTime < nowClock - 0.5) {
      this.nextNoteTime = nowClock + 0.02;
    }

    while (this.nextNoteTime < nowClock + lookahead) {
      const stepIdx = Math.floor(this.currentStepFloat);
      this.scheduleStep(stepIdx, this.nextNoteTime, nowClock);
      this.nextNoteTime += stepDur;

      if (this.transportMode === 'pattern') {
        const pattern =
          this.projectRef.patterns.find((p) => p.id === this.currentPatternId) ??
          this.projectRef.patterns[0];
        const len = pattern ? pattern.lengthSteps : 16;
        this.currentStepFloat = (stepIdx + 1) % len;
      } else if (this.cycleEnabled) {
        const endSteps = Math.max(16, Math.round(this.projectRef.loopEndBar * 16));
        const startSteps = Math.max(0, Math.round(this.projectRef.loopStartBar * 16));
        const next = stepIdx + 1;
        this.currentStepFloat = next >= endSteps ? startSteps : next;
      } else {
        const totalBars = Math.max(
          this.projectRef.playlistBars,
          getTotalSongBars(this.projectRef.playlist, this.projectRef.patterns, 8)
        );
        const endSteps = Math.max(16, Math.round(totalBars * 16));
        const next = stepIdx + 1;
        this.currentStepFloat = next >= endSteps ? 0 : next;
      }
    }
  };

  private visualTick = () => {
    if (!this.isPlaying) return;
    if (this.ctx && this.onStepCallback) {
      const now = this.getClockSeconds();
      let latest: { step: number; bar: number } | null = null;
      while (this.visualQueue.length > 0 && this.visualQueue[0].time <= now + 0.015) {
        const item = this.visualQueue.shift()!;
        latest = item;
      }
      if (latest) {
        this.onStepCallback(latest.step, latest.bar);
      }
    }
    this.visualRafId = requestAnimationFrame(this.visualTick);
  };

  public start(
    project: ProjectData,
    activePatternId: string,
    mode: TransportMode,
    metronome: boolean,
    startStep = 0,
    onStep?: (step: number, bar: number) => void,
    cycleEnabled = true
  ) {
    const ctx = this.ensureContext();
    this.updateProject(project, activePatternId, mode, metronome, cycleEnabled);
    this.onStepCallback = onStep ?? null;
    this.isPlaying = true;
    this.visualQueue = [];
    this.currentStepFloat =
      mode === 'song' && cycleEnabled
        ? Math.max(project.loopStartBar * 16, startStep)
        : Math.max(0, startStep);

    const perfNow = performance.now();
    this.lastCtxTime = ctx.currentTime;
    this.lastCtxMoveMs = perfNow;
    this.clockBaseSec = ctx.currentTime;
    this.clockBaseMs = perfNow;
    this.nextNoteTime = ctx.currentTime + 0.03;

    if (this.schedulerTimer !== null) window.clearInterval(this.schedulerTimer);
    this.schedulerTimer = window.setInterval(this.schedulerTick, 25);
    this.schedulerTick();

    if (this.visualRafId !== null) cancelAnimationFrame(this.visualRafId);
    this.visualRafId = requestAnimationFrame(this.visualTick);
  }

  public stop() {
    this.isPlaying = false;
    this.visualQueue = [];
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    if (this.visualRafId !== null) {
      cancelAnimationFrame(this.visualRafId);
      this.visualRafId = null;
    }
  }

  public seek(step: number) {
    this.currentStepFloat = Math.max(0, step);
    this.visualQueue = [];
  }

  public getWaveform(): Float32Array {
    if (!this.masterAnalyser) return this.waveData;
    this.masterAnalyser.getFloatTimeDomainData(this.waveData);
    return this.waveData;
  }

  public getSpectrum(): Uint8Array {
    if (!this.masterAnalyser) return this.freqData;
    this.masterAnalyser.getByteFrequencyData(this.freqData);
    return this.freqData;
  }

  public getMeters(): AudioMeterSnapshot {
    const channels: Record<string, number> = {};
    for (const [id, bus] of this.channelBuses.entries()) {
      bus.analyser.getFloatTimeDomainData(bus.meterData);
      let peak = 0;
      for (let i = 0; i < bus.meterData.length; i++) {
        const abs = Math.abs(bus.meterData[i]);
        if (abs > peak) peak = abs;
      }
      channels[id] = Math.min(1, peak * 1.4);
    }

    let masterL = 0;
    let masterR = 0;
    if (this.masterAnalyserL && this.masterAnalyserR) {
      this.masterAnalyserL.getFloatTimeDomainData(this.meterLData);
      this.masterAnalyserR.getFloatTimeDomainData(this.meterRData);
      for (let i = 0; i < this.meterLData.length; i++) {
        const aL = Math.abs(this.meterLData[i]);
        const aR = Math.abs(this.meterRData[i]);
        if (aL > masterL) masterL = aL;
        if (aR > masterR) masterR = aR;
      }
    }

    return {
      channels,
      masterL: Math.min(1, masterL * 1.25),
      masterR: Math.min(1, masterR * 1.25),
    };
  }

  /**
   * Real OfflineAudioContext WAV rendering (pattern or full song).
   */
  public async exportToWav(
    project: ProjectData,
    mode: TransportMode,
    activePatternId: string,
    onProgress?: (pct: number) => void
  ): Promise<Blob> {
    const sampleRate = 44100;
    const stepDur = stepDurationSeconds(project.bpm);
    const activePattern =
      project.patterns.find((p) => p.id === activePatternId) ?? project.patterns[0];

    const totalBars =
      mode === 'pattern'
        ? Math.max(1, (activePattern?.lengthSteps ?? 16) / 16)
        : Math.max(1, getTotalSongBars(project.playlist, project.patterns, 4));
    const totalSteps = Math.round(totalBars * 16);
    const tailSeconds = 1.6;
    const totalDuration = totalSteps * stepDur + tailSeconds;
    const totalSamples = Math.ceil(totalDuration * sampleRate);

    onProgress?.(15);

    const offline = new OfflineAudioContext(2, totalSamples, sampleRate);
    const noiseBuffer = createNoiseBuffer(offline, 1.5);

    const masterComp = offline.createDynamicsCompressor();
    masterComp.threshold.value = project.master.limiterEnabled
      ? project.master.compressorThreshold
      : 0;
    masterComp.ratio.value = project.master.limiterEnabled ? project.master.compressorRatio : 1;

    const masterGain = offline.createGain();
    masterGain.gain.value = project.master.volume;

    const delayNode = offline.createDelay(2.0);
    const beatSec = 60 / Math.max(40, project.bpm);
    delayNode.delayTime.value = Math.max(0.05, Math.min(1.5, beatSec * project.master.delayTime));
    const delayFb = offline.createGain();
    delayFb.gain.value = Math.max(0, Math.min(0.85, project.master.delayFeedback));
    const delayRet = offline.createGain();
    delayRet.gain.value = 0.42;
    delayNode.connect(delayFb);
    delayFb.connect(delayNode);
    delayNode.connect(delayRet);
    delayRet.connect(masterComp);

    const reverb = offline.createConvolver();
    reverb.buffer = createImpulseBuffer(offline, project.master.reverbSize);
    const reverbRet = offline.createGain();
    reverbRet.gain.value = project.master.reverbMix;
    reverb.connect(reverbRet);
    reverbRet.connect(masterComp);

    masterComp.connect(masterGain);
    masterGain.connect(offline.destination);

    // Build channel strips (matching live mixer EQ + FX chain)
    const buses = new Map<string, GainNode>();
    for (const ch of project.channels) {
      const input = offline.createGain();
      const drive = offline.createWaveShaper();
      drive.curve = createDriveCurve(ch.fx.drive);
      const hp = offline.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = Math.max(20, ch.fx.hpFilter);
      const lp = offline.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = Math.min(20000, Math.max(200, ch.fx.lpFilter));
      const eqLow = offline.createBiquadFilter();
      eqLow.type = 'lowshelf';
      eqLow.frequency.value = 180;
      eqLow.gain.value = ch.fx.eqLow;
      const eqMid = offline.createBiquadFilter();
      eqMid.type = 'peaking';
      eqMid.frequency.value = 1100;
      eqMid.Q.value = 1.0;
      eqMid.gain.value = ch.fx.eqMid;
      const eqHigh = offline.createBiquadFilter();
      eqHigh.type = 'highshelf';
      eqHigh.frequency.value = 5200;
      eqHigh.gain.value = ch.fx.eqHigh;
      const panner = offline.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, ch.pan));
      const gain = offline.createGain();
      gain.gain.value = Math.max(0, Math.min(1.5, ch.volume));
      const dSend = offline.createGain();
      dSend.gain.value = ch.fx.delaySend;
      const rSend = offline.createGain();
      rSend.gain.value = ch.fx.reverbSend;

      input.connect(drive);
      drive.connect(hp);
      hp.connect(lp);
      lp.connect(eqLow);
      eqLow.connect(eqMid);
      eqMid.connect(eqHigh);
      eqHigh.connect(panner);
      panner.connect(gain);
      gain.connect(masterComp);
      gain.connect(dSend);
      dSend.connect(delayNode);
      gain.connect(rSend);
      rSend.connect(reverb);
      buses.set(ch.id, input);
    }

    const anySolo = hasAnySolo(project.channels);
    const scheduleOfflinePat = (pat: ProjectData['patterns'][number], localStep: number, when: number) => {
      for (const ch of project.channels) {
        if (!isChannelAudible(ch, anySolo)) continue;
        const data = pat.channels[ch.id];
        const dest = buses.get(ch.id);
        if (!data || !dest) continue;

        const stepObj = data.steps[localStep];
        if (stepObj && stepObj.active) {
          if (ch.type === 'drum' && ch.drumKind) {
            triggerDrumVoice(offline, dest, noiseBuffer, ch.drumKind, when, stepObj.velocity, stepObj.pitchOffset, ch);
          } else {
            triggerSynthVoice(offline, dest, ch, 60 + stepObj.pitchOffset, when, stepDur * 0.9, stepObj.velocity);
          }
        }
        for (const note of data.notes) {
          if (note.startStep >= localStep && note.startStep < localStep + 1) {
            const off = (note.startStep - localStep) * stepDur;
            if (ch.type === 'drum' && ch.drumKind) {
              const hit = resolveDrumHitForPitch(ch, note.pitch);
              triggerDrumVoice(offline, dest, noiseBuffer, hit.kind, when + off, note.velocity, hit.pitchOffset, ch);
            } else {
              triggerSynthVoice(offline, dest, ch, note.pitch, when + off, Math.max(0.05, note.duration * stepDur), note.velocity);
            }
          }
        }
      }
    };

    for (let s = 0; s < totalSteps; s++) {
      const when = s * stepDur + getSwingOffsetSeconds(s, project.bpm, project.swing);
      if (mode === 'pattern' && activePattern) {
        scheduleOfflinePat(activePattern, s % activePattern.lengthSteps, when);
      } else {
        const barFloat = s / 16;
        const activeClips = getActiveClipsAtBar(project.playlist, barFloat);
        for (const clip of activeClips) {
          const pat = project.patterns.find((p) => p.id === clip.patternId);
          if (!pat) continue;
          const stepInClip = (s - Math.round(clip.startBar * 16)) % pat.lengthSteps;
          if (stepInClip >= 0) scheduleOfflinePat(pat, stepInClip, when);
        }
      }
    }

    onProgress?.(45);
    const rendered = await offline.startRendering();
    onProgress?.(85);
    const left = rendered.getChannelData(0);
    const right = rendered.numberOfChannels > 1 ? rendered.getChannelData(1) : left;
    const wavBuffer = encodePcmChannelsToWav([left, right], rendered.sampleRate);
    onProgress?.(100);
    return new Blob([wavBuffer], { type: 'audio/wav' });
  }
}

export const audioEngine = new SlagAudioEngine();
