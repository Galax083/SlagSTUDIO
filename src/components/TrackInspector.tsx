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
      label: 'Overdrive',
      active: channel.fx.drive > 0.01,
      onClick: () =>
        onUpdateChannelFx(channel.id, { drive: channel.fx.drive > 0.01 ? 0 : 0.3 }),
    },
    {
      label: 'Stereo Delay',
      active: channel.fx.delaySend > 0.02,
      onClick: () =>
        onUpdateChannelFx(channel.id, { delaySend: channel.fx.delaySend > 0.02 ? 0 : 0.35 }),
    },
    {
      label: 'Space Designer',
      active: channel.fx.reverbSend > 0.05,
      onClick: () =>
        onUpdateChannelFx(channel.id, { reverbSend: channel.fx.reverbSend > 0.05 ? 0 : 0.38 }),
    },
  ];

  return (
    <aside className="w-[186px] shrink-0 bg-[#222327] border-r border-[#141518] flex flex-col min-h-0 select-none overflow-y-auto">
      {/* Inspector Header */}
      <div className="lp-subheader h-7 px-2.5 flex items-center justify-between shrink-0">
        <span className="text-[11px] font-semibold text-[#D6D8DE]">Inspector</span>
        <span
          className="w-2 h-2 rounded-full"
          style={{ backgroundColor: channel.color }}
        />
      </div>

      {/* Track Summary */}
      <div className="px-2.5 py-2 border-b border-[#17181B] bg-[#26282D]">
        <div className="flex items-center gap-1.5">
          <span
            className="w-5 h-5 rounded-[4px] flex items-center justify-center text-white shrink-0"
            style={{ backgroundColor: channel.color }}
          >
            {channel.type === 'drum' ? (
              <Disc className="w-3 h-3" />
            ) : (
              <Music className="w-3 h-3" />
            )}
          </span>
          <span className="text-[11px] font-semibold text-[#ECEEF2] truncate">
            {channel.name}
          </span>
        </div>
        <div className="text-[10px] text-[#8E939E] mt-1">
          {channel.type === 'drum' ? 'Drum Machine Designer' : channel.synth.presetName}
        </div>
      </div>

      {/* Logic Pro Channel Strip */}
      <div className="flex-1 flex flex-col px-2.5 py-2 gap-2">
        {/* Iconic Logic EQ Thumbnail */}
        <button
          type="button"
          onClick={onOpenMixer}
          title="Apri EQ nel Mixer"
          className="w-full h-11 rounded-[4px] bg-[#131820] border border-[#303846] overflow-hidden hover:border-[#3B82F6] transition-colors"
        >
          <svg viewBox="0 0 120 48" className="w-full h-full">
            <line x1="0" y1="24" x2="120" y2="24" stroke="#253042" strokeWidth="1" />
            <path d={`${eqPath} L 120 48 L 0 48 Z`} fill="rgba(59, 130, 246, 0.22)" />
            <path d={eqPath} fill="none" stroke="#60A5FA" strokeWidth="1.8" />
          </svg>
        </button>

        {/* Instrument Slot */}
        <div className="space-y-1">
          <div className="text-[9px] font-semibold text-[#8A8F9A] tracking-wide">
            Strumento
          </div>
          <button
            type="button"
            onClick={onOpenSynth}
            className="lp-inst-slot w-full h-6 px-2 rounded-full flex items-center justify-between text-[10px] font-semibold text-white"
          >
            <span className="truncate">
              {channel.type === 'drum' ? 'Drum Synth' : 'SlagSynth'}
            </span>
            <AudioWaveform className="w-3 h-3 opacity-85 shrink-0" />
          </button>
        </div>

        {/* Audio FX Slots */}
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[9px] font-semibold text-[#8A8F9A] tracking-wide">
              Audio FX
            </span>
            <button
              type="button"
              onClick={onOpenMixer}
              aria-label="Apri Mixer FX"
              className="text-[#7E8594] hover:text-white"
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
                className={`w-full h-5 px-2 rounded-full text-left text-[10px] font-medium flex items-center justify-between transition-colors ${
                  slot.active
                    ? 'lp-fx-slot text-white'
                    : 'bg-[#2C2E34] border border-[#191B1F] text-[#8E939E] hover:text-[#D4D7DF]'
                }`}
              >
                <span className="truncate">{slot.label}</span>
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    slot.active ? 'bg-[#93C5FD]' : 'bg-[#484C56]'
                  }`}
                />
              </button>
            ))}
          </div>
        </div>

        {/* Sends */}
        <div className="space-y-1 pt-0.5">
          <div className="text-[9px] font-semibold text-[#8A8F9A] tracking-wide">
            Sends
          </div>
          <div className="flex items-center justify-around bg-[#1C1D21] border border-[#141518] rounded-[4px] py-1.5">
            <Knob
              label="Bus 1"
              size={26}
              min={0}
              max={1}
              step={0.02}
              defaultValue={0}
              value={channel.fx.delaySend}
              color="#34C759"
              formatValue={(v) => `${Math.round(v * 100)}%`}
              onChange={(delaySend) => onUpdateChannelFx(channel.id, { delaySend })}
            />
            <Knob
              label="Bus 2"
              size={26}
              min={0}
              max={1}
              step={0.02}
              defaultValue={0.08}
              value={channel.fx.reverbSend}
              color="#3B82F6"
              formatValue={(v) => `${Math.round(v * 100)}%`}
              onChange={(reverbSend) => onUpdateChannelFx(channel.id, { reverbSend })}
            />
          </div>
        </div>

        {/* Pan + Fader + Stereo Level Meter */}
        <div className="flex-1 flex flex-col items-center justify-between bg-[#1C1D21] border border-[#141518] rounded-[4px] p-2 gap-2 min-h-[180px]">
          <Knob
            label="Pan"
            size={30}
            min={-1}
            max={1}
            step={0.02}
            defaultValue={0}
            value={channel.pan}
            color="#34C759"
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

            <div className="flex gap-[2px] h-24 w-3.5 bg-[#121316] border border-[#2C2F36] p-[1px] rounded-[2px] shrink-0">
              <div className="flex-1 h-full flex items-end overflow-hidden bg-[#191B20]">
                <div
                  ref={meterLRef}
                  className="w-full bg-gradient-to-t from-[#34C759] via-[#E5B526] to-[#FF3B30] transition-all duration-75"
                  style={{ height: '0%' }}
                />
              </div>
              <div className="flex-1 h-full flex items-end overflow-hidden bg-[#191B20]">
                <div
                  ref={meterRRef}
                  className="w-full bg-gradient-to-t from-[#34C759] via-[#E5B526] to-[#FF3B30] transition-all duration-75"
                  style={{ height: '0%' }}
                />
              </div>
            </div>
          </div>

          <div className="text-[10px] font-mono tabular-nums text-[#B4BAC6] bg-[#14161A] px-2 py-0.5 rounded-[2px] border border-[#2A2D34] w-full text-center">
            {gainToDbString(channel.volume)}
          </div>

          <div className="flex items-center gap-1.5 w-full">
            <button
              type="button"
              onClick={() => onToggleMute(channel.id)}
              className={`flex-1 py-0.5 text-[10px] font-bold rounded-[3px] border transition-colors ${
                channel.muted
                  ? 'bg-[#3B82F6] border-[#60A5FA] text-white'
                  : 'bg-[#2B2D33] border-[#15161A] text-[#9EA3AE] hover:text-white'
              }`}
            >
              M
            </button>
            <button
              type="button"
              onClick={() => onToggleSolo(channel.id)}
              className={`flex-1 py-0.5 text-[10px] font-bold rounded-[3px] border transition-colors ${
                channel.solo
                  ? 'bg-[#E5B526] border-[#FDE047] text-[#17181B]'
                  : 'bg-[#2B2D33] border-[#15161A] text-[#9EA3AE] hover:text-white'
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
