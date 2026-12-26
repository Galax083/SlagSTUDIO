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
  compact?: boolean;
  onSelectChannel: (id: string) => void;
  onPreviewNote: (channel: Channel, pitch: number, velocity?: number) => void;
  onAddNotes: (notes: NoteEvent[]) => void;
  onRemoveNote: (noteId: string) => void;
  onUpdateNote: (noteId: string, patch: Partial<NoteEvent>) => void;
  onClearNotes: () => void;
  onScaleChange: (rootNote: number, scale: ScaleType) => void;
  onQuantizeNotes: (snap: number) => void;
}

const MIN_PITCH = 24; // C1 (includes deep 808 bass notes)
const MAX_PITCH = 84; // C6
const ROW_H = 18;
const STEP_W = 54;

export const PianoRoll: React.FC<PianoRollProps> = ({
  channel,
  channels,
  pattern,
  rootNote,
  scale,
  currentStep,
  isPlaying,
  compact = false,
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

  // Auto-scroll vertically so the active channel's notes are immediately centered in view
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
  }, [channel.id, channel.type, pattern.id, compact]);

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
    <div className="flex flex-col flex-1 min-h-0 min-w-0 bg-[#2A333A] border border-[#1A2024]">
      {/* Authentic FL Piano Roll Titlebar */}
      <div className="fl-window-header h-7 px-2 flex items-center justify-between gap-2 shrink-0 overflow-x-auto">
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11px] font-semibold text-[#E2E8ED] whitespace-nowrap">
            Piano roll —
          </span>
          <select
            aria-label="Canale Piano Roll"
            value={channel.id}
            onChange={(e) => onSelectChannel(e.target.value)}
            className="bg-[#273037] border border-[#1D2328] text-[#B4E3B7] rounded-[2px] px-1.5 py-0.5 text-[10px] font-semibold"
          >
            {channels.map((ch) => (
              <option key={ch.id} value={ch.id}>
                {ch.name}
              </option>
            ))}
          </select>

          <div className="flex items-center bg-[#2A3238] border border-[#1D2328] rounded-[2px] p-0.5 gap-0.5">
            <button
              type="button"
              onClick={() => setTool('draw')}
              title="Matita (Disegna nota)"
              aria-label="Disegna nota"
              className={`p-0.5 rounded-[1px] ${
                tool === 'draw' ? 'bg-[#72E07E] text-[#142016]' : 'text-[#A0ACB5] hover:text-white'
              }`}
            >
              <Pencil className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => setTool('erase')}
              title="Gomma (o tasto destro sulla nota)"
              aria-label="Cancella nota"
              className={`p-0.5 rounded-[1px] ${
                tool === 'erase' ? 'bg-[#DF5656] text-white' : 'text-[#A0ACB5] hover:text-white'
              }`}
            >
              <Eraser className="w-3 h-3" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-[10px] shrink-0">
          {!compact && (
            <>
              <select
                aria-label="Accordo automatico"
                value={chordId}
                onChange={(e) => setChordId(e.target.value)}
                className="bg-[#273037] border border-[#1D2328] text-[#D8E1E8] rounded-[2px] px-1.5 py-0.5 text-[10px]"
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
                className="bg-[#273037] border border-[#1D2328] text-[#D8E1E8] rounded-[2px] px-1 py-0.5 text-[10px]"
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
                className="bg-[#273037] border border-[#1D2328] text-[#D8E1E8] rounded-[2px] px-1.5 py-0.5 text-[10px]"
              >
                {Object.entries(SCALE_DEFINITIONS).map(([k, def]) => (
                  <option key={k} value={k}>
                    {def.label}
                  </option>
                ))}
              </select>
            </>
          )}

          <select
            aria-label="Griglia Snap"
            value={snap}
            onChange={(e) => setSnap(Number(e.target.value))}
            className="bg-[#273037] border border-[#1D2328] text-[#D8E1E8] rounded-[2px] px-1.5 py-0.5 text-[10px] font-mono"
          >
            <option value={0.25}>1/4 step</option>
            <option value={0.5}>1/2 step</option>
            <option value={1}>1 step (1/16)</option>
            <option value={2}>2 step (1/8)</option>
            <option value={4}>4 step (1/4)</option>
          </select>

          <button
            type="button"
            onClick={() => onQuantizeNotes(snap)}
            title="Quantizza note alla griglia"
            aria-label="Quantizza"
            className="p-1 rounded-[2px] bg-[#2C353C] border border-[#1D2328] text-[#BFD0DC] hover:text-white"
          >
            <Wand2 className="w-3 h-3" />
          </button>

          <button
            type="button"
            onClick={onClearNotes}
            title="Svuota tutte le note del canale"
            aria-label="Svuota note"
            className="p-1 rounded-[2px] bg-[#2C353C] border border-[#1D2328] text-[#D98E8E] hover:text-[#FF7878]"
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
          <div className="flex sticky top-0 z-30 h-5 bg-[#283138] border-b border-[#1D2429]">
            <div className="w-[60px] shrink-0 sticky left-0 z-40 bg-[#323B43] border-r border-[#1D2429] flex items-center justify-center text-[9px] font-mono text-[#9BA9B5]">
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
                        ? 'border-[#181F24] text-[#E6EFF5] font-semibold'
                        : isBeat
                        ? 'border-[#212A30] text-[#9BA9B5]'
                        : 'border-[#273138] text-transparent'
                    } ${currentStep === s && isPlaying ? 'bg-[#72E07E]/30' : ''}`}
                    style={{ width: STEP_W }}
                  >
                    {isBeat ? `${Math.floor(s / 16) + 1}.${Math.floor((s % 16) / 4) + 1}` : ''}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Keys + Note Matrix */}
          <div className="flex relative">
            {/* Vertical FL Piano Keys */}
            <div className="w-[60px] shrink-0 sticky left-0 z-20 border-r border-[#1C2328]">
              {pitches.map((pitch) => {
                const black = isBlackKey(pitch);
                const isC = pitch % 12 === 0;
                return (
                  <button
                    key={pitch}
                    type="button"
                    onMouseDown={() => onPreviewNote(channel, pitch, 0.85)}
                    className={`w-full flex items-center justify-end pr-1.5 border-b border-[#252C32] text-[9px] font-mono transition-colors ${
                      black
                        ? 'bg-[#2C3339] text-[#A2B0BA] hover:bg-[#3F4A53]'
                        : 'bg-[#E5EBF0] text-[#262E34] hover:bg-[#CFE6D2]'
                    } ${isC ? 'font-bold' : ''}`}
                    style={{ height: ROW_H }}
                  >
                    {isC || black ? midiToNoteName(pitch) : ''}
                  </button>
                );
              })}
            </div>

            {/* Grid & Mint-Green Note Bars (authentic FL look) */}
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
                    className="flex border-b border-[#232C32]"
                    style={{ height: ROW_H }}
                  >
                    {Array.from({ length: totalSteps }, (_, s) => {
                      const isBeat = s % 4 === 0;
                      const barStripe = Math.floor(s / 16) % 2 === 1;
                      let bg = '#2F3A42';
                      if (black) bg = barStripe ? '#29333A' : '#263037';
                      else if (inScale) bg = barStripe ? '#37444E' : '#323E47';
                      else bg = barStripe ? '#2C363E' : '#29333A';

                      return (
                        <button
                          key={s}
                          type="button"
                          onClick={() => handleCellClick(pitch, s)}
                          aria-label={`${midiToNoteName(pitch)} step ${s + 1}`}
                          className={`h-full border-r ${
                            isBeat ? 'border-[#1E262B]' : 'border-[#253037]'
                          } hover:bg-[#465661]`}
                          style={{ width: STEP_W, backgroundColor: bg }}
                        />
                      );
                    })}
                  </div>
                );
              })}

              {/* Mint-Green FL Note Events */}
              {notes.map((note) => {
                const rowIdx = MAX_PITCH - note.pitch;
                if (rowIdx < 0 || rowIdx >= pitches.length) return null;
                const isSelected = note.id === selectedNoteId;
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
                    )}% (tasto destro per eliminare)`}
                    className={`absolute flex items-center justify-between rounded-[2px] border cursor-move select-none overflow-hidden ${
                      isSelected
                        ? 'border-white shadow-md z-10'
                        : 'border-[#2E5534]'
                    }`}
                    style={{
                      left: note.startStep * STEP_W + 1,
                      top: rowIdx * ROW_H + 1,
                      width: Math.max(12, note.duration * STEP_W - 2),
                      height: ROW_H - 2,
                      backgroundColor: isSelected ? '#D2F5D4' : '#A9DBA9',
                      opacity: 0.65 + note.velocity * 0.35,
                    }}
                  >
                    <span className="pl-1 text-[9px] font-mono font-semibold text-[#16291A] truncate pointer-events-none">
                      {midiToNoteName(note.pitch)}
                    </span>
                    <div
                      onPointerDown={(e) => handleNotePointerDown(e, note, 'resize')}
                      className="w-2 h-full cursor-ew-resize hover:bg-black/25 shrink-0"
                    />
                  </div>
                );
              })}

              {/* Playhead Line */}
              <div
                className="pointer-events-none absolute top-0 bottom-0 w-[2px] z-20"
                style={{
                  left: Math.min(totalSteps - 1, currentStep) * STEP_W,
                  backgroundColor: isPlaying ? '#72E07E' : '#FF9C38',
                  opacity: isPlaying ? 0.9 : 0.45,
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Authentic FL Studio Bottom Control (Velocity) Lane */}
      <div className="h-[64px] shrink-0 bg-[#232B31] border-t border-[#1A2024] flex overflow-x-auto">
        <div className="w-[60px] shrink-0 sticky left-0 z-10 bg-[#2E373E] border-r border-[#1C2227] flex flex-col justify-between p-1.5 text-[9px] text-[#B8C5CF]">
          <span className="font-semibold">Control</span>
          <span className="text-[#8DA0AD]">Velocity</span>
        </div>
        <div
          className="relative flex-1 shrink-0 min-w-full"
          style={{ width: totalSteps * STEP_W }}
        >
          {/* Horizontal guides */}
          <div className="absolute inset-x-0 top-1/3 border-t border-[#2E3840]" />
          <div className="absolute inset-x-0 top-2/3 border-t border-[#2E3840]" />
          {notes.map((note) => (
            <div
              key={`vel_${note.id}`}
              className="absolute bottom-0 flex flex-col items-center cursor-ns-resize"
              style={{ left: note.startStep * STEP_W + 4, height: '100%', width: 10 }}
              title={`Velocity: ${Math.round(note.velocity * 100)}% (clic per modificare)`}
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const ratio = 1 - (e.clientY - rect.top) / rect.height;
                onUpdateNote(note.id, { velocity: Math.max(0.1, Math.min(1, ratio)) });
              }}
            >
              <div
                className="mt-auto w-[4px] rounded-t-[1px] transition-all"
                style={{
                  height: `${Math.max(12, Math.round(note.velocity * 92))}%`,
                  backgroundColor: note.id === selectedNoteId ? '#FFFFFF' : '#B4E3B7',
                }}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
