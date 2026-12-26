import type {
  Channel,
  DrumKind,
  NoteEvent,
  Pattern,
  PlaylistClip,
  ProjectData,
} from '../types/daw';
import {
  CHANNEL_COLORS,
  DEFAULT_FX,
  SYNTH_PRESETS,
} from '../data/presets';
import { createEmptyPatternChannel, createEmptySteps, validateProjectJson } from '../utils/storage';
import { NOTE_NAMES } from './musicTheory';

export interface ImportReport {
  format: 'flp' | 'logic' | 'midi' | 'slag';
  projectName: string;
  bpm: number;
  channelCount: number;
  noteCount: number;
  patternCount: number;
  notes: string[];
}

export interface ImportResult {
  project: ProjectData;
  report: ImportReport;
}

// ---------------------------------------------------------------------------
// Helpers: Smart instrument classification from track / channel name
// ---------------------------------------------------------------------------

function inferChannelKind(name: string, isDrumMidiChannel = false): {
  type: 'drum' | 'synth';
  drumKind?: DrumKind;
  presetKey: keyof typeof SYNTH_PRESETS;
} {
  const lower = name.toLowerCase();
  if (/(kick|cassa|bd|bass\s*drum)/.test(lower)) {
    return { type: 'drum', drumKind: 'kick', presetKey: 'drum_default' };
  }
  if (/(snare|rullante|sd)/.test(lower)) {
    return { type: 'drum', drumKind: 'snare', presetKey: 'drum_default' };
  }
  if (/(clap|handclap)/.test(lower)) {
    return { type: 'drum', drumKind: 'clap', presetKey: 'drum_default' };
  }
  if (/(open\s*hat|oh|open\s*hi)/.test(lower)) {
    return { type: 'drum', drumKind: 'openhat', presetKey: 'drum_default' };
  }
  if (/(hat|hh|hi-?hat|shaker)/.test(lower)) {
    return { type: 'drum', drumKind: 'hihat', presetKey: 'drum_default' };
  }
  if (/(rim|wood|clave|perc)/.test(lower)) {
    return { type: 'drum', drumKind: 'rim', presetKey: 'drum_default' };
  }
  if (/(tom|conga|bongo)/.test(lower)) {
    return { type: 'drum', drumKind: 'tom', presetKey: 'drum_default' };
  }
  if (/(crash|cymbal|ride|piatto)/.test(lower)) {
    return { type: 'drum', drumKind: 'crash', presetKey: 'drum_default' };
  }
  if (isDrumMidiChannel || /(drum|kit|batteria|808\s*kit)/.test(lower)) {
    return { type: 'drum', drumKind: 'kick', presetKey: 'drum_default' };
  }
  if (/(808|sub|bass|basso)/.test(lower)) {
    return { type: 'synth', presetKey: 'bass_808' };
  }
  if (/(acid|303|saw)/.test(lower)) {
    return { type: 'synth', presetKey: 'acid_bass' };
  }
  if (/(pad|string|choir|atmos|ambient|orchestra)/.test(lower)) {
    return { type: 'synth', presetKey: 'warm_pad' };
  }
  if (/(piano|rhodes|keys|ep|organ|clav)/.test(lower)) {
    return { type: 'synth', presetKey: 'piano_keys' };
  }
  if (/(lead|brass|synth|fm)/.test(lower)) {
    return { type: 'synth', presetKey: 'lead_keys' };
  }
  return { type: 'synth', presetKey: 'pluck_arp' };
}

function createChannelFromName(
  id: string,
  name: string,
  index: number,
  isDrumChannel = false
): Channel {
  const inferred = inferChannelKind(name, isDrumChannel);
  const color = CHANNEL_COLORS[index % CHANNEL_COLORS.length];
  return {
    id,
    name: name.trim() || `Traccia ${index + 1}`,
    type: inferred.type,
    drumKind: inferred.drumKind,
    color,
    volume: inferred.type === 'drum' ? 0.85 : 0.7,
    pan: 0,
    muted: false,
    solo: false,
    synth: { ...SYNTH_PRESETS[inferred.presetKey] },
    fx: { ...DEFAULT_FX },
  };
}

function buildMasterDefaults() {
  return {
    volume: 0.86,
    compressorThreshold: -14,
    compressorRatio: 4,
    delayTime: 0.375,
    delayFeedback: 0.32,
    reverbSize: 1.8,
    reverbMix: 0.24,
    limiterEnabled: true,
  };
}

function decodeFlString(bytes: Uint8Array): string {
  if (bytes.length === 0) return '';
  // FL Studio 12+ uses UTF-16LE null-terminated strings for many text events
  let zeroHighBytes = 0;
  for (let i = 1; i < bytes.length; i += 2) {
    if (bytes[i] === 0) zeroHighBytes++;
  }
  const looksUtf16 = bytes.length >= 2 && bytes.length % 2 === 0 && zeroHighBytes >= bytes.length / 4;
  let str = '';
  if (looksUtf16) {
    for (let i = 0; i + 1 < bytes.length; i += 2) {
      const code = bytes[i] | (bytes[i + 1] << 8);
      if (code === 0) break;
      str += String.fromCharCode(code);
    }
  } else {
    for (let i = 0; i < bytes.length; i++) {
      if (bytes[i] === 0) break;
      str += String.fromCharCode(bytes[i]);
    }
  }
  return str.replace(/[\x00-\x1F\x7F]/g, '').trim();
}

// ---------------------------------------------------------------------------
// 1. Standard MIDI (.mid) Binary Parser (SMF Format 0 & 1)
//    Compatible with exports from BOTH FL Studio and Logic Pro
// ---------------------------------------------------------------------------

export function parseMidiBuffer(buffer: ArrayBuffer, fileName = 'Progetto MIDI'): ImportResult {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);

  if (bytes.length < 14) {
    throw new Error('File MIDI troppo corto o corrotto.');
  }
  const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  if (magic !== 'MThd') {
    throw new Error('Intestazione MIDI (MThd) non trovata.');
  }

  const headerLen = view.getUint32(4, false);
  const numTracks = view.getUint16(10, false);
  const division = view.getUint16(12, false);
  const ppq = division > 0 && (division & 0x8000) === 0 ? division : 480;

  let offset = 8 + headerLen;
  let bpm = 120;
  let timeSig: [number, number] = [4, 4];

  interface ParsedTrack {
    name: string;
    isDrum: boolean;
    notes: NoteEvent[];
  }
  const parsedTracks: ParsedTrack[] = [];

  const readVarLen = (pos: number): { val: number; next: number } => {
    let val = 0;
    let p = pos;
    while (p < bytes.length) {
      const b = bytes[p++];
      val = (val << 7) | (b & 0x7f);
      if ((b & 0x80) === 0) break;
    }
    return { val, next: p };
  };

  for (let t = 0; t < numTracks && offset + 8 <= bytes.length; t++) {
    const chunkId = String.fromCharCode(
      bytes[offset],
      bytes[offset + 1],
      bytes[offset + 2],
      bytes[offset + 3]
    );
    const chunkLen = view.getUint32(offset + 4, false);
    offset += 8;
    const trackEnd = Math.min(bytes.length, offset + chunkLen);

    if (chunkId !== 'MTrk') {
      offset = trackEnd;
      continue;
    }

    let p = offset;
    let absTick = 0;
    let runningStatus = 0;
    let trackName = '';
    let drumHits = 0;
    let melodicHits = 0;
    const activeNotes = new Map<string, { startTick: number; velocity: number }>();
    const notes: NoteEvent[] = [];

    while (p < trackEnd) {
      const delta = readVarLen(p);
      absTick += delta.val;
      p = delta.next;
      if (p >= trackEnd) break;

      let status = bytes[p];
      if (status < 0x80) {
        status = runningStatus;
      } else {
        p++;
        if (status < 0xf0) runningStatus = status;
      }

      if (status === 0xff) {
        if (p >= trackEnd) break;
        const metaType = bytes[p++];
        const lenInfo = readVarLen(p);
        p = lenInfo.next;
        const metaLen = lenInfo.val;
        if (metaType === 0x51 && metaLen === 3 && p + 2 < trackEnd) {
          const usPerBeat = (bytes[p] << 16) | (bytes[p + 1] << 8) | bytes[p + 2];
          if (usPerBeat > 0) {
            bpm = Math.max(40, Math.min(240, Math.round(60_000_000 / usPerBeat)));
          }
        } else if (metaType === 0x58 && metaLen >= 2 && p + 1 < trackEnd) {
          timeSig = [bytes[p], Math.pow(2, bytes[p + 1])];
        } else if (metaType === 0x03 && metaLen > 0) {
          const slice = bytes.slice(p, Math.min(trackEnd, p + metaLen));
          trackName = decodeFlString(slice);
        }
        p += metaLen;
      } else if (status === 0xf0 || status === 0xf7) {
        const lenInfo = readVarLen(p);
        p = lenInfo.next + lenInfo.val;
      } else {
        const type = status & 0xf0;
        const ch = status & 0x0f;
        const data1 = bytes[p++] ?? 0;
        const needsTwo = type !== 0xc0 && type !== 0xd0;
        const data2 = needsTwo ? (bytes[p++] ?? 0) : 0;

        if (type === 0x90 && data2 > 0) {
          if (ch === 9) drumHits++;
          else melodicHits++;
          activeNotes.set(`${ch}_${data1}`, { startTick: absTick, velocity: data2 / 127 });
        } else if (type === 0x80 || (type === 0x90 && data2 === 0)) {
          const key = `${ch}_${data1}`;
          const open = activeNotes.get(key);
          if (open) {
            activeNotes.delete(key);
            const startStep = (open.startTick / ppq) * 4;
            const durSteps = Math.max(0.25, ((absTick - open.startTick) / ppq) * 4);
            notes.push({
              id: `mid_${t}_${notes.length}`,
              pitch: Math.max(24, Math.min(96, data1)),
              startStep: Math.round(startStep * 4) / 4,
              duration: Math.round(durSteps * 4) / 4,
              velocity: Math.max(0.15, Math.min(1, open.velocity)),
            });
          }
        }
      }
    }

    if (notes.length > 0) {
      parsedTracks.push({
        name: trackName || `Traccia MIDI ${parsedTracks.length + 1}`,
        isDrum: drumHits > melodicHits,
        notes,
      });
    }
    offset = trackEnd;
  }

  if (parsedTracks.length === 0) {
    throw new Error('Nessuna nota MIDI trovata nel file.');
  }

  const maxStep = parsedTracks.reduce(
    (max, tr) =>
      Math.max(
        max,
        tr.notes.reduce((m, n) => Math.max(m, n.startStep + n.duration), 16)
      ),
    16
  );

  const totalBars = Math.max(2, Math.min(32, Math.ceil(maxStep / 16)));
  const patternSteps = totalBars <= 2 ? Math.max(16, totalBars * 16) : 32;

  const channels: Channel[] = parsedTracks.slice(0, 12).map((tr, idx) =>
    createChannelFromName(`ch_mid_${idx}`, tr.name, idx, tr.isDrum)
  );

  // Split multi-bar MIDI cleanly into 2-bar patterns for Logic Pro Regions
  const patterns: Pattern[] = [];
  const playlist: PlaylistClip[] = [];
  const barsPerPat = patternSteps / 16;
  const numPats = Math.max(1, Math.ceil(totalBars / barsPerPat));

  let totalImportedNotes = 0;

  for (let pIdx = 0; pIdx < numPats; pIdx++) {
    const startBar = pIdx * barsPerPat;
    const stepOrigin = startBar * 16;
    const patChannels: Pattern['channels'] = {};
    let hasContent = false;

    channels.forEach((ch, cIdx) => {
      const tr = parsedTracks[cIdx];
      const sliceNotes = tr.notes
        .filter((n) => n.startStep >= stepOrigin && n.startStep < stepOrigin + patternSteps)
        .map((n, ni) => ({
          ...n,
          id: `m_${pIdx}_${cIdx}_${ni}`,
          startStep: Math.round((n.startStep - stepOrigin) * 4) / 4,
          duration: Math.min(patternSteps - (n.startStep - stepOrigin), n.duration),
        }));
      totalImportedNotes += sliceNotes.length;
      if (sliceNotes.length > 0) hasContent = true;
      patChannels[ch.id] = {
        steps: createEmptySteps(patternSteps),
        notes: sliceNotes,
      };
    });

    if (!hasContent && pIdx > 0) continue;

    const patId = `pat_mid_${pIdx + 1}`;
    patterns.push({
      id: patId,
      name: numPats === 1 ? 'Regione MIDI' : `Sezione ${pIdx + 1}`,
      color: CHANNEL_COLORS[pIdx % CHANNEL_COLORS.length],
      lengthSteps: patternSteps,
      channels: patChannels,
    });
    playlist.push({
      id: `clip_mid_${pIdx + 1}`,
      patternId: patId,
      trackIndex: 0,
      startBar,
      lengthBars: barsPerPat,
    });
  }

  const cleanName = fileName.replace(/\.(mid|midi)$/i, '') || 'Importazione MIDI';
  const project: ProjectData = {
    id: `proj_mid_${Date.now()}`,
    name: cleanName,
    bpm,
    swing: 0,
    timeSignature: timeSig,
    rootNote: 0,
    scale: 'minor',
    playlistBars: Math.max(16, totalBars + 4),
    loopStartBar: 0,
    loopEndBar: Math.min(16, totalBars),
    channels,
    patterns,
    playlist,
    master: buildMasterDefaults(),
    updatedAt: new Date().toISOString(),
  };

  return {
    project,
    report: {
      format: 'midi',
      projectName: cleanName,
      bpm,
      channelCount: channels.length,
      noteCount: totalImportedNotes,
      patternCount: patterns.length,
      notes: [
        `Importate ${channels.length} tracce MIDI (${totalImportedNotes} note) a ${bpm} BPM.`,
      ],
    },
  };
}

// ---------------------------------------------------------------------------
// 2. Binary FL Studio (.flp) Parser
//    Parses FLhd header + FLdt TLV event stream (tempo, channels, patterns, notes)
// ---------------------------------------------------------------------------

export function parseFlpBuffer(buffer: ArrayBuffer, fileName = 'Progetto FL'): ImportResult {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);

  if (bytes.length < 22) {
    throw new Error('File .flp non valido o incompleto.');
  }
  const hd = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  if (hd !== 'FLhd') {
    throw new Error('Intestazione FL Studio (FLhd) non trovata. Verifica che sia un vero file .flp.');
  }

  const hdLen = view.getUint32(4, true);
  const ppq = Math.max(24, view.getUint16(12, true) || 96);

  let offset = 8 + hdLen;
  if (offset + 8 > bytes.length) {
    throw new Error('Blocco dati FLdt mancante nel file .flp.');
  }
  const dt = String.fromCharCode(
    bytes[offset],
    bytes[offset + 1],
    bytes[offset + 2],
    bytes[offset + 3]
  );
  if (dt !== 'FLdt') {
    throw new Error('Intestazione FLdt non trovata nel file .flp.');
  }
  const dtLen = view.getUint32(offset + 4, true);
  offset += 8;
  const end = Math.min(bytes.length, offset + dtLen);

  let title = fileName.replace(/\.flp$/i, '');
  let bpm = 128;
  let currentChannelIdx = 0;
  let currentPatternIdx = 1;

  const channelNames = new Map<number, string>();
  const patternNames = new Map<number, string>();
  // patternIdx -> channelIdx -> NoteEvent[]
  const patternNotesMap = new Map<number, Map<number, NoteEvent[]>>();

  const ensureNoteList = (patIdx: number, chIdx: number) => {
    let pMap = patternNotesMap.get(patIdx);
    if (!pMap) {
      pMap = new Map();
      patternNotesMap.set(patIdx, pMap);
    }
    let list = pMap.get(chIdx);
    if (!list) {
      list = [];
      pMap.set(chIdx, list);
    }
    return list;
  };

  while (offset < end) {
    const eventId = bytes[offset++];
    if (eventId < 64) {
      // 1-byte event
      if (offset + 1 > end) break;
      offset += 1;
    } else if (eventId < 128) {
      // 2-byte event
      if (offset + 2 > end) break;
      const val = view.getUint16(offset, true);
      offset += 2;
      if (eventId === 64) {
        currentChannelIdx = val;
        if (!channelNames.has(val)) channelNames.set(val, `Canale FL ${val + 1}`);
      } else if (eventId === 65) {
        currentPatternIdx = Math.max(1, val);
      } else if (eventId === 66 && val >= 40 && val <= 260) {
        bpm = val;
      }
    } else if (eventId < 192) {
      // 4-byte event
      if (offset + 4 > end) break;
      const val = view.getUint32(offset, true);
      offset += 4;
      if (eventId === 156 && val >= 40_000 && val <= 260_000) {
        bpm = Math.round(val / 1000);
      }
    } else {
      // Variable-length data event (7-bit VLQ)
      let len = 0;
      let shift = 0;
      while (offset < end) {
        const b = bytes[offset++];
        len |= (b & 0x7f) << shift;
        shift += 7;
        if ((b & 0x80) === 0) break;
      }
      if (offset + len > end) break;
      const payload = bytes.slice(offset, offset + len);
      offset += len;

      if (eventId === 194) {
        const decoded = decodeFlString(payload);
        if (decoded) title = decoded;
      } else if (eventId === 193) {
        const decoded = decodeFlString(payload);
        if (decoded) patternNames.set(currentPatternIdx, decoded);
      } else if (eventId === 203 || eventId === 201) {
        const decoded = decodeFlString(payload);
        if (decoded && (eventId === 203 || !channelNames.get(currentChannelIdx) || channelNames.get(currentChannelIdx)?.startsWith('Canale FL'))) {
          channelNames.set(currentChannelIdx, decoded);
        }
      } else if (eventId === 224 && payload.length >= 20) {
        // FL_PatternNotes: 24-byte records (FL 11+) or 20-byte records (older FL)
        const stride = payload.length % 24 === 0 ? 24 : payload.length % 20 === 0 ? 20 : 24;
        const pView = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
        for (let pos = 0; pos + stride <= payload.length; pos += stride) {
          const tickPos = pView.getUint32(pos, true);
          const rackCh = pView.getUint16(pos + 6, true);
          const tickLen = pView.getUint32(pos + 8, true);
          const midiKey = pView.getUint16(pos + 12, true);
          const velByte = stride >= 24 ? payload[pos + 21] : 100;

          if (midiKey <= 127) {
            const startStep = Math.round(((tickPos / ppq) * 4) * 4) / 4;
            const duration = Math.max(0.25, Math.round(((Math.max(ppq / 4, tickLen) / ppq) * 4) * 4) / 4);
            const list = ensureNoteList(currentPatternIdx, rackCh);
            if (!channelNames.has(rackCh)) channelNames.set(rackCh, `Canale FL ${rackCh + 1}`);
            list.push({
              id: `fln_${currentPatternIdx}_${rackCh}_${list.length}`,
              pitch: Math.max(24, Math.min(96, midiKey)),
              startStep,
              duration,
              velocity: Math.max(0.15, Math.min(1, (velByte || 100) / 127)),
            });
          }
        }
      }
    }
  }

  // Assemble channels (at least 4 default channels if empty FLP)
  const sortedChIndices = Array.from(channelNames.keys()).sort((a, b) => a - b).slice(0, 12);
  const channels: Channel[] =
    sortedChIndices.length > 0
      ? sortedChIndices.map((flIdx, i) =>
          createChannelFromName(`ch_fl_${flIdx}`, channelNames.get(flIdx) ?? `Canale ${i + 1}`, i)
        )
      : [
          createChannelFromName('ch_fl_0', 'Kick FL', 0, true),
          createChannelFromName('ch_fl_1', 'Snare FL', 1, true),
          createChannelFromName('ch_fl_2', '808 Bass FL', 2, false),
          createChannelFromName('ch_fl_3', 'Synth Lead FL', 3, false),
        ];

  const flIdxToChId = new Map<number, string>();
  sortedChIndices.forEach((flIdx) => flIdxToChId.set(flIdx, `ch_fl_${flIdx}`));

  const patIndices = Array.from(
    new Set([...patternNames.keys(), ...patternNotesMap.keys()])
  ).sort((a, b) => a - b);
  if (patIndices.length === 0) patIndices.push(1);

  let totalNotes = 0;
  const patterns: Pattern[] = patIndices.slice(0, 12).map((pIdx, idx) => {
    const pNotes = patternNotesMap.get(pIdx);
    let maxNoteStep = 16;
    if (pNotes) {
      for (const arr of pNotes.values()) {
        for (const n of arr) {
          if (n.startStep + n.duration > maxNoteStep) maxNoteStep = n.startStep + n.duration;
        }
      }
    }
    const lengthSteps = maxNoteStep > 16 ? 32 : 16;
    const chData: Pattern['channels'] = {};
    for (const ch of channels) {
      chData[ch.id] = createEmptyPatternChannel(lengthSteps);
    }

    if (pNotes) {
      for (const [flChIdx, arr] of pNotes.entries()) {
        const chId = flIdxToChId.get(flChIdx);
        if (!chId || !chData[chId]) continue;
        const clamped = arr.filter((n) => n.startStep < lengthSteps);
        chData[chId].notes = clamped;
        totalNotes += clamped.length;
      }
    }

    return {
      id: `pat_fl_${pIdx}`,
      name: patternNames.get(pIdx) || `Pattern ${pIdx}`,
      color: CHANNEL_COLORS[idx % CHANNEL_COLORS.length],
      lengthSteps,
      channels: chData,
    };
  });

  const playlist: PlaylistClip[] = patterns.map((pat, idx) => ({
    id: `clip_fl_${idx}`,
    patternId: pat.id,
    trackIndex: idx % Math.max(1, Math.min(6, channels.length)),
    startBar: idx * Math.max(1, Math.round(pat.lengthSteps / 16)),
    lengthBars: Math.max(1, Math.round(pat.lengthSteps / 16)),
  }));

  const loopEnd = Math.min(16, Math.max(4, playlist.reduce((m, c) => Math.max(m, c.startBar + c.lengthBars), 4)));

  const project: ProjectData = {
    id: `proj_fl_${Date.now()}`,
    name: title,
    bpm,
    swing: 0,
    timeSignature: [4, 4],
    rootNote: 0,
    scale: 'minor',
    playlistBars: Math.max(16, loopEnd + 4),
    loopStartBar: 0,
    loopEndBar: loopEnd,
    channels,
    patterns,
    playlist,
    master: buildMasterDefaults(),
    updatedAt: new Date().toISOString(),
  };

  const notes: string[] = [
    `File FL Studio (.flp) decodificato: ${bpm} BPM, ${channels.length} canali, ${patterns.length} pattern, ${totalNotes} note Piano Roll.`,
  ];
  if (totalNotes === 0) {
    notes.push(
      'Nota: se il progetto usa VST esterni o step interni compressi, esporta anche il file MIDI da FL Studio per importare tutte le melodie.'
    );
  }

  return {
    project,
    report: {
      format: 'flp',
      projectName: title,
      bpm,
      channelCount: channels.length,
      noteCount: totalNotes,
      patternCount: patterns.length,
      notes,
    },
  };
}

// ---------------------------------------------------------------------------
// 3. Logic Pro (.logicx package / MetaData.plist / ProjectData) Parser
// ---------------------------------------------------------------------------

function extractPlistTag(xml: string, key: string): string | null {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`<key>\\s*${escaped}\\s*</key>\\s*<([a-z]+)>([^<]*)</\\1>`, 'i');
  const m = xml.match(re);
  return m ? m[2].trim() : null;
}

function extractPlistStringArray(xml: string, key: string): string[] {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`<key>\\s*${escaped}\\s*</key>\\s*<array>([\\s\\S]*?)</array>`, 'i');
  const m = xml.match(re);
  if (!m) return [];
  const items: string[] = [];
  const itemRe = /<string>([^<]+)<\/string>/gi;
  let match: RegExpExecArray | null;
  while ((match = itemRe.exec(m[1])) !== null) {
    const cleaned = match[1]
      .replace(/^.*[\\/]/, '')
      .replace(/\.(exs|cst|patch|wav|aif|aiff|caf|mp3)$/i, '')
      .trim();
    if (cleaned && !items.includes(cleaned)) items.push(cleaned);
  }
  return items;
}

function parseSongKeyToRoot(songKey: string | null): { rootNote: number; scale: 'minor' | 'major' } {
  if (!songKey) return { rootNote: 0, scale: 'minor' };
  const cleaned = songKey.trim();
  const isMinor = /m(in)?$/i.test(cleaned);
  const notePart = cleaned.replace(/m(in|aj)?$/i, '').replace('b', '#').toUpperCase();
  const idx = NOTE_NAMES.findIndex((n) => n === notePart);
  return {
    rootNote: idx >= 0 ? idx : 0,
    scale: isMinor ? 'minor' : 'major',
  };
}

export function parseLogicMetaDataPlist(
  xmlText: string,
  projectName = 'Progetto Logic Pro',
  midiCompanion?: ImportResult
): ImportResult {
  const bpmRaw = extractPlistTag(xmlText, 'BeatsPerMinute');
  const numRaw = extractPlistTag(xmlText, 'SongSignatureNumerator');
  const denRaw = extractPlistTag(xmlText, 'SongSignatureDenominator');
  const tracksRaw = extractPlistTag(xmlText, 'NumberOfTracks');
  const songKeyRaw = extractPlistTag(xmlText, 'SongKey');

  const bpm = bpmRaw
    ? Math.max(40, Math.min(240, Math.round(Number(bpmRaw))))
    : midiCompanion?.project.bpm ?? 120;
  const timeSig: [number, number] = [
    Math.max(2, Math.min(12, Number(numRaw) || 4)),
    Math.max(2, Math.min(16, Number(denRaw) || 4)),
  ];
  const { rootNote, scale } = parseSongKeyToRoot(songKeyRaw);

  // If a MIDI file accompanied the .logicx bundle, enrich it with Logic metadata
  if (midiCompanion) {
    const enriched: ProjectData = {
      ...midiCompanion.project,
      name: projectName,
      bpm,
      timeSignature: timeSig,
      rootNote,
      scale,
    };
    return {
      project: enriched,
      report: {
        format: 'logic',
        projectName,
        bpm,
        channelCount: enriched.channels.length,
        noteCount: midiCompanion.report.noteCount,
        patternCount: enriched.patterns.length,
        notes: [
          `Progetto Logic Pro importato: ${bpm} BPM, ${timeSig[0]}/${timeSig[1]}, tonalità ${songKeyRaw || 'C'}, ${enriched.channels.length} tracce e ${midiCompanion.report.noteCount} note MIDI.`,
        ],
      },
    };
  }

  const samplerNames = extractPlistStringArray(xmlText, 'SamplerInstrumentsFiles');
  const audioNames = extractPlistStringArray(xmlText, 'AudioFiles');
  const combinedNames = [...samplerNames, ...audioNames].slice(0, 10);
  const declaredTrackCount = Math.max(combinedNames.length, Math.min(10, Number(tracksRaw) || 4));

  const channels: Channel[] = Array.from({ length: declaredTrackCount }, (_, idx) => {
    const label = combinedNames[idx] || (idx === 0 ? 'Drum Machine' : `Strumento Logic ${idx + 1}`);
    return createChannelFromName(`ch_lp_${idx}`, label, idx, idx === 0 && !combinedNames[idx]);
  });

  const patChannels: Pattern['channels'] = {};
  for (const ch of channels) {
    patChannels[ch.id] = createEmptyPatternChannel(16);
  }

  const pattern: Pattern = {
    id: 'pat_lp_1',
    name: 'Regione Principale',
    color: '#3CA36B',
    lengthSteps: 16,
    channels: patChannels,
  };

  const playlist: PlaylistClip[] = channels.slice(0, 4).map((_, idx) => ({
    id: `clip_lp_${idx}`,
    patternId: pattern.id,
    trackIndex: idx,
    startBar: 0,
    lengthBars: 4,
  }));

  const project: ProjectData = {
    id: `proj_lp_${Date.now()}`,
    name: projectName,
    bpm,
    swing: 0,
    timeSignature: timeSig,
    rootNote,
    scale,
    playlistBars: 16,
    loopStartBar: 0,
    loopEndBar: 4,
    channels,
    patterns: [pattern],
    playlist,
    master: buildMasterDefaults(),
    updatedAt: new Date().toISOString(),
  };

  return {
    project,
    report: {
      format: 'logic',
      projectName,
      bpm,
      channelCount: channels.length,
      noteCount: 0,
      patternCount: 1,
      notes: [
        `Metadati Logic Pro importati: ${bpm} BPM, tempo ${timeSig[0]}/${timeSig[1]}, tonalità ${songKeyRaw || 'C'}, ${channels.length} tracce rilevate.`,
        'Suggerimento: includi o seleziona un file .mid esportato da Logic Pro (File → Esporta → Tutte le tracce MIDI) per importare anche tutte le note.',
      ],
    },
  };
}

/**
 * Unified importer supporting:
 * - FL Studio (.flp)
 * - Logic Pro (.logicx folder, MetaData.plist, ProjectData)
 * - Standard MIDI (.mid, .midi) from FL Studio or Logic Pro
 * - Native SlagStudio (.slag.json / .json)
 */
export async function importExternalProjectFiles(files: File[]): Promise<ImportResult> {
  if (!files || files.length === 0) {
    throw new Error('Seleziona almeno un file o una cartella progetto (.flp, .logicx, .mid, .json).');
  }

  // 1. Check for SlagStudio JSON
  const jsonFile = files.find((f) => /\.json$/i.test(f.name));
  if (jsonFile && files.length === 1) {
    const parsed = validateProjectJson(JSON.parse(await jsonFile.text()));
    if (!parsed) throw new Error('File JSON SlagStudio non valido.');
    return {
      project: parsed,
      report: {
        format: 'slag',
        projectName: parsed.name,
        bpm: parsed.bpm,
        channelCount: parsed.channels.length,
        noteCount: parsed.patterns.reduce(
          (sum, p) =>
            sum + Object.values(p.channels).reduce((s, c) => s + c.notes.length, 0),
          0
        ),
        patternCount: parsed.patterns.length,
        notes: [`Progetto SlagStudio "${parsed.name}" caricato correttamente.`],
      },
    };
  }

  // 2. Check for FL Studio .flp
  const flpFile = files.find((f) => /\.flp$/i.test(f.name));
  if (flpFile) {
    return parseFlpBuffer(await flpFile.arrayBuffer(), flpFile.name);
  }

  // 3. Check for Logic Pro package (.logicx folder / MetaData.plist / ProjectData)
  const plistFile = files.find((f) => /metadata\.plist$/i.test(f.name) || /\.plist$/i.test(f.name));
  const midiFile = files.find((f) => /\.(mid|midi)$/i.test(f.name));
  const projectDataFile = files.find((f) => /^projectdata$/i.test(f.name));

  // Derive bundle name from webkitRelativePath if it's a .logicx folder
  const relPath = (files[0] as File & { webkitRelativePath?: string }).webkitRelativePath || '';
  const logicFolderMatch = relPath.match(/([^/\\]+)\.logicx/i);
  const logicName = logicFolderMatch ? logicFolderMatch[1] : 'Progetto Logic Pro';

  if (plistFile) {
    const xml = await plistFile.text();
    const midiRes = midiFile ? parseMidiBuffer(await midiFile.arrayBuffer(), midiFile.name) : undefined;
    return parseLogicMetaDataPlist(xml, logicName, midiRes);
  }

  if (midiFile) {
    return parseMidiBuffer(await midiFile.arrayBuffer(), midiFile.name);
  }

  if (projectDataFile) {
    const rawBytes = new Uint8Array(await projectDataFile.arrayBuffer());
    // Scan readable ASCII strings for track names in Logic binary ProjectData
    let text = '';
    for (let i = 0; i < Math.min(rawBytes.length, 250_000); i++) {
      const b = rawBytes[i];
      text += b >= 32 && b <= 126 ? String.fromCharCode(b) : '\n';
    }
    const candidates = Array.from(
      new Set(
        text
          .split('\n')
          .map((s) => s.trim())
          .filter((s) => /(kick|snare|hat|bass|piano|synth|pad|lead|drum|guitar|vocal|strings)/i.test(s) && s.length <= 28)
      )
    ).slice(0, 8);

    const syntheticPlist = `<?xml version="1.0"?><plist><dict><key>BeatsPerMinute</key><integer>120</integer><key>NumberOfTracks</key><integer>${Math.max(4, candidates.length)}</integer><key>SamplerInstrumentsFiles</key><array>${candidates.map((c) => `<string>${c}</string>`).join('')}</array></dict></plist>`;
    return parseLogicMetaDataPlist(syntheticPlist, logicName);
  }

  throw new Error(
    'Formato non riconosciuto. Carica un file .flp (FL Studio), una cartella .logicx / MetaData.plist (Logic Pro), un file .mid (MIDI) o un .slag.json.'
  );
}
