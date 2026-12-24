'use client';

import React from 'react';
import { Delete, Eraser } from 'lucide-react';

interface GateNatKeypadProps {
  value: string;
  onChange: (next: string) => void;
}

/**
 * Official TCS iON GATE Virtual Numeric Keypad for NAT (Numerical Answer Type) questions.
 */
export function GateNatKeypad({ value, onChange }: GateNatKeypadProps) {
  const pushChar = (ch: string) => {
    if (ch === '.') {
      if (value.includes('.')) return;
      onChange(value === '' || value === '-' ? `${value}0.` : `${value}.`);
      return;
    }
    if (ch === '-') {
      onChange(value.startsWith('-') ? value.slice(1) : `-${value}`);
      return;
    }
    if (value.length >= 24) return;
    onChange(`${value}${ch}`);
  };

  const handlePhysicalInput = (raw: string) => {
    const cleaned = raw.replace(/[^0-9.-]/g, '');
    // Keep at most one leading '-' and one '.'
    const neg = cleaned.startsWith('-') ? '-' : '';
    const unsigned = cleaned.replace(/-/g, '');
    const dotParts = unsigned.split('.');
    const normalized =
      dotParts.length > 1
        ? `${neg}${dotParts[0]}.${dotParts.slice(1).join('')}`
        : `${neg}${unsigned}`;
    onChange(normalized.slice(0, 24));
  };

  return (
    <div className="max-w-xs rounded-xl border border-slate-300 bg-slate-50 p-4 space-y-3 shadow-xs">
      <div>
        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1.5">
          Numerical Answer Input (NAT · No Negative Marking)
        </label>
        <input
          type="text"
          inputMode="decimal"
          value={value}
          onChange={(e) => handlePhysicalInput(e.target.value)}
          placeholder="Type or use keypad below..."
          className="w-full rounded-md border-2 border-slate-300 bg-white px-3 py-2 font-mono text-base font-bold text-slate-900 focus:border-blue-600 focus:outline-none tabular-nums"
        />
      </div>

      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => onChange(value.slice(0, -1))}
          className="col-span-2 h-9 rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Delete className="h-3.5 w-3.5" />
          Backspace
        </button>
        <button
          type="button"
          onClick={() => onChange('')}
          className="h-9 rounded-md border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
        >
          <Eraser className="h-3.5 w-3.5" />
          Clear
        </button>

        {['7', '8', '9', '4', '5', '6', '1', '2', '3'].map((digit) => (
          <button
            key={digit}
            type="button"
            onClick={() => pushChar(digit)}
            className="h-10 rounded-md border border-slate-300 bg-white hover:bg-blue-50 hover:border-blue-400 text-slate-900 text-base font-bold tabular-nums cursor-pointer transition-colors"
          >
            {digit}
          </button>
        ))}

        <button
          type="button"
          onClick={() => pushChar('0')}
          className="h-10 rounded-md border border-slate-300 bg-white hover:bg-blue-50 hover:border-blue-400 text-slate-900 text-base font-bold tabular-nums cursor-pointer"
        >
          0
        </button>
        <button
          type="button"
          onClick={() => pushChar('.')}
          className="h-10 rounded-md border border-slate-300 bg-white hover:bg-blue-50 hover:border-blue-400 text-slate-900 text-base font-bold cursor-pointer"
        >
          .
        </button>
        <button
          type="button"
          onClick={() => pushChar('-')}
          title="Toggle negative sign"
          className="h-10 rounded-md border border-slate-300 bg-white hover:bg-blue-50 hover:border-blue-400 text-slate-900 text-base font-bold cursor-pointer"
        >
          +/−
        </button>
      </div>
    </div>
  );
}
