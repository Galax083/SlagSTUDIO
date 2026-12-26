import React, { useRef, useState } from 'react';
import {
  Plus,
  Trash2,
  Copy,
  Eraser,
  MousePointer2,
  Disc,
  Music,
} from 'lucide-react';
import type { Channel, Pattern, PlaylistClip, ProjectData } from '../types/daw';

interface PlaylistViewProps {
  project: ProjectData;
  activePatternId: string;
  selectedChannelId: string;
  currentBar: number;
  isPlaying: boolean;
  cycleEnabled: boolean;
  onSelectPattern: (id: string) => void;
  onSelectChannel: (id: string) => void;
  onAddPattern: () => void;
  onDuplicatePattern: (id: string) => void;
  onAddChannel: (type: 'drum' | 'synth') => void;
  onUpdateChannel: (id: string, patch: Partial<Channel>) => void;
  onToggleMute: (id: string) => void;
  onToggleSolo: (id: string) => void;
  onPlaceClip: (patternId: string, trackIndex: number, startBar: number) => void;
  onRemoveClip: (clipId: string) => void;
  onMoveClip: (clipId: string, nextTrack: number, nextStartBar: number) => void;
  onSeekBar: (bar: number) => void;
  onOpenPatternInPianoRoll: (patternId: string, channelId?: string) => void;
  onSetLoopEndBar: (bar: number) => void;
}

const BAR_WIDTH = 76;
const ROW_HEIGHT = 48;

export const PlaylistView: React.FC<PlaylistViewProps> = ({
  project,
  activePatternId,
  selectedChannelId,
  currentBar,
  isPlaying,
  cycleEnabled,
  onSelectPattern,
  onSelectChannel,
  onAddPattern,
  onDuplicatePattern,
  onAddChannel,
  onUpdateChannel,
  onToggleMute,
  onToggleSolo,
  onPlaceClip,
  onRemoveClip,
  onMoveClip,
  onSeekBar,
  onOpenPatternInPianoRoll,
  onSetLoopEndBar,
}) => {
  const [tool, setTool] = useState<'draw' | 'erase'>('draw');
  const [dragState, setDragState] = useState<{
    clipId: string;
    startX: number;
    startY: number;
    origTrack: number;
    origBar: number;
  } | null>(null);

  const gridRef = useRef<HTMLDivElement | null>(null);
  const bars = Math.max(16, project.playlistBars);
  const trackRows = project.channels;

  const renderRegionPreview = (pattern: Pattern, trackChannel?: Channel) => {
    const rects: React.ReactNode[] = [];
    const totalCols = Math.max(1, pattern.lengthSteps);
    const channelsToDraw = trackChannel ? [trackChannel] : project.channels;

    channelsToDraw.forEach((ch, chIdx) => {
      const data = pattern.channels[ch.id];
      if (!data) return;
      if (data.notes.length > 0) {
        data.notes.forEach((n, ni) => {
          const x = (n.startStep / totalCols) * 100;
          const w = Math.max(2.2, (n.duration / totalCols) * 100);
          const pitchNorm = 1 - Math.max(0, Math.min(1, (n.pitch - 32) / 52));
          rects.push(
            <rect
              key={`${ch.id}_n_${ni}`}
              x={`${x}%`}
              y={`${14 + pitchNorm * 72}%`}
              width={`${w}%`}
              height="9%"
              rx="1"
              fill="rgba(255,255,255,0.85)"
            />
          );
        });
      } else {
        const yBase = 16 + (chIdx / Math.max(1, channelsToDraw.length)) * 68;
        data.steps.forEach((s, si) => {
          if (!s.active) return;
          const x = (si / totalCols) * 100;
          rects.push(
            <rect
              key={`${ch.id}_s_${si}`}
              x={`${x}%`}
              y={`${yBase}%`}
              width={`${Math.max(2.2, 72 / totalCols)}%`}
              height="12%"
              rx="0.8"
              fill="rgba(255,255,255,0.82)"
            />
          );
        });
      }
    });

    // If a specific channel has no notes/steps in this pattern, render full pattern overview
    if (rects.length === 0 && trackChannel) {
      return renderRegionPreview(pattern, undefined);
    }

    return (
      <svg className="w-full h-full opacity-90" preserveAspectRatio="none">
        {rects}
      </svg>
    );
  };

  const handleGridClick = (trackIndex: number, barIndex: number) => {
    const ch = trackRows[trackIndex];
    if (ch) onSelectChannel(ch.id);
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
    const ch = trackRows[clip.trackIndex];
    if (ch) onSelectChannel(ch.id);
    onSelectPattern(clip.patternId);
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
    const nextTrack = Math.max(
      0,
      Math.min(trackRows.length - 1, dragState.origTrack + trackDelta)
    );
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
    <div className="flex flex-col flex-1 min-h-0 min-w-0 bg-[#1B1C1F]">
      {/* Logic Pro Tracks Local Menu Bar */}
      <div className="lp-subheader h-8 px-2.5 flex items-center justify-between gap-2 shrink-0 overflow-x-auto">
        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center gap-1 pr-2 border-r border-[#17181B]">
            <button
              type="button"
              onClick={() => onAddChannel('synth')}
              title="Nuova Traccia Strumento Software"
              className="flex items-center gap-1 px-2 py-0.5 bg-[#31333A] hover:bg-[#3D4049] border border-[#17181C] rounded-[4px] text-[10px] font-semibold text-[#E6E8EE] whitespace-nowrap"
            >
              <Plus className="w-3 h-3 text-[#34C759]" />
              <span>Traccia</span>
            </button>
            <button
              type="button"
              onClick={() => onAddChannel('drum')}
              title="Nuova Traccia Drum Machine"
              className="flex items-center gap-1 px-2 py-0.5 bg-[#31333A] hover:bg-[#3D4049] border border-[#17181C] rounded-[4px] text-[10px] font-semibold text-[#E6E8EE] whitespace-nowrap"
            >
              <Plus className="w-3 h-3 text-[#60A5FA]" />
              <span>Drum</span>
            </button>
          </div>

          {/* Active Region / Pattern Brush Selector */}
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] text-[#9296A1] whitespace-nowrap">Regione:</span>
            <select
              aria-label="Regione attiva da inserire"
              value={activePatternId}
              onChange={(e) => onSelectPattern(e.target.value)}
              className="bg-[#1C1D22] border border-[#353841] text-[#E6E8EE] rounded-[4px] px-2 py-0.5 text-[10px] font-medium"
            >
              {project.patterns.map((pat) => (
                <option key={pat.id} value={pat.id}>
                  {pat.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={onAddPattern}
              aria-label="Nuova Regione"
              title="Crea nuova Regione / Pattern"
              className="p-1 bg-[#2D2F36] hover:bg-[#3B3E47] border border-[#18191D] rounded-[4px] text-[#B8BCC6] hover:text-white"
            >
              <Plus className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => onDuplicatePattern(activePatternId)}
              aria-label="Duplica Regione"
              title="Duplica Regione corrente"
              className="p-1 bg-[#2D2F36] hover:bg-[#3B3E47] border border-[#18191D] rounded-[4px] text-[#B8BCC6] hover:text-white"
            >
              <Copy className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Right: Pointer/Eraser Tools + Cycle Length */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center bg-[#1D1E22] border border-[#141518] rounded-[4px] p-0.5 gap-0.5">
            <button
              type="button"
              onClick={() => setTool('draw')}
              title="Strumento Puntatore / Disegna Regione"
              aria-label="Disegna Regione"
              className={`p-1 rounded-[3px] ${
                tool === 'draw' ? 'bg-[#3B82F6] text-white' : 'text-[#969AA6] hover:text-white'
              }`}
            >
              <MousePointer2 className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => setTool('erase')}
              title="Strumento Gomma (o tasto destro)"
              aria-label="Elimina Regione"
              className={`p-1 rounded-[3px] ${
                tool === 'erase' ? 'bg-[#FF3B30] text-white' : 'text-[#969AA6] hover:text-white'
              }`}
            >
              <Eraser className="w-3 h-3" />
            </button>
          </div>

          <div className="flex items-center gap-1.5 text-[10px] text-[#9A9EA9]">
            <span className="hidden sm:inline">Ciclo:</span>
            <select
              aria-label="Lunghezza Ciclo"
              value={project.loopEndBar}
              onChange={(e) => onSetLoopEndBar(Number(e.target.value))}
              className="bg-[#1C1D22] border border-[#353841] text-[#E5B526] rounded-[4px] px-1.5 py-0.5 text-[10px] font-mono tabular-nums"
            >
              {[2, 4, 8, 12, 16].map((b) => (
                <option key={b} value={b}>
                  1 – {b}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Main Logic Pro Tracks Headers + Arrangement Grid */}
      <div className="flex flex-1 min-h-0 min-w-0 overflow-auto" ref={gridRef}>
        {/* Logic Pro Track Headers */}
        <div className="w-[218px] shrink-0 sticky left-0 z-20 bg-[#27282D] border-r border-[#141518]">
          {/* Ruler corner spacer matching Cycle + Bar ruler height */}
          <div className="h-[34px] bg-[#242529] border-b border-[#141518] sticky top-0 z-30 flex items-center justify-between px-2.5 text-[10px] font-semibold text-[#8E939E]">
            <span>Tracce ({trackRows.length})</span>
            <span className="font-mono text-[9px] text-[#6B707C]">M · S · VOL</span>
          </div>

          {trackRows.map((ch, idx) => {
            const selected = ch.id === selectedChannelId;
            return (
              <div
                key={ch.id}
                onClick={() => onSelectChannel(ch.id)}
                className={`relative flex items-center gap-2 px-2.5 border-b border-[#18191D] cursor-pointer transition-colors ${
                  selected
                    ? 'bg-[#363942]'
                    : idx % 2 === 0
                    ? 'bg-[#28292E] hover:bg-[#2F3138]'
                    : 'bg-[#25262B] hover:bg-[#2E3036]'
                }`}
                style={{ height: ROW_HEIGHT }}
              >
                {/* Left color bar indicator (signature Logic Pro track color strip) */}
                <span
                  className="absolute left-0 top-0 bottom-0 w-1"
                  style={{ backgroundColor: ch.color }}
                />

                {/* Track Instrument Badge */}
                <div
                  className="w-7 h-7 rounded-[5px] flex items-center justify-center text-white shadow-sm shrink-0"
                  style={{ backgroundColor: `${ch.color}D9` }}
                >
                  {ch.type === 'drum' ? (
                    <Disc className="w-3.5 h-3.5" />
                  ) : (
                    <Music className="w-3.5 h-3.5" />
                  )}
                </div>

                <div className="flex-1 min-w-0 flex flex-col justify-center gap-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-semibold text-[#ECEEF2] truncate">
                      {ch.name}
                    </span>
                    <span className="text-[9px] font-mono text-[#7E8390] shrink-0">
                      {idx + 1}
                    </span>
                  </div>

                  {/* M / S + Micro Volume Slider */}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleMute(ch.id);
                      }}
                      aria-label={ch.muted ? `Riattiva ${ch.name}` : `Muta ${ch.name}`}
                      className={`w-4 h-4 text-[9px] font-bold rounded-[3px] border flex items-center justify-center ${
                        ch.muted
                          ? 'bg-[#3B82F6] border-[#60A5FA] text-white'
                          : 'bg-[#1F2024] border-[#383B43] text-[#8E939E] hover:text-white'
                      }`}
                    >
                      M
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleSolo(ch.id);
                      }}
                      aria-label={`Solo ${ch.name}`}
                      className={`w-4 h-4 text-[9px] font-bold rounded-[3px] border flex items-center justify-center ${
                        ch.solo
                          ? 'bg-[#E5B526] border-[#FDE047] text-[#17181B]'
                          : 'bg-[#1F2024] border-[#383B43] text-[#8E939E] hover:text-white'
                      }`}
                    >
                      S
                    </button>
                    <input
                      type="range"
                      aria-label={`Volume traccia ${ch.name}`}
                      min={0}
                      max={1.25}
                      step={0.01}
                      value={ch.volume}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) =>
                        onUpdateChannel(ch.id, { volume: Number(e.target.value) })
                      }
                      className="studio-slider flex-1 min-w-0"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Logic Pro Timeline Ruler + Gold Cycle Bar + Arrangement Grid */}
        <div
          className="relative shrink-0"
          style={{ width: bars * BAR_WIDTH, minHeight: trackRows.length * ROW_HEIGHT + 34 }}
        >
          {/* Sticky Top Ruler (Cycle Lane + Bar Numbers) */}
          <div className="h-[34px] sticky top-0 z-10 flex flex-col bg-[#222327] border-b border-[#141518]">
            {/* Iconic Logic Pro Gold/Yellow Cycle Region Strip */}
            <div className="relative h-[13px] bg-[#1B1C20] border-b border-[#2B2D33]">
              {cycleEnabled && (
                <div
                  className="absolute top-[1px] bottom-[1px] rounded-[2px] bg-[#D9A726] border border-[#F3C84B] shadow-sm"
                  style={{
                    left: project.loopStartBar * BAR_WIDTH + 1,
                    width: Math.max(BAR_WIDTH, (project.loopEndBar - project.loopStartBar) * BAR_WIDTH - 2),
                  }}
                />
              )}
            </div>

            {/* Bar Numbers */}
            <div className="flex flex-1">
              {Array.from({ length: bars }, (_, b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => onSeekBar(b)}
                  title={`Sposta playhead a battuta ${b + 1}`}
                  className="h-full border-r border-[#2E3037] flex items-center pl-1.5 text-[10px] font-mono tabular-nums text-[#A5A9B4] hover:bg-[#2F3139] hover:text-white transition-colors"
                  style={{ width: BAR_WIDTH }}
                >
                  {b + 1}
                </button>
              ))}
            </div>
          </div>

          {/* Track Grid Lanes */}
          <div className="relative" style={{ height: trackRows.length * ROW_HEIGHT }}>
            {trackRows.map((ch, tIdx) => (
              <div
                key={ch.id}
                className="flex border-b border-[#25272C]"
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
                    aria-label={`${ch.name} Battuta ${b + 1}`}
                    className={`h-full border-r border-[#25272D] transition-colors ${
                      b % 2 === 0 ? 'bg-[#1C1D20]' : 'bg-[#1F2024]'
                    } hover:bg-[#282A30]`}
                    style={{ width: BAR_WIDTH }}
                  />
                ))}
              </div>
            ))}

            {/* Rounded Logic Pro Colored Regions */}
            {project.playlist.map((clip) => {
              const pat = project.patterns.find((p) => p.id === clip.patternId);
              if (!pat) return null;
              const trackCh = trackRows[clip.trackIndex];
              const regionColor = trackCh ? trackCh.color : pat.color;
              return (
                <div
                  key={clip.id}
                  onPointerDown={(e) => handleClipPointerDown(e, clip)}
                  onPointerMove={(e) => handleClipPointerMove(e, clip)}
                  onPointerUp={handleClipPointerUp}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    onOpenPatternInPianoRoll(pat.id, trackCh?.id);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onRemoveClip(clip.id);
                  }}
                  title={`${pat.name} — Trascina per spostare, doppio clic per Piano Roll`}
                  className="group absolute rounded-[5px] overflow-hidden border border-black/45 shadow-sm cursor-grab active:cursor-grabbing flex flex-col select-none"
                  style={{
                    left: clip.startBar * BAR_WIDTH + 1,
                    top: clip.trackIndex * ROW_HEIGHT + 2,
                    width: clip.lengthBars * BAR_WIDTH - 2,
                    height: ROW_HEIGHT - 4,
                    backgroundColor: `${regionColor}52`,
                  }}
                >
                  {/* Signature Solid Region Title Header */}
                  <div
                    className="flex items-center justify-between px-1.5 h-4 shrink-0"
                    style={{ backgroundColor: `${regionColor}E6` }}
                  >
                    <span className="text-[10px] font-semibold text-[#111317] truncate">
                      {pat.name}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveClip(clip.id);
                      }}
                      aria-label={`Rimuovi regione ${pat.name}`}
                      className="opacity-0 group-hover:opacity-100 text-[#111317]/80 hover:text-black"
                    >
                      <Trash2 className="w-2.5 h-2.5" />
                    </button>
                  </div>
                  <div className="flex-1 min-h-0 px-1 py-0.5">
                    {renderRegionPreview(pat, trackCh)}
                  </div>
                </div>
              );
            })}

            {/* Crisp White Logic Pro Playhead Line with Top Triangle */}
            <div
              className="pointer-events-none absolute top-0 bottom-0 w-[1.5px] z-20"
              style={{
                left: Math.max(0, currentBar * BAR_WIDTH),
                backgroundColor: isPlaying ? '#FFFFFF' : '#CBD5E1',
              }}
            >
              <div className="w-2.5 h-2.5 -ml-[4.5px] -mt-1 bg-white rotate-45 rounded-[1px] shadow" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
