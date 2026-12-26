export type ViewMode = 'sequencer' | 'pianoroll' | 'playlist' | 'mixer' | 'synth';

export type TransportMode = 'pattern' | 'song';

export type ChannelType = 'drum' | 'synth';

export type DrumKind =
  | 'kick'
  | 'snare'
  | 'clap'
  | 'hihat'
  | 'openhat'
  | 'rim'
  | 'tom'
  | 'crash';

export type WaveType = 'sine' | 'triangle' | 'sawtooth' | 'square';

export type FilterMode = 'lowpass' | 'highpass' | 'bandpass';

export type ScaleType =
  | 'chromatic'
  | 'minor'
  | 'major'
  | 'pentatonic_minor'
  | 'pentatonic_major'
  | 'dorian'
  | 'phrygian'
  | 'harmonic_minor';

export interface NoteEvent {
  id: string;
  pitch: number; // MIDI note (0-127, e.g. 60 = C4)
  startStep: number; // In 16th-note steps (float supported for fine snap)
  duration: number; // In 16th-note steps
  velocity: number; // 0.05 - 1.0
}

export interface StepState {
  active: boolean;
  velocity: number; // 0.1 - 1.0
  pitchOffset: number; // Semitones (-12 to +12)
}

export interface PatternChannelData {
  steps: StepState[]; // 16 or 32 steps
  notes: NoteEvent[]; // Piano roll MIDI notes
}

export interface Pattern {
  id: string;
  name: string;
  color: string;
  lengthSteps: number; // Usually 16 or 32
  channels: Record<string, PatternChannelData>;
}

export interface SynthParams {
  presetName: string;
  osc1Wave: WaveType;
  osc2Wave: WaveType;
  osc2Mix: number; // 0 - 1
  osc2Detune: number; // cents (-100 to 100)
  osc2Octave: number; // -2 to +2
  subLevel: number; // 0 - 1
  fmAmount: number; // 0 - 1
  fmRatio: number; // 1 - 8
  attack: number; // seconds
  decay: number; // seconds
  sustain: number; // 0 - 1
  release: number; // seconds
  filterType: FilterMode;
  filterCutoff: number; // Hz (60 - 18000)
  filterResonance: number; // Q (0.1 - 18)
  filterEnvAmount: number; // Hz offset (-4000 to +8000)
  lfoRate: number; // Hz (0.1 - 16)
  lfoAmount: number; // 0 - 1 (modulates filter cutoff)
  glide: number; // seconds (0 - 0.3)
  drumTone: number; // Pitch tuning (0.5 - 2.0)
  drumDecay: number; // Decay multiplier (0.2 - 2.5)
  drumSnap: number; // Transient click / punch (0 - 1)
}

export interface ChannelEffects {
  drive: number; // 0 - 1
  eqLow: number; // -12 to +12 dB
  eqMid: number; // -12 to +12 dB
  eqHigh: number; // -12 to +12 dB
  delaySend: number; // 0 - 1
  reverbSend: number; // 0 - 1
  hpFilter: number; // 20 - 2000 Hz
  lpFilter: number; // 400 - 20000 Hz
}

export interface Channel {
  id: string;
  name: string;
  type: ChannelType;
  drumKind?: DrumKind;
  color: string;
  volume: number; // 0 - 1.25 (1.0 = 0 dB)
  pan: number; // -1 to +1
  muted: boolean;
  solo: boolean;
  synth: SynthParams;
  fx: ChannelEffects;
}

export interface PlaylistClip {
  id: string;
  patternId: string;
  trackIndex: number; // 0 - 7
  startBar: number; // 0-indexed bar position
  lengthBars: number; // duration in bars (1, 2, 4, etc.)
}

export interface MasterEffects {
  volume: number; // 0 - 1.25
  compressorThreshold: number; // -48 to 0 dB
  compressorRatio: number; // 1 to 20
  delayTime: number; // beats (e.g. 0.375 = 3/8 dotted eighth)
  delayFeedback: number; // 0 - 0.85
  reverbSize: number; // 0.3 - 3.5 seconds
  reverbMix: number; // 0 - 1
  limiterEnabled: boolean;
}

export interface ProjectData {
  id: string;
  name: string;
  bpm: number;
  swing: number; // 0 - 0.6
  timeSignature: [number, number]; // [4, 4]
  rootNote: number; // 0 (C) to 11 (B)
  scale: ScaleType;
  playlistBars: number; // e.g. 16
  loopStartBar: number;
  loopEndBar: number;
  channels: Channel[];
  patterns: Pattern[];
  playlist: PlaylistClip[];
  master: MasterEffects;
  updatedAt: string;
}

export interface AudioMeterSnapshot {
  channels: Record<string, number>;
  masterL: number;
  masterR: number;
}
