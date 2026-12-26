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
  HardDrive,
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
  onOpenModal: (tab: 'import' | 'drive' | 'project' | 'export' | 'shortcuts') => void;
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
          ctx.fillStyle = '#110F0D';
          ctx.fillRect(0, 0, w, h);

          ctx.strokeStyle = '#2B241E';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0, h / 2);
          ctx.lineTo(w, h / 2);
          ctx.stroke();

          const wave = audioEngine.getWaveform();
          ctx.strokeStyle = '#E89A42';
          ctx.lineWidth = 1.45;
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

  const iconBtn = (
    active: boolean,
    activeClass = 'bg-[#D97E28] text-[#14110D] border-[#F0A955] shadow-[inset_0_1px_0_rgba(255,244,226,0.35)]'
  ) =>
    `w-7 h-7 flex items-center justify-center rounded-[5px] border transition-colors shrink-0 ${
      active
        ? activeClass
        : 'bg-[#292622] border-[#151311] text-[#B7AEA2] hover:bg-[#35312C] hover:text-[#FFF8EE]'
    }`;

  return (
    <header className="lp-control-bar select-none shrink-0 z-30">
      <div className="flex items-center justify-between gap-3 px-3 h-12 overflow-x-auto">
        {/* Left: Bespoke SlagStudio Emblem + Workspace Panel Toggles */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onOpenModal('project')}
            title="Gestisci Progetto SlagStudio"
            className="flex items-center gap-2 pr-2.5 border-r border-[#171512] shrink-0 group"
          >
            {/* Custom SlagStudio Vinyl / Tape-Reel Geometric Mark */}
            <span className="w-6 h-6 rounded-[5px] bg-[#161411] border border-[#3E372F] flex items-center justify-center shrink-0 shadow-inner group-hover:border-[#E89A42] transition-colors">
              <svg
                viewBox="0 0 24 24"
                className="w-4 h-4"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="8.5" stroke="#E89A42" strokeWidth="1.6" />
                <path
                  d="M7.8 9.2A5.2 5.2 0 0 1 14.8 7.6"
                  stroke="#F4DEC0"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
                <path
                  d="M16.2 14.8A5.2 5.2 0 0 1 9.2 16.4"
                  stroke="#4FA872"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
                <circle cx="12" cy="12" r="2.2" fill="#E89A42" />
              </svg>
            </span>
            <span className="font-display text-[14px] font-bold tracking-[-0.02em] text-[#F5EFE6] group-hover:text-[#F0A955] transition-colors whitespace-nowrap">
              SlagStudio
            </span>
            <span className="hidden 2xl:inline text-[11px] text-[#9A9082] max-w-[130px] truncate">
              {projectName}
            </span>
          </button>

          {/* Workspace Panel Toggles */}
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

            <span className="w-[1px] h-5 bg-[#171512] mx-0.5" />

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
              className="p-1.5 rounded-[4px] text-[#A2998C] hover:text-[#FFF8EE] hover:bg-[#35312C] disabled:opacity-30 transition-colors"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              aria-label="Ripeti"
              title="Ripeti (Ctrl+Y)"
              className="p-1.5 rounded-[4px] text-[#A2998C] hover:text-[#FFF8EE] hover:bg-[#35312C] disabled:opacity-30 transition-colors"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Center: Analog Tape Transport + Warm Phosphor LCD */}
        <div className="flex items-center gap-2.5 shrink-0">
          {/* Transport Cluster */}
          <div className="flex items-center gap-1 bg-[#1D1B18] border border-[#11100E] rounded-[6px] p-0.5 shrink-0">
            <button
              type="button"
              onClick={onRewind}
              aria-label="Riavvolgi"
              title="Torna all'inizio"
              className="w-7 h-7 flex items-center justify-center rounded-[4px] text-[#C8C0B4] hover:bg-[#322E29] hover:text-[#FFF8EE] transition-colors"
            >
              <SkipBack className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onStop}
              aria-label="Stop"
              title="Stop"
              className="w-7 h-7 flex items-center justify-center rounded-[4px] text-[#C8C0B4] hover:bg-[#322E29] hover:text-[#FFF8EE] transition-colors"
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
                  ? 'bg-[#3E9B65]/25 text-[#5BD08B]'
                  : 'text-[#DDD5C9] hover:bg-[#322E29] hover:text-[#FFF8EE]'
              }`}
            >
              <Play className={`w-3.5 h-3.5 ${isPlaying ? 'fill-[#5BD08B]' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onToggleRecord}
              aria-label="Registrazione"
              title="Arma registrazione"
              className={`w-7 h-7 flex items-center justify-center rounded-[4px] transition-colors ${
                isRecording
                  ? 'bg-[#D94B43]/25 text-[#F26B63]'
                  : 'text-[#C8C0B4] hover:bg-[#322E29] hover:text-[#F26B63]'
              }`}
            >
              <Circle className={`w-3 h-3 ${isRecording ? 'fill-[#F26B63]' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onToggleCycle}
              aria-label="Ciclo Loop"
              title="Attiva / Disattiva Ciclo (C)"
              className={`w-7 h-7 flex items-center justify-center rounded-[4px] transition-colors ${
                cycleEnabled
                  ? 'bg-[#DCA832] text-[#171410]'
                  : 'text-[#A2998C] hover:bg-[#322E29] hover:text-[#FFF8EE]'
              }`}
            >
              <Repeat className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Warm Phosphor Tape LCD */}
          <div className="lp-lcd h-9 rounded-[6px] px-3 flex items-center gap-3.5 shrink-0">
            <div className="flex flex-col items-center leading-none">
              <span className="text-[8px] font-semibold tracking-wider text-[#8C7B66]">
                BAR · BEAT · DIV
              </span>
              <span
                data-testid="transport-counter"
                className="font-mono tabular-nums text-[15px] font-semibold text-[#F6E4C9] tracking-wide mt-0.5"
              >
                {formatTransportTime(displayStep)}
              </span>
            </div>

            <span className="w-[1px] h-6 bg-[#2A241E]" />

            <div className="flex flex-col items-center leading-none">
              <span className="text-[8px] font-semibold tracking-wider text-[#8C7B66]">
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
                className="w-12 bg-transparent text-center font-mono tabular-nums text-[15px] font-semibold text-[#F0A44B] focus:outline-none mt-0.5"
              />
            </div>

            <span className="hidden sm:block w-[1px] h-6 bg-[#2A241E]" />

            <div className="hidden sm:flex flex-col items-center leading-none">
              <span className="text-[8px] font-semibold tracking-wider text-[#8C7B66]">
                KEY · SIG
              </span>
              <span className="font-mono tabular-nums text-[13px] font-medium text-[#D9C7AE] mt-0.5">
                {keyLabel} · 4/4
              </span>
            </div>

            <canvas
              ref={scopeRef}
              width={74}
              height={26}
              aria-label="Oscilloscopio Master"
              className="hidden lg:block rounded-[3px] border border-[#2B241E]"
            />
          </div>
        </div>

        {/* Right: Metronome + Master Vol + Import FL/Logic + Drive + Export */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleMetronome}
            aria-label="Metronomo"
            title="Metronomo (K)"
            className={`px-2 h-7 rounded-[5px] border text-[10px] font-bold font-mono tracking-tight transition-colors whitespace-nowrap shrink-0 ${
              metronome
                ? 'bg-[#B86E2E] border-[#E89A42] text-[#FFF8EE]'
                : 'bg-[#292622] border-[#151311] text-[#ADA497] hover:text-[#FFF8EE]'
            }`}
          >
            1234
          </button>

          <div className="hidden xl:flex items-center gap-1.5 px-2 h-7 bg-[#1D1B18] border border-[#12110F] rounded-[5px] shrink-0">
            <Volume2 className="w-3.5 h-3.5 text-[#9B9184]" />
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
            className="flex items-center gap-1.5 h-7 px-2.5 bg-[#2E2A25] hover:bg-[#3A352E] border border-[#151311] text-[#EFEAE2] font-semibold text-[11px] rounded-[5px] whitespace-nowrap shrink-0 transition-colors"
          >
            <Upload className="w-3.5 h-3.5 text-[#E89A42]" />
            <span>Importa FL/Logic</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenModal('drive')}
            aria-label="Google Drive"
            title="Sfoglia e importa progetti da Google Drive"
            className="flex items-center gap-1.5 h-7 px-2.5 bg-[#242925] hover:bg-[#2F3731] border border-[#181D19] text-[#DCEADF] font-semibold text-[11px] rounded-[5px] whitespace-nowrap shrink-0 transition-colors"
          >
            <HardDrive className="w-3.5 h-3.5 text-[#4FA872]" />
            <span className="hidden lg:inline">Drive</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenModal('export')}
            title="Esporta audio WAV o MIDI"
            className="flex items-center gap-1.5 h-7 px-2.5 bg-[#C97324] hover:bg-[#DC8230] border border-[#8A4C14] text-[#FFF9F2] font-semibold text-[11px] rounded-[5px] whitespace-nowrap shrink-0 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Esporta</span>
          </button>
        </div>
      </div>
    </header>
  );
};
