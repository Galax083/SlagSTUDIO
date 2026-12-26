import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Keyboard } from 'lucide-react';
import type { Channel } from '../types/daw';
import { isBlackKey, midiToNoteName } from '../audio/musicTheory';

interface BottomDockProps {
  selectedChannel: Channel;
  musicalTyping: boolean;
  onToggleMusicalTyping: () => void;
  onPlayNote: (pitch: number) => void;
}

const KEY_COUNT = 25; // 2 full octaves

export const BottomDock: React.FC<BottomDockProps> = ({
  selectedChannel,
  musicalTyping,
  onToggleMusicalTyping,
  onPlayNote,
}) => {
  const [open, setOpen] = useState(false);
  const [octave, setOctave] = useState(4);

  const startMidi = octave * 12;
  const whiteKeys: number[] = [];
  for (let i = 0; i < KEY_COUNT; i++) {
    const m = startMidi + i;
    if (!isBlackKey(m)) whiteKeys.push(m);
  }

  return (
    <div className="shrink-0 bg-[#1B1C20] border-t border-[#121316] select-none">
      <div className="h-6 px-3 flex items-center justify-between bg-[#27282D] border-b border-[#16171B]">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            className="flex items-center gap-1.5 text-[10px] font-semibold text-[#CFD2DA] hover:text-white whitespace-nowrap"
          >
            {open ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
            <span>Tastiera Musicale — {selectedChannel.name}</span>
          </button>

          <button
            type="button"
            onClick={onToggleMusicalTyping}
            title="Abilita/disabilita note da tastiera PC (A–L / W–P)"
            className={`flex items-center gap-1 px-2 py-0.5 rounded-[3px] border text-[9px] font-semibold transition-colors whitespace-nowrap ${
              musicalTyping
                ? 'bg-[#2A72D5] border-[#60A5FA] text-white'
                : 'bg-[#1D1E23] border-[#33363F] text-[#9A9FA9] hover:text-white'
            }`}
          >
            <Keyboard className="w-3 h-3" />
            <span>Tastiera PC: {musicalTyping ? 'ON (A–L)' : 'OFF'}</span>
          </button>
        </div>

        <div className="flex items-center gap-1 text-[10px]">
          <button
            type="button"
            onClick={() => setOctave((o) => Math.max(2, o - 1))}
            className="px-1.5 bg-[#1E1F24] border border-[#141518] rounded-[3px] text-[#C6CAD4] hover:text-white"
          >
            -8ve
          </button>
          <span className="font-mono tabular-nums text-[#60A5FA] px-1">C{octave}</span>
          <button
            type="button"
            onClick={() => setOctave((o) => Math.min(6, o + 1))}
            className="px-1.5 bg-[#1E1F24] border border-[#141518] rounded-[3px] text-[#C6CAD4] hover:text-white"
          >
            +8ve
          </button>
        </div>
      </div>

      {open && (
        <div className="relative h-14 flex px-2 py-1 overflow-x-auto bg-[#16171B]">
          <div className="relative flex flex-1 min-w-[540px] h-full">
            {whiteKeys.map((midi) => (
              <button
                key={midi}
                type="button"
                onMouseDown={() => onPlayNote(midi)}
                aria-label={`Nota ${midiToNoteName(midi)}`}
                className="flex-1 h-full bg-[#E5E7EC] hover:bg-[#CFE4FC] active:bg-[#60A5FA] border border-[#23252C] rounded-b-[3px] flex items-end justify-center pb-0.5 text-[8px] font-mono text-[#4B5260]"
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
                        className="pointer-events-auto absolute top-0 -right-[32%] w-[64%] h-[60%] bg-[#1C1D22] hover:bg-[#31343D] active:bg-[#3B82F6] border border-[#101114] rounded-b-[3px] z-10"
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
