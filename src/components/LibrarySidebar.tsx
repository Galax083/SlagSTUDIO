import React, { useState } from 'react';
import {
  Search,
  ChevronRight,
  ChevronDown,
  Music,
  Disc,
  Sliders,
  Folder,
  Plus,
} from 'lucide-react';
import type { Channel, DrumKind, ProjectData, SynthParams } from '../types/daw';
import {
  CHORD_PROGRESSIONS,
  DEMO_PROJECTS,
  DRUM_CATALOG,
  SYNTH_PRESETS,
} from '../data/presets';

interface LibrarySidebarProps {
  project: ProjectData;
  selectedChannel: Channel | undefined;
  onLoadProject: (proj: ProjectData) => void;
  onApplySynthPreset: (preset: SynthParams) => void;
  onAddDrumChannel: (kind: DrumKind, label: string, color: string) => void;
  onAddSynthChannel: (preset: SynthParams) => void;
  onInsertChordProgression: (progId: string) => void;
  onApplyFxPreset: (fxName: string) => void;
}

export const LibrarySidebar: React.FC<LibrarySidebarProps> = ({
  project,
  onLoadProject,
  onApplySynthPreset,
  onAddDrumChannel,
  onAddSynthChannel,
  onInsertChordProgression,
  onApplyFxPreset,
}) => {
  const [query, setQuery] = useState('');
  const [openSec, setOpenSec] = useState<Record<string, boolean>>({
    synth: true,
    drums: true,
    fx: true,
    chords: false,
    demos: true,
  });

  const q = query.trim().toLowerCase();
  const toggle = (k: string) => setOpenSec((p) => ({ ...p, [k]: !p[k] }));

  const fxPresets = [
    { id: 'distructor', label: 'Warm Saturation', detail: 'Overdrive + Air EQ' },
    { id: 'overdrive', label: 'Analog Tape', detail: 'Calore armonico' },
    { id: 'fastdist', label: '808 Crunch', detail: 'Distorsione bassi' },
    { id: 'softclip', label: 'Punch Compressor', detail: 'Attacco batteria' },
    { id: 'delay_space', label: 'Stereo Delay', detail: 'Eco 3/8 sincronizzato' },
    { id: 'reverb_hall', label: 'Space Designer Hall', detail: 'Riverbero sala' },
  ].filter((f) => !q || f.label.toLowerCase().includes(q) || f.detail.toLowerCase().includes(q));

  const synths = Object.entries(SYNTH_PRESETS)
    .filter(([k]) => k !== 'drum_default')
    .filter(([, p]) => !q || p.presetName.toLowerCase().includes(q));

  const drums = DRUM_CATALOG.filter((d) => !q || d.label.toLowerCase().includes(q));
  const demos = DEMO_PROJECTS.filter((d) => !q || d.name.toLowerCase().includes(q));
  const chords = CHORD_PROGRESSIONS.filter(
    (c) => !q || c.name.toLowerCase().includes(q) || c.mood.toLowerCase().includes(q)
  );

  const Header = ({ id, title, icon }: { id: string; title: string; icon: React.ReactNode }) => (
    <button
      type="button"
      onClick={() => toggle(id)}
      className="w-full flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-[#CFD2DA] hover:bg-[#2C2E34] transition-colors text-left"
    >
      {openSec[id] ? (
        <ChevronDown className="w-3 h-3 text-[#7E8390] shrink-0" />
      ) : (
        <ChevronRight className="w-3 h-3 text-[#7E8390] shrink-0" />
      )}
      <span className="text-[#60A5FA] shrink-0">{icon}</span>
      <span className="truncate">{title}</span>
    </button>
  );

  return (
    <aside className="w-[216px] shrink-0 bg-[#202125] border-r border-[#141518] flex flex-col min-h-0 select-none">
      <div className="lp-subheader h-7 px-2.5 flex items-center justify-between shrink-0">
        <span className="text-[11px] font-semibold text-[#D6D8DE]">Libreria</span>
        <span className="text-[10px] text-[#858A96]">Patch</span>
      </div>

      {/* Logic Pro Search Bar */}
      <div className="p-2 border-b border-[#16171B] bg-[#24252A] shrink-0">
        <div className="flex items-center gap-1.5 px-2 h-6 bg-[#17181C] border border-[#343740] rounded-[5px] focus-within:border-[#3B82F6]">
          <Search className="w-3 h-3 text-[#7E8390] shrink-0" />
          <input
            type="text"
            aria-label="Cerca suoni e patch"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cerca suoni..."
            className="w-full bg-transparent text-[11px] text-[#E6E8EE] placeholder:text-[#6B707D] focus:outline-none"
          />
        </div>
      </div>

      {/* Patch Tree */}
      <div className="flex-1 overflow-y-auto py-1 text-[11px]">
        <div className="mb-0.5">
          <Header id="synth" title="Strumenti Software" icon={<Music className="w-3.5 h-3.5" />} />
          {openSec.synth && (
            <div className="pl-5 pr-2 py-0.5 space-y-0.5">
              {synths.map(([key, preset]) => (
                <div
                  key={key}
                  className="flex items-center justify-between px-2 py-1 rounded-[4px] hover:bg-[#2B2E36] group"
                >
                  <button
                    type="button"
                    onClick={() => onApplySynthPreset(preset)}
                    title="Applica patch alla traccia selezionata"
                    className="text-left text-[#D2D5DD] truncate flex-1"
                  >
                    {preset.presetName}
                  </button>
                  <button
                    type="button"
                    onClick={() => onAddSynthChannel(preset)}
                    aria-label={`Nuova traccia ${preset.presetName}`}
                    title="Crea nuova traccia"
                    className="text-[#7D828F] hover:text-[#34C759] p-0.5 shrink-0"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="mb-0.5">
          <Header id="drums" title="Drum Machine" icon={<Disc className="w-3.5 h-3.5" />} />
          {openSec.drums && (
            <div className="pl-5 pr-2 py-0.5 space-y-0.5">
              {drums.map((drum) => (
                <button
                  key={drum.id}
                  type="button"
                  onClick={() => onAddDrumChannel(drum.id, drum.label, drum.color)}
                  className="w-full flex items-center justify-between px-2 py-1 rounded-[4px] text-[#C8CCD5] hover:bg-[#2B2E36] transition-colors"
                >
                  <span className="flex items-center gap-2 truncate">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: drum.color }}
                    />
                    <span className="truncate">{drum.label}</span>
                  </span>
                  <Plus className="w-3 h-3 text-[#7D828F]" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="mb-0.5">
          <Header id="fx" title="Audio FX Presets" icon={<Sliders className="w-3.5 h-3.5" />} />
          {openSec.fx && (
            <div className="pl-5 pr-2 py-0.5 space-y-0.5">
              {fxPresets.map((fx) => (
                <button
                  key={fx.id}
                  type="button"
                  onClick={() => onApplyFxPreset(fx.id)}
                  className="w-full flex flex-col px-2 py-1 rounded-[4px] text-left hover:bg-[#2B2E36] transition-colors"
                >
                  <span className="text-[#D2D5DD] truncate">{fx.label}</span>
                  <span className="text-[9px] text-[#7E8390] truncate">{fx.detail}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="mb-0.5">
          <Header id="chords" title="Progressioni MIDI" icon={<Music className="w-3.5 h-3.5" />} />
          {openSec.chords && (
            <div className="pl-5 pr-2 py-0.5 space-y-0.5">
              {chords.map((prog) => (
                <button
                  key={prog.id}
                  type="button"
                  onClick={() => onInsertChordProgression(prog.id)}
                  className="w-full flex flex-col px-2 py-1 rounded-[4px] text-left hover:bg-[#2B2E36] transition-colors"
                >
                  <span className="text-[#D2D5DD] truncate">{prog.name}</span>
                  <span className="text-[9px] text-[#7E8390]">{prog.mood} · Inserisci</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="mt-1 pt-1 border-t border-[#17181C]">
          <Header id="demos" title="Progetti Demo" icon={<Folder className="w-3.5 h-3.5" />} />
          {openSec.demos && (
            <div className="pl-5 pr-2 py-0.5 space-y-0.5">
              {demos.map((demo) => (
                <button
                  key={demo.id}
                  type="button"
                  onClick={() => onLoadProject(demo)}
                  className={`w-full flex items-center justify-between px-2 py-1 rounded-[4px] text-left transition-colors ${
                    project.id === demo.id
                      ? 'bg-[#2A72D5] text-white'
                      : 'text-[#C8CCD5] hover:bg-[#2B2E36]'
                  }`}
                >
                  <span className="truncate">{demo.name}</span>
                  <span className="text-[9px] font-mono tabular-nums opacity-75 shrink-0">
                    {demo.bpm}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};
