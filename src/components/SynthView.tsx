import React, { useEffect, useRef } from 'react';
import { Volume2 } from 'lucide-react';
import type { Channel, FilterMode, SynthParams, WaveType } from '../types/daw';
import { SYNTH_PRESETS } from '../data/presets';
import { audioEngine } from '../audio/audioEngine';
import { Knob } from './Knob';

interface SynthViewProps {
  channel: Channel;
  channels: Channel[];
  onSelectChannel: (id: string) => void;
  onUpdateSynth: (channelId: string, patch: Partial<SynthParams>) => void;
  onPreviewNote: (channel: Channel, pitch?: number) => void;
}

const WAVES: { id: WaveType; label: string }[] = [
  { id: 'sine', label: 'Sin' },
  { id: 'triangle', label: 'Tri' },
  { id: 'sawtooth', label: 'Saw' },
  { id: 'square', label: 'Sqr' },
];

const FILTERS: { id: FilterMode; label: string }[] = [
  { id: 'lowpass', label: 'LPF' },
  { id: 'highpass', label: 'HPF' },
  { id: 'bandpass', label: 'BPF' },
];

export const SynthView: React.FC<SynthViewProps> = ({
  channel,
  channels,
  onSelectChannel,
  onUpdateSynth,
  onPreviewNote,
}) => {
  const s = channel.synth;
  const scopeCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let rafId = 0;
    const draw = () => {
      const canvas = scopeCanvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.fillStyle = '#11171F';
          ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = '#202D3E';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0, h / 2);
          ctx.lineTo(w, h / 2);
          ctx.stroke();

          const wave = audioEngine.getWaveform();
          ctx.strokeStyle = '#5EB0FF';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          const step = w / wave.length;
          for (let i = 0; i < wave.length; i++) {
            const x = i * step;
            const y = h / 2 - wave[i] * (h * 0.42);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      }
      rafId = requestAnimationFrame(draw);
    };
    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Build crisp SVG ADSR envelope path
  const atkX = 10 + Math.min(1, s.attack / 1.0) * 65;
  const decX = atkX + Math.min(1, s.decay / 1.2) * 70;
  const susY = 76 - Math.max(0.02, Math.min(1, s.sustain)) * 62;
  const susX = decX + 55;
  const relX = susX + Math.min(1, s.release / 1.5) * 65;
  const adsrPath = `M 10 76 L ${atkX} 14 L ${decX} ${susY} L ${susX} ${susY} L ${relX} 76`;

  return (
    <div className="flex flex-col flex-1 min-h-0 min-w-0 bg-[#1C1D21]">
      {/* Logic Pro Smart Controls Subheader */}
      <div className="lp-subheader h-8 px-2.5 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[11px] font-semibold text-[#D6D8DE] whitespace-nowrap">
            Smart Controls
          </span>
          <select
            aria-label="Strumento da modificare"
            value={channel.id}
            onChange={(e) => onSelectChannel(e.target.value)}
            className="bg-[#1C1D22] border border-[#353841] text-[#E6E8EE] rounded-[4px] px-2 py-0.5 text-[10px] font-medium"
          >
            {channels.map((ch) => (
              <option key={ch.id} value={ch.id}>
                {ch.name} ({ch.type === 'drum' ? 'Drum Synth' : 'SlagSynth'})
              </option>
            ))}
          </select>
          {channel.type === 'synth' && (
            <select
              aria-label="Preset Sintetizzatore"
              value=""
              onChange={(e) => {
                const p = SYNTH_PRESETS[e.target.value];
                if (p) {
                  onUpdateSynth(channel.id, p);
                  onPreviewNote(channel, 60);
                }
              }}
              className="bg-[#1C1D22] border border-[#353841] text-[#93C5FD] text-[10px] rounded-[4px] px-2 py-0.5"
            >
              <option value="">Carica Patch Synth...</option>
              {Object.entries(SYNTH_PRESETS)
                .filter(([k]) => k !== 'drum_default')
                .map(([k, p]) => (
                  <option key={k} value={k}>
                    {p.presetName}
                  </option>
                ))}
            </select>
          )}
        </div>

        <button
          type="button"
          onClick={() => onPreviewNote(channel, channel.type === 'drum' ? 60 : 57)}
          className="flex items-center gap-1.5 px-2.5 py-1 bg-[#2D9D58] hover:bg-[#34B365] border border-[#1E6A3B] text-white font-semibold text-[10px] rounded-[4px] transition-colors shrink-0"
        >
          <Volume2 className="w-3 h-3" />
          <span>Ascolta</span>
        </button>
      </div>

      <div className="flex-1 overflow-auto p-3 space-y-3">
        {channel.type === 'drum' ? (
          <div className="max-w-2xl bg-[#25262C] border border-[#141518] rounded-[6px] p-4 space-y-4 shadow-inner">
            <div className="border-b border-[#32343D] pb-2 flex items-center justify-between">
              <div>
                <h2 className="text-[12px] font-semibold text-[#ECEEF2]">
                  Drum Machine Designer — {channel.name}
                </h2>
                <p className="text-[10px] text-[#9296A1]">
                  Regola intonazione, decadimento e attacco del transiente sintetico.
                </p>
              </div>
              <span
                className="w-3 h-3 rounded-full"
                style={{ backgroundColor: channel.color }}
              />
            </div>
            <div className="flex items-center justify-around py-3">
              <Knob
                label="Intonazione"
                size={48}
                min={0.5}
                max={2.0}
                step={0.02}
                defaultValue={1}
                value={s.drumTone}
                color="#3B82F6"
                formatValue={(v) => `${Math.round(v * 100)}%`}
                onChange={(drumTone) => onUpdateSynth(channel.id, { drumTone })}
              />
              <Knob
                label="Decadimento"
                size={48}
                min={0.2}
                max={2.4}
                step={0.05}
                defaultValue={1}
                value={s.drumDecay}
                color="#34C759"
                formatValue={(v) => `${v.toFixed(2)}x`}
                onChange={(drumDecay) => onUpdateSynth(channel.id, { drumDecay })}
              />
              <Knob
                label="Snap / Punch"
                size={48}
                min={0}
                max={1}
                step={0.02}
                defaultValue={0.65}
                value={s.drumSnap}
                color="#E5B526"
                formatValue={(v) => `${Math.round(v * 100)}%`}
                onChange={(drumSnap) => onUpdateSynth(channel.id, { drumSnap })}
              />
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
            {/* Oscillators */}
            <section className="bg-[#25262C] border border-[#141518] rounded-[6px] p-3 space-y-2.5">
              <div className="flex items-center justify-between border-b border-[#32343D] pb-1.5">
                <h2 className="text-[11px] font-semibold text-[#60A5FA]">
                  Oscillatori & FM
                </h2>
                <span className="text-[9px] font-mono text-[#8E939E]">{s.presetName}</span>
              </div>

              <div>
                <div className="text-[10px] text-[#9EA3AE] mb-1">Forma d&apos;onda Osc 1</div>
                <div className="grid grid-cols-4 gap-1">
                  {WAVES.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => onUpdateSynth(channel.id, { osc1Wave: w.id })}
                      className={`py-1 text-[10px] font-semibold rounded-[4px] border transition-colors ${
                        s.osc1Wave === w.id
                          ? 'bg-[#2A72D5] border-[#60A5FA] text-white'
                          : 'bg-[#1D1E23] border-[#141518] text-[#A2A7B3] hover:text-white'
                      }`}
                    >
                      {w.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[10px] text-[#9EA3AE] mb-1">Forma d&apos;onda Osc 2</div>
                <div className="grid grid-cols-4 gap-1">
                  {WAVES.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => onUpdateSynth(channel.id, { osc2Wave: w.id })}
                      className={`py-1 text-[10px] font-semibold rounded-[4px] border transition-colors ${
                        s.osc2Wave === w.id
                          ? 'bg-[#2D9D58] border-[#4ADE80] text-white'
                          : 'bg-[#1D1E23] border-[#141518] text-[#A2A7B3] hover:text-white'
                      }`}
                    >
                      {w.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2 pt-1">
                <Knob
                  label="Mix 2"
                  min={0}
                  max={1}
                  step={0.02}
                  defaultValue={0.3}
                  value={s.osc2Mix}
                  color="#34C759"
                  formatValue={(v) => `${Math.round(v * 100)}%`}
                  onChange={(osc2Mix) => onUpdateSynth(channel.id, { osc2Mix })}
                />
                <Knob
                  label="Detune"
                  min={-50}
                  max={50}
                  step={1}
                  defaultValue={0}
                  value={s.osc2Detune}
                  color="#60A5FA"
                  formatValue={(v) => `${v}ct`}
                  onChange={(osc2Detune) => onUpdateSynth(channel.id, { osc2Detune })}
                />
                <Knob
                  label="Sub"
                  min={0}
                  max={1}
                  step={0.02}
                  defaultValue={0.2}
                  value={s.subLevel}
                  color="#3B82F6"
                  formatValue={(v) => `${Math.round(v * 100)}%`}
                  onChange={(subLevel) => onUpdateSynth(channel.id, { subLevel })}
                />
                <Knob
                  label="FM Amt"
                  min={0}
                  max={1}
                  step={0.02}
                  defaultValue={0}
                  value={s.fmAmount}
                  color="#E5B526"
                  formatValue={(v) => `${Math.round(v * 100)}%`}
                  onChange={(fmAmount) => onUpdateSynth(channel.id, { fmAmount })}
                />
              </div>
            </section>

            {/* ADSR Envelope */}
            <section className="bg-[#25262C] border border-[#141518] rounded-[6px] p-3 space-y-2.5">
              <div className="border-b border-[#32343D] pb-1.5">
                <h2 className="text-[11px] font-semibold text-[#4ADE80]">
                  Inviluppo Ampiezza (ADSR)
                </h2>
              </div>

              <div className="bg-[#11171F] border border-[#232D3B] rounded-[5px] p-1">
                <svg viewBox="0 0 280 86" className="w-full h-20">
                  <line x1="0" y1="28" x2="280" y2="28" stroke="#1E2937" strokeWidth="1" />
                  <line x1="0" y1="54" x2="280" y2="54" stroke="#1E2937" strokeWidth="1" />
                  <path
                    d={`${adsrPath} L ${relX} 76 Z`}
                    fill="rgba(52, 199, 89, 0.18)"
                  />
                  <path
                    d={adsrPath}
                    fill="none"
                    stroke="#34C759"
                    strokeWidth="2.1"
                    strokeLinejoin="round"
                  />
                  <circle cx={atkX} cy="14" r="3" fill="#60A5FA" />
                  <circle cx={decX} cy={susY} r="3" fill="#60A5FA" />
                  <circle cx={susX} cy={susY} r="3" fill="#60A5FA" />
                </svg>
              </div>

              <div className="grid grid-cols-4 gap-2">
                <Knob
                  label="Attack"
                  min={0.003}
                  max={1.0}
                  step={0.005}
                  defaultValue={0.01}
                  value={s.attack}
                  color="#34C759"
                  formatValue={(v) => `${Math.round(v * 1000)}ms`}
                  onChange={(attack) => onUpdateSynth(channel.id, { attack })}
                />
                <Knob
                  label="Decay"
                  min={0.02}
                  max={1.2}
                  step={0.01}
                  defaultValue={0.25}
                  value={s.decay}
                  color="#34C759"
                  formatValue={(v) => `${v.toFixed(2)}s`}
                  onChange={(decay) => onUpdateSynth(channel.id, { decay })}
                />
                <Knob
                  label="Sustain"
                  min={0}
                  max={1}
                  step={0.02}
                  defaultValue={0.4}
                  value={s.sustain}
                  color="#34C759"
                  formatValue={(v) => `${Math.round(v * 100)}%`}
                  onChange={(sustain) => onUpdateSynth(channel.id, { sustain })}
                />
                <Knob
                  label="Release"
                  min={0.02}
                  max={1.5}
                  step={0.02}
                  defaultValue={0.28}
                  value={s.release}
                  color="#34C759"
                  formatValue={(v) => `${v.toFixed(2)}s`}
                  onChange={(release) => onUpdateSynth(channel.id, { release })}
                />
              </div>
            </section>

            {/* Filter & LFO */}
            <section className="bg-[#25262C] border border-[#141518] rounded-[6px] p-3 space-y-2.5">
              <div className="border-b border-[#32343D] pb-1.5">
                <h2 className="text-[11px] font-semibold text-[#93C5FD]">
                  Filtro Risonante & LFO
                </h2>
              </div>

              <div className="grid grid-cols-3 gap-1">
                {FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => onUpdateSynth(channel.id, { filterType: f.id })}
                    className={`py-1 text-[10px] font-semibold rounded-[4px] border transition-colors ${
                      s.filterType === f.id
                        ? 'bg-[#2A72D5] border-[#60A5FA] text-white'
                        : 'bg-[#1D1E23] border-[#141518] text-[#A2A7B3] hover:text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-3 gap-2 pt-0.5">
                <Knob
                  label="Cutoff"
                  min={80}
                  max={14000}
                  step={40}
                  defaultValue={1800}
                  value={s.filterCutoff}
                  color="#60A5FA"
                  formatValue={(v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : `${Math.round(v)}Hz`)}
                  onChange={(filterCutoff) => onUpdateSynth(channel.id, { filterCutoff })}
                />
                <Knob
                  label="Rison."
                  min={0.2}
                  max={16}
                  step={0.2}
                  defaultValue={1.5}
                  value={s.filterResonance}
                  color="#60A5FA"
                  formatValue={(v) => v.toFixed(1)}
                  onChange={(filterResonance) => onUpdateSynth(channel.id, { filterResonance })}
                />
                <Knob
                  label="Env Amt"
                  min={-2000}
                  max={6000}
                  step={50}
                  defaultValue={1200}
                  value={s.filterEnvAmount}
                  color="#3B82F6"
                  formatValue={(v) => `${Math.round(v)}`}
                  onChange={(filterEnvAmount) => onUpdateSynth(channel.id, { filterEnvAmount })}
                />
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1.5 border-t border-[#32343D]">
                <Knob
                  label="LFO Hz"
                  min={0.1}
                  max={12}
                  step={0.1}
                  defaultValue={2.0}
                  value={s.lfoRate}
                  color="#E5B526"
                  formatValue={(v) => `${v.toFixed(1)}Hz`}
                  onChange={(lfoRate) => onUpdateSynth(channel.id, { lfoRate })}
                />
                <Knob
                  label="LFO Amt"
                  min={0}
                  max={1}
                  step={0.02}
                  defaultValue={0}
                  value={s.lfoAmount}
                  color="#E5B526"
                  formatValue={(v) => `${Math.round(v * 100)}%`}
                  onChange={(lfoAmount) => onUpdateSynth(channel.id, { lfoAmount })}
                />
                <Knob
                  label="FM Ratio"
                  min={1}
                  max={8}
                  step={1}
                  defaultValue={2}
                  value={s.fmRatio}
                  color="#A78BFA"
                  formatValue={(v) => `${v}x`}
                  onChange={(fmRatio) => onUpdateSynth(channel.id, { fmRatio })}
                />
              </div>
            </section>
          </div>
        )}

        {/* Live Output Oscilloscope Strip */}
        <section className="bg-[#25262C] border border-[#141518] rounded-[6px] p-2.5">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[10px] font-semibold text-[#CFD2DA]">
              Oscilloscopio uscita (Tempo reale)
            </span>
            <span className="text-[10px] text-[#8E939E] font-mono">
              {channel.synth.presetName} · {channel.synth.osc1Wave} / {channel.synth.osc2Wave}
            </span>
          </div>
          <canvas
            ref={scopeCanvasRef}
            width={960}
            height={78}
            aria-label="Oscilloscopio Sintetizzatore"
            className="w-full h-[78px] rounded-[4px] border border-[#232D3B]"
          />
        </section>
      </div>
    </div>
  );
};
