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
          ctx.fillStyle = '#20272D';
          ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = '#2F3A42';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0, h / 2);
          ctx.lineTo(w, h / 2);
          ctx.stroke();

          const wave = audioEngine.getWaveform();
          ctx.strokeStyle = '#8FE399';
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
    <div className="flex flex-col flex-1 min-h-0 min-w-0 bg-[#2C353C] border border-[#1B2126]">
      <div className="fl-window-header h-7 px-2.5 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[11px] font-semibold text-[#E2E8ED] whitespace-nowrap">
            SlagSynth —
          </span>
          <select
            aria-label="Strumento da modificare"
            value={channel.id}
            onChange={(e) => onSelectChannel(e.target.value)}
            className="bg-[#273037] border border-[#1D2328] text-[#FF9C38] rounded-[2px] px-1.5 py-0.5 text-[10px] font-semibold"
          >
            {channels.map((ch) => (
              <option key={ch.id} value={ch.id}>
                {ch.name} ({ch.type === 'drum' ? 'Drum' : 'Synth'})
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => onPreviewNote(channel, channel.type === 'drum' ? 60 : 57)}
          className="flex items-center gap-1 px-2.5 py-0.5 bg-[#72E07E] hover:bg-[#8CEAA0] text-[#142216] font-bold text-[10px] rounded-[2px]"
        >
          <Volume2 className="w-3 h-3" />
          <span>Ascolta</span>
        </button>
      </div>

      <div className="flex-1 overflow-auto p-3 space-y-3">
        {channel.type === 'drum' ? (
          <div className="max-w-2xl bg-[#343E46] border border-[#1F262B] rounded-[2px] p-4 space-y-4">
            <div className="border-b border-[#252E34] pb-2">
              <h2 className="text-[13px] font-bold text-[#EBF0F4]">
                Motore Percussione — {channel.name}
              </h2>
              <p className="text-[11px] text-[#9BAAB6]">
                Regola intonazione, decadimento e attacco del transiente sintetico.
              </p>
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
                color="#FF9C38"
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
                color="#72E07E"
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
                color="#E5C954"
                formatValue={(v) => `${Math.round(v * 100)}%`}
                onChange={(drumSnap) => onUpdateSynth(channel.id, { drumSnap })}
              />
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
            {/* Oscillators */}
            <section className="bg-[#343E46] border border-[#1F262B] rounded-[2px] p-3 space-y-3">
              <div className="flex items-center justify-between border-b border-[#262F36] pb-1.5">
                <h2 className="text-[11px] font-bold text-[#FF9C38]">
                  Oscillatori & FM
                </h2>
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
                  className="bg-[#273037] border border-[#1D2328] text-[#CFD8DF] text-[10px] rounded-[2px] px-1.5 py-0.5"
                >
                  <option value="">Carica Preset...</option>
                  {Object.entries(SYNTH_PRESETS)
                    .filter(([k]) => k !== 'drum_default')
                    .map(([k, p]) => (
                      <option key={k} value={k}>
                        {p.presetName}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <div className="text-[10px] text-[#B3C1CC] mb-1">Forma d&apos;onda Osc 1</div>
                <div className="grid grid-cols-4 gap-1">
                  {WAVES.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => onUpdateSynth(channel.id, { osc1Wave: w.id })}
                      className={`py-1 text-[10px] font-semibold rounded-[2px] border ${
                        s.osc1Wave === w.id
                          ? 'bg-[#FF9C38] border-[#FFCF99] text-[#1A1F24]'
                          : 'bg-[#262E34] border-[#1C2227] text-[#A9B8C4]'
                      }`}
                    >
                      {w.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[10px] text-[#B3C1CC] mb-1">Forma d&apos;onda Osc 2</div>
                <div className="grid grid-cols-4 gap-1">
                  {WAVES.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => onUpdateSynth(channel.id, { osc2Wave: w.id })}
                      className={`py-1 text-[10px] font-semibold rounded-[2px] border ${
                        s.osc2Wave === w.id
                          ? 'bg-[#72E07E] border-[#B4F4BC] text-[#142216]'
                          : 'bg-[#262E34] border-[#1C2227] text-[#A9B8C4]'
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
                  color="#72E07E"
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
                  color="#95C5EB"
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
                  color="#FF9C38"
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
                  color="#E5C954"
                  formatValue={(v) => `${Math.round(v * 100)}%`}
                  onChange={(fmAmount) => onUpdateSynth(channel.id, { fmAmount })}
                />
              </div>
            </section>

            {/* ADSR Envelope */}
            <section className="bg-[#343E46] border border-[#1F262B] rounded-[2px] p-3 space-y-3">
              <div className="border-b border-[#262F36] pb-1.5">
                <h2 className="text-[11px] font-bold text-[#72E07E]">
                  Inviluppo Ampiezza (ADSR)
                </h2>
              </div>

              <div className="bg-[#21292F] border border-[#1A2025] rounded-[2px] p-1">
                <svg viewBox="0 0 280 86" className="w-full h-24">
                  <line x1="0" y1="28" x2="280" y2="28" stroke="#2D3840" strokeWidth="1" />
                  <line x1="0" y1="54" x2="280" y2="54" stroke="#2D3840" strokeWidth="1" />
                  <path
                    d={`${adsrPath} L ${relX} 76 Z`}
                    fill="rgba(114, 224, 126, 0.16)"
                  />
                  <path
                    d={adsrPath}
                    fill="none"
                    stroke="#8FE399"
                    strokeWidth="2.2"
                    strokeLinejoin="round"
                  />
                  <circle cx={atkX} cy="14" r="3" fill="#FF9C38" />
                  <circle cx={decX} cy={susY} r="3" fill="#FF9C38" />
                  <circle cx={susX} cy={susY} r="3" fill="#FF9C38" />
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
                  color="#72E07E"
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
                  color="#72E07E"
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
                  color="#72E07E"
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
                  color="#72E07E"
                  formatValue={(v) => `${v.toFixed(2)}s`}
                  onChange={(release) => onUpdateSynth(channel.id, { release })}
                />
              </div>
            </section>

            {/* Filter & LFO */}
            <section className="bg-[#343E46] border border-[#1F262B] rounded-[2px] p-3 space-y-3">
              <div className="border-b border-[#262F36] pb-1.5">
                <h2 className="text-[11px] font-bold text-[#95C5EB]">
                  Filtro Risonante & LFO
                </h2>
              </div>

              <div className="grid grid-cols-3 gap-1">
                {FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => onUpdateSynth(channel.id, { filterType: f.id })}
                    className={`py-1 text-[10px] font-semibold rounded-[2px] border ${
                      s.filterType === f.id
                        ? 'bg-[#5B87C9] border-[#96B9EE] text-white'
                        : 'bg-[#262E34] border-[#1C2227] text-[#A9B8C4]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1">
                <Knob
                  label="Cutoff"
                  min={80}
                  max={14000}
                  step={40}
                  defaultValue={1800}
                  value={s.filterCutoff}
                  color="#95C5EB"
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
                  color="#95C5EB"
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
                  color="#FF9C38"
                  formatValue={(v) => `${Math.round(v)}`}
                  onChange={(filterEnvAmount) => onUpdateSynth(channel.id, { filterEnvAmount })}
                />
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1 border-t border-[#262F36]">
                <Knob
                  label="LFO Hz"
                  min={0.1}
                  max={12}
                  step={0.1}
                  defaultValue={2.0}
                  value={s.lfoRate}
                  color="#C9A44C"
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
                  color="#C9A44C"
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
                  color="#E5C954"
                  formatValue={(v) => `${v}x`}
                  onChange={(fmRatio) => onUpdateSynth(channel.id, { fmRatio })}
                />
              </div>
            </section>
          </div>
        )}

        {/* Live Output Oscilloscope Strip */}
        <section className="bg-[#2B333A] border border-[#1E252A] rounded-[2px] p-3">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-semibold text-[#CFD8DF]">
              Oscilloscopio uscita (Tempo reale)
            </span>
            <span className="text-[10px] text-[#8DA0AD] font-mono">
              {channel.synth.presetName} · {channel.synth.osc1Wave} / {channel.synth.osc2Wave}
            </span>
          </div>
          <canvas
            ref={scopeCanvasRef}
            width={960}
            height={110}
            aria-label="Oscilloscopio Sintetizzatore"
            className="w-full h-[110px] rounded-[2px] border border-[#192025]"
          />
        </section>
      </div>
    </div>
  );
};
