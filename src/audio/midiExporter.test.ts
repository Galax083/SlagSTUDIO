import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeProjectToMidi } from './midiExporter';
import { DEMO_PROJECTS } from '../data/presets';

test('encodeProjectToMidi outputs valid SMF Format 1 MIDI header and tracks', () => {
  const project = DEMO_PROJECTS[0];
  const midi = encodeProjectToMidi(project, project.patterns[0]);
  const header = String.fromCharCode(midi[0], midi[1], midi[2], midi[3]);
  assert.equal(header, 'MThd');
  // Format 1
  assert.equal(midi[9], 1);
  // At least tempo track + multiple instrument tracks
  const numTracks = (midi[10] << 8) | midi[11];
  assert.ok(numTracks >= 4, `Expected >=4 MIDI tracks, got ${numTracks}`);
  // First track chunk starts with MTrk
  const firstTrack = String.fromCharCode(midi[14], midi[15], midi[16], midi[17]);
  assert.equal(firstTrack, 'MTrk');
});

test('encodeProjectToMidi exports full song arrangement clips', () => {
  const project = DEMO_PROJECTS[0];
  const midi = encodeProjectToMidi(project);
  assert.ok(midi.length > 200, 'Full song MIDI should contain substantial event bytes');
});
