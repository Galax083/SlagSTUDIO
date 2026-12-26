import type {
  Channel,
  DrumKind,
  NoteEvent,
  Pattern,
  PlaylistClip,
  ProjectData,
} from '../types/daw';
import { CHANNEL_COLORS, DEFAULT_FX, SYNTH_PRESETS } from '../data/presets';
import { createEmptyPatternChannel, createEmptySteps, validateProjectJson } from '../utils/storage';
import { NOTE_NAMES } from './musicTheory';

export interface ImportedTrackSummary {
  name: string;
  type: 'drum' | 'synth';
  noteCount: number;
  stepCount: number;
}

export interface ImportReport {
  format: 'flp' | 'logic' | 'midi' | 'slag';
  projectName: string;
  bpm: number;
  channelCount: number;
  noteCount: number;
  patternCount: number;
  notes: string[];
  tracks?: ImportedTrackSummary[];
}

export interface ImportResult {
  project: ProjectData;
  report: ImportReport;
}

interface VirtualFile {
  name: string;
  path: string;
  arrayBuffer: () => Promise<ArrayBuffer>;
  text: () => Promise<string>;
}

// ---------------------------------------------------------------------------
// Helpers: Smart instrument classification from track / channel name
// ---------------------------------------------------------------------------

function inferChannelKind(
  name: string,
  isDrumMidiChannel = false
): {
  type: 'drum' | 'synth';
  drumKind?: DrumKind;
  presetKey: keyof typeof SYNTH_PRESETS;
} {
  const lower = name.toLowerCase();
  if (/(kick|cassa|\bbd\b|bass\s*drum|\bkik\b)/.test(lower)) {
    return { type: 'drum', drumKind: 'kick', presetKey: 'drum_default' };
  }
  if (/(snare|rullante|\bsd\b|\bsnr\b)/.test(lower)) {
    return { type: 'drum', drumKind: 'snare', presetKey: 'drum_default' };
  }
  if (/(\bclap\b|handclap|\bclp\b)/.test(lower)) {
    return { type: 'drum', drumKind: 'clap', presetKey: 'drum_default' };
  }
  if (/(open\s*hat|\boh\b|open\s*hi|\bohat\b)/.test(lower)) {
    return { type: 'drum', drumKind: 'openhat', presetKey: 'drum_default' };
  }
  if (/(\bhi-?hat\b|\bhats?\b|\bhh\b|shaker|\bchh\b)/.test(lower)) {
    return { type: 'drum', drumKind: 'hihat', presetKey: 'drum_default' };
  }
  if (/(\brim(shot)?\b|woodblock|clave|\bperc\b|cowbell|\bsnap\b)/.test(lower)) {
    return { type: 'drum', drumKind: 'rim', presetKey: 'drum_default' };
  }
  if (/(\btoms?\b|conga|bongo)/.test(lower)) {
    return { type: 'drum', drumKind: 'tom', presetKey: 'drum_default' };
  }
  if (/(crash|cymbal|\bride\b|piatto|\bcym\b)/.test(lower)) {
    return { type: 'drum', drumKind: 'crash', presetKey: 'drum_default' };
  }
  if (isDrumMidiChannel || /(drum|\bkit\b|batteria|808\s*kit|\bfpc\b)/.test(lower)) {
    return { type: 'drum', drumKind: 'kick', presetKey: 'drum_default' };
  }
  if (/(808|\bsub\b|bass|basso|reese)/.test(lower)) {
    return { type: 'synth', presetKey: 'bass_808' };
  }
  if (/(acid|303|\bsaw\b)/.test(lower)) {
    return { type: 'synth', presetKey: 'acid_bass' };
  }
  if (/(\bpad\b|string|choir|atmos|ambient|orchestra|violin|cello)/.test(lower)) {
    return { type: 'synth', presetKey: 'warm_pad' };
  }
  if (/(piano|rhodes|keys|\bep\b|e\.?piano|organ|clav|fl\s*keys|grand)/.test(lower)) {
    return { type: 'synth', presetKey: 'piano_keys' };
  }
  if (/(lead|brass|synth|\bfm\b|bell|flute|\bsax\b|guitar|chitarra)/.test(lower)) {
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
    volume: inferred.type === 'drum' ? 0.85 : 0.72,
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

function summarizeTracks(project: ProjectData): ImportedTrackSummary[] {
  return project.channels.map((ch) => {
    let noteCount = 0;
    let stepCount = 0;
    for (const pat of project.patterns) {
      const pc = pat.channels[ch.id];
      if (!pc) continue;
      noteCount += pc.notes.length;
      stepCount += pc.steps.filter((s) => s.active).length;
    }
    return { name: ch.name, type: ch.type, noteCount, stepCount };
  });
}

function cleanSampleFileName(raw: string): string {
  const base = raw
    .replace(/^.*[\\/]/, '')
    .replace(/\.(wav|mp3|ogg|flac|aif|aiff|caf|exs|cst|patch|fst)$/i, '')
    .replace(/[_-]+/g, ' ')
    .trim();
  return base.slice(0, 32);
}

function decodeFlString(bytes: Uint8Array): string {
  if (bytes.length === 0) return '';
  let zeroHighBytes = 0;
  let pairs = 0;
  for (let i = 1; i < bytes.length; i += 2) {
    pairs++;
    if (bytes[i] === 0) zeroHighBytes++;
  }
  const looksUtf16 = bytes.length >= 2 && pairs > 0 && zeroHighBytes >= Math.ceil(pairs * 0.5);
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
// 0. Zero-Dependency ZIP Extractor (FL Studio .zip & zipped .logicx.zip)
// ---------------------------------------------------------------------------

async function inflateRawBytes(compressed: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream !== 'undefined') {
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    const copy = new Uint8Array(compressed.byteLength);
    copy.set(compressed);
    const writePromise = writer.write(copy).then(() => writer.close());
    const reader = ds.readable.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        total += value.byteLength;
      }
    }
    await writePromise;
    const out = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      out.set(c, offset);
      offset += c.byteLength;
    }
    return out;
  }

  // Fallback for Node test environments without global DecompressionStream
  const zlib = await import('node:zlib');
  const buf = zlib.inflateRawSync(compressed);
  return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
}

export async function extractZipEntries(buffer: ArrayBuffer): Promise<VirtualFile[]> {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  if (bytes.length < 22) return [];

  // Find End of Central Directory (PK\x05\x06)
  let eocdOffset = -1;
  const minOffset = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= minOffset; i--) {
    if (
      bytes[i] === 0x50 &&
      bytes[i + 1] === 0x4b &&
      bytes[i + 2] === 0x05 &&
      bytes[i + 3] === 0x06
    ) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) return [];

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);
  const decoder = new TextDecoder('utf-8');
  const results: VirtualFile[] = [];

  let ptr = cdOffset;
  for (let idx = 0; idx < totalEntries && ptr + 46 <= bytes.length; idx++) {
    if (
      bytes[ptr] !== 0x50 ||
      bytes[ptr + 1] !== 0x4b ||
      bytes[ptr + 2] !== 0x01 ||
      bytes[ptr + 3] !== 0x02
    ) {
      break;
    }
    const method = view.getUint16(ptr + 10, true);
    const compSize = view.getUint32(ptr + 20, true);
    const nameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const localHeaderOffset = view.getUint32(ptr + 42, true);

    const fullPath = decoder.decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen));
    ptr += 46 + nameLen + extraLen + commentLen;

    // Skip directories and macOS __MACOSX resource forks
    if (fullPath.endsWith('/') || fullPath.includes('__MACOSX/')) continue;

    // Only extract relevant project files (avoid decoding 200MB audio stems needlessly)
    if (!/\.(flp|mid|midi|plist|json)$/i.test(fullPath) && !/(^|\/)ProjectData$/i.test(fullPath)) {
      continue;
    }

    if (localHeaderOffset + 30 > bytes.length) continue;
    const localNameLen = view.getUint16(localHeaderOffset + 26, true);
    const localExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compSize;
    if (dataEnd > bytes.length) continue;

    const rawSlice = bytes.slice(dataStart, dataEnd);
    const baseName = fullPath.split('/').pop() || fullPath;

    let cachedBytes: Uint8Array | null = null;
    const getBytes = async (): Promise<Uint8Array> => {
      if (cachedBytes) return cachedBytes;
      if (method === 0) {
        cachedBytes = rawSlice;
      } else if (method === 8) {
        cachedBytes = await inflateRawBytes(rawSlice);
      } else {
        throw new Error(`Metodo ZIP non supportato (${method}) per ${baseName}.`);
      }
      return cachedBytes;
    };

    results.push({
      name: baseName,
      path: fullPath,
      arrayBuffer: async () => {
        const b = await getBytes();
        return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
      },
      text: async () => {
        const b = await getBytes();
        return new TextDecoder('utf-8').decode(b);
      },
    });
  }

  return results;
}

// ---------------------------------------------------------------------------
// 1. Apple Binary Property List (bplist00) Decoder for modern Logic Pro
// ---------------------------------------------------------------------------

type PlistValue =
  | null
  | boolean
  | number
  | string
  | Uint8Array
  | PlistValue[]
  | { [key: string]: PlistValue };

function readBigEndianUInt(bytes: Uint8Array, offset: number, length: number): number {
  let val = 0;
  for (let i = 0; i < length; i++) {
    val = val * 256 + bytes[offset + i];
  }
  return val;
}

export function parseBinaryPlist(buffer: ArrayBuffer): PlistValue | null {
  const bytes = new Uint8Array(buffer);
  if (bytes.length < 40) return null;
  const header = String.fromCharCode(
    bytes[0],
    bytes[1],
    bytes[2],
    bytes[3],
    bytes[4],
    bytes[5]
  );
  if (header !== 'bplist') return null;

  const trailer = bytes.length - 32;
  const offsetIntSize = bytes[trailer + 6];
  const objectRefSize = bytes[trailer + 7];
  const numObjects = readBigEndianUInt(bytes, trailer + 8, 8);
  const topObject = readBigEndianUInt(bytes, trailer + 16, 8);
  const offsetTableOffset = readBigEndianUInt(bytes, trailer + 24, 8);

  if (
    offsetIntSize < 1 ||
    offsetIntSize > 8 ||
    objectRefSize < 1 ||
    objectRefSize > 8 ||
    offsetTableOffset >= trailer ||
    numObjects <= 0
  ) {
    return null;
  }

  const view = new DataView(buffer);
  const offsetTable: number[] = [];
  for (let i = 0; i < numObjects; i++) {
    const pos = offsetTableOffset + i * offsetIntSize;
    if (pos + offsetIntSize > trailer) break;
    offsetTable.push(readBigEndianUInt(bytes, pos, offsetIntSize));
  }

  const visited = new Set<number>();

  const readLength = (markerLow: number, pos: number): { length: number; nextPos: number } => {
    if (markerLow !== 0x0f) {
      return { length: markerLow, nextPos: pos };
    }
    const intMarker = bytes[pos];
    const intSize = 1 << (intMarker & 0x0f);
    const length = readBigEndianUInt(bytes, pos + 1, intSize);
    return { length, nextPos: pos + 1 + intSize };
  };

  const parseObj = (objIndex: number): PlistValue => {
    if (objIndex < 0 || objIndex >= offsetTable.length || visited.has(objIndex)) return null;
    visited.add(objIndex);
    try {
      const offset = offsetTable[objIndex];
      if (offset >= bytes.length) return null;
      const marker = bytes[offset];
      const high = marker >> 4;
      const low = marker & 0x0f;

      if (high === 0x0) {
        if (low === 0x08) return false;
        if (low === 0x09) return true;
        return null;
      }

      if (high === 0x1) {
        // Integer (2^low bytes, big-endian)
        const byteCount = 1 << low;
        if (offset + 1 + byteCount > bytes.length) return 0;
        if (byteCount === 8) {
          // Signed 64-bit fallback using safe integer math
          const hi = view.getInt32(offset + 1, false);
          const lo = view.getUint32(offset + 5, false);
          return hi * 4294967296 + lo;
        }
        return readBigEndianUInt(bytes, offset + 1, byteCount);
      }

      if (high === 0x2) {
        // Real (IEEE 754 big-endian float32 or float64)
        const byteCount = 1 << low;
        if (offset + 1 + byteCount > bytes.length) return 0;
        if (byteCount === 4) return view.getFloat32(offset + 1, false);
        if (byteCount === 8) return view.getFloat64(offset + 1, false);
        return 0;
      }

      if (high === 0x3) {
        // Date (float64)
        if (offset + 9 <= bytes.length) return view.getFloat64(offset + 1, false);
        return 0;
      }

      if (high === 0x4) {
        const { length, nextPos } = readLength(low, offset + 1);
        return bytes.slice(nextPos, Math.min(bytes.length, nextPos + length));
      }

      if (high === 0x5) {
        // ASCII string
        const { length, nextPos } = readLength(low, offset + 1);
        let s = '';
        const limit = Math.min(bytes.length, nextPos + length);
        for (let i = nextPos; i < limit; i++) {
          s += String.fromCharCode(bytes[i]);
        }
        return s;
      }

      if (high === 0x6) {
        // UTF-16BE string
        const { length, nextPos } = readLength(low, offset + 1);
        let s = '';
        const limit = Math.min(bytes.length, nextPos + length * 2);
        for (let i = nextPos; i + 1 < limit; i += 2) {
          s += String.fromCharCode((bytes[i] << 8) | bytes[i + 1]);
        }
        return s;
      }

      if (high === 0xa || high === 0xc) {
        // Array or Set
        const { length, nextPos } = readLength(low, offset + 1);
        const arr: PlistValue[] = [];
        for (let i = 0; i < length; i++) {
          const refPos = nextPos + i * objectRefSize;
          if (refPos + objectRefSize > bytes.length) break;
          const ref = readBigEndianUInt(bytes, refPos, objectRefSize);
          arr.push(parseObj(ref));
        }
        return arr;
      }

      if (high === 0xd) {
        // Dictionary
        const { length, nextPos } = readLength(low, offset + 1);
        const dict: { [key: string]: PlistValue } = {};
        const valStart = nextPos + length * objectRefSize;
        for (let i = 0; i < length; i++) {
          const kPos = nextPos + i * objectRefSize;
          const vPos = valStart + i * objectRefSize;
          if (vPos + objectRefSize > bytes.length) break;
          const kRef = readBigEndianUInt(bytes, kPos, objectRefSize);
          const vRef = readBigEndianUInt(bytes, vPos, objectRefSize);
          const keyVal = parseObj(kRef);
          if (typeof keyVal === 'string') {
            dict[keyVal] = parseObj(vRef);
          }
        }
        return dict;
      }

      return null;
    } finally {
      visited.delete(objIndex);
    }
  };

  return parseObj(topObject);
}

// ---------------------------------------------------------------------------
// 2. Standard MIDI (.mid) Binary Parser (SMF Format 0 & 1)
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
    const activeNotes = new Map<string, { startTick: number; velocity: number; pitch: number }>();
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
        } else if ((metaType === 0x03 || metaType === 0x04) && metaLen > 0 && !trackName) {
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
          activeNotes.set(`${ch}_${data1}`, {
            startTick: absTick,
            velocity: data2 / 127,
            pitch: data1,
          });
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

    // Close any hanging notes cleanly at track end
    for (const open of activeNotes.values()) {
      const startStep = (open.startTick / ppq) * 4;
      const durSteps = Math.max(0.5, ((Math.max(absTick, open.startTick + ppq / 4) - open.startTick) / ppq) * 4);
      notes.push({
        id: `mid_${t}_${notes.length}`,
        pitch: Math.max(24, Math.min(96, open.pitch)),
        startStep: Math.round(startStep * 4) / 4,
        duration: Math.round(durSteps * 4) / 4,
        velocity: Math.max(0.15, Math.min(1, open.velocity)),
      });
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

  const totalBars = Math.max(2, Math.min(64, Math.ceil(maxStep / 16)));
  const patternSteps = totalBars <= 2 ? Math.max(16, totalBars * 16) : 32;

  const channels: Channel[] = parsedTracks
    .slice(0, 24)
    .map((tr, idx) => createChannelFromName(`ch_mid_${idx}`, tr.name, idx, tr.isDrum));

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
          duration: Math.max(0.25, Math.min(patternSteps - (n.startStep - stepOrigin), n.duration)),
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
    loopEndBar: Math.min(32, totalBars),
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
      notes: [`Importate ${channels.length} tracce MIDI (${totalImportedNotes} note) a ${bpm} BPM.`],
      tracks: summarizeTracks(project),
    },
  };
}

// ---------------------------------------------------------------------------
// 3. Binary FL Studio (.flp) Parser (FL Studio 11 / 12 / 20 / 21 / 2024)
//    Parses FLhd + FLdt TLV events: tempo, channels, sample filenames,
//    patterns, Piano Roll notes, Step Sequencer hits & Playlist arrangement
// ---------------------------------------------------------------------------

interface FlRawNote {
  pitch: number;
  startStep: number;
  duration: number;
  velocity: number;
  isStepHit: boolean;
}

interface FlRawPlaylistItem {
  patternIdx: number;
  startBar: number;
  lengthBars: number;
  trackIndex: number;
}

interface FlScanResult {
  title: string;
  flVersion: string;
  bpm: number;
  foundBpmEvent: boolean;
  skippedAudioClips: number;
  channelCustomName: Map<number, string>;
  channelSampleName: Map<number, string>;
  channelPluginName: Map<number, string>;
  channelTypes: Map<number, number>;
  seenChannels: Set<number>;
  patternNames: Map<number, string>;
  patternNotesMap: Map<number, Map<number, FlRawNote[]>>;
  rawPlaylistItems: FlRawPlaylistItem[];
  ev172Count: number;
  totalEvents: number;
  exactEof: boolean;
  vlqError: boolean;
}

function scanFlpStream(
  bytes: Uint8Array,
  view: DataView,
  startOffset: number,
  end: number,
  ppq: number,
  fallbackTitle: string,
  event172Size: 1 | 4
): FlScanResult {
  let offset = startOffset;
  let title = fallbackTitle;
  let flVersion = '';
  let bpm = 128;
  let foundBpmEvent = false;
  let currentChannelIdx = 0;
  let currentPatternIdx = 1;
  let hasSeenChannel = false;
  let hasSeenPattern = false;
  let pastChannelSection = false;
  let skippedAudioClips = 0;
  let ev172Count = 0;
  let totalEvents = 0;
  let vlqError = false;

  const channelCustomName = new Map<number, string>();
  const channelSampleName = new Map<number, string>();
  const channelPluginName = new Map<number, string>();
  const channelTypes = new Map<number, number>(); // 0=Sampler, 2=Gen, 3=Layer, 4=Audio, 5=Automation
  const seenChannels = new Set<number>();

  const patternNames = new Map<number, string>();
  const patternNotesMap = new Map<number, Map<number, FlRawNote[]>>();
  const rawPlaylistItems: FlRawPlaylistItem[] = [];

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
    totalEvents++;

    // FL Studio 24/25/26 changed Event 172 (0xAC) payload from 4 bytes to 1 byte.
    if (eventId === 172) {
      ev172Count++;
      if (offset + event172Size > end) {
        vlqError = true;
        break;
      }
      offset += event172Size;
      continue;
    }

    if (eventId < 64) {
      // 1-byte event
      if (offset + 1 > end) {
        vlqError = true;
        break;
      }
      const val = bytes[offset++];
      if (eventId === 21 && !pastChannelSection && hasSeenChannel) {
        // FLP_ChanType (4 = Audio clip, 5 = Automation clip)
        channelTypes.set(currentChannelIdx, val);
      } else if (eventId === 1 && val < 64 && hasSeenPattern && hasSeenChannel && !pastChannelSection) {
        // FLP_Byte_NoteOn (legacy step sequencer bit; ignored in project header)
        const list = ensureNoteList(currentPatternIdx, currentChannelIdx);
        seenChannels.add(currentChannelIdx);
        list.push({
          pitch: 60,
          startStep: val,
          duration: 1,
          velocity: 0.85,
          isStepHit: true,
        });
      }
    } else if (eventId < 128) {
      // 2-byte event
      if (offset + 2 > end) {
        vlqError = true;
        break;
      }
      const val = view.getUint16(offset, true);
      offset += 2;
      if (eventId === 64) {
        pastChannelSection = false;
        hasSeenChannel = true;
        currentChannelIdx = val;
        seenChannels.add(val);
      } else if (eventId === 65) {
        hasSeenPattern = true;
        currentPatternIdx = Math.max(1, val);
      } else if (eventId === 66 && val >= 40 && val <= 260) {
        bpm = val;
        foundBpmEvent = true;
      }
    } else if (eventId < 192) {
      // 4-byte event
      if (offset + 4 > end) {
        vlqError = true;
        break;
      }
      const val = view.getUint32(offset, true);
      offset += 4;
      if (eventId === 156 && val >= 40_000 && val <= 260_000) {
        bpm = Math.round(val / 1000);
        foundBpmEvent = true;
      }
    } else {
      // Variable-length data event (7-bit LEB128 / VLQ)
      let len = 0;
      let shift = 0;
      let validVlq = true;
      while (offset < end) {
        const b = bytes[offset++];
        len += (b & 0x7f) * Math.pow(2, shift);
        shift += 7;
        if ((b & 0x80) === 0) break;
        if (shift > 35) {
          validVlq = false;
          break;
        }
      }
      if (!validVlq || len < 0 || offset + len > end) {
        vlqError = true;
        break;
      }

      // Detect entering Playlist or Mixer Insert section so Mixer FX (e.g. Edison / Limiter)
      // Ev201/Ev203 never overwrite the last Channel Rack channel's plugin/custom name.
      if (
        eventId === 233 ||
        eventId === 238 ||
        eventId === 204 ||
        eventId === 235 ||
        eventId === 236
      ) {
        pastChannelSection = true;
      }

      // Fast-skip giant binary plugin state blobs (> 1MB) that don't hold notes/names
      const interestingDataEvent =
        eventId === 193 ||
        eventId === 194 ||
        eventId === 196 ||
        eventId === 199 ||
        eventId === 201 ||
        eventId === 203 ||
        eventId === 224 ||
        eventId === 233;

      if (!interestingDataEvent) {
        offset += len;
        continue;
      }

      const payload = bytes.subarray(offset, offset + len);
      offset += len;

      if (eventId === 194) {
        const decoded = decodeFlString(payload);
        if (decoded) title = decoded;
      } else if (eventId === 199) {
        // FLP_Text_Version (ASCII version string e.g. "21.2.3.4004" or "26.1.7.5654")
        let ver = '';
        for (let i = 0; i < payload.length; i++) {
          if (payload[i] === 0) break;
          if (payload[i] >= 32 && payload[i] <= 126) ver += String.fromCharCode(payload[i]);
        }
        if (ver) flVersion = ver.trim();
      } else if (eventId === 193) {
        const decoded = decodeFlString(payload);
        if (decoded) patternNames.set(currentPatternIdx, decoded);
      } else if (eventId === 203 && !pastChannelSection && hasSeenChannel) {
        const decoded = decodeFlString(payload);
        if (decoded) {
          channelCustomName.set(currentChannelIdx, decoded);
          seenChannels.add(currentChannelIdx);
        }
      } else if (eventId === 196 && !pastChannelSection && hasSeenChannel) {
        // FLP_Text_SampleFileName — critical for FL Sampler drum channels!
        const decoded = cleanSampleFileName(decodeFlString(payload));
        if (decoded) {
          channelSampleName.set(currentChannelIdx, decoded);
          seenChannels.add(currentChannelIdx);
        }
      } else if (eventId === 201 && !pastChannelSection && hasSeenChannel) {
        const decoded = decodeFlString(payload);
        if (decoded && !/^(fruity\s*wrapper|sampler)$/i.test(decoded)) {
          channelPluginName.set(currentChannelIdx, decoded);
        }
        seenChannels.add(currentChannelIdx);
      } else if (eventId === 224 && payload.length >= 20) {
        // FL_PatternNotes: 24-byte records (FL 11–26) or 20-byte records (older FL)
        const stride = payload.length % 24 === 0 ? 24 : payload.length % 20 === 0 ? 20 : 24;
        const pView = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
        for (let pos = 0; pos + stride <= payload.length; pos += stride) {
          const tickPos = pView.getUint32(pos, true);
          const rackCh = pView.getUint16(pos + 6, true);
          const tickLen = pView.getUint32(pos + 8, true);
          const midiKey = pView.getUint16(pos + 12, true);
          const velByte = stride >= 24 ? payload[pos + 21] : 100;

          if (midiKey <= 127) {
            const isStepHit = tickLen === 0;
            const startStep = Math.round(((tickPos / ppq) * 4) * 4) / 4;
            const duration = isStepHit
              ? 1
              : Math.max(0.25, Math.round(((tickLen / ppq) * 4) * 4) / 4);
            const list = ensureNoteList(currentPatternIdx, rackCh);
            seenChannels.add(rackCh);
            list.push({
              pitch: Math.max(24, Math.min(96, midiKey)),
              startStep,
              duration,
              velocity: Math.max(0.15, Math.min(1, (velByte || 100) / 127)),
              isStepHit,
            });
          }
        }
      } else if (eventId === 233 && payload.length >= 28) {
        // FL_PlaylistItems:
        // FL 20.9 / 21 / 24 / 25 / 26 use 60-byte (or 56-byte) item records;
        // FL 20.0–20.8 uses 32-byte records; FL 11–12 uses 28-byte records.
        const verParts = flVersion.split('.').map((n) => Number(n));
        const isModernFl21 =
          (verParts[0] ?? 0) >= 21 || ((verParts[0] ?? 0) === 20 && (verParts[1] ?? 0) >= 9);
        const candidateStrides = isModernFl21
          ? [60, 56, 36, 32, 28]
          : [32, 60, 56, 36, 28];

        let stride = candidateStrides.find((s) => payload.length % s === 0) ?? (isModernFl21 ? 60 : 32);
        const pView = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);

        // Verify stride sanity: check if first record has a plausible patternBase (20480 or <= 4096)
        if (payload.length >= stride * 2) {
          const secondPatternBase = pView.getUint16(stride + 4, true);
          const secondTickLen = pView.getUint32(stride + 8, true);
          if (secondPatternBase !== 20480 && secondTickLen > ppq * 4 * 512) {
            for (const alt of candidateStrides) {
              if (payload.length % alt === 0 && payload.length >= alt * 2) {
                const altBase = pView.getUint16(alt + 4, true);
                if (altBase === 20480 || altBase === 2048) {
                  stride = alt;
                  break;
                }
              }
            }
          }
        }

        for (let pos = 0; pos + stride <= payload.length; pos += stride) {
          const tickPos = pView.getUint32(pos, true);
          const patternBase = pView.getUint16(pos + 4, true);
          const itemIdx = pView.getUint16(pos + 6, true);
          const tickLen = pView.getUint32(pos + 8, true);
          const rawTrack = pView.getUint32(pos + 12, true);

          if (patternBase > 0 && itemIdx > patternBase) {
            const patId = itemIdx - patternBase;
            const startBar = Math.max(0, Math.round(tickPos / (ppq * 4)));
            const lengthBars = Math.max(1, Math.min(32, Math.round(tickLen / (ppq * 4)) || 1));
            const trackIdx =
              rawTrack <= 500 && rawTrack >= 1
                ? Math.max(0, 500 - rawTrack)
                : rawTrack % 16;
            if (startBar < 128 && patId >= 1 && patId <= 999) {
              rawPlaylistItems.push({
                patternIdx: patId,
                startBar,
                lengthBars,
                trackIndex: trackIdx,
              });
            }
          } else if (patternBase > 0 && itemIdx < patternBase && tickLen > 0) {
            skippedAudioClips++;
          }
        }
      }
    }
  }

  return {
    title,
    flVersion,
    bpm,
    foundBpmEvent,
    skippedAudioClips,
    channelCustomName,
    channelSampleName,
    channelPluginName,
    channelTypes,
    seenChannels,
    patternNames,
    patternNotesMap,
    rawPlaylistItems,
    ev172Count,
    totalEvents,
    exactEof: !vlqError && offset === end,
    vlqError,
  };
}

function scoreFlScan(scan: FlScanResult, headerNumChannels: number): number {
  let score = 0;
  if (scan.exactEof) score += 1000;
  if (!scan.vlqError) score += 500;
  if (scan.foundBpmEvent) score += 400;
  if (headerNumChannels > 0) {
    const diff = Math.abs(scan.seenChannels.size - headerNumChannels);
    score += Math.max(0, 300 - diff * 40);
  }
  // Desynced streams hallucinate huge numbers of fake 0xAC events & corrupted notes
  if (scan.ev172Count <= 10) score += 200;
  else score -= Math.min(400, scan.ev172Count * 5);
  // Count decoded notes (preferring real decoded patterns without wild garbage channels)
  if (scan.seenChannels.size <= Math.max(64, headerNumChannels * 2)) {
    score += 150;
  }
  return score;
}

export function parseFlpBuffer(buffer: ArrayBuffer, fileName = 'Progetto FL'): ImportResult {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);

  if (bytes.length < 22) {
    throw new Error('File .flp non valido o incompleto.');
  }
  const hd = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  if (hd !== 'FLhd') {
    throw new Error(
      'Intestazione FL Studio (FLhd) non trovata. Verifica che sia un vero file .flp.'
    );
  }

  const hdLen = view.getUint32(4, true);
  const headerNumChannels = view.getUint16(10, true);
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
  const end = dtLen > 0 ? Math.min(bytes.length, offset + dtLen) : bytes.length;
  const fallbackTitle = fileName.replace(/\.flp$/i, '');

  // Peek FL version if Ev 199 is at the start of FLdt to pick the best initial Event 172 size
  let preferred172Size: 1 | 4 = 4;
  if (offset + 4 < end && bytes[offset] === 199) {
    const vLen = bytes[offset + 1];
    if (vLen > 0 && vLen < 64 && offset + 2 + vLen <= end) {
      let ver = '';
      for (let i = 0; i < vLen; i++) {
        const ch = bytes[offset + 2 + i];
        if (ch === 0) break;
        if (ch >= 32 && ch <= 126) ver += String.fromCharCode(ch);
      }
      const major = parseInt(ver.split('.')[0] || '0', 10);
      if (major >= 24) preferred172Size = 1;
    }
  }

  let scan = scanFlpStream(bytes, view, offset, end, ppq, fallbackTitle, preferred172Size);
  // If Event 172 (0xAC) appeared, compare against the alternate 172 payload size so both
  // classic FL Studio (11–21) and modern FL Studio (24/25/26+) decode cleanly without desync.
  if (scan.ev172Count > 0) {
    const altSize: 1 | 4 = preferred172Size === 1 ? 4 : 1;
    const altScan = scanFlpStream(bytes, view, offset, end, ppq, fallbackTitle, altSize);
    if (scoreFlScan(altScan, headerNumChannels) > scoreFlScan(scan, headerNumChannels)) {
      scan = altScan;
    }
  }

  const {
    title,
    flVersion,
    bpm,
    skippedAudioClips,
    channelCustomName,
    channelSampleName,
    channelPluginName,
    channelTypes,
    seenChannels,
    patternNames,
    patternNotesMap,
    rawPlaylistItems,
  } = scan;

  // Count total notes per FL channel index so musical channels always come first
  const notesPerChannel = new Map<number, number>();
  for (const pMap of patternNotesMap.values()) {
    for (const [chIdx, list] of pMap.entries()) {
      notesPerChannel.set(chIdx, (notesPerChannel.get(chIdx) ?? 0) + list.length);
    }
  }

  // Filter out empty Automation Clip channels (type 5) with 0 notes
  const filteredFlChannels = Array.from(seenChannels)
    .filter((flIdx) => {
      const hasNotes = (notesPerChannel.get(flIdx) ?? 0) > 0;
      if (hasNotes) return true;
      return channelTypes.get(flIdx) !== 5;
    })
    .sort((a, b) => {
      const aHas = (notesPerChannel.get(a) ?? 0) > 0 ? 1 : 0;
      const bHas = (notesPerChannel.get(b) ?? 0) > 0 ? 1 : 0;
      if (seenChannels.size > 32 && aHas !== bHas) return bHas - aHas;
      return a - b;
    })
    .slice(0, 32);

  const isGenericFlName = (name: string): boolean =>
    /^(canale\s*fl\b|empty$|default$|untitled$|sampler$)/i.test(name.trim());

  const resolveFlChannelName = (flIdx: number, fallbackIdx: number): string => {
    const custom = channelCustomName.get(flIdx);
    const sample = channelSampleName.get(flIdx);
    const plugin = channelPluginName.get(flIdx);
    if (custom && !isGenericFlName(custom)) return custom;
    if (sample) return sample;
    if (plugin) return plugin;
    if (custom) return custom;
    return `Canale FL ${fallbackIdx + 1}`;
  };

  const isDrumPlugin = (plugin?: string): boolean =>
    Boolean(plugin && /(\bfpc\b|drumaxx|drumpad|battery|bf?d|drum\s*machine|addictive\s*drums)/i.test(plugin));

  const channels: Channel[] =
    filteredFlChannels.length > 0
      ? filteredFlChannels.map((flIdx, i) => {
          const resolvedName = resolveFlChannelName(flIdx, i);
          const plugin = channelPluginName.get(flIdx);
          return createChannelFromName(
            `ch_fl_${flIdx}`,
            resolvedName,
            i,
            isDrumPlugin(plugin)
          );
        })
      : [
          createChannelFromName('ch_fl_0', 'Kick FL', 0, true),
          createChannelFromName('ch_fl_1', 'Snare FL', 1, true),
          createChannelFromName('ch_fl_2', '808 Bass FL', 2, false),
          createChannelFromName('ch_fl_3', 'Synth Lead FL', 3, false),
        ];

  const flIdxToCh = new Map<number, Channel>();
  filteredFlChannels.forEach((flIdx, i) => flIdxToCh.set(flIdx, channels[i]));

  const patIndices = Array.from(
    new Set([...patternNames.keys(), ...patternNotesMap.keys()])
  )
    .filter((p) => p >= 1)
    .sort((a, b) => {
      const aHas = patternNotesMap.has(a) ? 1 : 0;
      const bHas = patternNotesMap.has(b) ? 1 : 0;
      if (patternNames.size + patternNotesMap.size > 32 && aHas !== bHas) return bHas - aHas;
      return a - b;
    });
  if (patIndices.length === 0) patIndices.push(1);

  let totalNotes = 0;
  let totalSteps = 0;
  const patterns: Pattern[] = [];
  const flPatToPrimaryId = new Map<number, string>();
  const flPatToSplitIds = new Map<number, string[]>();

  for (let idx = 0; idx < Math.min(32, patIndices.length); idx++) {
    const pIdx = patIndices[idx];
    const pNotes = patternNotesMap.get(pIdx);
    let maxNoteStep = 16;
    if (pNotes) {
      for (const arr of pNotes.values()) {
        for (const n of arr) {
          if (n.startStep + n.duration > maxNoteStep) maxNoteStep = n.startStep + n.duration;
        }
      }
    }

    // Support 16, 32, or 64 steps per pattern; if > 64 steps, split cleanly into 64-step chunks (up to 64 bars) so ZERO notes are dropped
    const chunkSize = maxNoteStep > 32 ? 64 : maxNoteStep > 16 ? 32 : 16;
    const chunkCount = Math.max(1, Math.min(16, Math.ceil(maxNoteStep / chunkSize)));
    const splitIds: string[] = [];

    for (let chunk = 0; chunk < chunkCount; chunk++) {
      const stepOrigin = chunk * chunkSize;
      const chData: Pattern['channels'] = {};
      for (const ch of channels) {
        chData[ch.id] = createEmptyPatternChannel(chunkSize);
      }

      if (pNotes) {
        for (const [flChIdx, arr] of pNotes.entries()) {
          const ch = flIdxToCh.get(flChIdx);
          if (!ch || !chData[ch.id]) continue;

          const slice = arr.filter(
            (n) => n.startStep >= stepOrigin && n.startStep < stepOrigin + chunkSize
          );

          for (const raw of slice) {
            const relStart = Math.round((raw.startStep - stepOrigin) * 4) / 4;
            const intStep = Math.floor(relStart);

            if (raw.isStepHit && ch.type === 'drum' && intStep >= 0 && intStep < chunkSize) {
              chData[ch.id].steps[intStep] = {
                active: true,
                velocity: raw.velocity,
                pitchOffset: 0,
              };
              totalSteps++;
            } else {
              // Store melodic or Piano Roll notes (also light step grid if integer step on drum)
              if (
                ch.type === 'drum' &&
                raw.pitch === 60 &&
                Math.abs(relStart - intStep) < 0.01 &&
                intStep >= 0 &&
                intStep < chunkSize
              ) {
                chData[ch.id].steps[intStep] = {
                  active: true,
                  velocity: raw.velocity,
                  pitchOffset: 0,
                };
                totalSteps++;
              } else {
                chData[ch.id].notes.push({
                  id: `fln_${pIdx}_${chunk}_${flChIdx}_${chData[ch.id].notes.length}`,
                  pitch: raw.pitch,
                  startStep: relStart,
                  duration: Math.max(0.25, Math.min(chunkSize - relStart, raw.duration)),
                  velocity: raw.velocity,
                });
                totalNotes++;
              }
            }
          }
        }
      }

      const patId = chunk === 0 ? `pat_fl_${pIdx}` : `pat_fl_${pIdx}_p${chunk + 1}`;
      const baseName = patternNames.get(pIdx) || `Pattern ${pIdx}`;
      patterns.push({
        id: patId,
        name: chunkCount > 1 ? `${baseName} (${chunk + 1}/${chunkCount})` : baseName,
        color: CHANNEL_COLORS[patterns.length % CHANNEL_COLORS.length],
        lengthSteps: chunkSize,
        channels: chData,
      });
      if (chunk === 0) flPatToPrimaryId.set(pIdx, patId);
      splitIds.push(patId);
    }

    flPatToSplitIds.set(pIdx, splitIds);
  }

  // Build Playlist from real FL_PlaylistItems (Event 233) if valid, else arrange sequentially
  const playlist: PlaylistClip[] = [];
  const validPlaylistItems = rawPlaylistItems.filter((item) => flPatToPrimaryId.has(item.patternIdx));

  if (validPlaylistItems.length > 0) {
    const usedTracks = Array.from(new Set(validPlaylistItems.map((i) => i.trackIndex))).sort(
      (a, b) => a - b
    );
    const trackRemap = new Map<number, number>();
    usedTracks.forEach((origTrack, compactIdx) => {
      trackRemap.set(origTrack, compactIdx % Math.max(1, channels.length));
    });
    validPlaylistItems.slice(0, 128).forEach((item, idx) => {
      const splitIds = flPatToSplitIds.get(item.patternIdx) ?? [flPatToPrimaryId.get(item.patternIdx)!];
      const trackIndex = trackRemap.get(item.trackIndex) ?? 0;
      if (splitIds.length === 1) {
        playlist.push({
          id: `clip_fl_${idx}`,
          patternId: splitIds[0],
          trackIndex,
          startBar: item.startBar,
          lengthBars: item.lengthBars,
        });
      } else {
        let barCursor = item.startBar;
        splitIds.forEach((pid, sIdx) => {
          playlist.push({
            id: `clip_fl_${idx}_s${sIdx}`,
            patternId: pid,
            trackIndex,
            startBar: barCursor,
            lengthBars: 4,
          });
          barCursor += 4;
        });
      }
    });
  } else {
    let cursorBar = 0;
    patterns.forEach((pat, idx) => {
      const bars = Math.max(1, Math.round(pat.lengthSteps / 16));
      playlist.push({
        id: `clip_fl_${idx}`,
        patternId: pat.id,
        trackIndex: idx % Math.max(1, Math.min(8, channels.length)),
        startBar: cursorBar,
        lengthBars: bars,
      });
      cursorBar += bars;
    });
  }

  const maxBar = playlist.reduce((m, c) => Math.max(m, c.startBar + c.lengthBars), 4);
  const loopEnd = Math.min(64, Math.max(4, maxBar));

  const project: ProjectData = {
    id: `proj_fl_${Date.now()}`,
    name: title,
    bpm,
    swing: 0,
    timeSignature: [4, 4],
    rootNote: 0,
    scale: 'minor',
    playlistBars: Math.max(16, maxBar + 4),
    loopStartBar: 0,
    loopEndBar: loopEnd,
    channels,
    patterns,
    playlist,
    master: buildMasterDefaults(),
    updatedAt: new Date().toISOString(),
  };

  const totalEvents = totalNotes + totalSteps;
  const verLabel = flVersion ? ` (FL Studio ${flVersion}, PPQ ${ppq})` : ` (PPQ ${ppq})`;
  const notes: string[] = [
    `File FL Studio (.flp)${verLabel} decodificato: ${bpm} BPM, ${channels.length} canali, ${patterns.length} pattern, ${totalNotes} note Piano Roll e ${totalSteps} step batteria.`,
  ];
  if (validPlaylistItems.length > 0) {
    notes.push(`Arrangiamento Playlist FL importato (${validPlaylistItems.length} clip pattern).`);
  }
  if (skippedAudioClips > 0) {
    notes.push(
      `Rilevate anche ${skippedAudioClips} clip audio/automazione nella Playlist FL (i file audio esterni non sono incorporati nel binario .flp).`
    );
  }
  if (totalEvents === 0) {
    notes.push(
      'Nessuna nota MIDI/step trovata nel file .flp (potrebbe contenere solo clip audio o plugin VST esterni). Puoi anche esportare il MIDI da FL Studio (File → Export → MIDI file).'
    );
  }

  return {
    project,
    report: {
      format: 'flp',
      projectName: title,
      bpm,
      channelCount: channels.length,
      noteCount: totalEvents,
      patternCount: patterns.length,
      notes,
      tracks: summarizeTracks(project),
    },
  };
}

// ---------------------------------------------------------------------------
// 4. Logic Pro (.logicx package / XML or Binary bplist00 MetaData.plist / ProjectData)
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
    const cleaned = cleanSampleFileName(match[1]);
    if (cleaned && !items.includes(cleaned)) items.push(cleaned);
  }
  return items;
}

const FLAT_TO_SHARP: Record<string, string> = {
  DB: 'C#',
  EB: 'D#',
  GB: 'F#',
  AB: 'G#',
  BB: 'A#',
};

function parseSongKeyToRoot(songKey: string | null): { rootNote: number; scale: 'minor' | 'major' } {
  if (!songKey) return { rootNote: 0, scale: 'minor' };
  const cleaned = songKey.trim();
  const isMinor = /m(in)?$/i.test(cleaned);
  const rawNote = cleaned.replace(/m(in|aj)?$/i, '').toUpperCase();
  const normalized = FLAT_TO_SHARP[rawNote] ?? rawNote;
  const idx = NOTE_NAMES.findIndex((n) => n === normalized);
  return {
    rootNote: idx >= 0 ? idx : 0,
    scale: isMinor ? 'minor' : 'major',
  };
}

interface ExtractedLogicMeta {
  bpm: number | null;
  timeSigNum: number | null;
  timeSigDen: number | null;
  songKey: string | null;
  numberOfTracks: number | null;
  instrumentNames: string[];
}

function extractLogicMetaFromBinaryOrXml(
  rawBufferOrXml: ArrayBuffer | string
): ExtractedLogicMeta {
  // Check if Apple Binary Plist (bplist00)
  if (typeof rawBufferOrXml !== 'string') {
    const dict = parseBinaryPlist(rawBufferOrXml);
    if (dict && typeof dict === 'object' && !Array.isArray(dict)) {
      const obj = dict as Record<string, PlistValue>;
      const numVal = (k: string): number | null => {
        const v = obj[k];
        if (typeof v === 'number' && Number.isFinite(v)) return v;
        if (typeof v === 'string' && Number.isFinite(Number(v))) return Number(v);
        return null;
      };
      const strArr = (k: string): string[] => {
        const v = obj[k];
        if (!Array.isArray(v)) return [];
        const out: string[] = [];
        for (const item of v) {
          if (typeof item === 'string') {
            const c = cleanSampleFileName(item);
            if (c && !out.includes(c)) out.push(c);
          }
        }
        return out;
      };
      const names = [
        ...strArr('SamplerInstrumentsFiles'),
        ...strArr('AlchemyFiles'),
        ...strArr('AudioFiles'),
      ];
      const songKey = typeof obj['SongKey'] === 'string' ? obj['SongKey'] : null;
      return {
        bpm: numVal('BeatsPerMinute'),
        timeSigNum: numVal('SongSignatureNumerator'),
        timeSigDen: numVal('SongSignatureDenominator'),
        songKey,
        numberOfTracks: numVal('NumberOfTracks'),
        instrumentNames: names,
      };
    }
    const xmlText = new TextDecoder('utf-8').decode(new Uint8Array(rawBufferOrXml));
    return extractLogicMetaFromBinaryOrXml(xmlText);
  }

  // XML Plist path
  const xmlText = rawBufferOrXml;
  const bpmRaw = extractPlistTag(xmlText, 'BeatsPerMinute');
  const numRaw = extractPlistTag(xmlText, 'SongSignatureNumerator');
  const denRaw = extractPlistTag(xmlText, 'SongSignatureDenominator');
  const tracksRaw = extractPlistTag(xmlText, 'NumberOfTracks');
  const songKeyRaw = extractPlistTag(xmlText, 'SongKey');

  const parsedBpm = bpmRaw ? Number(bpmRaw) : NaN;
  const samplerNames = extractPlistStringArray(xmlText, 'SamplerInstrumentsFiles');
  const audioNames = extractPlistStringArray(xmlText, 'AudioFiles');

  return {
    bpm: Number.isFinite(parsedBpm) && parsedBpm > 0 ? parsedBpm : null,
    timeSigNum: numRaw && Number.isFinite(Number(numRaw)) ? Number(numRaw) : null,
    timeSigDen: denRaw && Number.isFinite(Number(denRaw)) ? Number(denRaw) : null,
    songKey: songKeyRaw,
    numberOfTracks: tracksRaw && Number.isFinite(Number(tracksRaw)) ? Number(tracksRaw) : null,
    instrumentNames: [...samplerNames, ...audioNames],
  };
}

export function parseLogicMetaDataPlist(
  input: string | ArrayBuffer,
  projectName = 'Progetto Logic Pro',
  midiCompanion?: ImportResult,
  extraTrackNames: string[] = []
): ImportResult {
  const meta = extractLogicMetaFromBinaryOrXml(input);

  const bpm =
    meta.bpm !== null
      ? Math.max(40, Math.min(240, Math.round(meta.bpm)))
      : midiCompanion?.project.bpm ?? 120;

  const timeSig: [number, number] = [
    Math.max(2, Math.min(12, meta.timeSigNum || 4)),
    Math.max(2, Math.min(16, meta.timeSigDen || 4)),
  ];
  const { rootNote, scale } = parseSongKeyToRoot(meta.songKey);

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
          `Progetto Logic Pro importato: ${bpm} BPM, ${timeSig[0]}/${timeSig[1]}, tonalità ${meta.songKey || 'C'}, ${enriched.channels.length} tracce e ${midiCompanion.report.noteCount} note MIDI.`,
        ],
        tracks: summarizeTracks(enriched),
      },
    };
  }

  const combinedNames = Array.from(new Set([...meta.instrumentNames, ...extraTrackNames])).slice(
    0,
    16
  );
  const declaredTrackCount = Math.max(
    combinedNames.length,
    Math.min(16, meta.numberOfTracks || 4)
  );

  const channels: Channel[] = Array.from({ length: declaredTrackCount }, (_, idx) => {
    const label =
      combinedNames[idx] || (idx === 0 ? 'Drum Machine' : `Strumento Logic ${idx + 1}`);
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

  const playlist: PlaylistClip[] = channels.slice(0, 6).map((_, idx) => ({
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
        `Metadati Logic Pro importati: ${bpm} BPM, tempo ${timeSig[0]}/${timeSig[1]}, tonalità ${meta.songKey || 'C'}, ${channels.length} tracce rilevate.`,
        'Suggerimento: il file binario ProjectData di Logic è proprietario Apple — per importare anche tutte le note MIDI insieme a .logicx, esporta da Logic (File → Esporta → Tutte le tracce MIDI) e carica entrambi i file.',
      ],
      tracks: summarizeTracks(project),
    },
  };
}

// ---------------------------------------------------------------------------
// 5. Unified Importer Entry Point
//    Supports: .flp, .logicx folder/drag-drop, MetaData.plist (XML & bplist00),
//    ProjectData, .mid/.midi, .slag.json, AND .zip (FL zipped packages / .logicx.zip)
// ---------------------------------------------------------------------------

function toVirtualFiles(files: File[]): VirtualFile[] {
  return files.map((f) => ({
    name: f.name,
    path: (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name,
    arrayBuffer: () => f.arrayBuffer(),
    text: () => f.text(),
  }));
}

export async function importExternalProjectFiles(files: File[]): Promise<ImportResult> {
  if (!files || files.length === 0) {
    throw new Error(
      'Seleziona almeno un file o una cartella progetto (.flp, .logicx, .mid, .zip, .json).'
    );
  }

  let vfiles = toVirtualFiles(files);

  // If user uploaded a .zip (FL Studio Zipped Loop Package or zipped .logicx.zip), unpack it first!
  const zipFile = vfiles.find((f) => /\.zip$/i.test(f.name));
  if (zipFile) {
    const extracted = await extractZipEntries(await zipFile.arrayBuffer());
    if (extracted.length > 0) {
      vfiles = [...extracted, ...vfiles.filter((f) => f !== zipFile)];
    } else {
      throw new Error(
        `Archivio "${zipFile.name}" aperto, ma non contiene alcun file .flp, MetaData.plist, ProjectData, .mid o .json.`
      );
    }
  }

  // 1. Check for SlagStudio JSON
  const jsonFile = vfiles.find((f) => /\.json$/i.test(f.name));
  if (jsonFile && vfiles.length === 1) {
    let rawJson: unknown;
    try {
      rawJson = JSON.parse(await jsonFile.text());
    } catch {
      throw new Error('File JSON corrotto o non valido.');
    }
    const parsed = validateProjectJson(rawJson);
    if (!parsed) throw new Error('File JSON SlagStudio non valido.');
    return {
      project: parsed,
      report: {
        format: 'slag',
        projectName: parsed.name,
        bpm: parsed.bpm,
        channelCount: parsed.channels.length,
        noteCount: parsed.patterns.reduce(
          (sum, p) => sum + Object.values(p.channels).reduce((s, c) => s + c.notes.length, 0),
          0
        ),
        patternCount: parsed.patterns.length,
        notes: [`Progetto SlagStudio "${parsed.name}" caricato correttamente.`],
        tracks: summarizeTracks(parsed),
      },
    };
  }

  // 2. Check for FL Studio .flp
  const flpFile = vfiles.find((f) => /\.flp$/i.test(f.name));
  if (flpFile) {
    return parseFlpBuffer(await flpFile.arrayBuffer(), flpFile.name);
  }

  // 3. Check for Logic Pro package (.logicx folder / MetaData.plist / ProjectData)
  //    CRITICAL: prioritize Alternatives/000/MetaData.plist -> any MetaData.plist -> ProjectInformation.plist
  //    (NEVER mistakenly pick DisplayState.plist!)
  const plistFile =
    vfiles.find((f) => /alternatives[/\\]000[/\\]metadata\.plist$/i.test(f.path)) ??
    vfiles.find((f) => /metadata\.plist$/i.test(f.name)) ??
    vfiles.find((f) => /projectinformation\.plist$/i.test(f.name)) ??
    vfiles.find((f) => /\.plist$/i.test(f.name) && !/displaystate/i.test(f.name));

  const midiFile = vfiles.find((f) => /\.(mid|midi)$/i.test(f.name));
  const projectDataFile =
    vfiles.find((f) => /alternatives[/\\]000[/\\]projectdata$/i.test(f.path)) ??
    vfiles.find((f) => /^projectdata$/i.test(f.name));

  // Derive bundle name from any nested path matching *.logicx
  let logicName = 'Progetto Logic Pro';
  for (const vf of vfiles) {
    const m = vf.path.match(/([^/\\]+)\.logicx/i);
    if (m && m[1]) {
      logicName = m[1];
      break;
    }
  }

  // Collect audio/media filenames inside Media/Audio Files if present in .logicx bundle
  const mediaTrackNames = vfiles
    .filter((f) => /\.(wav|aif|aiff|caf|mp3)$/i.test(f.name))
    .map((f) => cleanSampleFileName(f.name))
    .filter(Boolean);

  if (plistFile) {
    const buf = await plistFile.arrayBuffer();
    const midiRes = midiFile
      ? parseMidiBuffer(await midiFile.arrayBuffer(), midiFile.name)
      : undefined;
    return parseLogicMetaDataPlist(buf, logicName, midiRes, mediaTrackNames);
  }

  if (midiFile) {
    return parseMidiBuffer(await midiFile.arrayBuffer(), midiFile.name);
  }

  if (projectDataFile) {
    const rawBytes = new Uint8Array(await projectDataFile.arrayBuffer());
    let text = '';
    for (let i = 0; i < Math.min(rawBytes.length, 300_000); i++) {
      const b = rawBytes[i];
      text += b >= 32 && b <= 126 ? String.fromCharCode(b) : '\n';
    }
    const candidates = Array.from(
      new Set([
        ...mediaTrackNames,
        ...text
          .split('\n')
          .map((s) => s.trim())
          .filter(
            (s) =>
              /(kick|snare|hat|bass|piano|synth|pad|lead|drum|guitar|vocal|strings|rhodes|808)/i.test(
                s
              ) && s.length <= 28
          ),
      ])
    ).slice(0, 12);

    const syntheticPlist = `<?xml version="1.0"?><plist><dict><key>BeatsPerMinute</key><integer>120</integer><key>NumberOfTracks</key><integer>${Math.max(4, candidates.length)}</integer><key>SamplerInstrumentsFiles</key><array>${candidates.map((c) => `<string>${c}</string>`).join('')}</array></dict></plist>`;
    return parseLogicMetaDataPlist(syntheticPlist, logicName);
  }

  // Helpful hint if user dragged a .logicx package directly without folder entries exposed
  if (vfiles.some((f) => /\.logicx$/i.test(f.name))) {
    throw new Error(
      'Hai selezionato un pacchetto .logicx vuoto (macOS/browser blocca la lettura dei pacchetti come singolo file). Usa il pulsante "Seleziona Cartella .logicx" oppure comprimi il .logicx in .zip e trascinalo qui.'
    );
  }

  throw new Error(
    'Formato non riconosciuto. Carica un file .flp (FL Studio), una cartella .logicx / MetaData.plist (Logic Pro), un archivio .zip, un file .mid (MIDI) o un .slag.json.'
  );
}
