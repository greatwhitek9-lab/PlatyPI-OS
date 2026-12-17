import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Delete,
  Keyboard,
  Maximize2,
  Minimize2,
} from 'lucide-react';

interface HackersKeyboardProps {
  onInsertText: (text: string) => void;
  onSendSpecialKey: (key: string) => void;
  onToggleMinimize?: () => void;
  isMinimized?: boolean;
}

const SYMBOL_ROWS = [
  ['/', '-', '+', '=', '_', '*', '#', '@', '!', '$', '%', '&'],
  ['[', ']', '{', '}', '<', '>', '(', ')', '|', '\\', '?', '~'],
  [';', ':', '"', "'", '`', '^', '_', ';', ',', '.', '?', '`'],
];

export const HackersKeyboard: React.FC<HackersKeyboardProps> = ({
  onInsertText,
  onSendSpecialKey,
  onToggleMinimize,
  isMinimized = false,
}) => {
  const [ctrlActive, setCtrlActive] = useState(false);
  const [altActive, setAltActive] = useState(false);
  const [shiftActive, setShiftActive] = useState(false);
  const [activeLayout, setActiveLayout] = useState<'qwerty' | 'symbols'>('qwerty');

  const handleKeyClick = (char: string) => {
    let resolved = char;
    if (shiftActive) {
      resolved = char.toUpperCase();
    }
    if (ctrlActive) {
      onSendSpecialKey(`ctrl+${resolved.toLowerCase()}`);
      setCtrlActive(false);
    } else if (altActive) {
      onSendSpecialKey(`alt+${resolved.toLowerCase()}`);
      setAltActive(false);
    } else {
      onInsertText(resolved);
    }
  };

  if (isMinimized) {
    return (
      <div className="bg-[#090D12] border-t border-[#222D3A] px-3 py-1.5 flex items-center justify-between text-xs">
        <div className="flex items-center gap-2 text-[#8A9DB2] font-mono">
          <Keyboard className="w-4 h-4 text-[#14B8A6]" aria-hidden="true" />
          <span>Hacker&apos;s Keyboard (Minimized)</span>
        </div>
        {onToggleMinimize && (
          <button
            type="button"
            onClick={onToggleMinimize}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#161E28] hover:bg-[#1E2A38] text-[#5EEAD4] text-xs font-semibold"
          >
            <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
            Show Keyboard
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      data-testid="hackers-keyboard"
      className="bg-[#06090E] border-t-2 border-[#14B8A6]/60 p-2 space-y-1.5 select-none text-white shadow-2xl"
    >
      {/* Top Utility Modifier Row */}
      <div className="flex items-center justify-between gap-1 overflow-x-auto pb-1">
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setCtrlActive(!ctrlActive)}
            className={`px-2.5 py-1 rounded text-xs font-mono font-bold transition-colors ${
              ctrlActive
                ? 'bg-[#14B8A6] text-[#052E2B] shadow-lg shadow-[#14B8A6]/25'
                : 'bg-[#111722] hover:bg-[#1A2332] text-[#5EEAD4] border border-[#222D3A]'
            }`}
          >
            Ctrl
          </button>
          <button
            type="button"
            onClick={() => setAltActive(!altActive)}
            className={`px-2.5 py-1 rounded text-xs font-mono font-bold transition-colors ${
              altActive
                ? 'bg-[#14B8A6] text-[#052E2B] shadow-lg shadow-[#14B8A6]/25'
                : 'bg-[#111722] hover:bg-[#1A2332] text-[#5EEAD4] border border-[#222D3A]'
            }`}
          >
            Alt
          </button>
          <button
            type="button"
            onClick={() => setShiftActive(!shiftActive)}
            className={`px-2.5 py-1 rounded text-xs font-mono font-bold transition-colors ${
              shiftActive
                ? 'bg-[#14B8A6] text-[#052E2B] shadow-lg shadow-[#14B8A6]/25'
                : 'bg-[#111722] hover:bg-[#1A2332] text-[#5EEAD4] border border-[#222D3A]'
            }`}
          >
            Shift
          </button>
          <button
            type="button"
            onClick={() => onSendSpecialKey('Tab')}
            className="px-2 py-1 rounded text-xs font-mono bg-[#111722] hover:bg-[#1A2332] text-[#CBD5E1] border border-[#222D3A]"
          >
            Tab
          </button>
          <button
            type="button"
            onClick={() => onSendSpecialKey('Esc')}
            className="px-2 py-1 rounded text-xs font-mono bg-[#111722] hover:bg-[#1A2332] text-[#F87171] border border-[#222D3A]"
          >
            Esc
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() =>
              setActiveLayout(activeLayout === 'qwerty' ? 'symbols' : 'qwerty')
            }
            className="px-2 py-1 rounded text-xs font-mono bg-[#111722] hover:bg-[#1A2332] text-[#E65C2E] border border-[#222D3A]"
          >
            {activeLayout === 'qwerty' ? '123#$' : 'ABC'}
          </button>
          <button
            type="button"
            onClick={() => onSendSpecialKey('ctrl+c')}
            className="px-2 py-1 rounded text-xs font-mono bg-[#2A1215] hover:bg-[#3B171B] text-[#FCA5A5] border border-[#EF4444]/40"
          >
            ^C
          </button>
          <button
            type="button"
            onClick={() => onSendSpecialKey('ctrl+z')}
            className="px-2 py-1 rounded text-xs font-mono bg-[#161E28] hover:bg-[#1E2A38] text-[#CBD5E1] border border-[#222D3A]"
          >
            ^Z
          </button>
          {onToggleMinimize && (
            <button
              type="button"
              onClick={onToggleMinimize}
              title="Minimize Keyboard"
              className="p-1 rounded bg-[#161E28] hover:bg-[#1E2A38] text-[#8A9DB2]"
            >
              <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Main Key Matrix */}
      {activeLayout === 'qwerty' ? (
        <div className="space-y-1">
          {/* Row 1: q-p */}
          <div className="grid grid-cols-10 gap-1">
            {['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'].map((ch) => (
              <button
                key={ch}
                type="button"
                onClick={() => handleKeyClick(ch)}
                className="h-9 rounded bg-[#111722] hover:bg-[#1C2738] active:bg-[#14B8A6] active:text-[#052E2B] border border-[#222D3A] font-mono text-xs font-bold text-[#F8FAFC] transition-colors"
              >
                {shiftActive ? ch.toUpperCase() : ch}
              </button>
            ))}
          </div>

          {/* Row 2: a-l */}
          <div className="grid grid-cols-9 gap-1 px-3">
            {['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'].map((ch) => (
              <button
                key={ch}
                type="button"
                onClick={() => handleKeyClick(ch)}
                className="h-9 rounded bg-[#111722] hover:bg-[#1C2738] active:bg-[#14B8A6] active:text-[#052E2B] border border-[#222D3A] font-mono text-xs font-bold text-[#F8FAFC] transition-colors"
              >
                {shiftActive ? ch.toUpperCase() : ch}
              </button>
            ))}
          </div>

          {/* Row 3: z-m + Backspace */}
          <div className="grid grid-cols-11 gap-1">
            <button
              type="button"
              onClick={() => setShiftActive(!shiftActive)}
              className={`h-9 rounded font-mono text-xs font-bold border border-[#222D3A] ${
                shiftActive ? 'bg-[#14B8A6] text-[#052E2B]' : 'bg-[#111722] text-[#CBD5E1]'
              }`}
            >
              ⇧
            </button>
            {['z', 'x', 'c', 'v', 'b', 'n', 'm', '-', '_', '/'].map((ch) => (
              <button
                key={ch}
                type="button"
                onClick={() => handleKeyClick(ch)}
                className="h-9 rounded bg-[#111722] hover:bg-[#1C2738] active:bg-[#14B8A6] active:text-[#052E2B] border border-[#222D3A] font-mono text-xs font-bold text-[#F8FAFC] transition-colors"
              >
                {shiftActive && ch.length === 1 ? ch.toUpperCase() : ch}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-1">
          {SYMBOL_ROWS.map((row, rIdx) => (
            <div key={rIdx} className="grid grid-cols-12 gap-1">
              {row.map((sym, sIdx) => (
                <button
                  key={sIdx}
                  type="button"
                  onClick={() => handleKeyClick(sym)}
                  className="h-9 rounded bg-[#111722] hover:bg-[#1C2738] active:bg-[#14B8A6] active:text-[#052E2B] border border-[#222D3A] font-mono text-xs font-bold text-[#5EEAD4] transition-colors"
                >
                  {sym}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}

      {/* Bottom Space / Arrows Row */}
      <div className="grid grid-cols-12 gap-1 pt-0.5">
        <button
          type="button"
          onClick={() => onSendSpecialKey('Home')}
          className="col-span-1 h-9 rounded bg-[#111722] hover:bg-[#1A2332] border border-[#222D3A] font-mono text-[11px] text-[#8A9DB2]"
        >
          Home
        </button>
        <button
          type="button"
          onClick={() => onSendSpecialKey('End')}
          className="col-span-1 h-9 rounded bg-[#111722] hover:bg-[#1A2332] border border-[#222D3A] font-mono text-[11px] text-[#8A9DB2]"
        >
          End
        </button>
        <button
          type="button"
          onClick={() => handleKeyClick(' ')}
          className="col-span-4 h-9 rounded bg-[#111722] hover:bg-[#1A2332] border border-[#222D3A] font-mono text-xs text-[#CBD5E1]"
        >
          SPACE
        </button>
        <button
          type="button"
          onClick={() => onSendSpecialKey('ArrowLeft')}
          className="h-9 rounded bg-[#111722] hover:bg-[#1A2332] border border-[#222D3A] flex items-center justify-center text-[#5EEAD4]"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => onSendSpecialKey('ArrowUp')}
          className="h-9 rounded bg-[#111722] hover:bg-[#1A2332] border border-[#222D3A] flex items-center justify-center text-[#5EEAD4]"
        >
          <ArrowUp className="w-4 h-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => onSendSpecialKey('ArrowDown')}
          className="h-9 rounded bg-[#111722] hover:bg-[#1A2332] border border-[#222D3A] flex items-center justify-center text-[#5EEAD4]"
        >
          <ArrowDown className="w-4 h-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => onSendSpecialKey('ArrowRight')}
          className="h-9 rounded bg-[#111722] hover:bg-[#1A2332] border border-[#222D3A] flex items-center justify-center text-[#5EEAD4]"
        >
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => onSendSpecialKey('Backspace')}
          className="col-span-2 h-9 rounded bg-[#2A1215] hover:bg-[#3B171B] border border-[#EF4444]/40 flex items-center justify-center text-[#FCA5A5]"
        >
          <Delete className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
