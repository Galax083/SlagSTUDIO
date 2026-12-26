import type { NoteEvent, Pattern, PlaylistClip, ScaleType } from '../types/daw';

export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;

export const SCALE_DEFINITIONS: Record<
  ScaleType,
  { label: string; intervals: number[] }
> = {
  chromatic: { label: 'Cromatica', intervals: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },
  minor: { label: 'Minore Naturale', intervals: [0, 2, 3, 5, 7, 8, 10] },
  major: { label: 'Maggiore', intervals: [0, 2, 4, 5, 7, 9, 11] },
  pentatonic_minor: { label: 'Pentatonica Minore', intervals: [0, 3, 5, 7, 10] },
  pentatonic_major: { label: 'Pentatonica Maggiore', intervals: [0, 2, 4, 7, 9] },
  dorian: { label: 'Dorica', intervals: [0, 2, 3, 5, 7, 9, 10] },
  phrygian: { label: 'Frigia', intervals: [0, 1, 3, 5, 7, 8, 10] },
  harmonic_minor: { label: 'Minore Armonica', intervals: [0, 2, 3, 5, 7, 8, 11] },
};

export const CHORD_TEMPLATES: { id: string; label: string; intervals: number[] }[] = [
  { id: 'single', label: 'Nota singola', intervals: [0] },
  { id: 'maj', label: 'Triade Maggiore', intervals: [0, 4, 7] },
  { id: 'min', label: 'Triade Minore', intervals: [0, 3, 7] },
  { id: 'maj7', label: 'Accordo Maj7', intervals: [0, 4, 7, 11] },
  { id: 'min7', label: 'Accordo Min7', intervals: [0, 3, 7, 10] },
  { id: 'sus4', label: 'Accordo Sus4', intervals: [0, 5, 7] },
  { id: 'power', label: 'Power Chord (5ª)', intervals: [0, 7, 12] },
];

export function midiToFrequency(midi: number): number {
  const clamped = Math.max(0, Math.min(127, midi));
  return 440 * Math.pow(2, (clamped - 69) / 12);
}

export function midiToNoteName(midi: number): string {
  const rounded = Math.round(midi);
  const name = NOTE_NAMES[((rounded % 12) + 12) % 12];
  const octave = Math.floor(rounded / 12) - 1;
  return `${name}${octave}`;
}

export function isBlackKey(midi: number): boolean {
  const semitone = ((Math.round(midi) % 12) + 12) % 12;
  return semitone === 1 || semitone === 3 || semitone === 6 || semitone === 8 || semitone === 10;
}

export function isNoteInScale(midi: number, rootNote: number, scale: ScaleType): boolean {
  if (scale === 'chromatic') return true;
  const normalizedRoot = ((rootNote % 12) + 12) % 12;
  const semitone = (((Math.round(midi) - normalizedRoot) % 12) + 12) % 12;
  return SCALE_DEFINITIONS[scale].intervals.includes(semitone);
}

export function snapPitchToScale(midi: number, rootNote: number, scale: ScaleType): number {
  if (isNoteInScale(midi, rootNote, scale)) return Math.round(midi);
  for (let delta = 1; delta <= 6; delta++) {
    if (isNoteInScale(midi - delta, rootNote, scale)) return Math.round(midi - delta);
    if (isNoteInScale(midi + delta, rootNote, scale)) return Math.round(midi + delta);
  }
  return Math.round(midi);
}

export function buildChordNotes(
  basePitch: number,
  startStep: number,
  duration: number,
  velocity: number,
  intervals: number[],
  idPrefix = 'note'
): NoteEvent[] {
  return intervals
    .map((interval, idx) => ({
      id: `${idPrefix}_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      pitch: Math.max(24, Math.min(96, basePitch + interval)),
      startStep,
      duration,
      velocity,
    }))
    .filter((n, idx, arr) => arr.findIndex((o) => o.pitch === n.pitch) === idx);
}

export function stepDurationSeconds(bpm: number): number {
  const safeBpm = Math.max(40, Math.min(260, bpm));
  // 1 beat = quarter note = 4 sixteenth steps
  return 60 / safeBpm / 4;
}

export function getSwingOffsetSeconds(stepIndex: number, bpm: number, swing: number): number {
  // Odd 16th steps are delayed slightly for groove
  const clampedSwing = Math.max(0, Math.min(0.65, swing));
  if (Math.abs(stepIndex % 2) === 1) {
    return stepDurationSeconds(bpm) * clampedSwing * 0.55;
  }
  return 0;
}

export function formatTransportTime(stepIndex: number, stepsPerBar = 16): string {
  const safeStep = Math.max(0, Math.floor(stepIndex));
  const bar = Math.floor(safeStep / stepsPerBar) + 1;
  const beat = Math.floor((safeStep % stepsPerBar) / 4) + 1;
  const sub = (safeStep % 4) + 1;
  return `${String(bar).padStart(2, '0')}:${String(beat).padStart(2, '0')}:${String(sub).padStart(2, '0')}`;
}

export function gainToDbString(gain: number): string {
  if (gain <= 0.001) return '-∞ dB';
  const db = 20 * Math.log10(gain);
  const formatted = db >= 0 ? `+${db.toFixed(1)}` : db.toFixed(1);
  return `${formatted} dB`;
}

export function quantizeStep(step: number, snapSteps: number): number {
  if (snapSteps <= 0) return Math.max(0, step);
  return Math.max(0, Math.round(step / snapSteps) * snapSteps);
}

export function getActiveClipsAtBar(
  playlist: PlaylistClip[],
  barFloat: number
): PlaylistClip[] {
  return playlist.filter(
    (clip) => barFloat >= clip.startBar && barFloat < clip.startBar + clip.lengthBars
  );
}

export function getTotalSongBars(playlist: PlaylistClip[], patterns: Pattern[], minBars = 8): number {
  let maxBar = minBars;
  for (const clip of playlist) {
    const end = clip.startBar + clip.lengthBars;
    if (end > maxBar) maxBar = end;
  }
  if (playlist.length === 0 && patterns.length > 0) {
    const first = patterns[0];
    maxBar = Math.max(minBars, Math.ceil(first.lengthSteps / 16));
  }
  return Math.ceil(maxBar);
}

/**
 * Pure PCM 16-bit stereo/mono WAV file encoder (no external libraries).
 */
export function encodePcmChannelsToWav(
  channels: Float32Array[],
  sampleRate: number
): ArrayBuffer {
  const numChannels = Math.max(1, channels.length);
  const numFrames = channels[0]?.length ?? 0;
  const bytesPerSample = 2; // 16-bit PCM
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = numFrames * blockAlign;

  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  // RIFF header
  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');

  // fmt subchunk
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // AudioFormat = PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // BitsPerSample

  // data subchunk
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i] ?? 0));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return buffer;
}
