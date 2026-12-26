import React, { useState } from 'react';
import { Plus, Trash2, Piano, Shuffle, Eraser, Copy, Sliders } from 'lucide-react';
import type { Channel, Pattern, ProjectData } from '../types/daw';
import { Knob } from './Knob';

interface ChannelRackProps {
  project: ProjectData;
  pattern: Pattern;
  selectedChannelId: string;
  currentStep: number;
  isPlaying: boolean;
  onSelectChannel: (id: string) => void;
  onToggleStep: (channelId: string, stepIndex: number) => void;
  onSetStepVelocity: (channelId: string, stepIndex: number, vel: number) => void;
  onToggleMute: (channelId: string) => void;
  onToggleSolo: (channelId: string) => void;
  onUpdateChannel: (channelId: string, patch: Partial<Channel>) => void;
  onOpenPianoRoll: (channelId: string) => void;
  onOpenSynth: (channelId: string) => void;
  onAddChannel: (type: 'drum' | 'synth') => void;
  onRemoveChannel: (channelId: string) => void;
  onResizePattern: (steps: number) => void;
  onDuplicatePattern: () => void;
  onClearPattern: () => void;
  onRandomizePattern: () => void;
}

export const ChannelRack: React.FC<ChannelRackProps> = ({
  project,
  pattern,
  selectedChannelId,
  currentStep,
  isPlaying,
  onSelectChannel,
  onToggleStep,
  onSetStepVelocity,
  onToggleMute,
  onToggleSolo,
  onUpdateChannel,
  onOpenPianoRoll,
  onOpenSynth,
  onAddChannel,
  onRemoveChannel,
  onResizePattern,
  onDuplicatePattern,
  onClearPattern,
  onRandomizePattern,
}) => {
  const [showVelocity, setShowVelocity] = useState(false);

  return (
    <div className="flex flex-col flex-1 min-h-0 min-w-0 bg-[#181614]">
      {/* Step Sequencer Sub-Toolbar */}
      <div className="h-7 px-2.5 bg-[#221F1C] border-b border-[#12110F] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[11px] font-semibold text-[#E5DDD0] whitespace-nowrap">
            Pattern: {pattern.name}
          </span>
          <div className="flex items-center bg-[#161412] border border-[#11100E] rounded-[4px] overflow-hidden text-[10px] font-mono">
            {[16, 32].map((len) => (
              <button
                key={len}
                type="button"
                onClick={() => onResizePattern(len)}
                className={`px-2 py-0.5 transition-colors ${
                  pattern.lengthSteps === len
                    ? 'bg-[#C97324] text-[#FFF9F2] font-semibold'
                    : 'text-[#9A9082] hover:text-[#FFF8EE]'
                }`}
              >
                {len} step
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setShowVelocity((v) => !v)}
            className={`px-2 py-0.5 text-[10px] rounded-[4px] border transition-colors whitespace-nowrap ${
              showVelocity
                ? 'bg-[#3E9B65]/20 border-[#4FA872] text-[#8CE0AC]'
                : 'bg-[#292622] border-[#141210] text-[#B7AEA2] hover:text-[#FFF8EE]'
            }`}
          >
            Velocity
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onDuplicatePattern}
            className="flex items-center gap-1 px-2 py-0.5 text-[10px] bg-[#2A2622] border border-[#141210] rounded-[4px] text-[#CFC7BB] hover:text-[#FFF8EE]"
          >
            <Copy className="w-3 h-3" />
            <span className="hidden sm:inline">Duplica</span>
          </button>
          <button
            type="button"
            onClick={onRandomizePattern}
            className="flex items-center gap-1 px-2 py-0.5 text-[10px] bg-[#2A2622] border border-[#141210] rounded-[4px] text-[#CFC7BB] hover:text-[#FFF8EE]"
          >
            <Shuffle className="w-3 h-3" />
            <span className="hidden sm:inline">Genera Beat</span>
          </button>
          <button
            type="button"
            onClick={onClearPattern}
            className="flex items-center gap-1 px-2 py-0.5 text-[10px] bg-[#2A2622] border border-[#141210] rounded-[4px] text-[#D8948A] hover:text-[#F26B63]"
          >
            <Eraser className="w-3 h-3" />
            <span className="hidden sm:inline">Pulisci</span>
          </button>
        </div>
      </div>

      {/* Step Rows */}
      <div className="flex-1 overflow-auto p-2.5 space-y-1">
        <div className="flex items-center gap-2 px-2 pb-0.5 min-w-max border border-transparent">
          <div className="w-[236px] shrink-0 text-[9px] font-mono text-[#847B6F]">
            Riga Strumento
          </div>
          <div className="flex items-center gap-[4px]">
            {Array.from({ length: pattern.lengthSteps }, (_, idx) => (
              <div
                key={idx}
                className={`w-[24px] text-center text-[9px] font-mono tabular-nums ${
                  idx % 4 === 0 ? 'text-[#E5DDD0] font-semibold' : 'text-[#665E54]'
                } ${isPlaying && currentStep === idx ? 'text-[#E89A42]' : ''}`}
              >
                {idx % 4 === 0 ? Math.floor(idx / 4) + 1 : '·'}
              </div>
            ))}
          </div>
        </div>

        {project.channels.map((ch) => {
          const data = pattern.channels[ch.id];
          const steps = data?.steps ?? [];
          const hasNotes = (data?.notes.length ?? 0) > 0;
          const isSelected = ch.id === selectedChannelId;

          return (
            <div
              key={ch.id}
              className={`flex items-center gap-2 px-2 py-1.5 rounded-[5px] border transition-colors min-w-max ${
                isSelected
                  ? 'bg-[#2E2A25] border-[#52493F]'
                  : 'bg-[#211E1B] border-[#151311] hover:bg-[#282420]'
              }`}
            >
              {/* Fixed-width header matching Beat Ruler spacer */}
              <div className="w-[236px] shrink-0 flex items-center gap-2">
                {/* M / S */}
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleMute(ch.id)}
                    aria-label={ch.muted ? `Attiva ${ch.name}` : `Muta ${ch.name}`}
                    className={`w-5 h-5 text-[9px] font-bold rounded-[3px] border ${
                      ch.muted
                        ? 'bg-[#C85A32] border-[#EB7A50] text-[#FFF8EE]'
                        : 'bg-[#191714] border-[#38332D] text-[#968D80] hover:text-[#FFF8EE]'
                    }`}
                  >
                    M
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleSolo(ch.id)}
                    aria-label={`Solo ${ch.name}`}
                    className={`w-5 h-5 text-[9px] font-bold rounded-[3px] border ${
                      ch.solo
                        ? 'bg-[#DCA832] border-[#F4CA64] text-[#171410]'
                        : 'bg-[#191714] border-[#38332D] text-[#968D80] hover:text-[#FFF8EE]'
                    }`}
                  >
                    S
                  </button>
                </div>

                <div className="w-8 flex items-center justify-center shrink-0">
                  <Knob
                    label="Vol"
                    size={24}
                    min={0}
                    max={1.25}
                    step={0.01}
                    defaultValue={0.8}
                    value={ch.volume}
                    color={ch.color}
                    formatValue={(v) => `${Math.round(v * 100)}%`}
                    onChange={(volume) => onUpdateChannel(ch.id, { volume })}
                  />
                </div>

                <button
                  type="button"
                  onClick={() => onSelectChannel(ch.id)}
                  className="relative flex items-center justify-between flex-1 min-w-0 h-7 px-2.5 rounded-[4px] border border-[#141210] bg-[#2B2723] hover:bg-[#35312B] text-left overflow-hidden"
                >
                  <span
                    className="absolute left-0 top-0 bottom-0 w-[3px]"
                    style={{ backgroundColor: ch.color }}
                  />
                  <span className="pl-1 text-[11px] font-semibold text-[#F4ECE0] truncate">
                    {ch.name}
                  </span>
                </button>
              </div>

              {hasNotes ? (
                <button
                  type="button"
                  onClick={() => onOpenPianoRoll(ch.id)}
                  title="Apri nel Piano Roll"
                  className="relative h-7 bg-[#141210] border border-[#302B26] rounded-[4px] overflow-hidden hover:border-[#E89A42] transition-colors"
                  style={{ width: pattern.lengthSteps * 28 - 4 }}
                >
                  <svg className="w-full h-full" preserveAspectRatio="none">
                    {data.notes.map((n) => {
                      const x = (n.startStep / pattern.lengthSteps) * 100;
                      const w = Math.max(2, (n.duration / pattern.lengthSteps) * 100);
                      const y = (1 - Math.max(0, Math.min(1, (n.pitch - 32) / 52))) * 74 + 10;
                      return (
                        <rect
                          key={n.id}
                          x={`${x}%`}
                          y={`${y}%`}
                          width={`${w}%`}
                          height="14%"
                          rx="1.5"
                          fill="#E89A42"
                        />
                      );
                    })}
                  </svg>
                  {isPlaying && (
                    <div
                      className="absolute top-0 bottom-0 w-[1.5px] bg-[#F7EFE2]"
                      style={{ left: `${(currentStep / pattern.lengthSteps) * 100}%` }}
                    />
                  )}
                </button>
              ) : (
                <div className="flex items-center gap-[4px]">
                  {steps.map((step, sIdx) => {
                    const beatGroup = Math.floor(sIdx / 4) % 2;
                    const isCurrent = isPlaying && currentStep === sIdx;
                    const inactiveBg = beatGroup === 0 ? '#2D2924' : '#23201C';

                    return (
                      <div key={sIdx} className="flex flex-col items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => onToggleStep(ch.id, sIdx)}
                          aria-label={`${ch.name} step ${sIdx + 1}`}
                          aria-pressed={step.active}
                          className={`w-[24px] h-[26px] rounded-[4px] border transition-transform active:scale-95 ${
                            isCurrent
                              ? 'border-[#FFF8EE] ring-1 ring-[#FFF8EE]/50'
                              : 'border-[#13110F]'
                          }`}
                          style={{
                            backgroundColor: step.active ? ch.color : inactiveBg,
                            opacity: step.active ? 0.55 + step.velocity * 0.45 : 1,
                          }}
                        />
                        {showVelocity && (
                          <input
                            type="range"
                            aria-label={`Velocity ${ch.name} step ${sIdx + 1}`}
                            min={0.15}
                            max={1}
                            step={0.05}
                            value={step.velocity}
                            onChange={(e) =>
                              onSetStepVelocity(ch.id, sIdx, Number(e.target.value))
                            }
                            className="w-[24px] h-2 accent-[#E89A42] cursor-pointer"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="flex items-center gap-1 pl-1 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenPianoRoll(ch.id)}
                  title="Piano Roll"
                  aria-label={`Piano Roll ${ch.name}`}
                  className="p-1 rounded-[4px] bg-[#191714] border border-[#332E28] text-[#9A9082] hover:text-[#E89A42]"
                >
                  <Piano className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenSynth(ch.id)}
                  title="Smart Controls"
                  aria-label={`Smart Controls ${ch.name}`}
                  className="p-1 rounded-[4px] bg-[#191714] border border-[#332E28] text-[#9A9082] hover:text-[#4FA872]"
                >
                  <Sliders className="w-3.5 h-3.5" />
                </button>
                {project.channels.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onRemoveChannel(ch.id)}
                    title="Elimina traccia"
                    aria-label={`Elimina ${ch.name}`}
                    className="p-1 rounded-[4px] bg-[#191714] border border-[#332E28] text-[#9A7A75] hover:text-[#F26B63]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}

        <div className="flex items-center gap-2 pt-1.5">
          <button
            type="button"
            onClick={() => onAddChannel('drum')}
            className="flex items-center gap-1.5 px-2.5 py-1 bg-[#292622] hover:bg-[#35312B] border border-[#141210] rounded-[4px] text-[10px] font-semibold text-[#E5DDD0]"
          >
            <Plus className="w-3 h-3 text-[#E89A42]" />
            <span>Aggiungi Drum</span>
          </button>
          <button
            type="button"
            onClick={() => onAddChannel('synth')}
            className="flex items-center gap-1.5 px-2.5 py-1 bg-[#292622] hover:bg-[#35312B] border border-[#141210] rounded-[4px] text-[10px] font-semibold text-[#E5DDD0]"
          >
            <Plus className="w-3 h-3 text-[#4FA872]" />
            <span>Aggiungi Strumento</span>
          </button>
        </div>
      </div>
    </div>
  );
};
