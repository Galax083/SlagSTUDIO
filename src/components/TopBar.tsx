import React, { useEffect, useRef } from 'react';
import {
  Play,
  Square,
  Circle,
  SkipBack,
  Repeat,
  Undo2,
  Redo2,
  Download,
  Upload,
  PanelLeft,
  SlidersHorizontal,
  Sliders,
  Piano,
  LayoutGrid,
  AudioWaveform,
  Volume2,
} from 'lucide-react';
import type { ScaleType, TransportMode, ViewMode } from '../types/daw';
import { NOTE_NAMES, formatTransportTime } from '../audio/musicTheory';
import { audioEngine } from '../audio/audioEngine';

interface TopBarProps {
  projectName: string;
  bpm: number;
  rootNote: number;
  scale: ScaleType;
  isPlaying: boolean;
  isRecording: boolean;
  metronome: boolean;
  cycleEnabled: boolean;
  transportMode: TransportMode;
  currentStep: number;
  currentBar: number;
  bottomEditor: ViewMode;
  bottomOpen: boolean;
  libraryOpen: boolean;
  inspectorOpen: boolean;
  canUndo: boolean;
  canRedo: boolean;
  masterVolume: number;
  onTogglePlay: () => void;
  onStop: () => void;
  onRewind: () => void;
  onToggleRecord: () => void;
  onToggleCycle: () => void;
  onToggleMetronome: () => void;
  onBpmChange: (bpm: number) => void;
  onMasterVolumeChange: (vol: number) => void;
  onToggleLibrary: () => void;
  onToggleInspector: () => void;
  onSelectBottomEditor: (view: ViewMode) => void;
  onUndo: () => void;
  onRedo: () => void;
  onOpenModal: (tab: 'import' | 'project' | 'export' | 'shortcuts') => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  projectName,
  bpm,
  rootNote,
  scale,
  isPlaying,
  isRecording,
  metronome,
  cycleEnabled,
  transportMode,
  currentStep,
  currentBar,
  bottomEditor,
  bottomOpen,
  libraryOpen,
  inspectorOpen,
  canUndo,
  canRedo,
  masterVolume,
  onTogglePlay,
  onStop,
  onRewind,
  onToggleRecord,
  onToggleCycle,
  onToggleMetronome,
  onBpmChange,
  onMasterVolumeChange,
  onToggleLibrary,
  onToggleInspector,
  onSelectBottomEditor,
  onUndo,
  onRedo,
  onOpenModal,
}) => {
  const scopeRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let rafId = 0;
    const draw = () => {
      const canvas = scopeRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.fillStyle = '#11171F';
          ctx.fillRect(0, 0, w, h);

          ctx.strokeStyle = '#202D3E';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0, h / 2);
          ctx.lineTo(w, h / 2);
          ctx.stroke();

          const wave = audioEngine.getWaveform();
          ctx.strokeStyle = '#5EB0FF';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          const step = w / wave.length;
          for (let i = 0; i < wave.length; i++) {
            const x = i * step;
            const y = h / 2 - wave[i] * (h * 0.44);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      }
      rafId = requestAnimationFrame(draw);
    };
    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const displayStep = transportMode === 'song' ? Math.floor(currentBar * 16) : currentStep;
  const keyLabel = `${NOTE_NAMES[rootNote]}${scale.includes('minor') ? 'm' : ''}`;

  const iconBtn = (active: boolean, activeClass = 'bg-[#3B82F6] text-white border-[#60A5FA]') =>
    `w-7 h-7 flex items-center justify-center rounded-[5px] border transition-colors shrink-0 ${
      active
        ? activeClass
        : 'bg-[#2C2E34] border-[#18191D] text-[#B8BCC6] hover:bg-[#383B42] hover:text-white'
    }`;

  return (
    <header className="lp-control-bar select-none shrink-0 z-30">
      <div className="flex items-center justify-between gap-3 px-3 h-12 overflow-x-auto">
        {/* Left: Logic Pro Brand + Workspace Panel Toggles */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onOpenModal('project')}
            title="Gestisci Progetto SlagStudio"
            className="flex items-center gap-2 pr-2 border-r border-[#1A1C20] shrink-0 group"
          >
            <span className="text-[13px] font-bold tracking-tight text-[#F1F3F7] group-hover:text-[#60A5FA] transition-colors whitespace-nowrap">
              SlagStudio
            </span>
            <span className="hidden 2xl:inline text-[11px] text-[#8E939E] max-w-[130px] truncate">
              {projectName}
            </span>
          </button>

          {/* Classic Logic Pro Square Toolbar Toggles */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onToggleLibrary}
              aria-label="Libreria Suoni"
              title="Libreria Patch (Y)"
              className={iconBtn(libraryOpen)}
            >
              <PanelLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onToggleInspector}
              aria-label="Inspector Canale"
              title="Inspector Channel Strip (I)"
              className={iconBtn(inspectorOpen)}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </button>

            <span className="w-[1px] h-5 bg-[#1B1D21] mx-0.5" />

            <button
              type="button"
              onClick={() => onSelectBottomEditor('pianoroll')}
              aria-label="Piano Roll"
              title="Editor Piano Roll (E)"
              className={iconBtn(bottomOpen && bottomEditor === 'pianoroll')}
            >
              <Piano className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onSelectBottomEditor('sequencer')}
              aria-label="Step Sequencer"
              title="Step Sequencer (D)"
              className={iconBtn(bottomOpen && bottomEditor === 'sequencer')}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onSelectBottomEditor('mixer')}
              aria-label="Mixer"
              title="Mixer Console (X)"
              className={iconBtn(bottomOpen && bottomEditor === 'mixer')}
            >
              <Sliders className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onSelectBottomEditor('synth')}
              aria-label="Smart Controls"
              title="Smart Controls / Synth (B)"
              className={iconBtn(bottomOpen && bottomEditor === 'synth')}
            >
              <AudioWaveform className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="hidden xl:flex items-center gap-0.5 pl-1 shrink-0">
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              aria-label="Annulla"
              title="Annulla (Ctrl+Z)"
              className="p-1.5 rounded-[4px] text-[#A2A7B3] hover:text-white hover:bg-[#383B42] disabled:opacity-30 transition-colors"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              aria-label="Ripeti"
              title="Ripeti (Ctrl+Y)"
              className="p-1.5 rounded-[4px] text-[#A2A7B3] hover:text-white hover:bg-[#383B42] disabled:opacity-30 transition-colors"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Center: Authentic Logic Pro Transport + Dark Obsidian LCD */}
        <div className="flex items-center gap-2.5 shrink-0">
          {/* Transport Cluster */}
          <div className="flex items-center gap-1 bg-[#222327] border border-[#141518] rounded-[6px] p-0.5 shrink-0">
            <button
              type="button"
              onClick={onRewind}
              aria-label="Riavvolgi"
              title="Torna all'inizio"
              className="w-7 h-7 flex items-center justify-center rounded-[4px] text-[#C6CAD4] hover:bg-[#34363D] hover:text-white transition-colors"
            >
              <SkipBack className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onStop}
              aria-label="Stop"
              title="Stop"
              className="w-7 h-7 flex items-center justify-center rounded-[4px] text-[#C6CAD4] hover:bg-[#34363D] hover:text-white transition-colors"
            >
              <Square className="w-3 h-3 fill-current" />
            </button>
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pausa' : 'Riproduci'}
              title="Riproduci / Pausa (Spazio)"
              className={`w-8 h-7 flex items-center justify-center rounded-[4px] transition-colors ${
                isPlaying
                  ? 'bg-[#34C759]/25 text-[#4ADE80]'
                  : 'text-[#D6DAE2] hover:bg-[#34363D] hover:text-white'
              }`}
            >
              <Play className={`w-3.5 h-3.5 ${isPlaying ? 'fill-[#4ADE80]' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onToggleRecord}
              aria-label="Registrazione"
              title="Arma registrazione"
              className={`w-7 h-7 flex items-center justify-center rounded-[4px] transition-colors ${
                isRecording
                  ? 'bg-[#FF3B30]/25 text-[#FF5E57]'
                  : 'text-[#C6CAD4] hover:bg-[#34363D] hover:text-[#FF5E57]'
              }`}
            >
              <Circle className={`w-3 h-3 ${isRecording ? 'fill-[#FF5E57]' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onToggleCycle}
              aria-label="Ciclo Loop"
              title="Attiva / Disattiva Ciclo (C)"
              className={`w-7 h-7 flex items-center justify-center rounded-[4px] transition-colors ${
                cycleEnabled
                  ? 'bg-[#E5B526] text-[#17181B]'
                  : 'text-[#A2A7B3] hover:bg-[#34363D] hover:text-white'
              }`}
            >
              <Repeat className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Iconic Logic Pro Recessed Obsidian LCD */}
          <div className="lp-lcd h-9 rounded-[6px] px-3 flex items-center gap-3.5 shrink-0">
            <div className="flex flex-col items-center leading-none">
              <span className="text-[8px] font-semibold tracking-wider text-[#6D8AA8]">
                BAR · BEAT · DIV
              </span>
              <span
                data-testid="transport-counter"
                className="font-mono tabular-nums text-[15px] font-semibold text-[#E2F2FF] tracking-wide mt-0.5"
              >
                {formatTransportTime(displayStep)}
              </span>
            </div>

            <span className="w-[1px] h-6 bg-[#222D3C]" />

            <div className="flex flex-col items-center leading-none">
              <span className="text-[8px] font-semibold tracking-wider text-[#6D8AA8]">
                TEMPO
              </span>
              <input
                type="number"
                aria-label="BPM"
                min={50}
                max={240}
                step={1}
                value={bpm}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (!Number.isNaN(v)) onBpmChange(Math.max(50, Math.min(240, v)));
                }}
                className="w-12 bg-transparent text-center font-mono tabular-nums text-[15px] font-semibold text-[#66B3FF] focus:outline-none mt-0.5"
              />
            </div>

            <span className="hidden sm:block w-[1px] h-6 bg-[#222D3C]" />

            <div className="hidden sm:flex flex-col items-center leading-none">
              <span className="text-[8px] font-semibold tracking-wider text-[#6D8AA8]">
                KEY · SIG
              </span>
              <span className="font-mono tabular-nums text-[13px] font-medium text-[#C5DDF5] mt-0.5">
                {keyLabel} · 4/4
              </span>
            </div>

            <canvas
              ref={scopeRef}
              width={74}
              height={26}
              aria-label="Oscilloscopio Master"
              className="hidden lg:block rounded-[3px] border border-[#1E2A38]"
            />
          </div>
        </div>

        {/* Right: Metronome + Master Vol + Import FL/Logic + Export */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleMetronome}
            aria-label="Metronomo"
            title="Metronomo (K)"
            className={`px-2 h-7 rounded-[5px] border text-[10px] font-bold font-mono tracking-tight transition-colors whitespace-nowrap shrink-0 ${
              metronome
                ? 'bg-[#7C6DFF] border-[#A79BFF] text-white'
                : 'bg-[#2C2E34] border-[#18191D] text-[#A9AEB9] hover:text-white'
            }`}
          >
            1234
          </button>

          <div className="hidden xl:flex items-center gap-1.5 px-2 h-7 bg-[#222327] border border-[#151619] rounded-[5px] shrink-0">
            <Volume2 className="w-3.5 h-3.5 text-[#989DA8]" />
            <input
              type="range"
              aria-label="Volume Master"
              min={0}
              max={1.25}
              step={0.01}
              value={masterVolume}
              onChange={(e) => onMasterVolumeChange(Number(e.target.value))}
              className="studio-slider w-16"
            />
          </div>

          <button
            type="button"
            onClick={() => onOpenModal('import')}
            title="Importa progetti FL Studio (.flp), Logic Pro (.logicx) o MIDI (.mid)"
            className="flex items-center gap-1.5 h-7 px-2.5 bg-[#31333A] hover:bg-[#3E414A] border border-[#17181C] text-[#E6E8EE] font-semibold text-[11px] rounded-[5px] whitespace-nowrap shrink-0 transition-colors"
          >
            <Upload className="w-3.5 h-3.5 text-[#60A5FA]" />
            <span>Importa FL/Logic</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenModal('export')}
            title="Esporta audio WAV o MIDI"
            className="flex items-center gap-1.5 h-7 px-2.5 bg-[#2A72D5] hover:bg-[#3A82E5] border border-[#194688] text-white font-semibold text-[11px] rounded-[5px] whitespace-nowrap shrink-0 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Esporta</span>
          </button>
        </div>
      </div>
    </header>
  );
};
