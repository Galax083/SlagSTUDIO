import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseFlpBuffer,
  parseLogicMetaDataPlist,
  parseMidiBuffer,
} from './projectImporters';
import { encodeProjectToMidi } from './midiExporter';
import { DEMO_PROJECTS } from '../data/presets';

function makeMinimalFlp(bpm: number, title: string, channelName: string): ArrayBuffer {
  const pushStrEvent = (id: number, str: string, out: number[]) => {
    const strBytes = Array.from(str).map((c) => c.charCodeAt(0)).concat(0);
    out.push(id, strBytes.length, ...strBytes);
  };

  const dt: number[] = [];
  // Event 156 (uint32 LE): tempo * 1000
  const tVal = bpm * 1000;
  dt.push(156, tVal & 0xff, (tVal >> 8) & 0xff, (tVal >> 16) & 0xff, (tVal >> 24) & 0xff);
  // Event 194: Project title
  pushStrEvent(194, title, dt);
  // Event 64: Channel 0
  dt.push(64, 0, 0);
  // Event 203: Channel name
  pushStrEvent(203, channelName, dt);
  // Event 65: Pattern 1
  dt.push(65, 1, 0);
  // Event 193: Pattern name
  pushStrEvent(193, 'Main Loop', dt);
  // Event 224: 1 FL note (24 bytes) at tick 0, rackCh 0, len 96 (1 beat = 4 steps), key 60 (C4), vel 110
  const noteRec = new Uint8Array(24);
  const nv = new DataView(noteRec.buffer);
  nv.setUint32(0, 0, true); // tickPos
  nv.setUint16(6, 0, true); // rackCh
  nv.setUint32(8, 96, true); // tickLen
  nv.setUint16(12, 60, true); // key C4
  noteRec[21] = 110; // velocity
  dt.push(224, 24, ...noteRec);

  const total = 14 + 8 + dt.length;
  const buf = new ArrayBuffer(total);
  const view = new DataView(buf);
  const u8 = new Uint8Array(buf);

  // FLhd
  u8.set([0x46, 0x4c, 0x68, 0x64], 0);
  view.setUint32(4, 6, true);
  view.setUint16(8, 0, true);
  view.setUint16(10, 1, true);
  view.setUint16(12, 96, true); // PPQ = 96

  // FLdt
  u8.set([0x46, 0x4c, 0x64, 0x74], 14);
  view.setUint32(18, dt.length, true);
  u8.set(dt, 22);

  return buf;
}

test('parseFlpBuffer extracts tempo, title, channel, pattern, and Piano Roll notes from binary .flp', () => {
  const flp = makeMinimalFlp(134, 'Trap Roma', '808 Sub Bass');
  const res = parseFlpBuffer(flp, 'trap_roma.flp');
  assert.equal(res.report.format, 'flp');
  assert.equal(res.project.name, 'Trap Roma');
  assert.equal(res.project.bpm, 134);
  assert.equal(res.project.channels.length, 1);
  assert.equal(res.project.channels[0].name, '808 Sub Bass');
  assert.equal(res.project.channels[0].type, 'synth');
  assert.equal(res.report.noteCount, 1);
  const importedNotes = res.project.patterns[0].channels[res.project.channels[0].id].notes;
  assert.equal(importedNotes[0].pitch, 60);
  assert.equal(importedNotes[0].duration, 4);
});

test('parseLogicMetaDataPlist parses Logic Pro XML MetaData.plist tempo, key, signature, and instruments', () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
  <plist version="1.0">
    <dict>
      <key>BeatsPerMinute</key><integer>126</integer>
      <key>SongSignatureNumerator</key><integer>4</integer>
      <key>SongSignatureDenominator</key><integer>4</integer>
      <key>SongKey</key><string>Am</string>
      <key>NumberOfTracks</key><integer>4</integer>
      <key>SamplerInstrumentsFiles</key>
      <array>
        <string>/Library/Kick 808.exs</string>
        <string>/Library/Warm Pad.exs</string>
        <string>/Library/Electric Piano.exs</string>
      </array>
    </dict>
  </plist>`;

  const res = parseLogicMetaDataPlist(xml, 'Sessione Logic');
  assert.equal(res.report.format, 'logic');
  assert.equal(res.project.name, 'Sessione Logic');
  assert.equal(res.project.bpm, 126);
  assert.equal(res.project.rootNote, 9); // A
  assert.equal(res.project.scale, 'minor');
  assert.equal(res.project.channels.length, 4);
  assert.equal(res.project.channels[0].type, 'drum');
  assert.equal(res.project.channels[1].name, 'Warm Pad');
});

test('parseMidiBuffer round-trips SlagStudio exported MIDI accurately', () => {
  const source = DEMO_PROJECTS[0];
  const midiBytes = encodeProjectToMidi(source, source.patterns[0]);
  const res = parseMidiBuffer(midiBytes.buffer, 'notte_a_milano.mid');
  assert.equal(res.report.format, 'midi');
  assert.equal(res.project.bpm, source.bpm);
  assert.ok(res.project.channels.length >= 4);
  assert.ok(res.report.noteCount >= 10);
});
