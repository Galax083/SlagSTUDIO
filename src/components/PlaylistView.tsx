import React, { useRef, useState } from 'react';
import { Plus, Trash2, Copy, Eraser, MousePointer2 } from 'lucide-react';
import type { Pattern, PlaylistClip, ProjectData } from '../types/daw';
import { CHANNEL_COLORS } from '../data/presets';

interface PlaylistViewProps {
  project: ProjectData;
  activePatternId: string;
  currentBar: number;
  isPlaying: boolean;
  onSelectPattern: (id: string) => void;
  onAddPattern: () => void;
  onDuplicatePattern: (id: string) => void;
  onPlaceClip: (patternId: string, trackIndex: number, startBar: number) => void;
  onRemoveClip: (clipId: string) => void;
  onMoveClip: (clipId: string, nextTrack: number, nextStartBar: number) => void;
  onSeekBar: (bar: number) => void;
  onOpenPatternInPianoRoll: (patternId: string) => void;
  onSetLoopEndBar: (bar: number) => void;
}

const TRACK_COUNT = 10;
const BAR_WIDTH = 72;
const ROW_HEIGHT = 38;

export const PlaylistView: React.FC<PlaylistViewProps> = ({
  project,
  activePatternId,
  currentBar,
  isPlaying,
  onSelectPattern,
  onAddPattern,
  onDuplicatePattern,
  onPlaceClip,
  onRemoveClip,
  onMoveClip,
  onSeekBar,
  onOpenPatternInPianoRoll,
  onSetLoopEndBar,
}) => {
  const [tool, setTool] = useState<'draw' | 'erase'>('draw');
  const [mutedTracks, setMutedTracks] = useState<Record<number, boolean>>({});
  const [dragState, setDragState] = useState<{
    clipId: string;
    startX: number;
    startY: number;
    origTrack: number;
    origBar: number;
  } | null>(null);

  const gridRef = useRef<HTMLDivElement | null>(null);
  const bars = Math.max(16, project.playlistBars);

  const toggleTrackMute = (idx: number) => {
    setMutedTracks((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const renderClipMiniPreview = (pattern: Pattern) => {
    const rects: React.ReactNode[] = [];
    const totalCols = Math.max(1, pattern.lengthSteps);
    project.channels.forEach((ch, chIdx) => {
      const data = pattern.channels[ch.id];
      if (!data) return;
      const yBase = 10 + (chIdx / Math.max(1, project.channels.length)) * 78;
      if (data.notes.length > 0) {
        data.notes.forEach((n, ni) => {
          const x = (n.startStep / totalCols) * 100;
          const w = Math.max(2, (n.duration / totalCols) * 100);
          const pitchNorm = 1 - Math.max(0, Math.min(1, (n.pitch - 32) / 52));
          rects.push(
            <rect
              key={`${ch.id}_n_${ni}`}
              x={`${x}%`}
              y={`${16 + pitchNorm * 72}%`}
              width={`${w}%`}
              height="9%"
              rx="0.5"
              fill="rgba(255,255,255,0.72)"
            />
          );
        });
      } else {
        data.steps.forEach((s, si) => {
          if (!s.active) return;
          const x = (si / totalCols) * 100;
          rects.push(
            <rect
              key={`${ch.id}_s_${si}`}
              x={`${x}%`}
              y={`${yBase}%`}
              width={`${Math.max(2.4, 80 / totalCols)}%`}
              height="8%"
              fill="rgba(255,255,255,0.68)"
            />
          );
        });
      }
    });
    return (
      <svg className="w-full h-full opacity-85" preserveAspectRatio="none">
        {rects}
      </svg>
    );
  };

  const handleGridClick = (trackIndex: number, barIndex: number) => {
    if (tool === 'erase') {
      const hit = project.playlist.find(
        (c) =>
          c.trackIndex === trackIndex &&
          barIndex >= c.startBar &&
          barIndex < c.startBar + c.lengthBars
      );
      if (hit) onRemoveClip(hit.id);
      return;
    }
    onPlaceClip(activePatternId, trackIndex, barIndex);
  };

  const handleClipPointerDown = (e: React.PointerEvent, clip: PlaylistClip) => {
    if (e.button === 2 || tool === 'erase') {
      e.preventDefault();
      e.stopPropagation();
      onRemoveClip(clip.id);
      return;
    }
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDragState({
      clipId: clip.id,
      startX: e.clientX,
      startY: e.clientY,
      origTrack: clip.trackIndex,
      origBar: clip.startBar,
    });
  };

  const handleClipPointerMove = (e: React.PointerEvent, clip: PlaylistClip) => {
    if (!dragState || dragState.clipId !== clip.id) return;
    const dx = e.clientX - dragState.startX;
    const dy = e.clientY - dragState.startY;
    const barDelta = Math.round(dx / BAR_WIDTH);
    const trackDelta = Math.round(dy / ROW_HEIGHT);
    const nextBar = Math.max(0, Math.min(bars - clip.lengthBars, dragState.origBar + barDelta));
    const nextTrack = Math.max(0, Math.min(TRACK_COUNT - 1, dragState.origTrack + trackDelta));
    if (nextBar !== clip.startBar || nextTrack !== clip.trackIndex) {
      onMoveClip(clip.id, nextTrack, nextBar);
    }
  };

  const handleClipPointerUp = (e: React.PointerEvent) => {
    if ((e.currentTarget as HTMLElement).hasPointerCapture(e.pointerId)) {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    }
    setDragState(null);
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 min-w-0 bg-[#2A3238] border border-[#1A2024]">
      {/* Authentic FL Playlist Title Bar */}
      <div className="fl-window-header h-7 px-2 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[11px] font-semibold text-[#E2E8ED] whitespace-nowrap">
            Playlist — Arrangement
          </span>
          <div className="flex items-center bg-[#2B3339] border border-[#1D2328] rounded-[2px] p-0.5 gap-0.5">
            <button
              type="button"
              onClick={() => setTool('draw')}
              title="Strumento Disegna Clip"
              aria-label="Disegna Clip"
              className={`p-0.5 rounded-[1px] ${
                tool === 'draw' ? 'bg-[#FF9C38] text-[#1A1E22]' : 'text-[#A0ACB5] hover:text-white'
              }`}
            >
              <MousePointer2 className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => setTool('erase')}
              title="Strumento Gomma (o tasto destro)"
              aria-label="Elimina Clip"
              className={`p-0.5 rounded-[1px] ${
                tool === 'erase' ? 'bg-[#DF5656] text-white' : 'text-[#A0ACB5] hover:text-white'
              }`}
            >
              <Eraser className="w-3 h-3" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 text-[10px] text-[#B3BFC8] shrink-0">
          <span className="hidden sm:inline">Loop Song:</span>
          <select
            aria-label="Lunghezza Loop Song"
            value={project.loopEndBar}
            onChange={(e) => onSetLoopEndBar(Number(e.target.value))}
            className="bg-[#273037] border border-[#1D2328] text-[#E2E8ED] rounded-[2px] px-1.5 py-0.5 text-[10px] font-mono tabular-nums"
          >
            {[2, 4, 8, 12, 16].map((b) => (
              <option key={b} value={b}>
                {b} battute
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Split: FL Pattern Picker + Track Headers + Grid */}
      <div className="flex flex-1 min-h-0 min-w-0">
        {/* Classic FL Pattern Picker Column */}
        <div className="w-[132px] shrink-0 bg-[#2C353C] border-r border-[#1C2227] flex flex-col min-h-0">
          <div className="h-6 px-2 flex items-center justify-between bg-[#374149] border-b border-[#1E2429] text-[10px] font-semibold text-[#CFD8DF] shrink-0">
            <span>Pattern</span>
            <button
              type="button"
              onClick={onAddPattern}
              aria-label="Aggiungi Pattern in Playlist"
              title="Nuovo Pattern"
              className="text-[#FF9C38] hover:text-white p-0.5"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-1 space-y-1">
            {project.patterns.map((pat) => {
              const selected = pat.id === activePatternId;
              return (
                <div
                  key={pat.id}
                  className={`group flex items-center rounded-[2px] overflow-hidden border transition-all ${
                    selected
                      ? 'border-white shadow-sm'
                      : 'border-[#1E2429] hover:border-[#6E7C87]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectPattern(pat.id)}
                    onDoubleClick={() => onOpenPatternInPianoRoll(pat.id)}
                    title="Clic per selezionare · Doppio clic per aprire nel Piano Roll"
                    className="flex-1 px-2 py-1.5 text-left text-[10px] font-semibold text-[#151A1E] truncate"
                    style={{ backgroundColor: pat.color }}
                  >
                    {pat.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDuplicatePattern(pat.id)}
                    aria-label={`Duplica ${pat.name}`}
                    title="Duplica Pattern"
                    className="px-1 py-1.5 bg-[#232A30] text-[#98A6B2] hover:text-white shrink-0"
                  >
                    <Copy className="w-2.5 h-2.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Scrollable Tracks + Timeline Grid */}
        <div className="flex flex-1 min-h-0 min-w-0 overflow-auto" ref={gridRef}>
          {/* Track Header Column */}
          <div className="w-[104px] shrink-0 sticky left-0 z-20 bg-[#323B42] border-r border-[#1C2227]">
            <div className="h-6 bg-[#39434B] border-b border-[#1E2429] sticky top-0 z-30 flex items-center px-2 text-[9px] font-semibold text-[#9BA9B5]">
              TRACCE
            </div>
            {Array.from({ length: TRACK_COUNT }, (_, tIdx) => {
              const muted = !!mutedTracks[tIdx];
              const color = CHANNEL_COLORS[tIdx % CHANNEL_COLORS.length];
              return (
                <div
                  key={tIdx}
                  className="flex items-center justify-between px-2 border-b border-[#222A30] bg-[#364048] hover:bg-[#3F4A53]"
                  style={{ height: ROW_HEIGHT }}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="w-1.5 h-5 rounded-[1px] shrink-0"
                      style={{ backgroundColor: color }}
                    />
                    <span className="text-[10px] font-medium text-[#D6DEE4] truncate">
                      Track {tIdx + 1}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleTrackMute(tIdx)}
                    aria-label={muted ? `Riattiva Track ${tIdx + 1}` : `Muta Track ${tIdx + 1}`}
                    title={muted ? 'Riattiva traccia' : 'Muta traccia'}
                    className={`w-2.5 h-2.5 rounded-full border transition-colors shrink-0 ${
                      muted
                        ? 'bg-[#262E34] border-[#525E68]'
                        : 'bg-[#72E07E] border-[#316B39]'
                    }`}
                  />
                </div>
              );
            })}
          </div>

          {/* FL Signature Slate-Teal Grid */}
          <div
            className="relative shrink-0"
            style={{ width: bars * BAR_WIDTH, minHeight: TRACK_COUNT * ROW_HEIGHT + 24 }}
          >
            {/* Top Bar Timeline Ruler */}
            <div className="h-6 sticky top-0 z-10 flex bg-[#2A333A] border-b border-[#1D2429]">
              {Array.from({ length: bars }, (_, b) => {
                const inLoop = b >= project.loopStartBar && b < project.loopEndBar;
                return (
                  <button
                    key={b}
                    type="button"
                    onClick={() => onSeekBar(b)}
                    title={`Vai a battuta ${b + 1}`}
                    className={`h-full border-r border-[#1F272D] flex items-center pl-1.5 text-[10px] font-mono tabular-nums transition-colors ${
                      inLoop ? 'bg-[#334048] text-[#DFE8EE]' : 'bg-[#262E34] text-[#7D8C98]'
                    } hover:bg-[#41505A]`}
                    style={{ width: BAR_WIDTH }}
                  >
                    {b + 1}
                  </button>
                );
              })}
            </div>

            {/* Grid Rows */}
            <div className="relative" style={{ height: TRACK_COUNT * ROW_HEIGHT }}>
              {Array.from({ length: TRACK_COUNT }, (_, tIdx) => (
                <div
                  key={tIdx}
                  className="flex border-b border-[#232C32]"
                  style={{ height: ROW_HEIGHT }}
                >
                  {Array.from({ length: bars }, (_, b) => (
                    <button
                      key={b}
                      type="button"
                      onClick={() => handleGridClick(tIdx, b)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        const hit = project.playlist.find(
                          (c) =>
                            c.trackIndex === tIdx &&
                            b >= c.startBar &&
                            b < c.startBar + c.lengthBars
                        );
                        if (hit) onRemoveClip(hit.id);
                      }}
                      aria-label={`Traccia ${tIdx + 1} Battuta ${b + 1}`}
                      className={`h-full border-r border-[#232C32] transition-colors ${
                        b % 2 === 0 ? 'bg-[#2F3A42]' : 'bg-[#35424B]'
                      } hover:bg-[#42525D]`}
                      style={{ width: BAR_WIDTH }}
                    />
                  ))}
                </div>
              ))}

              {/* Placed Pattern Clips */}
              {project.playlist.map((clip) => {
                const pat = project.patterns.find((p) => p.id === clip.patternId);
                if (!pat) return null;
                return (
                  <div
                    key={clip.id}
                    onPointerDown={(e) => handleClipPointerDown(e, clip)}
                    onPointerMove={(e) => handleClipPointerMove(e, clip)}
                    onPointerUp={handleClipPointerUp}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      onOpenPatternInPianoRoll(pat.id);
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onRemoveClip(clip.id);
                    }}
                    title={`${pat.name} — Trascina per spostare, doppio clic per Piano Roll, tasto destro per eliminare`}
                    className="group absolute rounded-[2px] overflow-hidden border border-[#1B2227] shadow-sm cursor-grab active:cursor-grabbing flex flex-col select-none"
                    style={{
                      left: clip.startBar * BAR_WIDTH + 1,
                      top: clip.trackIndex * ROW_HEIGHT + 1,
                      width: clip.lengthBars * BAR_WIDTH - 2,
                      height: ROW_HEIGHT - 2,
                      backgroundColor: `${pat.color}CC`,
                    }}
                  >
                    <div className="flex items-center justify-between px-1.5 h-3.5 bg-black/28 shrink-0">
                      <span className="text-[9px] font-semibold text-white truncate">
                        {pat.name}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onRemoveClip(clip.id);
                        }}
                        aria-label={`Rimuovi clip ${pat.name}`}
                        className="opacity-0 group-hover:opacity-100 text-white/90 hover:text-[#FF8A8A]"
                      >
                        <Trash2 className="w-2.5 h-2.5" />
                      </button>
                    </div>
                    <div className="flex-1 min-h-0 px-0.5 py-0.5">
                      {renderClipMiniPreview(pat)}
                    </div>
                  </div>
                );
              })}

              {/* Green FL Playhead Line */}
              <div
                className="pointer-events-none absolute top-0 bottom-0 w-[2px] z-20 transition-opacity"
                style={{
                  left: Math.max(0, currentBar * BAR_WIDTH),
                  backgroundColor: isPlaying ? '#72E07E' : '#FF9C38',
                  opacity: currentBar >= 0 ? 0.95 : 0,
                }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
