import React, { useEffect, useRef } from 'react';
import type { AudioMeterSnapshot, Channel, MasterEffects, ProjectData } from '../types/daw';
import { audioEngine } from '../audio/audioEngine';
import { gainToDbString } from '../audio/musicTheory';
import { Knob } from './Knob';

interface MixerViewProps {
  project: ProjectData;
  selectedChannelId: string;
  onSelectChannel: (id: string) => void;
  onUpdateChannel: (id: string, patch: Partial<Channel>) => void;
  onUpdateChannelFx: (id: string, fxPatch: Partial<Channel['fx']>) => void;
  onUpdateMaster: (patch: Partial<MasterEffects>) => void;
  onToggleMute: (id: string) => void;
  onToggleSolo: (id: string) => void;
}

export const MixerView: React.FC<MixerViewProps> = ({
  project,
  selectedChannelId,
  onSelectChannel,
  onUpdateChannel,
  onUpdateChannelFx,
  onUpdateMaster,
  onToggleMute,
  onToggleSolo,
}) => {
  const meterRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const masterLRef = useRef<HTMLDivElement | null>(null);
  const masterRRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let rafId = 0;
    const tick = () => {
      const snap: AudioMeterSnapshot = audioEngine.getMeters();
      for (const [id, val] of Object.entries(snap.channels)) {
        const el = meterRefs.current[id];
        if (el) el.style.height = `${Math.round(val * 100)}%`;
      }
      if (masterLRef.current) masterLRef.current.style.height = `${Math.round(snap.masterL * 100)}%`;
      if (masterRRef.current) masterRRef.current.style.height = `${Math.round(snap.masterR * 100)}%`;
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const activeCh =
    project.channels.find((c) => c.id === selectedChannelId) ?? project.channels[0];

  return (
    <div className="flex flex-1 min-h-0 min-w-0 bg-[#1D1E22] overflow-hidden">
      {/* Logic Pro Console Strips (Channels on left, Stereo Out on RIGHT!) */}
      <div className="flex-1 flex items-stretch gap-1 p-2 overflow-x-auto min-w-0">
        {project.channels.map((ch) => {
          const isSel = ch.id === activeCh.id;
          return (
            <div
              key={ch.id}
              onClick={() => onSelectChannel(ch.id)}
              className={`w-[82px] shrink-0 rounded-[4px] p-1.5 flex flex-col items-center justify-between gap-1.5 border cursor-pointer transition-colors ${
                isSel
                  ? 'bg-[#2E3139] border-[#3B82F6]'
                  : 'bg-[#24252A] border-[#15161A] hover:bg-[#2A2C33]'
              }`}
            >
              {/* Blue Audio FX Slot summary */}
              <div className="w-full space-y-1">
                <div className="lp-inst-slot w-full h-4 px-1.5 rounded-full text-[8px] font-semibold text-white flex items-center justify-center truncate">
                  {ch.type === 'drum' ? 'Drum' : 'SlagSynth'}
                </div>
                <div className="lp-fx-slot w-full h-4 px-1.5 rounded-full text-[8px] font-medium text-white flex items-center justify-center truncate">
                  Channel EQ
                </div>
              </div>

              <Knob
                label="Pan"
                size={26}
                min={-1}
                max={1}
                step={0.02}
                defaultValue={0}
                value={ch.pan}
                color="#34C759"
                formatValue={(v) => (v === 0 ? 'C' : v < 0 ? `L${Math.round(-v * 64)}` : `R${Math.round(v * 64)}`)}
                onChange={(pan) => onUpdateChannel(ch.id, { pan })}
              />

              {/* Logic Fader + Meter */}
              <div className="flex-1 flex items-center justify-center gap-2 min-h-[120px] w-full py-1">
                <div className="relative w-5 h-full flex items-center justify-center shrink-0">
                  <input
                    type="range"
                    aria-label={`Volume ${ch.name}`}
                    min={0}
                    max={1.25}
                    step={0.01}
                    value={ch.volume}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => onUpdateChannel(ch.id, { volume: Number(e.target.value) })}
                    className="studio-slider w-28 -rotate-90 origin-center shrink-0"
                  />
                </div>
                <div className="h-28 w-2.5 bg-[#121316] border border-[#2B2E36] p-[1px] flex items-end overflow-hidden rounded-[2px] shrink-0">
                  <div
                    ref={(el) => {
                      meterRefs.current[ch.id] = el;
                    }}
                    className="w-full bg-gradient-to-t from-[#34C759] via-[#E5B526] to-[#FF3B30] transition-all duration-75"
                    style={{ height: '0%' }}
                  />
                </div>
              </div>

              <div className="text-[9px] font-mono tabular-nums text-[#A6ABB7] bg-[#16171B] w-full text-center py-0.5 rounded-[2px]">
                {gainToDbString(ch.volume)}
              </div>

              {/* Blue M / Yellow S */}
              <div className="flex items-center gap-1 w-full">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleMute(ch.id);
                  }}
                  className={`flex-1 py-0.5 text-[9px] font-bold rounded-[3px] border ${
                    ch.muted
                      ? 'bg-[#3B82F6] border-[#60A5FA] text-white'
                      : 'bg-[#1C1D22] border-[#343740] text-[#8E939E]'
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
                  className={`flex-1 py-0.5 text-[9px] font-bold rounded-[3px] border ${
                    ch.solo
                      ? 'bg-[#E5B526] border-[#FDE047] text-[#17181B]'
                      : 'bg-[#1C1D22] border-[#343740] text-[#8E939E]'
                  }`}
                >
                  S
                </button>
              </div>

              {/* Bottom Track Label + Color Bar (signature Logic Pro footer) */}
              <div className="w-full pt-0.5">
                <div className="text-[10px] font-semibold text-[#ECEEF2] text-center truncate px-0.5">
                  {ch.name}
                </div>
                <div
                  className="h-1.5 w-full rounded-[2px] mt-1"
                  style={{ backgroundColor: ch.color }}
                />
              </div>
            </div>
          );
        })}

        {/* Signature Logic Pro Stereo Out (Master) Strip on the RIGHT */}
        <div className="w-[94px] shrink-0 bg-[#272930] border border-[#3B82F6]/60 rounded-[4px] p-2 flex flex-col items-center justify-between gap-1.5 ml-1">
          <div className="w-full space-y-1">
            <div className="lp-fx-slot w-full h-4 px-1.5 rounded-full text-[8px] font-semibold text-white flex items-center justify-center truncate">
              AdLimiter
            </div>
            <button
              type="button"
              onClick={() => onUpdateMaster({ limiterEnabled: !project.master.limiterEnabled })}
              className={`w-full py-0.5 text-[9px] font-bold rounded-[3px] border ${
                project.master.limiterEnabled
                  ? 'bg-[#34C759]/20 border-[#34C759] text-[#7AF09A]'
                  : 'bg-[#1C1D22] border-[#343740] text-[#8E939E]'
              }`}
            >
              {project.master.limiterEnabled ? 'LIMITER ON' : 'BYPASS'}
            </button>
          </div>

          <div className="flex-1 flex items-center justify-center gap-2.5 min-h-[120px] w-full py-1">
            <div className="relative w-6 h-full flex items-center justify-center shrink-0">
              <input
                type="range"
                aria-label="Fader Stereo Out"
                min={0}
                max={1.25}
                step={0.01}
                value={project.master.volume}
                onChange={(e) => onUpdateMaster({ volume: Number(e.target.value) })}
                className="studio-slider w-32 -rotate-90 origin-center shrink-0"
              />
            </div>

            <div className="flex gap-[2px] h-32 w-4 bg-[#121316] border border-[#2C2F37] p-[1px] rounded-[2px] shrink-0">
              <div className="flex-1 h-full flex items-end overflow-hidden bg-[#191B20]">
                <div
                  ref={masterLRef}
                  className="w-full bg-gradient-to-t from-[#34C759] via-[#E5B526] to-[#FF3B30] transition-all duration-75"
                  style={{ height: '0%' }}
                />
              </div>
              <div className="flex-1 h-full flex items-end overflow-hidden bg-[#191B20]">
                <div
                  ref={masterRRef}
                  className="w-full bg-gradient-to-t from-[#34C759] via-[#E5B526] to-[#FF3B30] transition-all duration-75"
                  style={{ height: '0%' }}
                />
              </div>
            </div>
          </div>

          <div className="text-[9px] font-mono tabular-nums text-[#E2F2FF] bg-[#131820] border border-[#283342] w-full text-center py-0.5 rounded-[2px]">
            {gainToDbString(project.master.volume)}
          </div>

          <div className="w-full pt-0.5">
            <div className="text-[10px] font-bold text-[#60A5FA] text-center">Stereo Out</div>
            <div className="h-1.5 w-full rounded-[2px] mt-1 bg-[#3B82F6]" />
          </div>
        </div>
      </div>

      {/* Right Channel EQ & Bus FX Panel */}
      <aside className="w-[260px] shrink-0 bg-[#222328] border-l border-[#141518] p-2.5 overflow-y-auto space-y-2.5">
        <div className="text-[11px] font-semibold text-[#ECEEF2] flex items-center justify-between border-b border-[#32353E] pb-1.5">
          <span className="truncate">FX — {activeCh.name}</span>
          <span
            className="w-2.5 h-2.5 rounded-full shrink-0"
            style={{ backgroundColor: activeCh.color }}
          />
        </div>

        <div className="bg-[#292B31] border border-[#16171B] rounded-[5px] p-2 space-y-1.5">
          <div className="text-[10px] font-semibold text-[#9EC4FA]">Channel EQ</div>
          <div className="flex items-center justify-around">
            <Knob
              label="Low"
              min={-12}
              max={12}
              step={0.5}
              defaultValue={0}
              value={activeCh.fx.eqLow}
              color="#60A5FA"
              formatValue={(v) => `${v > 0 ? '+' : ''}${v}dB`}
              onChange={(eqLow) => onUpdateChannelFx(activeCh.id, { eqLow })}
            />
            <Knob
              label="Mid"
              min={-12}
              max={12}
              step={0.5}
              defaultValue={0}
              value={activeCh.fx.eqMid}
              color="#34C759"
              formatValue={(v) => `${v > 0 ? '+' : ''}${v}dB`}
              onChange={(eqMid) => onUpdateChannelFx(activeCh.id, { eqMid })}
            />
            <Knob
              label="High"
              min={-12}
              max={12}
              step={0.5}
              defaultValue={0}
              value={activeCh.fx.eqHigh}
              color="#E5B526"
              formatValue={(v) => `${v > 0 ? '+' : ''}${v}dB`}
              onChange={(eqHigh) => onUpdateChannelFx(activeCh.id, { eqHigh })}
            />
          </div>
        </div>

        <div className="bg-[#292B31] border border-[#16171B] rounded-[5px] p-2 space-y-1.5">
          <div className="text-[10px] font-semibold text-[#9EC4FA]">Overdrive & Filtri</div>
          <div className="flex items-center justify-around">
            <Knob
              label="Drive"
              min={0}
              max={1}
              step={0.02}
              defaultValue={0}
              value={activeCh.fx.drive}
              color="#FF5E57"
              formatValue={(v) => `${Math.round(v * 100)}%`}
              onChange={(drive) => onUpdateChannelFx(activeCh.id, { drive })}
            />
            <Knob
              label="HPF"
              min={20}
              max={2000}
              step={10}
              defaultValue={24}
              value={activeCh.fx.hpFilter}
              color="#60A5FA"
              formatValue={(v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : `${Math.round(v)}Hz`)}
              onChange={(hpFilter) => onUpdateChannelFx(activeCh.id, { hpFilter })}
            />
            <Knob
              label="LPF"
              min={400}
              max={20000}
              step={50}
              defaultValue={19000}
              value={activeCh.fx.lpFilter}
              color="#60A5FA"
              formatValue={(v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : `${Math.round(v)}Hz`)}
              onChange={(lpFilter) => onUpdateChannelFx(activeCh.id, { lpFilter })}
            />
          </div>
        </div>

        <div className="bg-[#292B31] border border-[#16171B] rounded-[5px] p-2 space-y-1.5">
          <div className="text-[10px] font-semibold text-[#7AF09A]">
            Bus Stereo Delay & Space Designer
          </div>
          <div className="flex items-center justify-around">
            <Knob
              label="Delay"
              min={0.125}
              max={1}
              step={0.125}
              defaultValue={0.375}
              value={project.master.delayTime}
              color="#34C759"
              formatValue={(v) => `${Math.round(v * 100)}%`}
              onChange={(delayTime) => onUpdateMaster({ delayTime })}
            />
            <Knob
              label="Feedb."
              min={0}
              max={0.85}
              step={0.02}
              defaultValue={0.34}
              value={project.master.delayFeedback}
              color="#34C759"
              formatValue={(v) => `${Math.round(v * 100)}%`}
              onChange={(delayFeedback) => onUpdateMaster({ delayFeedback })}
            />
            <Knob
              label="Reverb"
              min={0}
              max={0.8}
              step={0.02}
              defaultValue={0.24}
              value={project.master.reverbMix}
              color="#60A5FA"
              formatValue={(v) => `${Math.round(v * 100)}%`}
              onChange={(reverbMix) => onUpdateMaster({ reverbMix })}
            />
          </div>
        </div>
      </aside>
    </div>
  );
};
