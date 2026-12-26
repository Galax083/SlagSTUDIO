import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Folder,
  Music,
  Sliders,
  AudioWaveform,
  Disc,
  Plus,
} from 'lucide-react';
import type { Channel, DrumKind, Pattern, ProjectData, SynthParams } from '../types/daw';
import {
  CHORD_PROGRESSIONS,
  DEMO_PROJECTS,
  DRUM_CATALOG,
  SYNTH_PRESETS,
} from '../data/presets';

interface LibrarySidebarProps {
  project: ProjectData;
  activePattern: Pattern;
  selectedChannel: Channel | undefined;
  onLoadProject: (proj: ProjectData) => void;
  onSelectChannel: (id: string) => void;
  onSelectPattern: (id: string) => void;
  onApplySynthPreset: (preset: SynthParams) => void;
  onAddDrumChannel: (kind: DrumKind, label: string, color: string) => void;
  onAddSynthChannel: (preset: SynthParams) => void;
  onInsertChordProgression: (progId: string) => void;
  onApplyFxPreset: (fxName: string) => void;
}

type BrowserTab = 'ALL' | 'PROGETTO' | 'PLUGIN' | 'SUONI';

export const LibrarySidebar: React.FC<LibrarySidebarProps> = ({
  project,
  activePattern,
  selectedChannel,
  onLoadProject,
  onSelectChannel,
  onSelectPattern,
  onApplySynthPreset,
  onAddDrumChannel,
  onAddSynthChannel,
  onInsertChordProgression,
  onApplyFxPreset,
}) => {
  const [tab, setTab] = useState<BrowserTab>('ALL');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    current: true,
    plugins: true,
    fx: true,
    drums: true,
    demos: true,
    chords: true,
  });

  const toggle = (key: string) =>
    setExpanded((prev) => ({ ...prev, [key]: !prev[key] }));

  const fxEffects = [
    { id: 'distructor', label: 'Distructor (Drive)', detail: 'Saturazione valvolare' },
    { id: 'overdrive', label: 'Soft Overdrive', detail: 'Calore analogico' },
    { id: 'fastdist', label: 'Fast Dist', detail: 'Distorsione 808' },
    { id: 'softclip', label: 'Soft Clipper', detail: 'Punch su Cassa' },
    { id: 'delay_space', label: 'Delay Stereo', detail: 'Eco sincronizzato BPM' },
    { id: 'reverb_hall', label: 'Reverb Hall', detail: 'Riverbero ambientale' },
  ];

  const SectionHeader = ({
    id,
    label,
    icon,
  }: {
    id: string;
    label: string;
    icon: React.ReactNode;
  }) => (
    <button
      type="button"
      onClick={() => toggle(id)}
      className="w-full flex items-center gap-1.5 px-2 py-1 text-[11px] font-medium text-[#CDD6DD] hover:bg-[#333C44] text-left transition-colors"
    >
      {expanded[id] ? (
        <ChevronDown className="w-3 h-3 text-[#7E8C97] shrink-0" />
      ) : (
        <ChevronRight className="w-3 h-3 text-[#7E8C97] shrink-0" />
      )}
      <span className="text-[#9AB0C1] shrink-0">{icon}</span>
      <span className="truncate">{label}</span>
    </button>
  );

  return (
    <aside className="w-[228px] shrink-0 bg-[#252B30] border-r border-[#1B2024] flex flex-col min-h-0 select-none">
      {/* FL Browser Header */}
      <div className="fl-window-header px-2.5 h-7 flex items-center justify-between shrink-0">
        <span className="text-[11px] font-semibold text-[#D6DEE4]">Browser</span>
        <span className="text-[10px] text-[#98A6B2] truncate max-w-[100px]">
          {project.channels.length} canali
        </span>
      </div>

      {/* Classic FL Browser Tabs */}
      <div className="flex items-center border-b border-[#1D2328] bg-[#2D353C] shrink-0">
        {(['ALL', 'PROGETTO', 'PLUGIN', 'SUONI'] as BrowserTab[]).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`flex-1 py-1 text-[9px] font-bold tracking-wide transition-colors ${
              tab === t
                ? 'bg-[#252B30] text-[#FF9C38] border-b border-[#FF9C38]'
                : 'text-[#96A4B0] hover:text-white'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {/* Tree Content */}
      <div className="flex-1 overflow-y-auto py-1 text-[11px]">
        {(tab === 'ALL' || tab === 'PROGETTO') && (
          <div className="mb-1">
            <SectionHeader id="current" label="Progetto corrente" icon={<Folder className="w-3.5 h-3.5" />} />
            {expanded.current && (
              <div className="pl-4 pr-1 py-0.5 space-y-0.5">
                <div className="text-[10px] text-[#7D8B97] px-2 pt-0.5">Pattern</div>
                {project.patterns.map((pat) => (
                  <button
                    key={pat.id}
                    type="button"
                    onClick={() => onSelectPattern(pat.id)}
                    className={`w-full flex items-center gap-2 px-2 py-1 rounded-[2px] text-left transition-colors ${
                      pat.id === activePattern.id
                        ? 'bg-[#3A4650] text-white'
                        : 'text-[#B5C0C9] hover:bg-[#2E373E]'
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-[1px] shrink-0"
                      style={{ backgroundColor: pat.color }}
                    />
                    <span className="truncate">{pat.name}</span>
                  </button>
                ))}
                <div className="text-[10px] text-[#7D8B97] px-2 pt-1.5">Canali</div>
                {project.channels.map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => onSelectChannel(ch.id)}
                    className={`w-full flex items-center gap-2 px-2 py-1 rounded-[2px] text-left transition-colors ${
                      selectedChannel?.id === ch.id
                        ? 'bg-[#3A4650] text-white'
                        : 'text-[#B5C0C9] hover:bg-[#2E373E]'
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-[1px] shrink-0"
                      style={{ backgroundColor: ch.color }}
                    />
                    <span className="truncate">{ch.name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {(tab === 'ALL' || tab === 'PLUGIN') && (
          <>
            <div className="mb-1">
              <SectionHeader id="fx" label="Effetti (FX Mixer)" icon={<Sliders className="w-3.5 h-3.5" />} />
              {expanded.fx && (
                <div className="pl-4 pr-1 py-0.5 space-y-0.5">
                  {fxEffects.map((fx) => (
                    <button
                      key={fx.id}
                      type="button"
                      onClick={() => onApplyFxPreset(fx.id)}
                      title={`Applica ${fx.label} al canale selezionato`}
                      className="w-full flex flex-col px-2 py-1 rounded-[2px] text-left hover:bg-[#333D46] transition-colors"
                    >
                      <span className="text-[#CBD5DC] text-[11px] truncate">{fx.label}</span>
                      <span className="text-[9px] text-[#7A8894] truncate">{fx.detail}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="mb-1">
              <SectionHeader id="plugins" label="Sintetizzatori" icon={<AudioWaveform className="w-3.5 h-3.5" />} />
              {expanded.plugins && (
                <div className="pl-4 pr-1 py-0.5 space-y-0.5">
                  {Object.entries(SYNTH_PRESETS)
                    .filter(([k]) => k !== 'drum_default')
                    .map(([key, preset]) => (
                      <div
                        key={key}
                        className="flex items-center justify-between px-2 py-1 rounded-[2px] hover:bg-[#333D46] group"
                      >
                        <button
                          type="button"
                          onClick={() => onApplySynthPreset(preset)}
                          title="Carica preset nel canale selezionato"
                          className="text-left text-[#CBD5DC] truncate flex-1"
                        >
                          {preset.presetName}
                        </button>
                        <button
                          type="button"
                          onClick={() => onAddSynthChannel(preset)}
                          aria-label={`Aggiungi ${preset.presetName}`}
                          title="Aggiungi come nuovo canale"
                          className="text-[#80909C] hover:text-[#FF9C38] p-0.5 shrink-0"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </>
        )}

        {(tab === 'ALL' || tab === 'SUONI') && (
          <>
            <div className="mb-1">
              <SectionHeader id="drums" label="Kit Batteria" icon={<Disc className="w-3.5 h-3.5" />} />
              {expanded.drums && (
                <div className="pl-4 pr-1 py-0.5 space-y-0.5">
                  {DRUM_CATALOG.map((drum) => (
                    <button
                      key={drum.id}
                      type="button"
                      onClick={() => onAddDrumChannel(drum.id, drum.label, drum.color)}
                      className="w-full flex items-center justify-between px-2 py-1 rounded-[2px] text-[#C4CFD8] hover:bg-[#333D46] transition-colors"
                    >
                      <span className="flex items-center gap-2 truncate">
                        <span className="w-2 h-2 rounded-[1px]" style={{ backgroundColor: drum.color }} />
                        <span className="truncate">{drum.label}</span>
                      </span>
                      <Plus className="w-3 h-3 text-[#7D8C98]" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="mb-1">
              <SectionHeader id="chords" label="Progressioni Accordi" icon={<Music className="w-3.5 h-3.5" />} />
              {expanded.chords && (
                <div className="pl-4 pr-1 py-0.5 space-y-0.5">
                  {CHORD_PROGRESSIONS.map((prog) => (
                    <button
                      key={prog.id}
                      type="button"
                      onClick={() => onInsertChordProgression(prog.id)}
                      className="w-full flex flex-col px-2 py-1 rounded-[2px] text-left hover:bg-[#333D46] transition-colors"
                    >
                      <span className="text-[#CBD5DC] truncate">{prog.name}</span>
                      <span className="text-[9px] text-[#7D8B97]">{prog.mood} · Inserisci nel Piano Roll</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        <div className="mt-2 pt-2 border-t border-[#1D2328]">
          <SectionHeader id="demos" label="Progetti Demo" icon={<Folder className="w-3.5 h-3.5" />} />
          {expanded.demos && (
            <div className="pl-4 pr-1 py-0.5 space-y-0.5">
              {DEMO_PROJECTS.map((demo) => (
                <button
                  key={demo.id}
                  type="button"
                  onClick={() => onLoadProject(demo)}
                  className={`w-full flex items-center justify-between px-2 py-1 rounded-[2px] text-left transition-colors ${
                    project.id === demo.id
                      ? 'bg-[#3A4650] text-[#FF9C38]'
                      : 'text-[#C2CDD5] hover:bg-[#333D46]'
                  }`}
                >
                  <span className="truncate">{demo.name}</span>
                  <span className="text-[9px] font-mono tabular-nums text-[#84929E] shrink-0">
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
