'use client';

import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Calculator, Copy, Delete, X } from 'lucide-react';
import { toast } from 'sonner';

interface GateScientificCalculatorProps {
  open: boolean;
  onClose: () => void;
  canCopyToNat?: boolean;
  onCopyToNat?: (value: string) => void;
}

/**
 * Pure safe recursive-descent mathematical expression evaluator (no eval / Function).
 */
function evaluateMathExpression(expr: string, angleMode: 'DEG' | 'RAD'): number {
  const cleaned = expr
    .replace(/\s+/g, '')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/π/g, `(${Math.PI})`);

  if (!cleaned) throw new Error('Empty');

  let pos = 0;

  const peek = () => cleaned[pos] || '';
  const consume = () => cleaned[pos++] || '';

  const toRad = (x: number) => (angleMode === 'DEG' ? (x * Math.PI) / 180 : x);
  const fromRad = (x: number) => (angleMode === 'DEG' ? (x * 180) / Math.PI : x);

  const factorial = (n: number): number => {
    if (!Number.isFinite(n) || n < 0 || !Number.isInteger(n) || n > 170) {
      throw new Error('Domain error');
    }
    let res = 1;
    for (let i = 2; i <= n; i++) res *= i;
    return res;
  };

  function parseExpression(): number {
    let left = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number {
    let left = parsePower();
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const op = consume();
      const right = parsePower();
      if (op === '*') left *= right;
      else if (op === '/') {
        if (right === 0) throw new Error('Div by 0');
        left /= right;
      } else {
        left %= right;
      }
    }
    return left;
  }

  function parsePower(): number {
    const base = parseUnary();
    if (peek() === '^') {
      consume();
      const exp = parsePower();
      return Math.pow(base, exp);
    }
    return base;
  }

  function parseUnary(): number {
    if (peek() === '-') {
      consume();
      return -parseUnary();
    }
    if (peek() === '+') {
      consume();
      return parseUnary();
    }
    return parsePostfix();
  }

  function parsePostfix(): number {
    let val = parsePrimary();
    while (peek() === '!') {
      consume();
      val = factorial(val);
    }
    return val;
  }

  function parsePrimary(): number {
    if (peek() === '(') {
      consume();
      const val = parseExpression();
      if (consume() !== ')') throw new Error('Missing )');
      return val;
    }

    // Parse identifier (function or constant e)
    if (/[a-zA-Z]/.test(peek())) {
      let ident = '';
      while (/[a-zA-Z0-9_]/.test(peek())) ident += consume();
      if (ident === 'e' && peek() !== '(') return Math.E;
      if (ident === 'pi' && peek() !== '(') return Math.PI;
      if (consume() !== '(') throw new Error(`Expected ( after ${ident}`);
      const arg1 = parseExpression();
      let arg2: number | null = null;
      if (peek() === ',') {
        consume();
        arg2 = parseExpression();
      }
      if (consume() !== ')') throw new Error('Missing )');

      switch (ident) {
        case 'sin':
          return Math.sin(toRad(arg1));
        case 'cos':
          return Math.cos(toRad(arg1));
        case 'tan':
          return Math.tan(toRad(arg1));
        case 'asin':
          return fromRad(Math.asin(arg1));
        case 'acos':
          return fromRad(Math.acos(arg1));
        case 'atan':
          return fromRad(Math.atan(arg1));
        case 'sinh':
          return Math.sinh(arg1);
        case 'cosh':
          return Math.cosh(arg1);
        case 'tanh':
          return Math.tanh(arg1);
        case 'ln':
          return Math.log(arg1);
        case 'log10':
        case 'log':
          return Math.log10(arg1);
        case 'log2':
          return Math.log2(arg1);
        case 'sqrt':
          return Math.sqrt(arg1);
        case 'cbrt':
          return Math.cbrt(arg1);
        case 'exp':
          return Math.exp(arg1);
        case 'abs':
          return Math.abs(arg1);
        case 'pow':
          return Math.pow(arg1, arg2 ?? 1);
        default:
          throw new Error(`Unknown fn ${ident}`);
      }
    }

    // Parse number
    const start = pos;
    while (/[0-9.]/.test(peek())) consume();
    if (peek() === 'e' || peek() === 'E') {
      consume();
      if (peek() === '+' || peek() === '-') consume();
      while (/[0-9]/.test(peek())) consume();
    }
    const numStr = cleaned.slice(start, pos);
    const num = Number(numStr);
    if (!numStr || !Number.isFinite(num)) throw new Error('Invalid syntax');
    return num;
  }

  const out = parseExpression();
  if (pos < cleaned.length) throw new Error('Trailing input');
  if (!Number.isFinite(out)) throw new Error('Math error');
  return out;
}

export function GateScientificCalculator({
  open,
  onClose,
  canCopyToNat = false,
  onCopyToNat,
}: GateScientificCalculatorProps) {
  const [expr, setExpr] = useState('0');
  const [history, setHistory] = useState('');
  const [angleMode, setAngleMode] = useState<'DEG' | 'RAD'>('DEG');
  const [invMode, setInvMode] = useState(false);
  const [memory, setMemory] = useState<number | null>(null);
  const [justEvaluated, setJustEvaluated] = useState(false);

  if (!open) return null;

  const appendToken = (tok: string, isOpOrFn = false) => {
    setExpr((prev) => {
      if (prev === 'Error') return tok;
      if (justEvaluated && !isOpOrFn) {
        setJustEvaluated(false);
        return tok;
      }
      setJustEvaluated(false);
      if (prev === '0' && /^[0-9π(]$|^[a-z]+\($/.test(tok)) {
        return tok;
      }
      return prev + tok;
    });
  };

  const applyUnaryToCurrent = (fnName: string) => {
    try {
      const currentVal = evaluateMathExpression(expr, angleMode);
      const next = evaluateMathExpression(`${fnName}(${currentVal})`, angleMode);
      const formatted = Number(next.toPrecision(12)).toString();
      setHistory(`${fnName}(${expr}) =`);
      setExpr(formatted);
      setJustEvaluated(true);
    } catch {
      setExpr('Error');
    }
  };

  const handleEquals = () => {
    try {
      const result = evaluateMathExpression(expr, angleMode);
      const formatted = Number(result.toPrecision(12)).toString();
      setHistory(`${expr} =`);
      setExpr(formatted);
      setJustEvaluated(true);
    } catch {
      setExpr('Error');
      setJustEvaluated(true);
    }
  };

  const handleBackspace = () => {
    setJustEvaluated(false);
    setExpr((prev) => (prev.length <= 1 || prev === 'Error' ? '0' : prev.slice(0, -1)));
  };

  const handleMemory = (op: 'MC' | 'MR' | 'MS' | 'M+' | 'M-') => {
    if (op === 'MC') {
      setMemory(null);
      return;
    }
    if (op === 'MR') {
      if (memory !== null) appendToken(String(memory));
      return;
    }
    try {
      const val = evaluateMathExpression(expr, angleMode);
      if (op === 'MS') setMemory(val);
      if (op === 'M+') setMemory((m) => (m ?? 0) + val);
      if (op === 'M-') setMemory((m) => (m ?? 0) - val);
    } catch {
      toast.error('Invalid expression for calculator memory');
    }
  };

  const handleCopyNat = () => {
    if (!onCopyToNat) return;
    try {
      const val = evaluateMathExpression(expr, angleMode);
      const clean = Number(val.toPrecision(10)).toString();
      onCopyToNat(clean);
      toast.success(`Inserted ${clean} into NAT answer box`);
    } catch {
      toast.error('Evaluate a valid numeric result first');
    }
  };

  const KeyBtn = ({
    label,
    onClick,
    variant = 'num',
    className = '',
  }: {
    label: string;
    onClick: () => void;
    variant?: 'fn' | 'num' | 'op' | 'eq' | 'mem';
    className?: string;
  }) => {
    const styles: Record<string, string> = {
      fn: 'bg-slate-200 hover:bg-slate-300 text-slate-800 border-slate-300',
      mem: 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-300',
      num: 'bg-white hover:bg-slate-100 text-slate-900 border-slate-300 font-bold',
      op: 'bg-sky-50 hover:bg-sky-100 text-sky-900 border-sky-300 font-semibold',
      eq: 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700 font-bold',
    };
    return (
      <button
        type="button"
        onClick={onClick}
        className={`h-8 rounded border text-[11px] px-1 transition-colors select-none cursor-pointer ${styles[variant]} ${className}`}
      >
        {label}
      </button>
    );
  };

  return (
    <div
      className="fixed right-4 top-16 z-50 w-[335px] rounded-xl border-2 border-[#1f3b5c] bg-[#eef2f7] shadow-2xl text-slate-900 overflow-hidden"
      role="dialog"
      aria-label="GATE Virtual Scientific Calculator"
    >
      {/* Header */}
      <div className="flex items-center justify-between bg-[#1f3b5c] text-white px-3 py-2">
        <div className="flex items-center gap-2 text-xs font-semibold">
          <Calculator className="h-3.5 w-3.5" />
          <span>GATE Scientific Calculator</span>
          {memory !== null && (
            <span className="rounded bg-amber-400 text-slate-950 px-1.5 py-0.5 text-[9px] font-bold">
              M
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded p-0.5 hover:bg-white/15"
          aria-label="Close calculator"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="p-2.5 space-y-2">
        {/* Dual Readout */}
        <div className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-right shadow-inner">
          <div className="h-4 truncate text-[10px] font-mono text-slate-500">
            {history || `${angleMode}${invMode ? ' · INV' : ''}`}
          </div>
          <div className="truncate text-lg font-mono font-bold text-slate-900 tabular-nums">
            {expr}
          </div>
        </div>

        {/* Mode Bar */}
        <div className="flex items-center justify-between gap-1.5 text-[11px]">
          <div className="inline-flex rounded border border-slate-300 bg-white overflow-hidden">
            <button
              type="button"
              onClick={() => setAngleMode('DEG')}
              className={`px-2 py-0.5 font-semibold ${
                angleMode === 'DEG' ? 'bg-blue-600 text-white' : 'text-slate-600'
              }`}
            >
              Deg
            </button>
            <button
              type="button"
              onClick={() => setAngleMode('RAD')}
              className={`px-2 py-0.5 font-semibold ${
                angleMode === 'RAD' ? 'bg-blue-600 text-white' : 'text-slate-600'
              }`}
            >
              Rad
            </button>
          </div>
          <button
            type="button"
            onClick={() => setInvMode((v) => !v)}
            className={`rounded border px-2 py-0.5 font-semibold ${
              invMode
                ? 'bg-violet-600 border-violet-700 text-white'
                : 'bg-white border-slate-300 text-slate-700'
            }`}
          >
            Inv
          </button>
          {canCopyToNat && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleCopyNat}
              className="h-6 px-2 text-[10px] border-emerald-500 text-emerald-700 hover:bg-emerald-50 gap-1"
            >
              <Copy className="h-3 w-3" />
              Copy to NAT
            </Button>
          )}
        </div>

        {/* Keypad Grid */}
        <div className="grid grid-cols-5 gap-1">
          <KeyBtn label="MC" variant="mem" onClick={() => handleMemory('MC')} />
          <KeyBtn label="MR" variant="mem" onClick={() => handleMemory('MR')} />
          <KeyBtn label="MS" variant="mem" onClick={() => handleMemory('MS')} />
          <KeyBtn label="M+" variant="mem" onClick={() => handleMemory('M+')} />
          <KeyBtn label="M-" variant="mem" onClick={() => handleMemory('M-')} />

          <KeyBtn
            label={invMode ? 'sin⁻¹' : 'sin'}
            variant="fn"
            onClick={() => appendToken(invMode ? 'asin(' : 'sin(', false)}
          />
          <KeyBtn
            label={invMode ? 'cos⁻¹' : 'cos'}
            variant="fn"
            onClick={() => appendToken(invMode ? 'acos(' : 'cos(', false)}
          />
          <KeyBtn
            label={invMode ? 'tan⁻¹' : 'tan'}
            variant="fn"
            onClick={() => appendToken(invMode ? 'atan(' : 'tan(', false)}
          />
          <KeyBtn label="π" variant="fn" onClick={() => appendToken('π')} />
          <KeyBtn label="e" variant="fn" onClick={() => appendToken('e')} />

          <KeyBtn label="sinh" variant="fn" onClick={() => appendToken('sinh(')} />
          <KeyBtn label="cosh" variant="fn" onClick={() => appendToken('cosh(')} />
          <KeyBtn label="ln" variant="fn" onClick={() => appendToken('ln(')} />
          <KeyBtn label="log₁₀" variant="fn" onClick={() => appendToken('log10(')} />
          <KeyBtn label="log₂" variant="fn" onClick={() => appendToken('log2(')} />

          <KeyBtn label="x²" variant="fn" onClick={() => appendToken('^2', true)} />
          <KeyBtn label="x^y" variant="fn" onClick={() => appendToken('^', true)} />
          <KeyBtn label="eˣ" variant="fn" onClick={() => appendToken('exp(')} />
          <KeyBtn label="√x" variant="fn" onClick={() => appendToken('sqrt(')} />
          <KeyBtn label="∛x" variant="fn" onClick={() => appendToken('cbrt(')} />

          <KeyBtn label="1/x" variant="fn" onClick={() => applyUnaryToCurrent('1/')} />
          <KeyBtn label="n!" variant="fn" onClick={() => appendToken('!', true)} />
          <KeyBtn label="(" variant="op" onClick={() => appendToken('(')} />
          <KeyBtn label=")" variant="op" onClick={() => appendToken(')')} />
          <KeyBtn label="÷" variant="op" onClick={() => appendToken('/', true)} />

          <KeyBtn label="7" onClick={() => appendToken('7')} />
          <KeyBtn label="8" onClick={() => appendToken('8')} />
          <KeyBtn label="9" onClick={() => appendToken('9')} />
          <KeyBtn
            label="±"
            variant="op"
            onClick={() => {
              setExpr((p) => (p.startsWith('-') ? p.slice(1) : p === '0' ? '0' : `-${p}`));
            }}
          />
          <KeyBtn label="×" variant="op" onClick={() => appendToken('*', true)} />

          <KeyBtn label="4" onClick={() => appendToken('4')} />
          <KeyBtn label="5" onClick={() => appendToken('5')} />
          <KeyBtn label="6" onClick={() => appendToken('6')} />
          <KeyBtn label="C" variant="op" onClick={() => { setExpr('0'); setHistory(''); }} />
          <KeyBtn label="−" variant="op" onClick={() => appendToken('-', true)} />

          <KeyBtn label="1" onClick={() => appendToken('1')} />
          <KeyBtn label="2" onClick={() => appendToken('2')} />
          <KeyBtn label="3" onClick={() => appendToken('3')} />
          <button
            type="button"
            onClick={handleBackspace}
            title="Backspace"
            className="h-8 rounded border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 flex items-center justify-center cursor-pointer"
          >
            <Delete className="h-3.5 w-3.5" />
          </button>
          <KeyBtn label="+" variant="op" onClick={() => appendToken('+', true)} />

          <KeyBtn label="0" className="col-span-2" onClick={() => appendToken('0')} />
          <KeyBtn label="." onClick={() => appendToken('.')} />
          <KeyBtn label="=" variant="eq" className="col-span-2" onClick={handleEquals} />
        </div>
      </div>
    </div>
  );
}
