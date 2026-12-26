import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  Square,
  Circle,
  Undo2,
  Redo2,
  Download,
  FolderOpen,
  Plus,
  ChevronLeft,
  ChevronRight,
  Sliders,
  LayoutGrid,
  Piano,
  ListMusic,
  AudioWaveform,
  PanelLeft,
  Columns2,
} from 'lucide-react';
import type { Pattern, TransportMode, ViewMode } from '../types/daw';
import { formatTransportTime } from '../audio/musicTheory';
import { audioEngine } from '../audio/audioEngine';

interface TopBarProps {
  projectName: string;
  bpm: number;
  swing: number;
  isPlaying: boolean;
  isRecording: boolean;
  metronome: boolean;
  transportMode: TransportMode;
  currentStep: number;
  currentBar: number;
  activeView: ViewMode;
  splitMode: boolean;
  sidebarOpen: boolean;
  activePattern: Pattern;
  patterns: Pattern[];
  canUndo: boolean;
  canRedo: boolean;
  masterVolume: number;
  onTogglePlay: () => void;
  onStop: () => void;
  onToggleRecord: () => void;
  onToggleMetronome: () => void;
  onModeChange: (mode: TransportMode) => void;
  onBpmChange: (bpm: number) => void;
  onSwingChange: (swing: number) => void;
  onMasterVolumeChange: (vol: number) => void;
  onViewChange: (view: ViewMode) => void;
  onToggleSplitMode: () => void;
  onToggleSidebar: () => void;
  onSelectPattern: (id: string) => void;
  onAddPattern: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onOpenProjectModal: (tab: 'project' | 'export' | 'shortcuts') => void;
  onExportMidi: () => void;
  onNewProject: () => void;
  onAddChannel: (type: 'drum' | 'synth') => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  projectName,
  bpm,
  swing,
  isPlaying,
  isRecording,
  metronome,
  transportMode,
  currentStep,
  currentBar,
  activeView,
  splitMode,
  sidebarOpen,
  activePattern,
  patterns,
  canUndo,
  canRedo,
  masterVolume,
  onTogglePlay,
  onStop,
  onToggleRecord,
  onToggleMetronome,
  onModeChange,
  onBpmChange,
  onSwingChange,
  onMasterVolumeChange,
  onViewChange,
  onToggleSplitMode,
  onToggleSidebar,
  onSelectPattern,
  onAddPattern,
  onUndo,
  onRedo,
  onOpenProjectModal,
  onExportMidi,
  onNewProject,
  onAddChannel,
}) => {
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const scopeRef = useRef<HTMLCanvasElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    window.addEventListener('mousedown', handleClick);
    return () => window.removeEventListener('mousedown', handleClick);
  }, []);

  useEffect(() => {
    let rafId = 0;
    const draw = () => {
      const canvas = scopeRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.fillStyle = '#222A30';
          ctx.fillRect(0, 0, w, h);

          ctx.strokeStyle = '#334048';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0, h / 2);
          ctx.lineTo(w, h / 2);
          ctx.stroke();

          const wave = audioEngine.getWaveform();
          ctx.strokeStyle = '#8FE399';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          const step = w / wave.length;
          for (let i = 0; i < wave.length; i++) {
            const x = i * step;
            const y = h / 2 - wave[i] * (h * 0.42);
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

  const patIndex = patterns.findIndex((p) => p.id === activePattern.id);
  const displayStep =
    transportMode === 'song' ? Math.floor(currentBar * 16) : currentStep;

  const menus: { id: string; label: string; items: { label: string; hint?: string; action: () => void }[] }[] = [
    {
      id: 'file',
      label: 'FILE',
      items: [
        { label: 'Nuovo progetto', hint: 'Ctrl+N', action: onNewProject },
        { label: 'Apri / Progetti demo', action: () => onOpenProjectModal('project') },
        { label: 'Esporta WAV (Audio)', action: () => onOpenProjectModal('export') },
        { label: 'Esporta MIDI (.mid)', action: onExportMidi },
      ],
    },
    {
      id: 'edit',
      label: 'EDIT',
      items: [
        { label: 'Annulla (Undo)', hint: 'Ctrl+Z', action: onUndo },
        { label: 'Ripeti (Redo)', hint: 'Ctrl+Y', action: onRedo },
      ],
    },
    {
      id: 'add',
      label: 'ADD',
      items: [
        { label: 'Aggiungi Batteria / Drum', action: () => onAddChannel('drum') },
        { label: 'Aggiungi SlagSynth', action: () => onAddChannel('synth') },
        { label: 'Nuovo Pattern', action: onAddPattern },
      ],
    },
    {
      id: 'view',
      label: 'VIEW',
      items: [
        { label: 'Playlist', hint: 'F5', action: () => onViewChange('playlist') },
        { label: 'Channel Rack', hint: 'F6', action: () => onViewChange('sequencer') },
        { label: 'Piano Roll', hint: 'F7', action: () => onViewChange('pianoroll') },
        { label: 'Sintetizzatore', hint: 'F8', action: () => onViewChange('synth') },
        { label: 'Mixer', hint: 'F9', action: () => onViewChange('mixer') },
        { label: 'Layout Split (FL)', action: onToggleSplitMode },
      ],
    },
    {
      id: 'help',
      label: 'HELP',
      items: [
        { label: 'Scorciatoie tastiera', action: () => onOpenProjectModal('shortcuts') },
      ],
    },
  ];

  const windowTabs: { id: ViewMode; label: string; key: string; icon: React.ReactNode }[] = [
    { id: 'playlist', label: 'Playlist', key: 'F5', icon: <ListMusic className="w-3.5 h-3.5" /> },
    { id: 'pianoroll', label: 'Piano Roll', key: 'F7', icon: <Piano className="w-3.5 h-3.5" /> },
    { id: 'sequencer', label: 'Channel Rack', key: 'F6', icon: <LayoutGrid className="w-3.5 h-3.5" /> },
    { id: 'mixer', label: 'Mixer', key: 'F9', icon: <Sliders className="w-3.5 h-3.5" /> },
    { id: 'synth', label: 'Synth', key: 'F8', icon: <AudioWaveform className="w-3.5 h-3.5" /> },
  ];

  return (
    <header className="fl-toolbar-bg border-b border-[#1E2429] select-none shrink-0 z-30">
      {/* Row 1: Classic FL Studio Menu Bar */}
      <div
        ref={menuRef}
        className="flex items-center justify-between h-6 px-2.5 bg-[#363E45] border-b border-[#252B30] text-[11px]"
      >
        <div className="flex items-center gap-0.5 min-w-0">
          <span className="font-bold tracking-tight text-[#FF9C38] mr-2.5 whitespace-nowrap shrink-0">
            SlagStudio
          </span>
          {menus.map((menu) => (
            <div key={menu.id} className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu(openMenu === menu.id ? null : menu.id)}
                className={`px-2 py-0.5 rounded-[2px] text-[10px] font-semibold tracking-wide transition-colors whitespace-nowrap shrink-0 ${
                  openMenu === menu.id
                    ? 'bg-[#56626C] text-white'
                    : 'text-[#C2CCD4] hover:bg-[#49535C] hover:text-white'
                }`}
              >
                {menu.label}
              </button>
              {openMenu === menu.id && (
                <div className="absolute left-0 top-full mt-0.5 w-52 bg-[#2B3238] border border-[#191E22] shadow-xl rounded-[2px] py-1 z-50">
                  {menu.items.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => {
                        setOpenMenu(null);
                        item.action();
                      }}
                      className="w-full flex items-center justify-between px-3 py-1.5 text-left text-[11px] text-[#D8E0E6] hover:bg-[#FF9C38] hover:text-[#1A1F24] transition-colors"
                    >
                      <span>{item.label}</span>
                      {item.hint && <span className="text-[10px] opacity-70 font-mono">{item.hint}</span>}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
          <span className="hidden lg:inline text-[#6E7A84] mx-2">|</span>
          <span className="hidden lg:inline text-[#A9B5BE] truncate max-w-[200px] text-[11px]">
            {projectName}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0 text-[10px] text-[#9AA6B0]">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title="Annulla (Ctrl+Z)"
            aria-label="Annulla"
            className="p-0.5 hover:text-white disabled:opacity-35 transition-colors"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            title="Ripeti (Ctrl+Y)"
            aria-label="Ripeti"
            className="p-0.5 hover:text-white disabled:opacity-35 transition-colors"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <span className="hidden sm:inline text-[#5E6A74]">|</span>
          <span className="hidden sm:inline font-mono tabular-nums text-[#8F9BA5]">
            Open Source · MIDI & WAV
          </span>
        </div>
      </div>

      {/* Row 2: Authentic FL Studio Transport & Panel Switcher */}
      <div className="flex items-center justify-between gap-2 px-2.5 h-11 overflow-x-auto">
        {/* Left: Master Vol + PAT/SONG + Transport + BPM */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Master mini vol slider */}
          <div className="hidden xl:flex items-center gap-1.5 bg-[#2A3238] border border-[#20262B] px-2 py-1 rounded-[2px]">
            <span className="text-[9px] text-[#8E9AA4] font-semibold">VOL</span>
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

          {/* PAT / SONG LED Switch */}
          <div className="flex flex-col bg-[#22292E] border border-[#1B2024] rounded-[2px] overflow-hidden shrink-0">
            <button
              type="button"
              onClick={() => onModeChange('pattern')}
              className={`px-2 py-[1px] text-[9px] font-bold tracking-wider leading-tight transition-colors ${
                transportMode === 'pattern'
                  ? 'bg-[#FF9C38] text-[#1A1E22]'
                  : 'text-[#8E9AA4] hover:text-white'
              }`}
            >
              PAT
            </button>
            <button
              type="button"
              onClick={() => onModeChange('song')}
              className={`px-2 py-[1px] text-[9px] font-bold tracking-wider leading-tight transition-colors ${
                transportMode === 'song'
                  ? 'bg-[#72E07E] text-[#1A1E22]'
                  : 'text-[#8E9AA4] hover:text-white'
              }`}
            >
              SONG
            </button>
          </div>

          {/* Play / Stop / Record */}
          <div className="flex items-center bg-[#2A3238] border border-[#1E2429] rounded-[2px] p-0.5 gap-0.5 shrink-0">
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pausa' : 'Riproduci'}
              title="Riproduci / Pausa (Spazio)"
              className={`w-7 h-7 flex items-center justify-center rounded-[2px] transition-colors ${
                isPlaying
                  ? 'bg-[#72E07E]/25 text-[#72E07E]'
                  : 'text-[#CFD7DE] hover:bg-[#3A444D] hover:text-white'
              }`}
            >
              <Play className={`w-3.5 h-3.5 ${isPlaying ? 'fill-[#72E07E]' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onStop}
              aria-label="Stop"
              title="Stop"
              className="w-7 h-7 flex items-center justify-center rounded-[2px] text-[#CFD7DE] hover:bg-[#3A444D] hover:text-white transition-colors"
            >
              <Square className="w-3 h-3 fill-current" />
            </button>
            <button
              type="button"
              onClick={onToggleRecord}
              aria-label="Registrazione"
              title="Arma registrazione"
              className={`w-7 h-7 flex items-center justify-center rounded-[2px] transition-colors ${
                isRecording
                  ? 'bg-[#DF5656]/25 text-[#FF6B6B]'
                  : 'text-[#B5BEC6] hover:bg-[#3A444D] hover:text-white'
              }`}
            >
              <Circle className={`w-3 h-3 ${isRecording ? 'fill-[#FF6B6B]' : ''}`} />
            </button>
          </div>

          {/* FL Red-bordered BPM LCD */}
          <div className="flex items-center bg-[#22292E] border border-[#5D3335] rounded-[2px] px-1.5 h-8 gap-1 shrink-0">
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
              className="w-11 bg-transparent text-right font-mono tabular-nums text-[15px] font-semibold text-[#F08686] focus:outline-none"
            />
            <span className="text-[9px] font-semibold text-[#A3B0BA]">BPM</span>
          </div>

          {/* Metronome & Swing */}
          <button
            type="button"
            onClick={onToggleMetronome}
            aria-label="Metronomo"
            title="Attiva / Disattiva Metronomo"
            className={`px-2 h-8 text-[10px] font-semibold rounded-[2px] border transition-colors whitespace-nowrap shrink-0 ${
              metronome
                ? 'bg-[#FF9C38]/20 border-[#FF9C38] text-[#FFBE73]'
                : 'bg-[#2E363D] border-[#1F252A] text-[#A2B0BA] hover:text-white'
            }`}
          >
            Click
          </button>

          <div className="hidden 2xl:flex items-center gap-1.5 bg-[#2A3238] border border-[#1E2429] px-2 h-8 rounded-[2px] shrink-0">
            <span className="text-[9px] text-[#8E9AA4] font-semibold">SWING</span>
            <input
              type="range"
              aria-label="Swing"
              min={0}
              max={0.6}
              step={0.02}
              value={swing}
              onChange={(e) => onSwingChange(Number(e.target.value))}
              className="studio-slider w-12"
            />
          </div>
        </div>

        {/* Center: FL LCD Counter + Real-time Scope + Pattern Selector */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center bg-[#232B31] border border-[#1B2126] rounded-[2px] px-2.5 h-8 gap-2 shrink-0">
            <span
              data-testid="transport-counter"
              className="font-mono tabular-nums text-[16px] font-semibold tracking-wider text-[#DCE6ED]"
            >
              {formatTransportTime(displayStep)}
            </span>
          </div>

          <canvas
            ref={scopeRef}
            width={110}
            height={30}
            aria-label="Oscilloscopio Master"
            className="hidden lg:block rounded-[2px] border border-[#1B2126] shrink-0"
          />

          {/* Pattern Selector */}
          <div className="flex items-center bg-[#262E34] border border-[#1E2429] rounded-[2px] h-8 shrink-0">
            <button
              type="button"
              aria-label="Pattern precedente"
              onClick={() => {
                const prev = (patIndex - 1 + patterns.length) % patterns.length;
                onSelectPattern(patterns[prev].id);
              }}
              className="px-1 h-full text-[#9BA7B0] hover:text-white hover:bg-[#364048]"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 text-[11px] font-medium text-[#E5EBF0] max-w-[125px] truncate whitespace-nowrap">
              {activePattern.name}
            </span>
            <button
              type="button"
              aria-label="Pattern successivo"
              onClick={() => {
                const next = (patIndex + 1) % patterns.length;
                onSelectPattern(patterns[next].id);
              }}
              className="px-1 h-full text-[#9BA7B0] hover:text-white hover:bg-[#364048]"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onAddPattern}
              aria-label="Nuovo Pattern"
              title="Crea nuovo Pattern"
              className="px-1.5 h-full border-l border-[#1E2429] text-[#FF9C38] hover:bg-[#364048]"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Right: Classic FL 5 View Toggle Buttons + Browser + Split + Export */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="flex items-center bg-[#242B30] border border-[#1C2227] rounded-[2px] p-0.5 gap-0.5 shrink-0">
            <button
              type="button"
              onClick={onToggleSidebar}
              aria-label="Browser"
              title="Mostra/Nascondi Browser (Alt+F8)"
              className={`p-1.5 rounded-[2px] transition-colors ${
                sidebarOpen
                  ? 'bg-[#46515A] text-[#FF9C38]'
                  : 'text-[#96A2AC] hover:text-white'
              }`}
            >
              <PanelLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onToggleSplitMode}
              aria-label="Layout Split FL"
              title="Modalità Split FL (Playlist + Piano Roll)"
              className={`p-1.5 rounded-[2px] transition-colors ${
                splitMode
                  ? 'bg-[#FF9C38]/25 text-[#FF9C38]'
                  : 'text-[#96A2AC] hover:text-white'
              }`}
            >
              <Columns2 className="w-3.5 h-3.5" />
            </button>
            <span className="w-[1px] h-4 bg-[#384149] mx-0.5" />
            {windowTabs.map((tab) => {
              const active = activeView === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onViewChange(tab.id)}
                  title={`${tab.label} (${tab.key})`}
                  aria-label={tab.label}
                  className={`flex items-center gap-1 px-2 py-1 rounded-[2px] text-[10px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-[#56636D] text-[#FFFFFF] shadow-inner'
                      : 'text-[#9EABB5] hover:bg-[#364048] hover:text-white'
                  }`}
                >
                  {tab.icon}
                  <span className="hidden xl:inline">{tab.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => onOpenProjectModal('project')}
            aria-label="Progetti"
            title="Apri / Gestisci Progetto"
            className="h-8 px-2 bg-[#323A42] border border-[#1E2429] rounded-[2px] text-[#C8D2DA] hover:bg-[#414B55] hover:text-white transition-colors shrink-0"
          >
            <FolderOpen className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => onOpenProjectModal('export')}
            title="Esporta audio WAV o MIDI per FL Studio"
            className="flex items-center gap-1 h-8 px-2.5 bg-[#FF9C38] hover:bg-[#FFB05B] text-[#1C2126] font-bold text-[10px] rounded-[2px] whitespace-nowrap shrink-0 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Esporta</span>
          </button>
        </div>
      </div>
    </header>
  );
};
