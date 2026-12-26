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
    { id: 'tape_warmth', label: 'Calore Nastro', detail: 'Saturazione calda + EQ' },
    { id: 'dub_echo', label: 'Dub Echo 3/8', detail: 'Delay nastro sincronizzato' },
    { id: 'vinyl_dust', label: 'Filtro Vinile', detail: 'Taglio alte lo-fi' },
    { id: 'mpc_punch', label: 'Punch MPC', detail: 'Attacco batteria + basse' },
    { id: 'spring_space', label: 'Spring Reverb', detail: 'Spazio molla dub' },
    { id: 'sub_drive', label: 'Sub Saturator', detail: 'Spinta sub-bassi pulita' },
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
      className="w-full flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-[#D6CEC2] hover:bg-[#2A2622] transition-colors text-left"
    >
      {openSec[id] ? (
        <ChevronDown className="w-3 h-3 text-[#8A8074] shrink-0" />
      ) : (
        <ChevronRight className="w-3 h-3 text-[#8A8074] shrink-0" />
      )}
      <span className="text-[#E89A42] shrink-0">{icon}</span>
      <span className="truncate">{title}</span>
    </button>
  );

  return (
    <aside className="w-[216px] shrink-0 bg-[#1C1A17] border-r border-[#11100E] flex flex-col min-h-0 select-none">
      <div className="lp-subheader h-7 px-2.5 flex items-center justify-between shrink-0">
        <span className="font-display text-[11px] font-semibold tracking-tight text-[#E5DDD0]">
          Libreria
        </span>
        <span className="text-[10px] text-[#8E8477]">Patch</span>
      </div>

      {/* Warm Recessed Search Bar */}
      <div className="p-2 border-b border-[#141210] bg-[#211E1B] shrink-0">
        <div className="flex items-center gap-1.5 px-2 h-6 bg-[#141210] border border-[#38332D] rounded-[5px] focus-within:border-[#E89A42]">
          <Search className="w-3 h-3 text-[#847B6F] shrink-0" />
          <input
            type="text"
            aria-label="Cerca suoni e patch"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cerca suoni..."
            className="w-full bg-transparent text-[11px] text-[#EFEAE2] placeholder:text-[#736B60] focus:outline-none"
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
                  className="flex items-center justify-between px-2 py-1 rounded-[4px] hover:bg-[#292622] group"
                >
                  <button
                    type="button"
                    onClick={() => onApplySynthPreset(preset)}
                    title="Applica patch alla traccia selezionata"
                    className="text-left text-[#D7CFC3] truncate flex-1"
                  >
                    {preset.presetName}
                  </button>
                  <button
                    type="button"
                    onClick={() => onAddSynthChannel(preset)}
                    aria-label={`Nuova traccia ${preset.presetName}`}
                    title="Crea nuova traccia"
                    className="text-[#847B6F] hover:text-[#4FA872] p-0.5 shrink-0"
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
                  className="w-full flex items-center justify-between px-2 py-1 rounded-[4px] text-[#CFC7BB] hover:bg-[#292622] transition-colors"
                >
                  <span className="flex items-center gap-2 truncate">
                    <span
                      className="w-2 h-2 rounded-[2px] shrink-0"
                      style={{ backgroundColor: drum.color }}
                    />
                    <span className="truncate">{drum.label}</span>
                  </span>
                  <Plus className="w-3 h-3 text-[#847B6F]" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="mb-0.5">
          <Header id="fx" title="Catene FX Analogiche" icon={<Sliders className="w-3.5 h-3.5" />} />
          {openSec.fx && (
            <div className="pl-5 pr-2 py-0.5 space-y-0.5">
              {fxPresets.map((fx) => (
                <button
                  key={fx.id}
                  type="button"
                  onClick={() => onApplyFxPreset(fx.id)}
                  className="w-full flex flex-col px-2 py-1 rounded-[4px] text-left hover:bg-[#292622] transition-colors"
                >
                  <span className="text-[#D7CFC3] truncate">{fx.label}</span>
                  <span className="text-[9px] text-[#847B6F] truncate">{fx.detail}</span>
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
                  className="w-full flex flex-col px-2 py-1 rounded-[4px] text-left hover:bg-[#292622] transition-colors"
                >
                  <span className="text-[#D7CFC3] truncate">{prog.name}</span>
                  <span className="text-[9px] text-[#847B6F]">{prog.mood} · Inserisci</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="mt-1 pt-1 border-t border-[#151311]">
          <Header id="demos" title="Sessioni Demo" icon={<Folder className="w-3.5 h-3.5" />} />
          {openSec.demos && (
            <div className="pl-5 pr-2 py-0.5 space-y-0.5">
              {demos.map((demo) => (
                <button
                  key={demo.id}
                  type="button"
                  onClick={() => onLoadProject(demo)}
                  className={`w-full flex items-center justify-between px-2 py-1 rounded-[4px] text-left transition-colors ${
                    project.id === demo.id
                      ? 'bg-[#C97324] text-[#FFF9F2] font-semibold'
                      : 'text-[#CFC7BB] hover:bg-[#292622]'
                  }`}
                >
                  <span className="truncate">{demo.name}</span>
                  <span className="text-[9px] font-mono tabular-nums opacity-80 shrink-0">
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
