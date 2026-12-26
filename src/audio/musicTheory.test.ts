import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildChordNotes,
  encodePcmChannelsToWav,
  formatTransportTime,
  gainToDbString,
  getActiveClipsAtBar,
  getSwingOffsetSeconds,
  isBlackKey,
  isNoteInScale,
  midiToFrequency,
  midiToNoteName,
  quantizeStep,
  snapPitchToScale,
  stepDurationSeconds,
} from './musicTheory';

test('midiToFrequency returns accurate concert pitch frequencies', () => {
  assert.equal(Math.round(midiToFrequency(69) * 100) / 100, 440);
  assert.equal(Math.round(midiToFrequency(57) * 100) / 100, 220);
  assert.equal(Math.round(midiToFrequency(81) * 100) / 100, 880);
});

test('midiToNoteName formats octave and accidentals accurately', () => {
  assert.equal(midiToNoteName(60), 'C4');
  assert.equal(midiToNoteName(61), 'C#4');
  assert.equal(midiToNoteName(69), 'A4');
  assert.equal(midiToNoteName(36), 'C2');
});

test('isBlackKey identifies sharps/flats correctly', () => {
  assert.equal(isBlackKey(60), false);
  assert.equal(isBlackKey(61), true);
  assert.equal(isBlackKey(64), false);
  assert.equal(isBlackKey(66), true);
});

test('scale membership and snapping enforce root and intervals', () => {
  // C minor: C D Eb F G Ab Bb
  assert.equal(isNoteInScale(60, 0, 'minor'), true);
  assert.equal(isNoteInScale(63, 0, 'minor'), true);
  assert.equal(isNoteInScale(64, 0, 'minor'), false); // E natural not in C minor
  assert.equal(snapPitchToScale(64, 0, 'minor'), 63); // snaps to Eb
  assert.equal(isNoteInScale(62, 2, 'minor'), true); // D in D minor
});

test('buildChordNotes creates unique clamped MIDI note events', () => {
  const chord = buildChordNotes(60, 4, 4, 0.8, [0, 4, 7], 'test');
  assert.equal(chord.length, 3);
  assert.deepEqual(chord.map((n) => n.pitch), [60, 64, 67]);
  assert.equal(chord[0].startStep, 4);
  assert.equal(chord[0].duration, 4);
});

test('stepDurationSeconds and swing offset calculate groove timing', () => {
  assert.equal(stepDurationSeconds(120), 0.125); // 16th note at 120 BPM = 125ms
  assert.equal(getSwingOffsetSeconds(0, 120, 0.4), 0);
  assert.ok(getSwingOffsetSeconds(1, 120, 0.4) > 0);
});

test('formatTransportTime and gainToDbString format studio readouts', () => {
  assert.equal(formatTransportTime(0), '01:01:01');
  assert.equal(formatTransportTime(4), '01:02:01');
  assert.equal(formatTransportTime(16), '02:01:01');
  assert.equal(gainToDbString(0), '-∞ dB');
  assert.equal(gainToDbString(1), '+0.0 dB');
});

test('quantizeStep and getActiveClipsAtBar align grid and playlist playback', () => {
  assert.equal(quantizeStep(1.4, 0.5), 1.5);
  assert.equal(quantizeStep(3.1, 1), 3);

  const clips = [
    { id: 'c1', patternId: 'p1', trackIndex: 0, startBar: 0, lengthBars: 2 },
    { id: 'c2', patternId: 'p2', trackIndex: 1, startBar: 1, lengthBars: 3 },
  ];
  assert.equal(getActiveClipsAtBar(clips, 0.5).length, 1);
  assert.equal(getActiveClipsAtBar(clips, 1.5).length, 2);
  assert.equal(getActiveClipsAtBar(clips, 4).length, 0);
});

test('encodePcmChannelsToWav outputs valid 16-bit PCM RIFF header', () => {
  const left = new Float32Array([0, 0.5, -0.5, 1]);
  const right = new Float32Array([0, 0.25, -0.25, -1]);
  const wav = encodePcmChannelsToWav([left, right], 44100);
  const view = new DataView(wav);
  const riff = String.fromCharCode(view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3));
  const wave = String.fromCharCode(view.getUint8(8), view.getUint8(9), view.getUint8(10), view.getUint8(11));
  assert.equal(riff, 'RIFF');
  assert.equal(wave, 'WAVE');
  assert.equal(view.getUint16(22, true), 2); // stereo
  assert.equal(view.getUint32(24, true), 44100); // sampleRate
  assert.equal(view.getUint16(34, true), 16); // bitsPerSample
  assert.equal(wav.byteLength, 44 + 4 * 2 * 2);
});
