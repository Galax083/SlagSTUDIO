import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Trash2, Wand2, Eraser, Pencil } from 'lucide-react';
import type { Channel, NoteEvent, Pattern, ScaleType } from '../types/daw';
import {
  CHORD_TEMPLATES,
  NOTE_NAMES,
  SCALE_DEFINITIONS,
  buildChordNotes,
  isBlackKey,
  isNoteInScale,
  midiToNoteName,
  quantizeStep,
} from '../audio/musicTheory';

interface PianoRollProps {
  channel: Channel;
  channels: Channel[];
  pattern: Pattern;
  rootNote: number;
  scale: ScaleType;
  currentStep: number;
  isPlaying: boolean;
  onSelectChannel: (id: string) => void;
  onPreviewNote: (channel: Channel, pitch: number, velocity?: number) => void;
  onAddNotes: (notes: NoteEvent[]) => void;
  onRemoveNote: (noteId: string) => void;
  onUpdateNote: (noteId: string, patch: Partial<NoteEvent>) => void;
  onClearNotes: () => void;
  onScaleChange: (rootNote: number, scale: ScaleType) => void;
  onQuantizeNotes: (snap: number) => void;
}

const MIN_PITCH = 24; // C1
const MAX_PITCH = 84; // C6
const ROW_H = 18;
const STEP_W = 54;

/**
 * Logic Pro classic velocity-mapped note colors (teal -> emerald -> lime -> amber -> coral)
 */
function logicVelocityColor(velocity: number): string {
  if (velocity >= 0.9) return '#E8734A';
  if (velocity >= 0.78) return '#39C16C';
  if (velocity >= 0.6) return '#2CA878';
  return '#3B8FD6';
}

export const PianoRoll: React.FC<PianoRollProps> = ({
  channel,
  channels,
  pattern,
  rootNote,
  scale,
  currentStep,
  isPlaying,
  onSelectChannel,
  onPreviewNote,
  onAddNotes,
  onRemoveNote,
  onUpdateNote,
  onClearNotes,
  onScaleChange,
  onQuantizeNotes,
}) => {
  const [snap, setSnap] = useState<number>(1);
  const [tool, setTool] = useState<'draw' | 'erase'>('draw');
  const [chordId, setChordId] = useState<string>('single');
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [dragState, setDragState] = useState<{
    mode: 'move' | 'resize';
    noteId: string;
    startX: number;
    startY: number;
    origStep: number;
    origPitch: number;
    origDur: number;
  } | null>(null);

  const notes = pattern.channels[channel.id]?.notes ?? [];
  const pitches = useMemo(() => {
    const arr: number[] = [];
    for (let p = MAX_PITCH; p >= MIN_PITCH; p--) arr.push(p);
    return arr;
  }, []);

  const totalSteps = Math.max(16, pattern.lengthSteps);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const avgPitch =
      notes.length > 0
        ? notes.reduce((sum, n) => sum + n.pitch, 0) / notes.length
        : channel.type === 'drum'
        ? 60
        : 57;
    const clampedPitch = Math.max(MIN_PITCH, Math.min(MAX_PITCH, avgPitch));
    const targetRow = MAX_PITCH - clampedPitch;
    const targetTop = targetRow * ROW_H - el.clientHeight / 2 + ROW_H / 2;
    el.scrollTop = Math.max(0, targetTop);

    if (notes.length > 0) {
      const firstStep = Math.min(...notes.map((n) => n.startStep));
      if (firstStep >= 12) {
        el.scrollLeft = Math.max(0, (firstStep - 4) * STEP_W);
      } else {
        el.scrollLeft = 0;
      }
    }
  }, [channel.id, channel.type, pattern.id, notes.length]);

  const handleCellClick = (pitch: number, stepIndex: number) => {
    if (tool === 'erase') {
      const hit = notes.find(
        (n) =>
          n.pitch === pitch &&
          stepIndex >= n.startStep &&
          stepIndex < n.startStep + n.duration
      );
      if (hit) onRemoveNote(hit.id);
      return;
    }

    const qStep = quantizeStep(stepIndex, snap);
    const tpl = CHORD_TEMPLATES.find((c) => c.id === chordId) ?? CHORD_TEMPLATES[0];
    const created = buildChordNotes(pitch, qStep, Math.max(1, snap), 0.82, tpl.intervals, 'pr');
    onAddNotes(created);
    if (created[0]) {
      setSelectedNoteId(created[0].id);
      created.forEach((n) => onPreviewNote(channel, n.pitch, n.velocity));
    }
  };

  const handleNotePointerDown = (
    e: React.PointerEvent,
    note: NoteEvent,
    mode: 'move' | 'resize'
  ) => {
    if (e.button === 2 || tool === 'erase') {
      e.preventDefault();
      e.stopPropagation();
      onRemoveNote(note.id);
      return;
    }
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setSelectedNoteId(note.id);
    if (mode === 'move') onPreviewNote(channel, note.pitch, note.velocity);
    setDragState({
      mode,
      noteId: note.id,
      startX: e.clientX,
      startY: e.clientY,
      origStep: note.startStep,
      origPitch: note.pitch,
      origDur: note.duration,
    });
  };

  const handleNotePointerMove = (e: React.PointerEvent, note: NoteEvent) => {
    if (!dragState || dragState.noteId !== note.id) return;
    const dx = e.clientX - dragState.startX;
    const dy = e.clientY - dragState.startY;
    const stepDelta = dx / STEP_W;

    if (dragState.mode === 'resize') {
      const rawDur = dragState.origDur + stepDelta;
      const nextDur = Math.max(0.25, quantizeStep(rawDur, snap));
      if (nextDur !== note.duration) {
        onUpdateNote(note.id, { duration: nextDur });
      }
    } else {
      const nextStep = Math.max(
        0,
        Math.min(totalSteps - 0.5, quantizeStep(dragState.origStep + stepDelta, snap))
      );
      const pitchDelta = -Math.round(dy / ROW_H);
      const nextPitch = Math.max(MIN_PITCH, Math.min(MAX_PITCH, dragState.origPitch + pitchDelta));
      if (nextStep !== note.startStep || nextPitch !== note.pitch) {
        onUpdateNote(note.id, { startStep: nextStep, pitch: nextPitch });
      }
    }
  };

  const handleNotePointerUp = (e: React.PointerEvent) => {
    if ((e.currentTarget as HTMLElement).hasPointerCapture(e.pointerId)) {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    }
    setDragState(null);
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 min-w-0 bg-[#1C1D21]">
      {/* Logic Pro Piano Roll Toolbar */}
      <div className="h-7 px-2.5 bg-[#26272C] border-b border-[#16171A] flex items-center justify-between gap-2 shrink-0 overflow-x-auto">
        <div className="flex items-center gap-2 shrink-0">
          <select
            aria-label="Traccia Piano Roll"
            value={channel.id}
            onChange={(e) => onSelectChannel(e.target.value)}
            className="bg-[#1B1C20] border border-[#363942] text-[#E6E8EE] rounded-[4px] px-2 py-0.5 text-[10px] font-semibold"
          >
            {channels.map((ch) => (
              <option key={ch.id} value={ch.id}>
                {ch.name}
              </option>
            ))}
          </select>

          <div className="flex items-center bg-[#1A1B1F] border border-[#141518] rounded-[4px] p-0.5 gap-0.5">
            <button
              type="button"
              onClick={() => setTool('draw')}
              title="Matita MIDI"
              aria-label="Disegna nota"
              className={`p-0.5 rounded-[3px] ${
                tool === 'draw' ? 'bg-[#3B82F6] text-white' : 'text-[#969AA6] hover:text-white'
              }`}
            >
              <Pencil className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => setTool('erase')}
              title="Gomma MIDI"
              aria-label="Cancella nota"
              className={`p-0.5 rounded-[3px] ${
                tool === 'erase' ? 'bg-[#FF3B30] text-white' : 'text-[#969AA6] hover:text-white'
              }`}
            >
              <Eraser className="w-3 h-3" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-[10px] shrink-0">
          <select
            aria-label="Accordo automatico"
            value={chordId}
            onChange={(e) => setChordId(e.target.value)}
            className="bg-[#1B1C20] border border-[#353841] text-[#D8DCE4] rounded-[4px] px-1.5 py-0.5 text-[10px]"
          >
            {CHORD_TEMPLATES.map((tpl) => (
              <option key={tpl.id} value={tpl.id}>
                {tpl.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Nota tonica scala"
            value={rootNote}
            onChange={(e) => onScaleChange(Number(e.target.value), scale)}
            className="bg-[#1B1C20] border border-[#353841] text-[#D8DCE4] rounded-[4px] px-1.5 py-0.5 text-[10px]"
          >
            {NOTE_NAMES.map((name, idx) => (
              <option key={name} value={idx}>
                {name}
              </option>
            ))}
          </select>

          <select
            aria-label="Scala evidenziata"
            value={scale}
            onChange={(e) => onScaleChange(rootNote, e.target.value as ScaleType)}
            className="bg-[#1B1C20] border border-[#353841] text-[#D8DCE4] rounded-[4px] px-1.5 py-0.5 text-[10px]"
          >
            {Object.entries(SCALE_DEFINITIONS).map(([k, def]) => (
              <option key={k} value={k}>
                {def.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Griglia Quantize"
            value={snap}
            onChange={(e) => setSnap(Number(e.target.value))}
            className="bg-[#1B1C20] border border-[#353841] text-[#60A5FA] rounded-[4px] px-1.5 py-0.5 text-[10px] font-mono"
          >
            <option value={0.25}>1/64</option>
            <option value={0.5}>1/32</option>
            <option value={1}>1/16</option>
            <option value={2}>1/8</option>
            <option value={4}>1/4</option>
          </select>

          <button
            type="button"
            onClick={() => onQuantizeNotes(snap)}
            title="Quantizza (Q)"
            aria-label="Quantizza"
            className="px-1.5 py-0.5 rounded-[4px] bg-[#2D3038] border border-[#16171A] text-[#D8DCE4] hover:bg-[#3B82F6] hover:text-white flex items-center gap-1"
          >
            <Wand2 className="w-3 h-3" />
            <span className="hidden md:inline">Q</span>
          </button>

          <button
            type="button"
            onClick={onClearNotes}
            title="Svuota note"
            aria-label="Svuota note"
            className="p-1 rounded-[4px] bg-[#2D3038] border border-[#16171A] text-[#C98888] hover:text-[#FF5E57]"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Scrollable Piano Roll Grid */}
      <div className="flex-1 min-h-0 overflow-auto relative" ref={scrollRef}>
        <div
          className="flex flex-col min-w-full"
          style={{ width: Math.max(60 + totalSteps * STEP_W, 920) }}
        >
          {/* Step Ruler */}
          <div className="flex sticky top-0 z-30 h-5 bg-[#222327] border-b border-[#141518]">
            <div className="w-[60px] shrink-0 sticky left-0 z-40 bg-[#26282D] border-r border-[#141518] flex items-center justify-center text-[9px] font-mono text-[#8E939E]">
              {notes.length} note
            </div>
            <div className="flex relative">
              {Array.from({ length: totalSteps }, (_, s) => {
                const isBar = s % 16 === 0;
                const isBeat = s % 4 === 0;
                return (
                  <div
                    key={s}
                    className={`border-r flex items-center pl-1 text-[9px] font-mono tabular-nums ${
                      isBar
                        ? 'border-[#393C45] text-[#ECEEF2] font-semibold'
                        : isBeat
                        ? 'border-[#2D3038] text-[#9296A1]'
                        : 'border-[#23252A] text-transparent'
                    } ${currentStep === s && isPlaying ? 'bg-[#3B82F6]/30' : ''}`}
                    style={{ width: STEP_W }}
                  >
                    {isBeat ? `${Math.floor(s / 16) + 1}.${Math.floor((s % 16) / 4) + 1}` : ''}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Piano Keys + Charcoal Note Grid */}
          <div className="flex relative">
            <div className="w-[60px] shrink-0 sticky left-0 z-20 border-r border-[#141518]">
              {pitches.map((pitch) => {
                const black = isBlackKey(pitch);
                const isC = pitch % 12 === 0;
                return (
                  <button
                    key={pitch}
                    type="button"
                    onMouseDown={() => onPreviewNote(channel, pitch, 0.85)}
                    className={`w-full flex items-center justify-end pr-1.5 border-b border-[#1D1E22] text-[9px] font-mono transition-colors ${
                      black
                        ? 'bg-[#222328] text-[#8E939E] hover:bg-[#363942]'
                        : 'bg-[#E6E8EC] text-[#222428] hover:bg-[#BFD8FA]'
                    } ${isC ? 'font-bold' : ''}`}
                    style={{ height: ROW_H }}
                  >
                    {isC || black ? midiToNoteName(pitch) : ''}
                  </button>
                );
              })}
            </div>

            <div
              className="relative"
              style={{
                width: totalSteps * STEP_W,
                height: pitches.length * ROW_H,
              }}
            >
              {pitches.map((pitch) => {
                const black = isBlackKey(pitch);
                const inScale = isNoteInScale(pitch, rootNote, scale);
                return (
                  <div
                    key={pitch}
                    className="flex border-b border-[#23252A]"
                    style={{ height: ROW_H }}
                  >
                    {Array.from({ length: totalSteps }, (_, s) => {
                      const isBeat = s % 4 === 0;
                      let bg = '#1E1F23';
                      if (black) bg = '#18191C';
                      else if (inScale) bg = '#24262B';
                      else bg = '#1B1C20';

                      return (
                        <button
                          key={s}
                          type="button"
                          onClick={() => handleCellClick(pitch, s)}
                          aria-label={`${midiToNoteName(pitch)} step ${s + 1}`}
                          className={`h-full border-r ${
                            isBeat ? 'border-[#2F323A]' : 'border-[#23252A]'
                          } hover:bg-[#2F333C]`}
                          style={{ width: STEP_W, backgroundColor: bg }}
                        />
                      );
                    })}
                  </div>
                );
              })}

              {/* Logic Pro Velocity-Colored Rounded MIDI Notes */}
              {notes.map((note) => {
                const rowIdx = MAX_PITCH - note.pitch;
                if (rowIdx < 0 || rowIdx >= pitches.length) return null;
                const isSelected = note.id === selectedNoteId;
                const noteColor = logicVelocityColor(note.velocity);
                return (
                  <div
                    key={note.id}
                    onPointerDown={(e) => handleNotePointerDown(e, note, 'move')}
                    onPointerMove={(e) => handleNotePointerMove(e, note)}
                    onPointerUp={handleNotePointerUp}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onRemoveNote(note.id);
                    }}
                    title={`${midiToNoteName(note.pitch)} · Velocity ${Math.round(
                      note.velocity * 100
                    )}%`}
                    className={`absolute flex items-center justify-between rounded-[3px] border cursor-move select-none overflow-hidden ${
                      isSelected ? 'border-white ring-1 ring-white/50 z-10' : 'border-black/45'
                    }`}
                    style={{
                      left: note.startStep * STEP_W + 1,
                      top: rowIdx * ROW_H + 1,
                      width: Math.max(14, note.duration * STEP_W - 2),
                      height: ROW_H - 2,
                      backgroundColor: noteColor,
                    }}
                  >
                    <span className="pl-1.5 text-[9px] font-mono font-semibold text-[#0F1412] truncate pointer-events-none">
                      {midiToNoteName(note.pitch)}
                    </span>
                    <div
                      onPointerDown={(e) => handleNotePointerDown(e, note, 'resize')}
                      className="w-2 h-full cursor-ew-resize hover:bg-black/25 shrink-0"
                    />
                  </div>
                );
              })}

              {/* White Playhead */}
              <div
                className="pointer-events-none absolute top-0 bottom-0 w-[1.5px] z-20"
                style={{
                  left: Math.min(totalSteps - 1, currentStep) * STEP_W,
                  backgroundColor: isPlaying ? '#FFFFFF' : '#94A3B8',
                  opacity: isPlaying ? 0.95 : 0.45,
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Logic Pro Velocity Automation Lane */}
      <div className="h-[54px] shrink-0 bg-[#18191D] border-t border-[#121316] flex overflow-x-auto">
        <div className="w-[60px] shrink-0 sticky left-0 z-10 bg-[#232429] border-r border-[#141518] flex flex-col justify-between p-1.5 text-[9px] text-[#9EA3AE]">
          <span className="font-semibold text-[#D6D8DE]">Velocity</span>
          <span className="text-[#6B707C]">MIDI</span>
        </div>
        <div
          className="relative flex-1 shrink-0 min-w-full"
          style={{ width: totalSteps * STEP_W }}
        >
          <div className="absolute inset-x-0 top-1/2 border-t border-[#26282F]" />
          {notes.map((note) => (
            <div
              key={`vel_${note.id}`}
              className="absolute bottom-0 flex flex-col items-center cursor-ns-resize"
              style={{ left: note.startStep * STEP_W + 6, height: '100%', width: 12 }}
              title={`Velocity: ${Math.round(note.velocity * 100)}%`}
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const ratio = 1 - (e.clientY - rect.top) / rect.height;
                onUpdateNote(note.id, { velocity: Math.max(0.1, Math.min(1, ratio)) });
              }}
            >
              <div
                className="mt-auto w-[4px] rounded-t-[2px]"
                style={{
                  height: `${Math.max(14, Math.round(note.velocity * 90))}%`,
                  backgroundColor:
                    note.id === selectedNoteId ? '#FFFFFF' : logicVelocityColor(note.velocity),
                }}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
