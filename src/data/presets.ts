import type {
  Channel,
  ChannelEffects,
  DrumKind,
  MasterEffects,
  NoteEvent,
  Pattern,
  ProjectData,
  StepState,
  SynthParams,
} from '../types/daw';

export const CHANNEL_COLORS = [
  '#DE8335', // Tape Amber
  '#4A9E6B', // Dub Sage
  '#CCA045', // Analog Ochre
  '#C95F52', // Terracotta
  '#46938E', // Vintage Teal
  '#9472A8', // Smoked Plum
  '#B8704B', // Burnished Copper
  '#8F8A72', // Warm Olive Sand
] as const;

export const DEFAULT_FX: ChannelEffects = {
  drive: 0,
  eqLow: 0,
  eqMid: 0,
  eqHigh: 0,
  delaySend: 0,
  reverbSend: 0.08,
  hpFilter: 24,
  lpFilter: 19000,
};

export const SYNTH_PRESETS: Record<string, SynthParams> = {
  rhodes_vinile: {
    presetName: 'Rhodes Vinile',
    osc1Wave: 'sine',
    osc2Wave: 'triangle',
    osc2Mix: 0.36,
    osc2Detune: 5,
    osc2Octave: 1,
    subLevel: 0.14,
    fmAmount: 0.16,
    fmRatio: 3,
    attack: 0.012,
    decay: 0.62,
    sustain: 0.28,
    release: 0.52,
    filterType: 'lowpass',
    filterCutoff: 1850,
    filterResonance: 1.1,
    filterEnvAmount: 950,
    lfoRate: 1.6,
    lfoAmount: 0.18,
    glide: 0,
    drumTone: 1,
    drumDecay: 1,
    drumSnap: 0.5,
  },
  dub_sub: {
    presetName: 'Basso Dub Sub',
    osc1Wave: 'sine',
    osc2Wave: 'triangle',
    osc2Mix: 0.22,
    osc2Detune: 3,
    osc2Octave: 0,
    subLevel: 0.68,
    fmAmount: 0.04,
    fmRatio: 1,
    attack: 0.01,
    decay: 0.44,
    sustain: 0.52,
    release: 0.28,
    filterType: 'lowpass',
    filterCutoff: 420,
    filterResonance: 1.4,
    filterEnvAmount: 420,
    lfoRate: 0.8,
    lfoAmount: 0.04,
    glide: 0.05,
    drumTone: 1,
    drumDecay: 1,
    drumSnap: 0.5,
  },
  dub_organ: {
    presetName: 'Organo Dub',
    osc1Wave: 'triangle',
    osc2Wave: 'square',
    osc2Mix: 0.34,
    osc2Detune: 7,
    osc2Octave: 1,
    subLevel: 0.16,
    fmAmount: 0.14,
    fmRatio: 2,
    attack: 0.008,
    decay: 0.22,
    sustain: 0.44,
    release: 0.18,
    filterType: 'bandpass',
    filterCutoff: 1450,
    filterResonance: 1.8,
    filterEnvAmount: 1100,
    lfoRate: 3.4,
    lfoAmount: 0.12,
    glide: 0,
    drumTone: 1,
    drumDecay: 1,
    drumSnap: 0.5,
  },
  chop_pluck: {
    presetName: 'Chop Lo-Fi',
    osc1Wave: 'sawtooth',
    osc2Wave: 'triangle',
    osc2Mix: 0.48,
    osc2Detune: -9,
    osc2Octave: 0,
    subLevel: 0.12,
    fmAmount: 0.11,
    fmRatio: 2,
    attack: 0.006,
    decay: 0.24,
    sustain: 0.12,
    release: 0.26,
    filterType: 'lowpass',
    filterCutoff: 1380,
    filterResonance: 2.4,
    filterEnvAmount: 1900,
    lfoRate: 2.1,
    lfoAmount: 0.14,
    glide: 0,
    drumTone: 1,
    drumDecay: 1,
    drumSnap: 0.5,
  },
  bass_808: {
    presetName: 'Basso 808 Sub',
    osc1Wave: 'sine',
    osc2Wave: 'triangle',
    osc2Mix: 0.25,
    osc2Detune: 4,
    osc2Octave: 0,
    subLevel: 0.55,
    fmAmount: 0.08,
    fmRatio: 2,
    attack: 0.008,
    decay: 0.38,
    sustain: 0.35,
    release: 0.25,
    filterType: 'lowpass',
    filterCutoff: 620,
    filterResonance: 2.2,
    filterEnvAmount: 900,
    lfoRate: 1.5,
    lfoAmount: 0.05,
    glide: 0.04,
    drumTone: 1,
    drumDecay: 1,
    drumSnap: 0.5,
  },
  acid_bass: {
    presetName: 'Acid Saw Bass',
    osc1Wave: 'sawtooth',
    osc2Wave: 'square',
    osc2Mix: 0.35,
    osc2Detune: -8,
    osc2Octave: 0,
    subLevel: 0.4,
    fmAmount: 0.12,
    fmRatio: 1,
    attack: 0.005,
    decay: 0.2,
    sustain: 0.22,
    release: 0.14,
    filterType: 'lowpass',
    filterCutoff: 480,
    filterResonance: 8.5,
    filterEnvAmount: 2800,
    lfoRate: 0.5,
    lfoAmount: 0.08,
    glide: 0.03,
    drumTone: 1,
    drumDecay: 1,
    drumSnap: 0.5,
  },
  warm_pad: {
    presetName: 'Pad Analogico Caldo',
    osc1Wave: 'sawtooth',
    osc2Wave: 'triangle',
    osc2Mix: 0.65,
    osc2Detune: 11,
    osc2Octave: 1,
    subLevel: 0.2,
    fmAmount: 0.04,
    fmRatio: 2,
    attack: 0.22,
    decay: 0.45,
    sustain: 0.72,
    release: 0.85,
    filterType: 'lowpass',
    filterCutoff: 1950,
    filterResonance: 1.4,
    filterEnvAmount: 750,
    lfoRate: 0.45,
    lfoAmount: 0.22,
    glide: 0.05,
    drumTone: 1,
    drumDecay: 1,
    drumSnap: 0.5,
  },
  pluck_arp: {
    presetName: 'Pluck Cristallino',
    osc1Wave: 'sawtooth',
    osc2Wave: 'sawtooth',
    osc2Mix: 0.5,
    osc2Detune: 9,
    osc2Octave: 0,
    subLevel: 0.08,
    fmAmount: 0.15,
    fmRatio: 3,
    attack: 0.004,
    decay: 0.18,
    sustain: 0.08,
    release: 0.24,
    filterType: 'lowpass',
    filterCutoff: 2400,
    filterResonance: 2.8,
    filterEnvAmount: 3600,
    lfoRate: 3.2,
    lfoAmount: 0.06,
    glide: 0,
    drumTone: 1,
    drumDecay: 1,
    drumSnap: 0.5,
  },
  lead_keys: {
    presetName: 'Lead Elettrico FM',
    osc1Wave: 'square',
    osc2Wave: 'sawtooth',
    osc2Mix: 0.45,
    osc2Detune: -6,
    osc2Octave: 0,
    subLevel: 0.18,
    fmAmount: 0.28,
    fmRatio: 2,
    attack: 0.012,
    decay: 0.26,
    sustain: 0.52,
    release: 0.34,
    filterType: 'lowpass',
    filterCutoff: 3200,
    filterResonance: 2.0,
    filterEnvAmount: 1800,
    lfoRate: 4.5,
    lfoAmount: 0.14,
    glide: 0.02,
    drumTone: 1,
    drumDecay: 1,
    drumSnap: 0.5,
  },
  piano_keys: {
    presetName: 'Rhodes Morbido',
    osc1Wave: 'sine',
    osc2Wave: 'triangle',
    osc2Mix: 0.42,
    osc2Detune: 2,
    osc2Octave: 1,
    subLevel: 0.15,
    fmAmount: 0.22,
    fmRatio: 4,
    attack: 0.006,
    decay: 0.55,
    sustain: 0.22,
    release: 0.45,
    filterType: 'lowpass',
    filterCutoff: 2800,
    filterResonance: 0.9,
    filterEnvAmount: 1400,
    lfoRate: 2.4,
    lfoAmount: 0.12,
    glide: 0,
    drumTone: 1,
    drumDecay: 1,
    drumSnap: 0.5,
  },
  drum_default: {
    presetName: 'Percussione Sintetica',
    osc1Wave: 'sine',
    osc2Wave: 'triangle',
    osc2Mix: 0,
    osc2Detune: 0,
    osc2Octave: 0,
    subLevel: 0,
    fmAmount: 0,
    fmRatio: 1,
    attack: 0.001,
    decay: 0.2,
    sustain: 0,
    release: 0.1,
    filterType: 'lowpass',
    filterCutoff: 12000,
    filterResonance: 0.7,
    filterEnvAmount: 0,
    lfoRate: 1,
    lfoAmount: 0,
    glide: 0,
    drumTone: 1,
    drumDecay: 1,
    drumSnap: 0.65,
  },
};

export const CHORD_PROGRESSIONS: {
  id: string;
  name: string;
  mood: string;
  chords: { root: number; intervals: number[]; startStep: number; duration: number }[];
}[] = [
  {
    id: 'dub_min7',
    name: 'Dub Minore 7a (Cm)',
    mood: 'Caldo · Dub',
    chords: [
      { root: 48, intervals: [0, 3, 7, 10], startStep: 0, duration: 6 },
      { root: 48, intervals: [0, 3, 7, 10], startStep: 6, duration: 2 },
      { root: 44, intervals: [0, 4, 7, 11], startStep: 8, duration: 4 },
      { root: 43, intervals: [0, 3, 7, 10], startStep: 12, duration: 4 },
    ],
  },
  {
    id: 'boombap_jazz',
    name: 'Boom-Bap Jazz (Dm)',
    mood: 'Polveroso',
    chords: [
      { root: 50, intervals: [0, 3, 7, 10], startStep: 0, duration: 4 },
      { root: 55, intervals: [0, 4, 7, 10], startStep: 4, duration: 4 },
      { root: 48, intervals: [0, 4, 7, 11], startStep: 8, duration: 4 },
      { root: 45, intervals: [0, 3, 7, 10], startStep: 12, duration: 4 },
    ],
  },
  {
    id: 'house_min',
    name: 'House Notturno (Am)',
    mood: 'Ipnotico',
    chords: [
      { root: 57, intervals: [0, 3, 7, 10], startStep: 0, duration: 4 },
      { root: 53, intervals: [0, 4, 7, 11], startStep: 4, duration: 4 },
      { root: 55, intervals: [0, 4, 7], startStep: 8, duration: 4 },
      { root: 52, intervals: [0, 3, 7, 10], startStep: 12, duration: 4 },
    ],
  },
  {
    id: 'trap_dark',
    name: 'Trap Tension (Cm)',
    mood: 'Scuro',
    chords: [
      { root: 48, intervals: [0, 3, 7], startStep: 0, duration: 8 },
      { root: 44, intervals: [0, 4, 7, 11], startStep: 8, duration: 4 },
      { root: 43, intervals: [0, 3, 7], startStep: 12, duration: 4 },
    ],
  },
  {
    id: 'pop_lift',
    name: 'Synth Pop (C)',
    mood: 'Luminoso',
    chords: [
      { root: 60, intervals: [0, 4, 7], startStep: 0, duration: 4 },
      { root: 55, intervals: [0, 4, 7], startStep: 4, duration: 4 },
      { root: 57, intervals: [0, 3, 7], startStep: 8, duration: 4 },
      { root: 53, intervals: [0, 4, 7], startStep: 12, duration: 4 },
    ],
  },
];

function stepsFromBinary(pattern: string, accentVelocity = 0.88): StepState[] {
  return pattern.split('').map((ch) => {
    if (ch === 'X') return { active: true, velocity: 1.0, pitchOffset: 0 };
    if (ch === 'x') return { active: true, velocity: accentVelocity, pitchOffset: 0 };
    if (ch === 'g') return { active: true, velocity: 0.42, pitchOffset: 0 };
    return { active: false, velocity: 0.8, pitchOffset: 0 };
  });
}

function makeNote(
  id: string,
  pitch: number,
  startStep: number,
  duration: number,
  velocity = 0.82
): NoteEvent {
  return { id, pitch, startStep, duration, velocity };
}

function makeDrumChannel(
  id: string,
  name: string,
  drumKind: DrumKind,
  color: string,
  volume: number,
  fx: Partial<ChannelEffects> = {},
  synthPatch: Partial<SynthParams> = {}
): Channel {
  return {
    id,
    name,
    type: 'drum',
    drumKind,
    color,
    volume,
    pan: 0,
    muted: false,
    solo: false,
    synth: { ...SYNTH_PRESETS.drum_default, ...synthPatch },
    fx: { ...DEFAULT_FX, ...fx },
  };
}

function makeSynthChannel(
  id: string,
  name: string,
  color: string,
  volume: number,
  preset: SynthParams,
  pan = 0,
  fx: Partial<ChannelEffects> = {}
): Channel {
  return {
    id,
    name,
    type: 'synth',
    color,
    volume,
    pan,
    muted: false,
    solo: false,
    synth: { ...preset },
    fx: { ...DEFAULT_FX, ...fx },
  };
}

const DEFAULT_MASTER: MasterEffects = {
  volume: 0.86,
  compressorThreshold: -14,
  compressorRatio: 4,
  delayTime: 0.375,
  delayFeedback: 0.34,
  reverbSize: 1.8,
  reverbMix: 0.24,
  limiterEnabled: true,
};

function createNotteAMilano(): ProjectData {
  const channels: Channel[] = [
    makeDrumChannel('ch_kick', 'Cassa 909', 'kick', '#E8833A', 0.96, { drive: 0.14, eqLow: 2, reverbSend: 0.02 }, { drumTone: 0.96, drumDecay: 1.05, drumSnap: 0.8 }),
    makeDrumChannel('ch_snare', 'Rullante', 'snare', '#C96864', 0.72, { eqHigh: 1.5, reverbSend: 0.22 }, { drumTone: 1.02, drumDecay: 0.9, drumSnap: 0.75 }),
    makeDrumChannel('ch_clap', 'Clap Stereo', 'clap', '#C9A44C', 0.66, { delaySend: 0.12, reverbSend: 0.32 }),
    makeDrumChannel('ch_hat', 'Hi-Hat Chiuso', 'hihat', '#3BA4A0', 0.56, { hpFilter: 420, reverbSend: 0.08 }, { drumDecay: 0.75 }),
    makeDrumChannel('ch_openhat', 'Hi-Hat Aperto', 'openhat', '#6E9BB5', 0.44, { hpFilter: 380, reverbSend: 0.18 }, { drumDecay: 1.15 }),
    makeSynthChannel('ch_bass', 'Basso Sub', '#5B87C9', 0.82, SYNTH_PRESETS.bass_808, 0, { drive: 0.16, eqLow: 2.5, reverbSend: 0.02 }),
    makeSynthChannel('ch_pad', 'Pad Analogico', '#9374B8', 0.46, SYNTH_PRESETS.warm_pad, -0.18, { hpFilter: 180, delaySend: 0.25, reverbSend: 0.55 }),
    makeSynthChannel('ch_arp', 'Arpeggio Pluck', '#70AD6E', 0.52, SYNTH_PRESETS.pluck_arp, 0.2, { hpFilter: 220, delaySend: 0.42, reverbSend: 0.35 }),
  ];

  const pat1: Pattern = {
    id: 'pat_1',
    name: 'Groove Principale',
    color: '#E8833A',
    lengthSteps: 16,
    channels: {
      ch_kick: { steps: stepsFromBinary('X...X...X...X...'), notes: [] },
      ch_snare: { steps: stepsFromBinary('....x.......x...'), notes: [] },
      ch_clap: { steps: stepsFromBinary('....x.......x..g'), notes: [] },
      ch_hat: { steps: stepsFromBinary('g.x.g.x.g.x.g.xx'), notes: [] },
      ch_openhat: { steps: stepsFromBinary('..x...x...x...x.'), notes: [] },
      ch_bass: {
        steps: stepsFromBinary('................'),
        notes: [
          makeNote('n_b1', 33, 0, 3, 0.94),
          makeNote('n_b2', 33, 4, 2, 0.86),
          makeNote('n_b3', 36, 7, 1, 0.78),
          makeNote('n_b4', 33, 8, 3, 0.92),
          makeNote('n_b5', 40, 12, 2, 0.88),
          makeNote('n_b6', 38, 14, 2, 0.84),
        ],
      },
      ch_pad: {
        steps: stepsFromBinary('................'),
        notes: [
          makeNote('n_p1', 57, 0, 8, 0.65),
          makeNote('n_p2', 60, 0, 8, 0.6),
          makeNote('n_p3', 64, 0, 8, 0.6),
          makeNote('n_p4', 53, 8, 8, 0.65),
          makeNote('n_p5', 57, 8, 8, 0.6),
          makeNote('n_p6', 60, 8, 8, 0.6),
        ],
      },
      ch_arp: {
        steps: stepsFromBinary('................'),
        notes: [
          makeNote('n_a1', 69, 0, 1.5, 0.78),
          makeNote('n_a2', 72, 2, 1.5, 0.72),
          makeNote('n_a3', 76, 4, 1.5, 0.85),
          makeNote('n_a4', 72, 6, 1.5, 0.68),
          makeNote('n_a5', 79, 8, 1.5, 0.88),
          makeNote('n_a6', 76, 10, 1.5, 0.74),
          makeNote('n_a7', 74, 12, 1.5, 0.82),
          makeNote('n_a8', 72, 14, 1.5, 0.7),
        ],
      },
    },
  };

  const pat2: Pattern = {
    id: 'pat_2',
    name: 'Intro Atmosfera',
    color: '#9374B8',
    lengthSteps: 16,
    channels: {
      ch_kick: { steps: stepsFromBinary('x.......x.......'), notes: [] },
      ch_snare: { steps: stepsFromBinary('................'), notes: [] },
      ch_clap: { steps: stepsFromBinary('................'), notes: [] },
      ch_hat: { steps: stepsFromBinary('..g...g...g...g.'), notes: [] },
      ch_openhat: { steps: stepsFromBinary('................'), notes: [] },
      ch_bass: { steps: stepsFromBinary('................'), notes: [] },
      ch_pad: {
        steps: stepsFromBinary('................'),
        notes: [
          makeNote('n_ip1', 57, 0, 16, 0.68),
          makeNote('n_ip2', 60, 0, 16, 0.62),
          makeNote('n_ip3', 64, 0, 16, 0.62),
          makeNote('n_ip4', 67, 0, 16, 0.56),
        ],
      },
      ch_arp: {
        steps: stepsFromBinary('................'),
        notes: [
          makeNote('n_ia1', 69, 0, 2, 0.6),
          makeNote('n_ia2', 76, 4, 2, 0.66),
          makeNote('n_ia3', 72, 8, 2, 0.62),
          makeNote('n_ia4', 79, 12, 2, 0.7),
        ],
      },
    },
  };

  const pat3: Pattern = {
    id: 'pat_3',
    name: 'Drop Energia',
    color: '#3BA4A0',
    lengthSteps: 16,
    channels: {
      ch_kick: { steps: stepsFromBinary('X...X...X...X..x'), notes: [] },
      ch_snare: { steps: stepsFromBinary('....X.......X.g.'), notes: [] },
      ch_clap: { steps: stepsFromBinary('....x..g....x..x'), notes: [] },
      ch_hat: { steps: stepsFromBinary('x.xxx.xxx.xxx.xx'), notes: [] },
      ch_openhat: { steps: stepsFromBinary('..x...x...x...x.'), notes: [] },
      ch_bass: {
        steps: stepsFromBinary('................'),
        notes: [
          makeNote('n_db1', 33, 0, 2, 0.96),
          makeNote('n_db2', 45, 2, 1, 0.78),
          makeNote('n_db3', 33, 4, 2, 0.94),
          makeNote('n_db4', 41, 7, 1, 0.85),
          makeNote('n_db5', 38, 8, 2, 0.96),
          makeNote('n_db6', 40, 10, 2, 0.9),
          makeNote('n_db7', 43, 12, 2, 0.92),
          makeNote('n_db8', 40, 14, 2, 0.86),
        ],
      },
      ch_pad: {
        steps: stepsFromBinary('................'),
        notes: [
          makeNote('n_dp1', 57, 0, 4, 0.7),
          makeNote('n_dp2', 64, 0, 4, 0.65),
          makeNote('n_dp3', 53, 4, 4, 0.7),
          makeNote('n_dp4', 60, 4, 4, 0.65),
          makeNote('n_dp5', 55, 8, 4, 0.7),
          makeNote('n_dp6', 62, 8, 4, 0.65),
          makeNote('n_dp7', 52, 12, 4, 0.7),
          makeNote('n_dp8', 59, 12, 4, 0.65),
        ],
      },
      ch_arp: {
        steps: stepsFromBinary('................'),
        notes: [
          makeNote('n_da1', 76, 0, 1, 0.88),
          makeNote('n_da2', 79, 2, 1, 0.82),
          makeNote('n_da3', 81, 4, 1, 0.92),
          makeNote('n_da4', 79, 6, 1, 0.78),
          makeNote('n_da5', 76, 8, 1, 0.88),
          makeNote('n_da6', 74, 10, 1, 0.82),
          makeNote('n_da7', 72, 12, 1, 0.86),
          makeNote('n_da8', 74, 13, 1, 0.74),
          makeNote('n_da9', 76, 14, 1.5, 0.9),
        ],
      },
    },
  };

  return {
    id: 'proj_notte_milano',
    name: 'Notte a Milano',
    bpm: 122,
    swing: 0.14,
    timeSignature: [4, 4],
    rootNote: 9, // A minor
    scale: 'minor',
    playlistBars: 16,
    loopStartBar: 0,
    loopEndBar: 8,
    channels,
    patterns: [pat1, pat2, pat3],
    playlist: [
      { id: 'clip_1', patternId: 'pat_2', trackIndex: 0, startBar: 0, lengthBars: 2 },
      { id: 'clip_2', patternId: 'pat_1', trackIndex: 0, startBar: 2, lengthBars: 2 },
      { id: 'clip_3', patternId: 'pat_3', trackIndex: 0, startBar: 4, lengthBars: 4 },
      { id: 'clip_4', patternId: 'pat_1', trackIndex: 1, startBar: 4, lengthBars: 2 },
      { id: 'clip_5', patternId: 'pat_2', trackIndex: 2, startBar: 6, lengthBars: 2 },
    ],
    master: { ...DEFAULT_MASTER },
    updatedAt: new Date().toISOString(),
  };
}

function createTrapNotturno(): ProjectData {
  const channels: Channel[] = [
    makeDrumChannel('ch_kick', 'Kick Trap', 'kick', '#E8833A', 1.0, { drive: 0.28, eqLow: 3 }, { drumTone: 0.82, drumDecay: 1.35, drumSnap: 0.9 }),
    makeDrumChannel('ch_snare', 'Snare Secco', 'snare', '#C96864', 0.78, { eqHigh: 2, reverbSend: 0.15 }, { drumTone: 1.15, drumDecay: 0.72 }),
    makeDrumChannel('ch_clap', 'Clap Scuro', 'clap', '#C9A44C', 0.72, { reverbSend: 0.26 }),
    makeDrumChannel('ch_hat', 'Hi-Hat Roll', 'hihat', '#3BA4A0', 0.58, { hpFilter: 600, delaySend: 0.1 }, { drumDecay: 0.55 }),
    makeDrumChannel('ch_rim', 'Rimshot', 'rim', '#6E9BB5', 0.52, { delaySend: 0.22, reverbSend: 0.25 }),
    makeSynthChannel('ch_bass', '808 Slide', '#5B87C9', 0.92, { ...SYNTH_PRESETS.bass_808, decay: 0.65, sustain: 0.45, glide: 0.08 }, 0, { drive: 0.34, eqLow: 3.5 }),
    makeSynthChannel('ch_keys', 'Campane Scure', '#9374B8', 0.48, SYNTH_PRESETS.piano_keys, 0.12, { delaySend: 0.48, reverbSend: 0.62 }),
  ];

  const pat1: Pattern = {
    id: 'pat_t1',
    name: 'Beat 140 BPM',
    color: '#C96864',
    lengthSteps: 16,
    channels: {
      ch_kick: { steps: stepsFromBinary('X.....x...X.....'), notes: [] },
      ch_snare: { steps: stepsFromBinary('........X.......'), notes: [] },
      ch_clap: { steps: stepsFromBinary('........x.......'), notes: [] },
      ch_hat: { steps: stepsFromBinary('x.xxx.xxx.xxxxxx'), notes: [] },
      ch_rim: { steps: stepsFromBinary('...g..x......g..'), notes: [] },
      ch_bass: {
        steps: stepsFromBinary('................'),
        notes: [
          makeNote('tb1', 36, 0, 5, 0.96),
          makeNote('tb2', 36, 6, 3, 0.88),
          makeNote('tb3', 31, 10, 4, 0.94),
          makeNote('tb4', 32, 14, 2, 0.86),
        ],
      },
      ch_keys: {
        steps: stepsFromBinary('................'),
        notes: [
          makeNote('tk1', 60, 0, 3, 0.72),
          makeNote('tk2', 63, 3, 3, 0.68),
          makeNote('tk3', 67, 6, 2, 0.75),
          makeNote('tk4', 68, 8, 4, 0.72),
          makeNote('tk5', 67, 12, 4, 0.68),
        ],
      },
    },
  };

  return {
    id: 'proj_trap_notturno',
    name: 'Trap Notturno',
    bpm: 140,
    swing: 0.08,
    timeSignature: [4, 4],
    rootNote: 0, // C minor
    scale: 'minor',
    playlistBars: 16,
    loopStartBar: 0,
    loopEndBar: 4,
    channels,
    patterns: [pat1],
    playlist: [
      { id: 'tclip_1', patternId: 'pat_t1', trackIndex: 0, startBar: 0, lengthBars: 4 },
    ],
    master: { ...DEFAULT_MASTER, reverbMix: 0.28 },
    updatedAt: new Date().toISOString(),
  };
}

function createSynthwave80(): ProjectData {
  const channels: Channel[] = [
    makeDrumChannel('ch_kick', 'Kick Linndrum', 'kick', '#E8833A', 0.92, { drive: 0.1, reverbSend: 0.12 }, { drumTone: 0.95, drumDecay: 0.92 }),
    makeDrumChannel('ch_snare', 'Snare Gated', 'snare', '#C96864', 0.8, { reverbSend: 0.56 }, { drumTone: 0.88, drumDecay: 1.35 }),
    makeDrumChannel('ch_hat', 'Hi-Hat', 'hihat', '#3BA4A0', 0.5, { hpFilter: 500 }),
    makeDrumChannel('ch_tom', 'Tom Analogico', 'tom', '#C9A44C', 0.64, { reverbSend: 0.35 }),
    makeSynthChannel('ch_bass', 'Basso Ottava', '#5B87C9', 0.76, SYNTH_PRESETS.acid_bass, 0, { drive: 0.12 }),
    makeSynthChannel('ch_lead', 'Lead Retro', '#70AD6E', 0.54, SYNTH_PRESETS.lead_keys, 0.15, { delaySend: 0.45, reverbSend: 0.48 }),
    makeSynthChannel('ch_pad', 'Pad Neon', '#9374B8', 0.44, SYNTH_PRESETS.warm_pad, -0.2, { reverbSend: 0.62 }),
  ];

  const pat1: Pattern = {
    id: 'pat_s1',
    name: 'Autostrada 1984',
    color: '#5B87C9',
    lengthSteps: 16,
    channels: {
      ch_kick: { steps: stepsFromBinary('X...X...X...X...'), notes: [] },
      ch_snare: { steps: stepsFromBinary('....X.......X...'), notes: [] },
      ch_hat: { steps: stepsFromBinary('x.x.x.x.x.x.x.x.'), notes: [] },
      ch_tom: { steps: stepsFromBinary('..............xx'), notes: [] },
      ch_bass: {
        steps: stepsFromBinary('................'),
        notes: [
          makeNote('sb1', 38, 0, 1.5, 0.88),
          makeNote('sb2', 38, 2, 1.5, 0.76),
          makeNote('sb3', 38, 4, 1.5, 0.88),
          makeNote('sb4', 38, 6, 1.5, 0.76),
          makeNote('sb5', 34, 8, 1.5, 0.88),
          makeNote('sb6', 34, 10, 1.5, 0.76),
          makeNote('sb7', 36, 12, 1.5, 0.88),
          makeNote('sb8', 36, 14, 1.5, 0.76),
        ],
      },
      ch_lead: {
        steps: stepsFromBinary('................'),
        notes: [
          makeNote('sl1', 74, 0, 3, 0.84),
          makeNote('sl2', 72, 4, 2, 0.78),
          makeNote('sl3', 69, 6, 2, 0.82),
          makeNote('sl4', 70, 8, 4, 0.86),
          makeNote('sl5', 72, 12, 4, 0.8),
        ],
      },
      ch_pad: {
        steps: stepsFromBinary('................'),
        notes: [
          makeNote('sp1', 50, 0, 8, 0.6),
          makeNote('sp2', 57, 0, 8, 0.56),
          makeNote('sp3', 53, 8, 8, 0.6),
          makeNote('sp4', 60, 8, 8, 0.56),
        ],
      },
    },
  };

  return {
    id: 'proj_synthwave',
    name: 'Synthwave 84',
    bpm: 108,
    swing: 0,
    timeSignature: [4, 4],
    rootNote: 2, // D minor
    scale: 'minor',
    playlistBars: 16,
    loopStartBar: 0,
    loopEndBar: 4,
    channels,
    patterns: [pat1],
    playlist: [
      { id: 'sclip_1', patternId: 'pat_s1', trackIndex: 0, startBar: 0, lengthBars: 4 },
    ],
    master: { ...DEFAULT_MASTER, reverbSize: 2.4, reverbMix: 0.34, delayTime: 0.5 },
    updatedAt: new Date().toISOString(),
  };
}

function createVinile88(): ProjectData {
  const channels: Channel[] = [
    makeDrumChannel(
      'ch_kick',
      'Cassa Polverosa',
      'kick',
      '#DE8335',
      0.95,
      { drive: 0.22, eqLow: 2.5, lpFilter: 9500, reverbSend: 0.03 },
      { drumTone: 0.88, drumDecay: 1.08, drumSnap: 0.72 }
    ),
    makeDrumChannel(
      'ch_snare',
      'Rullante Rim',
      'snare',
      '#C95F52',
      0.76,
      { drive: 0.14, eqMid: 1.5, lpFilter: 11500, reverbSend: 0.28 },
      { drumTone: 0.96, drumDecay: 0.86, drumSnap: 0.82 }
    ),
    makeDrumChannel(
      'ch_hat',
      'Hi-Hat Swing',
      'hihat',
      '#46938E',
      0.52,
      { hpFilter: 480, lpFilter: 10500, reverbSend: 0.1 },
      { drumDecay: 0.68 }
    ),
    makeDrumChannel(
      'ch_rim',
      'Percussioni Dub',
      'rim',
      '#CCA045',
      0.56,
      { delaySend: 0.56, reverbSend: 0.36 },
      { drumTone: 1.08, drumDecay: 0.92 }
    ),
    makeSynthChannel('ch_bass', 'Basso Dub Sub', '#B8704B', 0.88, SYNTH_PRESETS.dub_sub, 0, {
      drive: 0.18,
      eqLow: 3,
      lpFilter: 2400,
      reverbSend: 0.02,
    }),
    makeSynthChannel('ch_rhodes', 'Rhodes Vinile', '#4A9E6B', 0.58, SYNTH_PRESETS.rhodes_vinile, -0.14, {
      drive: 0.12,
      hpFilter: 140,
      lpFilter: 6800,
      delaySend: 0.24,
      reverbSend: 0.44,
    }),
    makeSynthChannel('ch_chop', 'Chop Elettrico', '#DE8335', 0.54, SYNTH_PRESETS.chop_pluck, 0.22, {
      hpFilter: 240,
      lpFilter: 5200,
      delaySend: 0.54,
      reverbSend: 0.34,
    }),
    makeSynthChannel('ch_texture', 'Texture Nastro', '#9472A8', 0.38, SYNTH_PRESETS.warm_pad, -0.08, {
      hpFilter: 260,
      lpFilter: 4200,
      delaySend: 0.2,
      reverbSend: 0.58,
    }),
  ];

  const pat1: Pattern = {
    id: 'pat_v1',
    name: 'Groove 88',
    color: '#DE8335',
    lengthSteps: 16,
    channels: {
      ch_kick: { steps: stepsFromBinary('X......x..X..g..'), notes: [] },
      ch_snare: { steps: stepsFromBinary('....X.......X..g'), notes: [] },
      ch_hat: { steps: stepsFromBinary('x.g.x.g.x.g.x.gx'), notes: [] },
      ch_rim: { steps: stepsFromBinary('..g.......g...x.'), notes: [] },
      ch_bass: {
        steps: stepsFromBinary('................'),
        notes: [
          makeNote('vb1', 36, 0, 3.5, 0.94),
          makeNote('vb2', 36, 7, 1, 0.78),
          makeNote('vb3', 39, 8, 2, 0.86),
          makeNote('vb4', 36, 10, 2, 0.92),
          makeNote('vb5', 34, 12, 2, 0.88),
          makeNote('vb6', 31, 14, 2, 0.84),
        ],
      },
      ch_rhodes: {
        steps: stepsFromBinary('................'),
        notes: [
          makeNote('vr1', 48, 0, 6, 0.74),
          makeNote('vr2', 51, 0, 6, 0.7),
          makeNote('vr3', 55, 0, 6, 0.68),
          makeNote('vr4', 58, 0, 6, 0.66),
          makeNote('vr5', 56, 8, 4, 0.72),
          makeNote('vr6', 60, 8, 4, 0.68),
          makeNote('vr7', 63, 8, 4, 0.66),
          makeNote('vr8', 55, 12, 4, 0.72),
          makeNote('vr9', 58, 12, 4, 0.68),
          makeNote('vr10', 62, 12, 4, 0.64),
        ],
      },
      ch_chop: {
        steps: stepsFromBinary('................'),
        notes: [
          makeNote('vc1', 63, 2, 1, 0.78),
          makeNote('vc2', 67, 2, 1, 0.74),
          makeNote('vc3', 65, 6, 1, 0.72),
          makeNote('vc4', 63, 10, 1, 0.82),
          makeNote('vc5', 67, 10, 1, 0.76),
          makeNote('vc6', 62, 14, 1.5, 0.74),
        ],
      },
      ch_texture: {
        steps: stepsFromBinary('................'),
        notes: [
          makeNote('vt1', 60, 0, 16, 0.46),
          makeNote('vt2', 67, 0, 16, 0.42),
        ],
      },
    },
  };

  const pat2: Pattern = {
    id: 'pat_v2',
    name: 'Intro Vinile',
    color: '#4A9E6B',
    lengthSteps: 16,
    channels: {
      ch_kick: { steps: stepsFromBinary('x.........x.....'), notes: [] },
      ch_snare: { steps: stepsFromBinary('................'), notes: [] },
      ch_hat: { steps: stepsFromBinary('g...g...g...g...'), notes: [] },
      ch_rim: { steps: stepsFromBinary('......x.......g.'), notes: [] },
      ch_bass: { steps: stepsFromBinary('................'), notes: [] },
      ch_rhodes: {
        steps: stepsFromBinary('................'),
        notes: [
          makeNote('vir1', 48, 0, 8, 0.72),
          makeNote('vir2', 51, 0, 8, 0.68),
          makeNote('vir3', 55, 0, 8, 0.65),
          makeNote('vir4', 58, 0, 8, 0.62),
          makeNote('vir5', 53, 8, 8, 0.7),
          makeNote('vir6', 56, 8, 8, 0.66),
          makeNote('vir7', 60, 8, 8, 0.64),
        ],
      },
      ch_chop: {
        steps: stepsFromBinary('................'),
        notes: [
          makeNote('vic1', 67, 4, 1.5, 0.64),
          makeNote('vic2', 63, 12, 1.5, 0.66),
        ],
      },
      ch_texture: {
        steps: stepsFromBinary('................'),
        notes: [
          makeNote('vit1', 60, 0, 16, 0.5),
          makeNote('vit2', 63, 0, 16, 0.44),
        ],
      },
    },
  };

  const pat3: Pattern = {
    id: 'pat_v3',
    name: 'Dub Break',
    color: '#CCA045',
    lengthSteps: 16,
    channels: {
      ch_kick: { steps: stepsFromBinary('X.....x...X....x'), notes: [] },
      ch_snare: { steps: stepsFromBinary('....X.......X...'), notes: [] },
      ch_hat: { steps: stepsFromBinary('x.xxx.g.x.xxx.gx'), notes: [] },
      ch_rim: { steps: stepsFromBinary('..x...g...x...x.'), notes: [] },
      ch_bass: {
        steps: stepsFromBinary('................'),
        notes: [
          makeNote('vdb1', 36, 0, 2.5, 0.96),
          makeNote('vdb2', 43, 3, 1, 0.8),
          makeNote('vdb3', 39, 6, 2, 0.88),
          makeNote('vdb4', 36, 8, 2.5, 0.94),
          makeNote('vdb5', 34, 11, 2, 0.86),
          makeNote('vdb6', 31, 13, 3, 0.9),
        ],
      },
      ch_rhodes: {
        steps: stepsFromBinary('................'),
        notes: [
          makeNote('vdr1', 48, 0, 4, 0.72),
          makeNote('vdr2', 55, 0, 4, 0.66),
          makeNote('vdr3', 58, 0, 4, 0.64),
          makeNote('vdr4', 53, 8, 4, 0.7),
          makeNote('vdr5', 60, 8, 4, 0.66),
        ],
      },
      ch_chop: {
        steps: stepsFromBinary('................'),
        notes: [
          makeNote('vdc1', 63, 2, 1, 0.84),
          makeNote('vdc2', 67, 2, 1, 0.8),
          makeNote('vdc3', 70, 6, 1, 0.82),
          makeNote('vdc4', 67, 10, 1, 0.84),
          makeNote('vdc5', 65, 14, 1, 0.78),
        ],
      },
      ch_texture: {
        steps: stepsFromBinary('................'),
        notes: [
          makeNote('vdt1', 60, 0, 16, 0.44),
          makeNote('vdt2', 67, 0, 16, 0.4),
        ],
      },
    },
  };

  return {
    id: 'proj_vinile_88',
    name: 'Vinile 88',
    bpm: 88,
    swing: 0.24,
    timeSignature: [4, 4],
    rootNote: 0, // C minor
    scale: 'minor',
    playlistBars: 16,
    loopStartBar: 0,
    loopEndBar: 8,
    channels,
    patterns: [pat1, pat2, pat3],
    playlist: [
      { id: 'vclip_1', patternId: 'pat_v2', trackIndex: 5, startBar: 0, lengthBars: 2 },
      { id: 'vclip_2', patternId: 'pat_v1', trackIndex: 0, startBar: 2, lengthBars: 4 },
      { id: 'vclip_3', patternId: 'pat_v1', trackIndex: 4, startBar: 2, lengthBars: 4 },
      { id: 'vclip_4', patternId: 'pat_v3', trackIndex: 0, startBar: 6, lengthBars: 2 },
      { id: 'vclip_5', patternId: 'pat_v3', trackIndex: 6, startBar: 6, lengthBars: 2 },
    ],
    master: { ...DEFAULT_MASTER, delayTime: 0.375, delayFeedback: 0.42, reverbMix: 0.26 },
    updatedAt: new Date().toISOString(),
  };
}

export function createEmptyProject(name = 'Nuova Sessione'): ProjectData {
  const channels: Channel[] = [
    makeDrumChannel('ch_kick', 'Cassa', 'kick', '#DE8335', 0.92),
    makeDrumChannel('ch_snare', 'Rullante', 'snare', '#C95F52', 0.74),
    makeDrumChannel('ch_hat', 'Hi-Hat', 'hihat', '#46938E', 0.56),
    makeSynthChannel('ch_bass', 'Basso Dub', '#B8704B', 0.84, SYNTH_PRESETS.dub_sub),
    makeSynthChannel('ch_synth', 'Rhodes Vinile', '#4A9E6B', 0.6, SYNTH_PRESETS.rhodes_vinile),
  ];

  const channelsMap: Pattern['channels'] = {};
  for (const ch of channels) {
    channelsMap[ch.id] = {
      steps: Array.from({ length: 16 }, () => ({ active: false, velocity: 0.85, pitchOffset: 0 })),
      notes: [],
    };
  }

  return {
    id: `proj_${Date.now()}`,
    name,
    bpm: 90,
    swing: 0.16,
    timeSignature: [4, 4],
    rootNote: 0,
    scale: 'minor',
    playlistBars: 16,
    loopStartBar: 0,
    loopEndBar: 4,
    channels,
    patterns: [
      {
        id: 'pat_1',
        name: 'Pattern 1',
        color: '#DE8335',
        lengthSteps: 16,
        channels: channelsMap,
      },
    ],
    playlist: [
      { id: 'clip_init', patternId: 'pat_1', trackIndex: 0, startBar: 0, lengthBars: 2 },
    ],
    master: { ...DEFAULT_MASTER },
    updatedAt: new Date().toISOString(),
  };
}

export const DEMO_PROJECTS: ProjectData[] = [
  createVinile88(),
  createNotteAMilano(),
  createTrapNotturno(),
  createSynthwave80(),
];

export const DRUM_CATALOG: { id: DrumKind; label: string; color: string }[] = [
  { id: 'kick', label: 'Cassa (Kick)', color: '#DE8335' },
  { id: 'snare', label: 'Rullante (Snare)', color: '#C95F52' },
  { id: 'clap', label: 'Clap Stereo', color: '#CCA045' },
  { id: 'hihat', label: 'Hi-Hat Chiuso', color: '#46938E' },
  { id: 'openhat', label: 'Hi-Hat Aperto', color: '#8F8A72' },
  { id: 'rim', label: 'Rimshot Dub', color: '#9472A8' },
  { id: 'tom', label: 'Tom Analogico', color: '#B8704B' },
  { id: 'crash', label: 'Piatto Crash', color: '#4A9E6B' },
];
