import test from 'node:test';
import assert from 'node:assert/strict';
import {
  importExternalProjectFiles,
  parseBinaryPlist,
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

/** Build a genuine Apple Binary Property List (bplist00) containing Logic Pro metadata */
function makeMinimalBinaryPlist(bpmFloat: number, songKey: string, tracks: number): ArrayBuffer {
  const objects: Uint8Array[] = [];

  const encAscii = (s: string): Uint8Array => {
    const out = new Uint8Array(1 + s.length);
    out[0] = 0x50 | s.length;
    for (let i = 0; i < s.length; i++) out[1 + i] = s.charCodeAt(i);
    return out;
  };
  const encFloat64 = (n: number): Uint8Array => {
    const out = new Uint8Array(9);
    out[0] = 0x23;
    new DataView(out.buffer).setFloat64(1, n, false);
    return out;
  };
  const encInt1 = (n: number): Uint8Array => new Uint8Array([0x10, n & 0xff]);

  // 0: root dict with 3 keys -> refs [1, 2, 3], vals [4, 5, 6]
  objects.push(new Uint8Array([0xd3, 1, 2, 3, 4, 5, 6]));
  objects.push(encAscii('BeatsPerMinute')); // 1
  objects.push(encAscii('SongKey')); // 2
  objects.push(encAscii('NumberOfTracks')); // 3
  objects.push(encFloat64(bpmFloat)); // 4
  objects.push(encAscii(songKey)); // 5
  objects.push(encInt1(tracks)); // 6

  const header = new TextEncoder().encode('bplist00');
  const offsets: number[] = [];
  let cursor = header.length;
  for (const obj of objects) {
    offsets.push(cursor);
    cursor += obj.length;
  }

  const offsetTableOffset = cursor;
  const trailer = new Uint8Array(32);
  const tv = new DataView(trailer.buffer);
  trailer[6] = 1; // offsetIntSize = 1 byte
  trailer[7] = 1; // objectRefSize = 1 byte
  tv.setUint32(12, objects.length, false); // numObjects (low 32)
  tv.setUint32(20, 0, false); // topObject = 0
  tv.setUint32(28, offsetTableOffset, false); // offsetTableOffset (low 32)

  const totalLen = cursor + offsets.length + 32;
  const result = new Uint8Array(totalLen);
  result.set(header, 0);
  let p = header.length;
  for (const obj of objects) {
    result.set(obj, p);
    p += obj.length;
  }
  for (const off of offsets) {
    result[p++] = off;
  }
  result.set(trailer, p);
  return result.buffer;
}

/** Build a valid Stored (method 0) ZIP archive from entries */
function makeStoredZip(entries: Array<{ name: string; data: Uint8Array }>): ArrayBuffer {
  const localParts: Uint8Array[] = [];
  const cdParts: Uint8Array[] = [];
  let offset = 0;

  for (const ent of entries) {
    const nameBytes = new TextEncoder().encode(ent.name);
    const lfh = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(lfh.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(8, 0, true); // store
    lv.setUint32(18, ent.data.length, true);
    lv.setUint32(22, ent.data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lfh.set(nameBytes, 30);

    const cdh = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(cdh.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(10, 0, true); // store
    cv.setUint32(20, ent.data.length, true);
    cv.setUint32(24, ent.data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    cdh.set(nameBytes, 46);

    localParts.push(lfh, ent.data);
    cdParts.push(cdh);
    offset += lfh.length + ent.data.length;
  }

  const cdOffset = offset;
  const cdSize = cdParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, cdOffset, true);

  const total = cdOffset + cdSize + 22;
  const out = new Uint8Array(total);
  let pos = 0;
  for (const part of [...localParts, ...cdParts, eocd]) {
    out.set(part, pos);
    pos += part.length;
  }
  return out.buffer;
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

test('parseFlpBuffer decodes sample filenames (Event 196), drum steps (tickLen=0), and 4-bar 64-step notes without truncation', () => {
  const dt: number[] = [];
  const pushStr = (id: number, str: string) => {
    const b = Array.from(str).map((c) => c.charCodeAt(0)).concat(0);
    dt.push(id, b.length, ...b);
  };
  const tVal = 142_000;
  dt.push(156, tVal & 0xff, (tVal >> 8) & 0xff, (tVal >> 16) & 0xff, (tVal >> 24) & 0xff);
  pushStr(194, 'Drill Milano');
  // Channel 0: Sampler Kick with NO custom ChanName, only SampleFileName (Event 196)
  dt.push(64, 0, 0);
  pushStr(196, 'C:\\FL\\Packs\\Drums\\808_Kick_Hard.wav');
  // Channel 1: Piano Lead
  dt.push(64, 1, 0);
  pushStr(203, 'Dark Piano');
  // Pattern 1
  dt.push(65, 1, 0);
  pushStr(193, 'Main 4 Bars');
  // Event 224: 2 records (48 bytes): 1 step hit (tickLen=0) on Kick ch 0 at step 0, and 1 Piano Roll note on ch 1 at step 48 (bar 4!)
  const recs = new Uint8Array(48);
  const rv = new DataView(recs.buffer);
  // Record 0: Kick step hit at tick 0, len 0
  rv.setUint32(0, 0, true);
  rv.setUint16(6, 0, true);
  rv.setUint32(8, 0, true);
  rv.setUint16(12, 60, true);
  recs[21] = 120;
  // Record 1: Piano note at step 48 (tick = 48 * 24 = 1152 at PPQ 96), len 96 (4 steps), pitch 67
  rv.setUint32(24 + 0, 1152, true);
  rv.setUint16(24 + 6, 1, true);
  rv.setUint32(24 + 8, 96, true);
  rv.setUint16(24 + 12, 67, true);
  recs[24 + 21] = 100;
  dt.push(224, 48, ...recs);

  const buf = new ArrayBuffer(22 + dt.length);
  const view = new DataView(buf);
  const u8 = new Uint8Array(buf);
  u8.set([0x46, 0x4c, 0x68, 0x64], 0);
  view.setUint32(4, 6, true);
  view.setUint16(12, 96, true);
  u8.set([0x46, 0x4c, 0x64, 0x74], 14);
  view.setUint32(18, dt.length, true);
  u8.set(dt, 22);

  const res = parseFlpBuffer(buf, 'drill.flp');
  assert.equal(res.project.bpm, 142);
  assert.equal(res.project.channels[0].name, '808 Kick Hard');
  assert.equal(res.project.channels[0].type, 'drum');
  assert.equal(res.project.channels[0].drumKind, 'kick');
  assert.equal(res.project.patterns[0].lengthSteps, 64);
  assert.equal(res.project.patterns[0].channels[res.project.channels[0].id].steps[0].active, true);
  const pianoNotes = res.project.patterns[0].channels[res.project.channels[1].id].notes;
  assert.equal(pianoNotes.length, 1);
  assert.equal(pianoNotes[0].startStep, 48);
  assert.equal(pianoNotes[0].pitch, 67);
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

test('parseBinaryPlist & parseLogicMetaDataPlist decode modern Apple binary bplist00 MetaData.plist', () => {
  const bplistBuf = makeMinimalBinaryPlist(129.6, 'Ebm', 6);
  const parsedObj = parseBinaryPlist(bplistBuf) as Record<string, unknown>;
  assert.ok(parsedObj);
  assert.equal(Math.round(Number(parsedObj.BeatsPerMinute)), 130);
  assert.equal(parsedObj.SongKey, 'Ebm');
  assert.equal(parsedObj.NumberOfTracks, 6);

  const res = parseLogicMetaDataPlist(bplistBuf, 'Logic Binary Test');
  assert.equal(res.project.bpm, 130);
  assert.equal(res.project.rootNote, 3); // D# / Eb
  assert.equal(res.project.scale, 'minor');
  assert.equal(res.project.channels.length, 6);
});

test('importExternalProjectFiles prioritizes MetaData.plist over DisplayState.plist inside .logicx folders and unpacks .zip', async () => {
  const displayState = new File(['<plist><dict><key>Zoom</key><integer>5</integer></dict></plist>'], 'DisplayState.plist');
  Object.defineProperty(displayState, 'webkitRelativePath', {
    value: 'Estate.logicx/Alternatives/000/DisplayState.plist',
  });
  const metaData = new File([makeMinimalBinaryPlist(115, 'Gm', 5)], 'MetaData.plist');
  Object.defineProperty(metaData, 'webkitRelativePath', {
    value: 'Estate.logicx/Alternatives/000/MetaData.plist',
  });

  const logicRes = await importExternalProjectFiles([displayState, metaData]);
  assert.equal(logicRes.report.format, 'logic');
  assert.equal(logicRes.project.name, 'Estate');
  assert.equal(logicRes.project.bpm, 115);
  assert.equal(logicRes.project.rootNote, 7); // G
  assert.equal(logicRes.project.channels.length, 5);

  // Now verify FL Studio .zip looped package extraction
  const flpBuf = makeMinimalFlp(150, 'Zipped Beat', 'Lead FM');
  const zipBuf = makeStoredZip([{ name: 'ZippedBeat/Zipped Beat.flp', data: new Uint8Array(flpBuf) }]);
  const zipFile = new File([zipBuf], 'ZippedBeat.zip', { type: 'application/zip' });
  const zipRes = await importExternalProjectFiles([zipFile]);
  assert.equal(zipRes.report.format, 'flp');
  assert.equal(zipRes.project.name, 'Zipped Beat');
  assert.equal(zipRes.project.bpm, 150);
  assert.equal(zipRes.report.noteCount, 1);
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

test('parseLogicMetaDataPlist accurately maps flat keys (Bb, Eb, Db, Ab) and decimal real BPM', () => {
  const cases: Array<[string, number, 'minor' | 'major']> = [
    ['Bbm', 10, 'minor'],
    ['Eb', 3, 'major'],
    ['Dbm', 1, 'minor'],
    ['Ab', 8, 'major'],
    ['Gb', 6, 'major'],
  ];

  for (const [keyStr, expectedRoot, expectedScale] of cases) {
    const xml = `<plist><dict>
      <key>BeatsPerMinute</key><real>127.6</real>
      <key>SongKey</key><string>${keyStr}</string>
    </dict></plist>`;
    const res = parseLogicMetaDataPlist(xml, `Key ${keyStr}`);
    assert.equal(res.project.bpm, 128);
    assert.equal(res.project.rootNote, expectedRoot, `Failed root for ${keyStr}`);
    assert.equal(res.project.scale, expectedScale, `Failed scale for ${keyStr}`);
  }
});

test('parseLogicMetaDataPlist merges companion MIDI notes with Logic metadata', () => {
  const source = DEMO_PROJECTS[0];
  const midiBytes = encodeProjectToMidi(source, source.patterns[0]);
  const midiRes = parseMidiBuffer(midiBytes.buffer, 'logic_tracks.mid');
  const xml = `<plist><dict>
    <key>BeatsPerMinute</key><integer>132</integer>
    <key>SongKey</key><string>Fm</string>
  </dict></plist>`;
  const merged = parseLogicMetaDataPlist(xml, 'Progetto Completo Logic', midiRes);
  assert.equal(merged.report.format, 'logic');
  assert.equal(merged.project.bpm, 132);
  assert.equal(merged.project.rootNote, 5); // F
  assert.equal(merged.project.scale, 'minor');
  assert.equal(merged.report.noteCount, midiRes.report.noteCount);
});

test('parseFlpBuffer and parseMidiBuffer throw clear errors on corrupted headers', () => {
  const garbage = new TextEncoder().encode('NOT_A_VALID_DAW_FILE').buffer;
  assert.throws(() => parseFlpBuffer(garbage, 'bad.flp'));
  assert.throws(() => parseMidiBuffer(garbage, 'bad.mid'));
});

test('parseFlpBuffer handles FL 21/2024 60-byte PlaylistItems and isolates Mixer FX names', () => {
  const events: number[] = [];
  const pushStrEv = (id: number, str: string, utf16 = false) => {
    const raw: number[] = [];
    if (utf16) {
      for (let i = 0; i < str.length; i++) {
        const c = str.charCodeAt(i);
        raw.push(c & 0xff, (c >> 8) & 0xff);
      }
      raw.push(0, 0);
    } else {
      for (let i = 0; i < str.length; i++) raw.push(str.charCodeAt(i));
      raw.push(0);
    }
    events.push(id, raw.length, ...raw);
  };

  // FL 21.2.3 version (Ev 199) + Title (Ev 194) + BPM 138 (Ev 156)
  pushStrEv(199, '21.2.3.4004', false);
  pushStrEv(194, 'FL21 Test Beat', true);
  events.push(156, 0x10, 0x1b, 0x02, 0x00); // 138000 LE

  // Channel 0: Bass Lead
  events.push(64, 0, 0);
  pushStrEv(203, '808 Sub Bass', true);

  // Pattern 1 with 1 Piano Roll note on Channel 0
  events.push(65, 1, 0);
  pushStrEv(193, 'Main Bass', true);
  const noteRec = new Uint8Array(24);
  const nView = new DataView(noteRec.buffer);
  nView.setUint32(0, 0, true); // tick 0
  nView.setUint16(6, 0, true); // rackCh 0
  nView.setUint32(8, 96, true); // 1 beat
  nView.setUint16(12, 48, true); // C3
  noteRec[21] = 110;
  events.push(224, 24, ...noteRec);

  // FL 21 60-byte PlaylistItems (2 clips of Pattern 1 at bar 0 and bar 4)
  const plRecs = new Uint8Array(120);
  const plView = new DataView(plRecs.buffer);
  for (let i = 0; i < 2; i++) {
    const base = i * 60;
    plView.setUint32(base + 0, i * 96 * 4 * 4, true); // bar 0, bar 4
    plView.setUint16(base + 4, 20480, true); // patternBase
    plView.setUint16(base + 6, 20481, true); // pattern 1
    plView.setUint32(base + 8, 96 * 4 * 4, true); // 4 bars
    plView.setUint32(base + 12, 500, true); // track 1
  }
  events.push(233, 120, ...plRecs);

  // Mixer section: Master + Fruity Limiter FX (MUST NOT overwrite Channel 0 name!)
  pushStrEv(204, 'Master', true);
  pushStrEv(201, 'Fruity Limiter', true);
  pushStrEv(203, 'Fruity Limiter', true);

  const total = new Uint8Array(14 + 8 + events.length);
  const v = new DataView(total.buffer);
  total.set([0x46, 0x4c, 0x68, 0x64], 0); // FLhd
  v.setUint32(4, 6, true);
  v.setUint16(12, 96, true); // ppq
  total.set([0x46, 0x4c, 0x64, 0x74], 14); // FLdt
  v.setUint32(18, events.length, true);
  total.set(events, 22);

  const res = parseFlpBuffer(total.buffer, 'fl21.flp');
  assert.equal(res.project.bpm, 138);
  assert.equal(res.project.channels[0].name, '808 Sub Bass');
  assert.equal(res.project.playlist.length, 2);
  assert.equal(res.project.playlist[1].startBar, 4);
  assert.ok(res.report.notes[0].includes('FL Studio 21.2.3.4004'));
});

test('parseFlpBuffer decodes FL Studio 24/25/26 1-byte Event 172 (0xAC), guards header Ev 1, isolates Edison FX, and maps FPC Empty as drum kit', () => {
  const events: number[] = [];
  const pushStrEv = (id: number, str: string, utf16 = false) => {
    const raw: number[] = [];
    if (utf16) {
      for (let i = 0; i < str.length; i++) {
        const c = str.charCodeAt(i);
        raw.push(c & 0xff, (c >> 8) & 0xff);
      }
      raw.push(0, 0);
    } else {
      for (let i = 0; i < str.length; i++) raw.push(str.charCodeAt(i));
      raw.push(0);
    }
    events.push(id, raw.length, ...raw);
  };

  // FL 26.1.7.5654 version (Ev 199)
  pushStrEv(199, '26.1.7.5654', false);
  // FL Studio 26 1-byte Event 172 (0xAC) followed by header Ev 1 = 0 (MUST NOT inject phantom note!)
  events.push(172, 1);
  events.push(1, 0);
  // BPM 87 (87000 LE = 0x000153d8)
  events.push(156, 0xd8, 0x53, 0x01, 0x00);
  // Empty Ev 194 title (UTF-16 null terminator) -> must keep filename 'MUstung 67'
  events.push(194, 2, 0, 0);
  // Second 1-byte Event 172 + header Ev 1 + Ev 0
  events.push(172, 0);
  events.push(1, 0);
  events.push(0, 0);

  // Pattern 1 BEFORE channels (as FL Studio 26 writes it) with 2 notes on ch 1 (Slicex) and ch 2 (FPC)
  events.push(65, 1, 0);
  const recs = new Uint8Array(48);
  const rv = new DataView(recs.buffer);
  // Note 0: rackCh 1 (Slicex), tick 0, len 96, key 60
  rv.setUint32(0, 0, true);
  rv.setUint16(6, 1, true);
  rv.setUint32(8, 96, true);
  rv.setUint16(12, 60, true);
  recs[21] = 100;
  // Note 1: rackCh 2 (FPC), tick 48, len 12, key 36 (GM Kick)
  rv.setUint32(24, 48, true);
  rv.setUint16(30, 2, true);
  rv.setUint32(32, 12, true);
  rv.setUint16(36, 36, true);
  recs[45] = 115;
  events.push(224, 48, ...recs);

  // Channel 0: empty Sampler
  events.push(64, 0, 0);
  pushStrEv(203, 'Sampler', true);
  // Channel 1: Slicex with custom sample name
  events.push(64, 1, 0);
  pushStrEv(201, 'Slicex', true);
  pushStrEv(203, 'Lambs Bread Sampled', true);
  // Channel 2: FPC with generic preset name 'Empty' -> must resolve to 'FPC' drum kit!
  events.push(64, 2, 0);
  pushStrEv(201, 'FPC', true);
  pushStrEv(203, 'Empty', true);

  // Empty Playlist (Ev 233 len=0) followed by Mixer FX Edison BEFORE any Ev 204
  events.push(233, 0);
  pushStrEv(201, 'Edison', true);

  const total = new Uint8Array(14 + 8 + events.length);
  const v = new DataView(total.buffer);
  total.set([0x46, 0x4c, 0x68, 0x64], 0);
  v.setUint32(4, 6, true);
  v.setUint16(10, 3, true); // headerNumChannels = 3
  v.setUint16(12, 96, true);
  total.set([0x46, 0x4c, 0x64, 0x74], 14);
  v.setUint32(18, events.length, true);
  total.set(events, 22);

  const res = parseFlpBuffer(total.buffer, 'MUstung 67.flp');
  assert.equal(res.project.name, 'MUstung 67');
  assert.equal(res.project.bpm, 87);
  assert.equal(res.project.channels.length, 3);
  assert.equal(res.project.channels[0].name, 'Sampler');
  assert.equal(res.project.channels[1].name, 'Lambs Bread Sampled');
  assert.equal(res.project.channels[2].name, 'FPC');
  assert.equal(res.project.channels[2].type, 'drum');
  assert.equal(res.report.noteCount, 2);
  // Verify Sampler (ch 0) has 0 phantom notes from header Ev 1
  const ch0 = res.project.patterns[0].channels[res.project.channels[0].id];
  assert.equal(ch0.notes.length, 0);
  assert.equal(ch0.steps.filter((s) => s.active).length, 0);
  assert.ok(res.report.notes[0].includes('FL Studio 26.1.7.5654'));
});
