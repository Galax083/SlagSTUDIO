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
    <div className="flex flex-col flex-1 min-h-0 min-w-0 bg-[#1D1E22]">
      {/* Logic Pro Step Sequencer Sub-Toolbar */}
      <div className="h-7 px-2.5 bg-[#26272C] border-b border-[#16171A] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[11px] font-semibold text-[#D8DCE4] whitespace-nowrap">
            Pattern: {pattern.name}
          </span>
          <div className="flex items-center bg-[#1A1B1F] border border-[#141518] rounded-[4px] overflow-hidden text-[10px] font-mono">
            {[16, 32].map((len) => (
              <button
                key={len}
                type="button"
                onClick={() => onResizePattern(len)}
                className={`px-2 py-0.5 transition-colors ${
                  pattern.lengthSteps === len
                    ? 'bg-[#3B82F6] text-white font-semibold'
                    : 'text-[#969AA6] hover:text-white'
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
                ? 'bg-[#34C759]/20 border-[#34C759] text-[#7AF09A]'
                : 'bg-[#2C2E35] border-[#16171A] text-[#B4B8C4] hover:text-white'
            }`}
          >
            Velocity
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onDuplicatePattern}
            className="flex items-center gap-1 px-2 py-0.5 text-[10px] bg-[#2D2F36] border border-[#16171A] rounded-[4px] text-[#C8CCD5] hover:text-white"
          >
            <Copy className="w-3 h-3" />
            <span className="hidden sm:inline">Duplica</span>
          </button>
          <button
            type="button"
            onClick={onRandomizePattern}
            className="flex items-center gap-1 px-2 py-0.5 text-[10px] bg-[#2D2F36] border border-[#16171A] rounded-[4px] text-[#C8CCD5] hover:text-white"
          >
            <Shuffle className="w-3 h-3" />
            <span className="hidden sm:inline">Genera Beat</span>
          </button>
          <button
            type="button"
            onClick={onClearPattern}
            className="flex items-center gap-1 px-2 py-0.5 text-[10px] bg-[#2D2F36] border border-[#16171A] rounded-[4px] text-[#D89494] hover:text-[#FF5E57]"
          >
            <Eraser className="w-3 h-3" />
            <span className="hidden sm:inline">Pulisci</span>
          </button>
        </div>
      </div>

      {/* Step Rows */}
      <div className="flex-1 overflow-auto p-2.5 space-y-1">
        <div className="flex items-center gap-2 px-2 pb-0.5 min-w-max border border-transparent">
          <div className="w-[236px] shrink-0 text-[9px] font-mono text-[#7C808C]">
            Riga Strumento
          </div>
          <div className="flex items-center gap-[4px]">
            {Array.from({ length: pattern.lengthSteps }, (_, idx) => (
              <div
                key={idx}
                className={`w-[24px] text-center text-[9px] font-mono tabular-nums ${
                  idx % 4 === 0 ? 'text-[#D6D8DE] font-semibold' : 'text-[#5E626E]'
                } ${isPlaying && currentStep === idx ? 'text-[#34C759]' : ''}`}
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
                  ? 'bg-[#2E3139] border-[#4A4E5B]'
                  : 'bg-[#24252A] border-[#18191D] hover:bg-[#2A2C32]'
              }`}
            >
              {/* Fixed-width header matching Beat Ruler spacer */}
              <div className="w-[236px] shrink-0 flex items-center gap-2">
                {/* Logic M / S */}
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleMute(ch.id)}
                    aria-label={ch.muted ? `Attiva ${ch.name}` : `Muta ${ch.name}`}
                    className={`w-5 h-5 text-[9px] font-bold rounded-[3px] border ${
                      ch.muted
                        ? 'bg-[#3B82F6] border-[#60A5FA] text-white'
                        : 'bg-[#1C1D21] border-[#343740] text-[#8E939E] hover:text-white'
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
                        ? 'bg-[#E5B526] border-[#FDE047] text-[#17181B]'
                        : 'bg-[#1C1D21] border-[#343740] text-[#8E939E] hover:text-white'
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
                  className="relative flex items-center justify-between flex-1 min-w-0 h-7 px-2.5 rounded-[4px] border border-[#17181C] bg-[#303239] hover:bg-[#3A3D46] text-left overflow-hidden"
                >
                  <span
                    className="absolute left-0 top-0 bottom-0 w-1"
                    style={{ backgroundColor: ch.color }}
                  />
                  <span className="pl-1 text-[11px] font-semibold text-[#ECEEF2] truncate">
                    {ch.name}
                  </span>
                </button>
              </div>

              {hasNotes ? (
                <button
                  type="button"
                  onClick={() => onOpenPianoRoll(ch.id)}
                  title="Apri nel Piano Roll"
                  className="relative h-7 bg-[#17181C] border border-[#2C2F37] rounded-[4px] overflow-hidden hover:border-[#3B82F6] transition-colors"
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
                          fill="#39C16C"
                        />
                      );
                    })}
                  </svg>
                  {isPlaying && (
                    <div
                      className="absolute top-0 bottom-0 w-[1.5px] bg-white"
                      style={{ left: `${(currentStep / pattern.lengthSteps) * 100}%` }}
                    />
                  )}
                </button>
              ) : (
                <div className="flex items-center gap-[4px]">
                  {steps.map((step, sIdx) => {
                    const beatGroup = Math.floor(sIdx / 4) % 2;
                    const isCurrent = isPlaying && currentStep === sIdx;
                    const inactiveBg = beatGroup === 0 ? '#2E3037' : '#25272D';

                    return (
                      <div key={sIdx} className="flex flex-col items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => onToggleStep(ch.id, sIdx)}
                          aria-label={`${ch.name} step ${sIdx + 1}`}
                          aria-pressed={step.active}
                          className={`w-[24px] h-[26px] rounded-[4px] border transition-transform active:scale-95 ${
                            isCurrent
                              ? 'border-white ring-1 ring-white/50'
                              : 'border-[#15161A]'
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
                            className="w-[24px] h-2 accent-[#3B82F6] cursor-pointer"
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
                  className="p-1 rounded-[4px] bg-[#1E1F24] border border-[#32353E] text-[#9EA3AE] hover:text-[#60A5FA]"
                >
                  <Piano className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenSynth(ch.id)}
                  title="Smart Controls"
                  aria-label={`Smart Controls ${ch.name}`}
                  className="p-1 rounded-[4px] bg-[#1E1F24] border border-[#32353E] text-[#9EA3AE] hover:text-[#34C759]"
                >
                  <Sliders className="w-3.5 h-3.5" />
                </button>
                {project.channels.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onRemoveChannel(ch.id)}
                    title="Elimina traccia"
                    aria-label={`Elimina ${ch.name}`}
                    className="p-1 rounded-[4px] bg-[#1E1F24] border border-[#32353E] text-[#8E6F73] hover:text-[#FF5E57]"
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
            className="flex items-center gap-1.5 px-2.5 py-1 bg-[#2B2D34] hover:bg-[#363942] border border-[#16171B] rounded-[4px] text-[10px] font-semibold text-[#D8DCE4]"
          >
            <Plus className="w-3 h-3 text-[#60A5FA]" />
            <span>Aggiungi Drum</span>
          </button>
          <button
            type="button"
            onClick={() => onAddChannel('synth')}
            className="flex items-center gap-1.5 px-2.5 py-1 bg-[#2B2D34] hover:bg-[#363942] border border-[#16171B] rounded-[4px] text-[10px] font-semibold text-[#D8DCE4]"
          >
            <Plus className="w-3 h-3 text-[#34C759]" />
            <span>Aggiungi Strumento</span>
          </button>
        </div>
      </div>
    </div>
  );
};
