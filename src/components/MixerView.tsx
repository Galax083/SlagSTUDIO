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
    <div className="flex flex-col flex-1 min-h-0 min-w-0 bg-[#2C353C] border border-[#1B2126]">
      <div className="fl-window-header h-7 px-2.5 flex items-center justify-between shrink-0">
        <span className="text-[11px] font-semibold text-[#E2E8ED]">
          Mixer — Console Insert & Master
        </span>
        <span className="text-[10px] text-[#9EB0BD] font-mono tabular-nums">
          Insert selezionato: {activeCh.name}
        </span>
      </div>

      <div className="flex flex-1 min-h-0 min-w-0 overflow-hidden">
        {/* Channel Fader Strips */}
        <div className="flex-1 flex items-stretch gap-1 p-2 overflow-x-auto min-w-0">
          {/* Master Strip (FL always puts Master on the left!) */}
          <div className="w-[88px] shrink-0 bg-[#323C44] border border-[#1E252A] rounded-[2px] p-2 flex flex-col items-center justify-between gap-2">
            <div className="w-full text-center border-b border-[#222A30] pb-1">
              <div className="text-[10px] font-bold text-[#FF9C38]">MASTER</div>
              <div className="text-[9px] font-mono tabular-nums text-[#9BAAB6]">
                {gainToDbString(project.master.volume)}
              </div>
            </div>

            <div className="flex-1 flex items-center gap-3 min-h-[220px] w-full justify-center py-2">
              {/* Dual Stereo VU Meters */}
              <div className="relative flex gap-[2px] h-full w-5 bg-[#192025] border border-[#12171B] p-[2px] rounded-[1px] shrink-0">
                <div className="flex-1 h-full flex items-end overflow-hidden bg-[#222A30]">
                  <div
                    ref={masterLRef}
                    className="w-full bg-gradient-to-t from-[#5FD36B] via-[#E5C954] to-[#E55B5B] transition-all duration-75"
                    style={{ height: '0%' }}
                  />
                </div>
                <div className="flex-1 h-full flex items-end overflow-hidden bg-[#222A30]">
                  <div
                    ref={masterRRef}
                    className="w-full bg-gradient-to-t from-[#5FD36B] via-[#E5C954] to-[#E55B5B] transition-all duration-75"
                    style={{ height: '0%' }}
                  />
                </div>
              </div>

              <div className="relative w-6 h-full flex items-center justify-center shrink-0">
                <input
                  type="range"
                  aria-label="Fader Master"
                  min={0}
                  max={1.25}
                  step={0.01}
                  value={project.master.volume}
                  onChange={(e) => onUpdateMaster({ volume: Number(e.target.value) })}
                  className="studio-slider w-48 -rotate-90 origin-center shrink-0"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => onUpdateMaster({ limiterEnabled: !project.master.limiterEnabled })}
              className={`w-full py-1 text-[9px] font-bold rounded-[2px] border transition-colors ${
                project.master.limiterEnabled
                  ? 'bg-[#72E07E]/25 border-[#72E07E] text-[#9EF0A7]'
                  : 'bg-[#262E34] border-[#1D2328] text-[#8E9CA7]'
              }`}
            >
              LIMITER
            </button>
          </div>

          {/* Insert Tracks */}
          {project.channels.map((ch, idx) => {
            const isSel = ch.id === activeCh.id;
            return (
              <div
                key={ch.id}
                onClick={() => onSelectChannel(ch.id)}
                className={`w-[78px] shrink-0 rounded-[2px] p-2 flex flex-col items-center justify-between gap-1.5 border cursor-pointer transition-colors ${
                  isSel
                    ? 'bg-[#3F4A53] border-[#FF9C38]'
                    : 'bg-[#343E46] border-[#1F262B] hover:bg-[#3A454E]'
                }`}
              >
                <div className="w-full text-center">
                  <div
                    className="h-1 w-full rounded-[1px] mb-1"
                    style={{ backgroundColor: ch.color }}
                  />
                  <div className="text-[9px] text-[#8FA0AD] font-mono">Insert {idx + 1}</div>
                  <div className="text-[10px] font-semibold text-[#E8EEF2] truncate">
                    {ch.name}
                  </div>
                </div>

                <Knob
                  label="Pan"
                  size={28}
                  min={-1}
                  max={1}
                  step={0.02}
                  defaultValue={0}
                  value={ch.pan}
                  color="#95C5EB"
                  formatValue={(v) => (v === 0 ? 'C' : v < 0 ? `L${Math.round(-v * 50)}` : `R${Math.round(v * 50)}`)}
                  onChange={(pan) => onUpdateChannel(ch.id, { pan })}
                />

                {/* VU + Fader */}
                <div className="flex-1 flex items-center justify-center gap-2.5 min-h-[180px] w-full py-1">
                  <div className="h-full w-3 bg-[#192025] border border-[#12171B] p-[2px] flex items-end overflow-hidden rounded-[1px] shrink-0">
                    <div
                      ref={(el) => {
                        meterRefs.current[ch.id] = el;
                      }}
                      className="w-full bg-gradient-to-t from-[#6CD976] via-[#E5C954] to-[#E55B5B] transition-all duration-75"
                      style={{ height: '0%' }}
                    />
                  </div>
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
                      className="studio-slider w-40 -rotate-90 origin-center shrink-0"
                    />
                  </div>
                </div>

                <div className="text-[9px] font-mono tabular-nums text-[#9FB0BD]">
                  {gainToDbString(ch.volume)}
                </div>

                <div className="flex items-center gap-1 w-full">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleMute(ch.id);
                    }}
                    className={`flex-1 py-0.5 text-[9px] font-bold rounded-[2px] border ${
                      ch.muted
                        ? 'bg-[#232A30] border-[#4A555E] text-[#7D8A96]'
                        : 'bg-[#72E07E] border-[#2C6B35] text-[#122014]'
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
                    className={`flex-1 py-0.5 text-[9px] font-bold rounded-[2px] border ${
                      ch.solo
                        ? 'bg-[#FF9C38] border-[#FFD09B] text-[#1A1F24]'
                        : 'bg-[#262E34] border-[#1D2328] text-[#98A6B2]'
                    }`}
                  >
                    S
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Right FL-Style Insert FX Rack Inspector */}
        <aside className="w-[270px] shrink-0 bg-[#272F36] border-l border-[#1B2126] p-3 overflow-y-auto space-y-3">
          <div className="border-b border-[#37424B] pb-2">
            <div className="text-[11px] font-bold text-[#E6EEF4] flex items-center gap-2">
              <span
                className="w-2.5 h-2.5 rounded-[1px]"
                style={{ backgroundColor: activeCh.color }}
              />
              <span className="truncate">Rack FX — {activeCh.name}</span>
            </div>
            <p className="text-[10px] text-[#91A0AC] mt-0.5">
              EQ parametrico, filtri, saturazione e mandate stereo.
            </p>
          </div>

          <div className="bg-[#303940] border border-[#1E252A] rounded-[2px] p-2.5 space-y-2">
            <div className="text-[10px] font-semibold text-[#CFD8DF]">EQ 3 Bande</div>
            <div className="flex items-center justify-around">
              <Knob
                label="Bassi"
                min={-12}
                max={12}
                step={0.5}
                defaultValue={0}
                value={activeCh.fx.eqLow}
                color="#E8833A"
                formatValue={(v) => `${v > 0 ? '+' : ''}${v}dB`}
                onChange={(eqLow) => onUpdateChannelFx(activeCh.id, { eqLow })}
              />
              <Knob
                label="Medi"
                min={-12}
                max={12}
                step={0.5}
                defaultValue={0}
                value={activeCh.fx.eqMid}
                color="#E5C954"
                formatValue={(v) => `${v > 0 ? '+' : ''}${v}dB`}
                onChange={(eqMid) => onUpdateChannelFx(activeCh.id, { eqMid })}
              />
              <Knob
                label="Alti"
                min={-12}
                max={12}
                step={0.5}
                defaultValue={0}
                value={activeCh.fx.eqHigh}
                color="#72E07E"
                formatValue={(v) => `${v > 0 ? '+' : ''}${v}dB`}
                onChange={(eqHigh) => onUpdateChannelFx(activeCh.id, { eqHigh })}
              />
            </div>
          </div>

          <div className="bg-[#303940] border border-[#1E252A] rounded-[2px] p-2.5 space-y-2">
            <div className="text-[10px] font-semibold text-[#CFD8DF]">
              Distorsione & Filtri
            </div>
            <div className="flex items-center justify-around">
              <Knob
                label="Drive"
                min={0}
                max={1}
                step={0.02}
                defaultValue={0}
                value={activeCh.fx.drive}
                color="#DF5656"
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
                color="#95C5EB"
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
                color="#95C5EB"
                formatValue={(v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : `${Math.round(v)}Hz`)}
                onChange={(lpFilter) => onUpdateChannelFx(activeCh.id, { lpFilter })}
              />
            </div>
          </div>

          <div className="bg-[#303940] border border-[#1E252A] rounded-[2px] p-2.5 space-y-2">
            <div className="text-[10px] font-semibold text-[#CFD8DF]">
              Mandate Delay & Reverb
            </div>
            <div className="flex items-center justify-around">
              <Knob
                label="Delay"
                min={0}
                max={1}
                step={0.02}
                defaultValue={0}
                value={activeCh.fx.delaySend}
                color="#C9A44C"
                formatValue={(v) => `${Math.round(v * 100)}%`}
                onChange={(delaySend) => onUpdateChannelFx(activeCh.id, { delaySend })}
              />
              <Knob
                label="Reverb"
                min={0}
                max={1}
                step={0.02}
                defaultValue={0.08}
                value={activeCh.fx.reverbSend}
                color="#9374B8"
                formatValue={(v) => `${Math.round(v * 100)}%`}
                onChange={(reverbSend) => onUpdateChannelFx(activeCh.id, { reverbSend })}
              />
            </div>
          </div>

          <div className="bg-[#303940] border border-[#1E252A] rounded-[2px] p-2.5 space-y-2">
            <div className="text-[10px] font-semibold text-[#FF9C38]">
              Bus Master (Delay / Reverb / Comp)
            </div>
            <div className="flex items-center justify-around">
              <Knob
                label="Tempo"
                min={0.125}
                max={1}
                step={0.125}
                defaultValue={0.375}
                value={project.master.delayTime}
                color="#FF9C38"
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
                color="#FF9C38"
                formatValue={(v) => `${Math.round(v * 100)}%`}
                onChange={(delayFeedback) => onUpdateMaster({ delayFeedback })}
              />
              <Knob
                label="Rev Mix"
                min={0}
                max={0.8}
                step={0.02}
                defaultValue={0.24}
                value={project.master.reverbMix}
                color="#9374B8"
                formatValue={(v) => `${Math.round(v * 100)}%`}
                onChange={(reverbMix) => onUpdateMaster({ reverbMix })}
              />
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
