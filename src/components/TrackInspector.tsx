import React, { useEffect, useRef } from 'react';
import {
  AudioWaveform,
  Sliders,
  Disc,
  Music,
} from 'lucide-react';
import type { Channel } from '../types/daw';
import { audioEngine } from '../audio/audioEngine';
import { gainToDbString } from '../audio/musicTheory';
import { Knob } from './Knob';

interface TrackInspectorProps {
  channel: Channel;
  onUpdateChannel: (id: string, patch: Partial<Channel>) => void;
  onUpdateChannelFx: (id: string, fxPatch: Partial<Channel['fx']>) => void;
  onToggleMute: (id: string) => void;
  onToggleSolo: (id: string) => void;
  onOpenSynth: () => void;
  onOpenMixer: () => void;
}

export const TrackInspector: React.FC<TrackInspectorProps> = ({
  channel,
  onUpdateChannel,
  onUpdateChannelFx,
  onToggleMute,
  onToggleSolo,
  onOpenSynth,
  onOpenMixer,
}) => {
  const meterLRef = useRef<HTMLDivElement | null>(null);
  const meterRRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let rafId = 0;
    const tick = () => {
      const snap = audioEngine.getMeters();
      const val = snap.channels[channel.id] ?? 0;
      const pct = `${Math.round(val * 100)}%`;
      if (meterLRef.current) meterLRef.current.style.height = pct;
      if (meterRRef.current) meterRRef.current.style.height = `${Math.round(Math.min(1, val * 0.94) * 100)}%`;
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [channel.id]);

  // Mini EQ Thumbnail Curve (iconic Logic Pro Channel EQ graphic)
  const lowY = 24 - (channel.fx.eqLow / 12) * 14;
  const midY = 24 - (channel.fx.eqMid / 12) * 14;
  const highY = 24 - (channel.fx.eqHigh / 12) * 14;
  const eqPath = `M 0 ${lowY} C 26 ${lowY}, 34 ${midY}, 60 ${midY} C 86 ${midY}, 94 ${highY}, 120 ${highY}`;

  const fxSlots = [
    {
      label: 'Channel EQ',
      active: channel.fx.eqLow !== 0 || channel.fx.eqMid !== 0 || channel.fx.eqHigh !== 0,
      onClick: onOpenMixer,
    },
    {
      label: 'Tape Drive',
      active: channel.fx.drive > 0.01,
      onClick: () =>
        onUpdateChannelFx(channel.id, { drive: channel.fx.drive > 0.01 ? 0 : 0.3 }),
    },
    {
      label: 'Dub Echo',
      active: channel.fx.delaySend > 0.02,
      onClick: () =>
        onUpdateChannelFx(channel.id, { delaySend: channel.fx.delaySend > 0.02 ? 0 : 0.35 }),
    },
    {
      label: 'Spring Space',
      active: channel.fx.reverbSend > 0.05,
      onClick: () =>
        onUpdateChannelFx(channel.id, { reverbSend: channel.fx.reverbSend > 0.05 ? 0 : 0.38 }),
    },
  ];

  return (
    <aside className="w-[186px] shrink-0 bg-[#1E1C19] border-r border-[#11100E] flex flex-col min-h-0 select-none overflow-y-auto">
      {/* Inspector Header */}
      <div className="lp-subheader h-7 px-2.5 flex items-center justify-between shrink-0">
        <span className="font-display text-[11px] font-semibold tracking-tight text-[#E5DDD0]">
          Inspector
        </span>
        <span className="text-[9px] font-mono uppercase tracking-wider text-[#8C8275]">
          Strip
        </span>
      </div>

      {/* Track Summary */}
      <div className="px-2.5 py-2 border-b border-[#141210] bg-[#23201C]">
        <div className="flex items-center gap-1.5">
          <span
            className="w-5 h-5 rounded-[4px] flex items-center justify-center text-[#161310] shrink-0"
            style={{ backgroundColor: channel.color }}
          >
            {channel.type === 'drum' ? (
              <Disc className="w-3 h-3" />
            ) : (
              <Music className="w-3 h-3" />
            )}
          </span>
          <span className="text-[11px] font-semibold text-[#F4ECE0] truncate">
            {channel.name}
          </span>
        </div>
        <div className="text-[10px] text-[#968D80] mt-1 truncate">
          {channel.type === 'drum' ? 'Drum Machine' : channel.synth.presetName}
        </div>
      </div>

      {/* Analog Channel Strip */}
      <div className="flex-1 flex flex-col px-2.5 py-2 gap-2">
        {/* Warm Phosphor EQ Thumbnail */}
        <button
          type="button"
          onClick={onOpenMixer}
          title="Apri EQ nel Mixer"
          className="w-full h-11 rounded-[4px] bg-[#12100E] border border-[#352F28] overflow-hidden hover:border-[#E89A42] transition-colors"
        >
          <svg viewBox="0 0 120 48" className="w-full h-full">
            <line x1="0" y1="24" x2="120" y2="24" stroke="#2D2720" strokeWidth="1" />
            <path d={`${eqPath} L 120 48 L 0 48 Z`} fill="rgba(232, 154, 66, 0.22)" />
            <path d={eqPath} fill="none" stroke="#E89A42" strokeWidth="1.8" />
          </svg>
        </button>

        {/* Instrument Module */}
        <div className="space-y-1">
          <div className="text-[9px] font-semibold text-[#91877A] tracking-wide">
            Strumento
          </div>
          <button
            type="button"
            onClick={onOpenSynth}
            className="lp-inst-slot w-full h-6 px-2 rounded-[4px] flex items-center justify-between text-[10px] font-semibold text-[#F6FFF8]"
          >
            <span className="truncate">
              {channel.type === 'drum' ? 'Drum Synth' : 'SlagSynth'}
            </span>
            <AudioWaveform className="w-3 h-3 opacity-85 shrink-0" />
          </button>
        </div>

        {/* Audio FX Insert Rack */}
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[9px] font-semibold text-[#91877A] tracking-wide">
              Insert FX
            </span>
            <button
              type="button"
              onClick={onOpenMixer}
              aria-label="Apri Mixer FX"
              className="text-[#8A8074] hover:text-[#FFF8EE]"
            >
              <Sliders className="w-3 h-3" />
            </button>
          </div>
          <div className="space-y-1">
            {fxSlots.map((slot) => (
              <button
                key={slot.label}
                type="button"
                onClick={slot.onClick}
                className={`w-full h-5 px-2 rounded-[4px] text-left text-[10px] font-medium flex items-center justify-between transition-colors ${
                  slot.active
                    ? 'lp-fx-slot text-[#FFF8EE]'
                    : 'bg-[#282521] border border-[#161412] text-[#968D80] hover:text-[#E5DDD0]'
                }`}
              >
                <span className="truncate">{slot.label}</span>
                <span className="text-[8px] font-mono uppercase opacity-75 shrink-0">
                  {slot.active ? 'ON' : '—'}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Sends */}
        <div className="space-y-1 pt-0.5">
          <div className="text-[9px] font-semibold text-[#91877A] tracking-wide">
            Mandate Aux
          </div>
          <div className="flex items-center justify-around bg-[#181614] border border-[#11100E] rounded-[4px] py-1.5">
            <Knob
              label="Echo"
              size={26}
              min={0}
              max={1}
              step={0.02}
              defaultValue={0}
              value={channel.fx.delaySend}
              color="#4FA872"
              formatValue={(v) => `${Math.round(v * 100)}%`}
              onChange={(delaySend) => onUpdateChannelFx(channel.id, { delaySend })}
            />
            <Knob
              label="Space"
              size={26}
              min={0}
              max={1}
              step={0.02}
              defaultValue={0.08}
              value={channel.fx.reverbSend}
              color="#E89A42"
              formatValue={(v) => `${Math.round(v * 100)}%`}
              onChange={(reverbSend) => onUpdateChannelFx(channel.id, { reverbSend })}
            />
          </div>
        </div>

        {/* Pan + Fader + Stereo Level Meter */}
        <div className="flex-1 flex flex-col items-center justify-between bg-[#181614] border border-[#11100E] rounded-[4px] p-2 gap-2 min-h-[180px]">
          <Knob
            label="Pan"
            size={30}
            min={-1}
            max={1}
            step={0.02}
            defaultValue={0}
            value={channel.pan}
            color="#4FA872"
            formatValue={(v) => (v === 0 ? 'C' : v < 0 ? `L${Math.round(-v * 64)}` : `R${Math.round(v * 64)}`)}
            onChange={(pan) => onUpdateChannel(channel.id, { pan })}
          />

          <div className="flex items-center justify-center gap-3 flex-1 min-h-[100px] w-full">
            <div className="relative w-5 h-full flex items-center justify-center shrink-0">
              <input
                type="range"
                aria-label={`Fader Inspector ${channel.name}`}
                min={0}
                max={1.25}
                step={0.01}
                value={channel.volume}
                onChange={(e) => onUpdateChannel(channel.id, { volume: Number(e.target.value) })}
                className="studio-slider w-24 -rotate-90 origin-center shrink-0"
              />
            </div>

            <div className="flex gap-[2px] h-24 w-3.5 bg-[#100E0C] border border-[#2F2B26] p-[1px] rounded-[2px] shrink-0">
              <div className="flex-1 h-full flex items-end overflow-hidden bg-[#181614]">
                <div
                  ref={meterLRef}
                  className="w-full bg-gradient-to-t from-[#3E9B65] via-[#DCA832] to-[#D94B43] transition-all duration-75"
                  style={{ height: '0%' }}
                />
              </div>
              <div className="flex-1 h-full flex items-end overflow-hidden bg-[#181614]">
                <div
                  ref={meterRRef}
                  className="w-full bg-gradient-to-t from-[#3E9B65] via-[#DCA832] to-[#D94B43] transition-all duration-75"
                  style={{ height: '0%' }}
                />
              </div>
            </div>
          </div>

          <div className="text-[10px] font-mono tabular-nums text-[#D4C8B4] bg-[#12100E] px-2 py-0.5 rounded-[2px] border border-[#2D2822] w-full text-center">
            {gainToDbString(channel.volume)}
          </div>

          <div className="flex items-center gap-1.5 w-full">
            <button
              type="button"
              onClick={() => onToggleMute(channel.id)}
              className={`flex-1 py-0.5 text-[10px] font-bold rounded-[3px] border transition-colors ${
                channel.muted
                  ? 'bg-[#C85A32] border-[#EB7A50] text-[#FFF8EE]'
                  : 'bg-[#282521] border-[#141210] text-[#9A9082] hover:text-[#FFF8EE]'
              }`}
            >
              M
            </button>
            <button
              type="button"
              onClick={() => onToggleSolo(channel.id)}
              className={`flex-1 py-0.5 text-[10px] font-bold rounded-[3px] border transition-colors ${
                channel.solo
                  ? 'bg-[#DCA832] border-[#F4CA64] text-[#171410]'
                  : 'bg-[#282521] border-[#141210] text-[#9A9082] hover:text-[#FFF8EE]'
              }`}
            >
              S
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
};
