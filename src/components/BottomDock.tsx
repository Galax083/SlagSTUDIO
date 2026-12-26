import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { Channel } from '../types/daw';
import { isBlackKey, midiToNoteName } from '../audio/musicTheory';

interface BottomDockProps {
  selectedChannel: Channel;
  onPlayNote: (pitch: number) => void;
}

const KEY_COUNT = 25; // 2 full octaves

export const BottomDock: React.FC<BottomDockProps> = ({
  selectedChannel,
  onPlayNote,
}) => {
  const [open, setOpen] = useState(true);
  const [octave, setOctave] = useState(4);

  const startMidi = octave * 12;
  const whiteKeys: number[] = [];
  const allKeys: number[] = [];
  for (let i = 0; i < KEY_COUNT; i++) {
    const m = startMidi + i;
    allKeys.push(m);
    if (!isBlackKey(m)) whiteKeys.push(m);
  }

  return (
    <div className="shrink-0 bg-[#252C31] border-t border-[#1A2024] select-none">
      <div className="h-6 px-3 flex items-center justify-between bg-[#313A42] border-b border-[#1D2429]">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="flex items-center gap-1.5 text-[10px] font-semibold text-[#CFD8DF] hover:text-white"
        >
          {open ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
          <span>Tastiera MIDI — {selectedChannel.name}</span>
          <span className="hidden md:inline text-[#8FA0AD] font-normal">
            (usa i tasti A S D F G H J K oppure clicca)
          </span>
        </button>

        <div className="flex items-center gap-1 text-[10px]">
          <button
            type="button"
            onClick={() => setOctave((o) => Math.max(2, o - 1))}
            className="px-1.5 bg-[#262E34] border border-[#1B2227] rounded-[2px] text-[#C8D3DC] hover:text-white"
          >
            -8ve
          </button>
          <span className="font-mono tabular-nums text-[#FF9C38] px-1">C{octave}</span>
          <button
            type="button"
            onClick={() => setOctave((o) => Math.min(6, o + 1))}
            className="px-1.5 bg-[#262E34] border border-[#1B2227] rounded-[2px] text-[#C8D3DC] hover:text-white"
          >
            +8ve
          </button>
        </div>
      </div>

      {open && (
        <div className="relative h-14 flex px-2 py-1 overflow-x-auto bg-[#1E2429]">
          <div className="relative flex flex-1 min-w-[540px] h-full">
            {whiteKeys.map((midi) => (
              <button
                key={midi}
                type="button"
                onMouseDown={() => onPlayNote(midi)}
                aria-label={`Nota ${midiToNoteName(midi)}`}
                className="flex-1 h-full bg-[#E6ECF0] hover:bg-[#CBEAD0] active:bg-[#8FE399] border border-[#2C353C] rounded-b-[2px] flex items-end justify-center pb-0.5 text-[8px] font-mono text-[#4B5862]"
              >
                {midi % 12 === 0 ? midiToNoteName(midi) : ''}
              </button>
            ))}

            {/* Black keys overlay */}
            <div className="pointer-events-none absolute inset-0 flex">
              {whiteKeys.map((midi, idx) => {
                const next = midi + 1;
                const hasSharp = isBlackKey(next) && idx < whiteKeys.length - 1;
                return (
                  <div key={`b_${midi}`} className="flex-1 relative">
                    {hasSharp && (
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.stopPropagation();
                          onPlayNote(next);
                        }}
                        aria-label={`Nota ${midiToNoteName(next)}`}
                        className="pointer-events-auto absolute top-0 -right-[32%] w-[64%] h-[60%] bg-[#22292E] hover:bg-[#3A4650] active:bg-[#FF9C38] border border-[#14191D] rounded-b-[2px] z-10"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
