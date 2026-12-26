import React, { useState } from 'react';
import {
  Plus,
  Trash2,
  Piano,
  Shuffle,
  Eraser,
  Copy,
  Sliders,
} from 'lucide-react';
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
    <div className="flex flex-col flex-1 min-h-0 min-w-0 bg-[#2D353C] border border-[#1B2126]">
      {/* Authentic FL Channel Rack Title Bar */}
      <div className="fl-window-header h-7 px-2.5 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[11px] font-semibold text-[#E2E8ED] whitespace-nowrap">
            Channel rack — {pattern.name}
          </span>
          <div className="flex items-center bg-[#283037] border border-[#1D2328] rounded-[2px] overflow-hidden text-[10px] font-mono">
            {[16, 32].map((len) => (
              <button
                key={len}
                type="button"
                onClick={() => onResizePattern(len)}
                className={`px-2 py-0.5 transition-colors ${
                  pattern.lengthSteps === len
                    ? 'bg-[#FF9C38] text-[#1A1F24] font-bold'
                    : 'text-[#A2B0BA] hover:text-white'
                }`}
              >
                {len}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setShowVelocity((v) => !v)}
            className={`px-2 py-0.5 text-[10px] rounded-[2px] border transition-colors whitespace-nowrap ${
              showVelocity
                ? 'bg-[#72E07E]/25 border-[#72E07E] text-[#9EF0A7]'
                : 'bg-[#2C343B] border-[#1D2328] text-[#B4C0CA] hover:text-white'
            }`}
          >
            Velocity
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onDuplicatePattern}
            title="Duplica Pattern"
            className="flex items-center gap-1 px-2 py-0.5 text-[10px] bg-[#2D363D] border border-[#1D2328] rounded-[2px] text-[#C5D0D8] hover:text-white"
          >
            <Copy className="w-3 h-3" />
            <span className="hidden sm:inline">Duplica</span>
          </button>
          <button
            type="button"
            onClick={onRandomizePattern}
            title="Genera groove casuale"
            className="flex items-center gap-1 px-2 py-0.5 text-[10px] bg-[#2D363D] border border-[#1D2328] rounded-[2px] text-[#C5D0D8] hover:text-white"
          >
            <Shuffle className="w-3 h-3" />
            <span className="hidden sm:inline">Random</span>
          </button>
          <button
            type="button"
            onClick={onClearPattern}
            title="Svuota Pattern"
            className="flex items-center gap-1 px-2 py-0.5 text-[10px] bg-[#2D363D] border border-[#1D2328] rounded-[2px] text-[#DF9494] hover:text-[#FF7B7B]"
          >
            <Eraser className="w-3 h-3" />
            <span className="hidden sm:inline">Pulisci</span>
          </button>
        </div>
      </div>

      {/* Rack Rows */}
      <div className="flex-1 overflow-auto p-3 space-y-1.5">
        {/* Beat Ruler */}
        <div className="flex items-center gap-2 px-2 pb-0.5 min-w-max">
          <div className="w-[274px] shrink-0 text-[9px] font-mono text-[#7E8E9B] uppercase tracking-wider">
            Canale / Controlli
          </div>
          <div className="flex items-center gap-[3px]">
            {Array.from({ length: pattern.lengthSteps }, (_, idx) => (
              <div
                key={idx}
                className={`w-[23px] text-center text-[9px] font-mono tabular-nums ${
                  idx % 4 === 0 ? 'text-[#DCE5EC] font-semibold' : 'text-[#677682]'
                } ${isPlaying && currentStep === idx ? 'text-[#72E07E]' : ''}`}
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
              className={`flex items-center gap-2 px-2 py-1.5 rounded-[2px] border transition-colors min-w-max ${
                isSelected
                  ? 'bg-[#3C464F] border-[#667480]'
                  : 'bg-[#343D45] border-[#232A30] hover:bg-[#3A434B]'
              }`}
            >
              {/* Mute LED + Solo */}
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => onToggleMute(ch.id)}
                  aria-label={ch.muted ? `Attiva ${ch.name}` : `Muta ${ch.name}`}
                  title={ch.muted ? 'Canale mutato' : 'Muta canale'}
                  className={`w-3.5 h-3.5 rounded-full border transition-colors ${
                    ch.muted
                      ? 'bg-[#22282D] border-[#505B65]'
                      : 'bg-[#72E07E] border-[#2C6B35]'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => onToggleSolo(ch.id)}
                  aria-label={`Solo ${ch.name}`}
                  title="Solo canale"
                  className={`w-5 h-5 text-[9px] font-bold rounded-[2px] border transition-colors ${
                    ch.solo
                      ? 'bg-[#FF9C38] border-[#FFD09B] text-[#1A1F24]'
                      : 'bg-[#273037] border-[#1D2328] text-[#95A3AE] hover:text-white'
                  }`}
                >
                  S
                </button>
              </div>

              {/* Pan / Vol Mini Knobs */}
              <div className="flex items-center gap-1.5 shrink-0">
                <Knob
                  label="Pan"
                  size={24}
                  min={-1}
                  max={1}
                  step={0.02}
                  defaultValue={0}
                  value={ch.pan}
                  color="#95C5EB"
                  formatValue={(v) => (v === 0 ? 'C' : v < 0 ? `L${Math.round(-v * 50)}` : `R${Math.round(v * 50)}`)}
                  onChange={(pan) => onUpdateChannel(ch.id, { pan })}
                />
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

              {/* FL Channel Button */}
              <button
                type="button"
                onClick={() => {
                  onSelectChannel(ch.id);
                }}
                onDoubleClick={() => onOpenSynth(ch.id)}
                title="Clic per selezionare · Doppio clic per aprire Synth"
                className="relative flex items-center justify-between w-[144px] h-8 px-2.5 rounded-[2px] border border-[#1B2126] bg-[#454F58] hover:bg-[#505B65] text-left shrink-0 overflow-hidden"
              >
                <span
                  className="absolute left-0 top-0 bottom-0 w-1.5"
                  style={{ backgroundColor: ch.color }}
                />
                <span className="pl-1.5 text-[11px] font-semibold text-[#F0F4F7] truncate">
                  {ch.name}
                </span>
                <span
                  className={`w-1.5 h-3.5 rounded-[1px] shrink-0 ${
                    isSelected ? 'bg-[#72E07E]' : 'bg-[#2B3238]'
                  }`}
                />
              </button>

              {/* Step Buttons OR Mini Piano Roll Preview */}
              {hasNotes ? (
                <button
                  type="button"
                  onClick={() => onOpenPianoRoll(ch.id)}
                  title="Apri nel Piano Roll per modificare le note"
                  className="relative h-8 bg-[#232B31] border border-[#1A2024] rounded-[2px] overflow-hidden hover:border-[#72E07E] transition-colors"
                  style={{ width: pattern.lengthSteps * 26 }}
                >
                  <svg className="w-full h-full" preserveAspectRatio="none">
                    {data.notes.map((n) => {
                      const x = (n.startStep / pattern.lengthSteps) * 100;
                      const w = Math.max(2, (n.duration / pattern.lengthSteps) * 100);
                      const y = (1 - Math.max(0, Math.min(1, (n.pitch - 32) / 52))) * 78 + 8;
                      return (
                        <rect
                          key={n.id}
                          x={`${x}%`}
                          y={`${y}%`}
                          width={`${w}%`}
                          height="12%"
                          rx="1"
                          fill="#B4E3B7"
                        />
                      );
                    })}
                  </svg>
                  {isPlaying && (
                    <div
                      className="absolute top-0 bottom-0 w-[2px] bg-[#72E07E]"
                      style={{ left: `${(currentStep / pattern.lengthSteps) * 100}%` }}
                    />
                  )}
                </button>
              ) : (
                <div className="flex items-center gap-[3px]">
                  {steps.map((step, sIdx) => {
                    const beatGroup = Math.floor(sIdx / 4) % 2;
                    const isCurrent = isPlaying && currentStep === sIdx;
                    const inactiveBg = beatGroup === 0 ? '#505962' : '#5F4B4E';

                    return (
                      <div key={sIdx} className="flex flex-col items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => onToggleStep(ch.id, sIdx)}
                          aria-label={`${ch.name} step ${sIdx + 1}`}
                          aria-pressed={step.active}
                          className={`w-[23px] h-[30px] rounded-[2px] border transition-transform active:scale-95 ${
                            isCurrent
                              ? 'border-[#72E07E] ring-1 ring-[#72E07E]/60'
                              : 'border-[#1E2429]'
                          }`}
                          style={{
                            backgroundColor: step.active ? ch.color : inactiveBg,
                            opacity: step.active ? 0.5 + step.velocity * 0.5 : 1,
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
                            className="w-[23px] h-2 accent-[#FF9C38] cursor-pointer"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Quick Actions */}
              <div className="flex items-center gap-1 pl-1 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenPianoRoll(ch.id)}
                  title="Apri Piano Roll"
                  aria-label={`Piano Roll ${ch.name}`}
                  className="p-1.5 rounded-[2px] bg-[#283037] border border-[#1D2328] text-[#A9B8C4] hover:text-[#B4E3B7]"
                >
                  <Piano className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenSynth(ch.id)}
                  title="Apri Sintetizzatore"
                  aria-label={`Synth ${ch.name}`}
                  className="p-1.5 rounded-[2px] bg-[#283037] border border-[#1D2328] text-[#A9B8C4] hover:text-[#FF9C38]"
                >
                  <Sliders className="w-3.5 h-3.5" />
                </button>
                {project.channels.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onRemoveChannel(ch.id)}
                    title="Elimina canale"
                    aria-label={`Elimina ${ch.name}`}
                    className="p-1.5 rounded-[2px] bg-[#283037] border border-[#1D2328] text-[#9D7B7B] hover:text-[#FF7878]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}

        {/* Classic FL Bottom '+' Add Channel Bar */}
        <div className="flex items-center gap-2 pt-2">
          <button
            type="button"
            onClick={() => onAddChannel('drum')}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-[#364048] hover:bg-[#434F59] border border-[#1D2328] rounded-[2px] text-[11px] font-semibold text-[#DCE4EA]"
          >
            <Plus className="w-3.5 h-3.5 text-[#FF9C38]" />
            <span>Aggiungi Drum</span>
          </button>
          <button
            type="button"
            onClick={() => onAddChannel('synth')}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-[#364048] hover:bg-[#434F59] border border-[#1D2328] rounded-[2px] text-[11px] font-semibold text-[#DCE4EA]"
          >
            <Plus className="w-3.5 h-3.5 text-[#72E07E]" />
            <span>Aggiungi SlagSynth</span>
          </button>
        </div>
      </div>
    </div>
  );
};
