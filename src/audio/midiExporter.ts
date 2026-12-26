import type { Pattern, ProjectData } from '../types/daw';

function writeVarLen(value: number): number[] {
  let buffer = value & 0x7f;
  const bytes: number[] = [];
  while ((value >>= 7) > 0) {
    buffer <<= 8;
    buffer |= (value & 0x7f) | 0x80;
  }
  while (true) {
    bytes.push(buffer & 0xff);
    if (buffer & 0x80) buffer >>= 8;
    else break;
  }
  return bytes;
}

function writeU16(val: number): number[] {
  return [(val >> 8) & 0xff, val & 0xff];
}

function writeU32(val: number): number[] {
  return [(val >> 24) & 0xff, (val >> 16) & 0xff, (val >> 8) & 0xff, val & 0xff];
}

function writeAscii(text: string): number[] {
  return Array.from(text).map((ch) => ch.charCodeAt(0) & 0x7f);
}

/**
 * Exports a single Pattern or the entire Project to a standard SMF Format 1 MIDI (.mid) file
 * fully compatible with FL Studio (File -> Import -> MIDI file).
 */
export function encodeProjectToMidi(project: ProjectData, pattern?: Pattern): Uint8Array<ArrayBuffer> {
  const ticksPerBeat = 480;
  const ticksPerStep = ticksPerBeat / 4; // 16th note
  const microsecPerBeat = Math.round(60_000_000 / Math.max(40, Math.min(260, project.bpm)));

  const tracks: number[][] = [];

  // Track 0: Tempo & Time Signature meta track
  const metaEvents: number[] = [
    // Tempo
    0x00, 0xff, 0x51, 0x03,
    (microsecPerBeat >> 16) & 0xff,
    (microsecPerBeat >> 8) & 0xff,
    microsecPerBeat & 0xff,
    // Time signature 4/4
    0x00, 0xff, 0x58, 0x04,
    project.timeSignature[0], 0x02, 24, 8,
    // End of track
    0x00, 0xff, 0x2f, 0x00,
  ];
  tracks.push(metaEvents);

  const sourcePatterns = pattern ? [pattern] : project.patterns;

  project.channels.forEach((channel, chIndex) => {
    const midiCh = channel.type === 'drum' ? 9 : Math.min(15, chIndex >= 9 ? chIndex + 1 : chIndex);
    interface RawEvent {
      tick: number;
      bytes: number[];
    }
    const events: RawEvent[] = [];

    if (pattern) {
      const data = pattern.channels[channel.id];
      if (data) {
        data.steps.forEach((s, idx) => {
          if (!s.active) return;
          const note = channel.type === 'drum' ? 36 + chIndex : 60 + s.pitchOffset;
          const vel = Math.max(10, Math.min(127, Math.round(s.velocity * 127)));
          const start = idx * ticksPerStep;
          events.push({ tick: start, bytes: [0x90 | midiCh, note & 0x7f, vel] });
          events.push({ tick: start + Math.round(ticksPerStep * 0.85), bytes: [0x80 | midiCh, note & 0x7f, 0] });
        });
        data.notes.forEach((n) => {
          const vel = Math.max(10, Math.min(127, Math.round(n.velocity * 127)));
          const start = Math.round(n.startStep * ticksPerStep);
          const end = start + Math.max(12, Math.round(n.duration * ticksPerStep));
          events.push({ tick: start, bytes: [0x90 | midiCh, n.pitch & 0x7f, vel] });
          events.push({ tick: end, bytes: [0x80 | midiCh, n.pitch & 0x7f, 0] });
        });
      }
    } else {
      project.playlist.forEach((clip) => {
        const pat = sourcePatterns.find((p) => p.id === clip.patternId);
        if (!pat) return;
        const data = pat.channels[channel.id];
        if (!data) return;
        const clipStartStep = clip.startBar * 16;
        const clipTotalSteps = clip.lengthBars * 16;

        for (let local = 0; local < clipTotalSteps; local++) {
          const patStep = local % pat.lengthSteps;
          const s = data.steps[patStep];
          if (s?.active) {
            const note = channel.type === 'drum' ? 36 + chIndex : 60 + s.pitchOffset;
            const vel = Math.max(10, Math.min(127, Math.round(s.velocity * 127)));
            const start = Math.round((clipStartStep + local) * ticksPerStep);
            events.push({ tick: start, bytes: [0x90 | midiCh, note & 0x7f, vel] });
            events.push({ tick: start + Math.round(ticksPerStep * 0.85), bytes: [0x80 | midiCh, note & 0x7f, 0] });
          }
          if (local % pat.lengthSteps === 0) {
            data.notes.forEach((n) => {
              if (local + n.startStep >= clipTotalSteps) return;
              const vel = Math.max(10, Math.min(127, Math.round(n.velocity * 127)));
              const start = Math.round((clipStartStep + local + n.startStep) * ticksPerStep);
              const end = start + Math.max(12, Math.round(n.duration * ticksPerStep));
              events.push({ tick: start, bytes: [0x90 | midiCh, n.pitch & 0x7f, vel] });
              events.push({ tick: end, bytes: [0x80 | midiCh, n.pitch & 0x7f, 0] });
            });
          }
        }
      });
    }

    if (events.length === 0) return;

    events.sort((a, b) => a.tick - b.tick || a.bytes[0] - b.bytes[0]);

    const nameBytes = writeAscii(channel.name.slice(0, 24));
    const trackBytes: number[] = [0x00, 0xff, 0x03, nameBytes.length, ...nameBytes];
    let lastTick = 0;
    for (const ev of events) {
      const delta = Math.max(0, ev.tick - lastTick);
      trackBytes.push(...writeVarLen(delta), ...ev.bytes);
      lastTick = ev.tick;
    }
    trackBytes.push(0x00, 0xff, 0x2f, 0x00);
    tracks.push(trackBytes);
  });

  const out: number[] = [
    ...writeAscii('MThd'),
    ...writeU32(6),
    ...writeU16(1), // SMF Format 1
    ...writeU16(tracks.length),
    ...writeU16(ticksPerBeat),
  ];

  for (const t of tracks) {
    out.push(...writeAscii('MTrk'), ...writeU32(t.length), ...t);
  }

  const buf = new ArrayBuffer(out.length);
  const result = new Uint8Array(buf);
  result.set(out);
  return result;
}
