import React, { useState, useEffect, useCallback } from 'react';
import { AppModal } from './ui/AppModal';
import { Calculator, Copy, Check, RotateCcw, Delete } from 'lucide-react';
import { formatCurrency } from '../lib/financeUtils';

interface CalculatorModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function CalculatorModal({ isOpen, onClose }: CalculatorModalProps) {
  const [display, setDisplay] = useState('0');
  const [prevValue, setPrevValue] = useState<number | null>(null);
  const [operation, setOperation] = useState<string | null>(null);
  const [waitingForOperand, setWaitingForOperand] = useState(false);
  const [copied, setCopied] = useState(false);
  const [history, setHistory] = useState<string[]>([]);

  const handleClear = () => {
    setDisplay('0');
    setPrevValue(null);
    setOperation(null);
    setWaitingForOperand(false);
  };

  const handleDigit = (digit: string) => {
    if (waitingForOperand) {
      setDisplay(digit);
      setWaitingForOperand(false);
    } else {
      setDisplay(display === '0' ? digit : display + digit);
    }
  };

  const handleDecimal = () => {
    if (waitingForOperand) {
      setDisplay('0.');
      setWaitingForOperand(false);
      return;
    }
    if (!display.includes('.')) {
      setDisplay(display + '.');
    }
  };

  const handleBackspace = () => {
    if (waitingForOperand) return;
    if (display.length === 1 || (display.length === 2 && display.startsWith('-'))) {
      setDisplay('0');
    } else {
      setDisplay(display.slice(0, -1));
    }
  };

  const handleToggleSign = () => {
    const val = parseFloat(display);
    if (!isNaN(val)) {
      setDisplay(String(-val));
    }
  };

  const handlePercentage = () => {
    const current = parseFloat(display);
    if (isNaN(current)) return;
    if (prevValue !== null && operation) {
      // Ex: 100 + 10% => 100 + (100 * 0.1)
      const percentVal = (prevValue * current) / 100;
      setDisplay(String(percentVal));
    } else {
      setDisplay(String(current / 100));
    }
  };

  const calculate = (first: number, second: number, op: string): number => {
    switch (op) {
      case '+':
        return first + second;
      case '-':
        return first - second;
      case '×':
      case '*':
        return first * second;
      case '÷':
      case '/':
        return second !== 0 ? first / second : 0;
      default:
        return second;
    }
  };

  const handleOperation = (nextOp: string) => {
    const inputValue = parseFloat(display);

    if (prevValue === null) {
      setPrevValue(inputValue);
    } else if (operation) {
      const result = calculate(prevValue, inputValue, operation);
      setPrevValue(result);
      setDisplay(String(Number(result.toFixed(6))));
      setHistory((prev) => [
        `${prevValue} ${operation} ${inputValue} = ${Number(result.toFixed(4))}`,
        ...prev.slice(0, 4),
      ]);
    }

    setWaitingForOperand(true);
    setOperation(nextOp);
  };

  const handleEquals = () => {
    const inputValue = parseFloat(display);
    if (prevValue === null || !operation) return;

    const result = calculate(prevValue, inputValue, operation);
    setDisplay(String(Number(result.toFixed(6))));
    setHistory((prev) => [
      `${prevValue} ${operation} ${inputValue} = ${Number(result.toFixed(4))}`,
      ...prev.slice(0, 4),
    ]);
    setPrevValue(null);
    setOperation(null);
    setWaitingForOperand(true);
  };

  const handleCopy = () => {
    const val = parseFloat(display);
    if (isNaN(val)) return;
    navigator.clipboard?.writeText(String(val));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (!isOpen) return;
      if (e.key >= '0' && e.key <= '9') {
        handleDigit(e.key);
      } else if (e.key === '.') {
        handleDecimal();
      } else if (e.key === '+' || e.key === '-') {
        handleOperation(e.key);
      } else if (e.key === '*') {
        handleOperation('×');
      } else if (e.key === '/') {
        e.preventDefault();
        handleOperation('÷');
      } else if (e.key === 'Enter' || e.key === '=') {
        e.preventDefault();
        handleEquals();
      } else if (e.key === 'Backspace') {
        handleBackspace();
      } else if (e.key === 'Escape') {
        handleClear();
      }
    },
    [isOpen, display, prevValue, operation, waitingForOperand]
  );

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  const numVal = parseFloat(display);
  const formattedCurrencyPreview = !isNaN(numVal) ? formatCurrency(numVal) : 'R$ 0,00';

  return (
    <AppModal
      isOpen={isOpen}
      onClose={onClose}
      title="Calculadora Financeira"
      subtitle="Cálculos rápidos sem sair do aplicativo"
      maxWidth="sm"
    >
      <div className="space-y-4">
        {/* Visor de Cálculo */}
        <div className="p-4 rounded-2xl bg-black/40 border border-white/10 text-right space-y-1">
          <div className="text-[11px] text-slate-400 font-mono h-4 truncate">
            {prevValue !== null && operation ? `${prevValue} ${operation}` : ' '}
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-white font-mono truncate">
            {display}
          </div>
          <div className="flex items-center justify-between pt-1 border-t border-white/5">
            <span className="text-[10px] text-slate-400">Em moeda:</span>
            <span className="text-xs font-bold text-[#60A5FA]">
              {formattedCurrencyPreview}
            </span>
          </div>
        </div>

        {/* Botão Copiar Resultado */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-slate-200 hover:text-white flex items-center gap-1.5 cursor-pointer transition"
          >
            {copied ? (
              <>
                <Check size={13} className="text-emerald-400" />
                <span className="text-emerald-300">Copiado!</span>
              </>
            ) : (
              <>
                <Copy size={13} className="text-[#1877F2]" />
                <span>Copiar valor</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleClear}
            className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-slate-400 hover:text-white flex items-center gap-1 cursor-pointer transition"
          >
            <RotateCcw size={12} />
            <span>Limpar (Esc)</span>
          </button>
        </div>

        {/* Teclado */}
        <div className="grid grid-cols-4 gap-2 text-sm font-bold">
          <button
            type="button"
            onClick={handleClear}
            className="py-3 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 cursor-pointer transition"
          >
            C
          </button>
          <button
            type="button"
            onClick={handleToggleSign}
            className="py-3 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 cursor-pointer transition"
          >
            ±
          </button>
          <button
            type="button"
            onClick={handlePercentage}
            className="py-3 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 cursor-pointer transition"
          >
            %
          </button>
          <button
            type="button"
            onClick={() => handleOperation('÷')}
            className={`py-3 rounded-xl cursor-pointer transition ${
              operation === '÷' ? 'bg-[#1877F2] text-white' : 'bg-white/10 hover:bg-[#1877F2]/30 text-[#60A5FA]'
            }`}
          >
            ÷
          </button>

          <button
            type="button"
            onClick={() => handleDigit('7')}
            className="py-3 rounded-xl bg-white/5 hover:bg-white/15 text-white cursor-pointer transition"
          >
            7
          </button>
          <button
            type="button"
            onClick={() => handleDigit('8')}
            className="py-3 rounded-xl bg-white/5 hover:bg-white/15 text-white cursor-pointer transition"
          >
            8
          </button>
          <button
            type="button"
            onClick={() => handleDigit('9')}
            className="py-3 rounded-xl bg-white/5 hover:bg-white/15 text-white cursor-pointer transition"
          >
            9
          </button>
          <button
            type="button"
            onClick={() => handleOperation('×')}
            className={`py-3 rounded-xl cursor-pointer transition ${
              operation === '×' ? 'bg-[#1877F2] text-white' : 'bg-white/10 hover:bg-[#1877F2]/30 text-[#60A5FA]'
            }`}
          >
            ×
          </button>

          <button
            type="button"
            onClick={() => handleDigit('4')}
            className="py-3 rounded-xl bg-white/5 hover:bg-white/15 text-white cursor-pointer transition"
          >
            4
          </button>
          <button
            type="button"
            onClick={() => handleDigit('5')}
            className="py-3 rounded-xl bg-white/5 hover:bg-white/15 text-white cursor-pointer transition"
          >
            5
          </button>
          <button
            type="button"
            onClick={() => handleDigit('6')}
            className="py-3 rounded-xl bg-white/5 hover:bg-white/15 text-white cursor-pointer transition"
          >
            6
          </button>
          <button
            type="button"
            onClick={() => handleOperation('-')}
            className={`py-3 rounded-xl cursor-pointer transition ${
              operation === '-' ? 'bg-[#1877F2] text-white' : 'bg-white/10 hover:bg-[#1877F2]/30 text-[#60A5FA]'
            }`}
          >
            -
          </button>

          <button
            type="button"
            onClick={() => handleDigit('1')}
            className="py-3 rounded-xl bg-white/5 hover:bg-white/15 text-white cursor-pointer transition"
          >
            1
          </button>
          <button
            type="button"
            onClick={() => handleDigit('2')}
            className="py-3 rounded-xl bg-white/5 hover:bg-white/15 text-white cursor-pointer transition"
          >
            2
          </button>
          <button
            type="button"
            onClick={() => handleDigit('3')}
            className="py-3 rounded-xl bg-white/5 hover:bg-white/15 text-white cursor-pointer transition"
          >
            3
          </button>
          <button
            type="button"
            onClick={() => handleOperation('+')}
            className={`py-3 rounded-xl cursor-pointer transition ${
              operation === '+' ? 'bg-[#1877F2] text-white' : 'bg-white/10 hover:bg-[#1877F2]/30 text-[#60A5FA]'
            }`}
          >
            +
          </button>

          <button
            type="button"
            onClick={() => handleDigit('0')}
            className="col-span-2 py-3 rounded-xl bg-white/5 hover:bg-white/15 text-white cursor-pointer transition"
          >
            0
          </button>
          <button
            type="button"
            onClick={handleDecimal}
            className="py-3 rounded-xl bg-white/5 hover:bg-white/15 text-white cursor-pointer transition"
          >
            ,
          </button>
          <button
            type="button"
            onClick={handleEquals}
            className="py-3 rounded-xl btn-vivid-blue text-white cursor-pointer shadow-md transition font-extrabold"
          >
            =
          </button>
        </div>

        {/* Histórico Recente */}
        {history.length > 0 && (
          <div className="p-2.5 rounded-xl bg-black/20 border border-white/5 space-y-1">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Histórico
            </div>
            {history.map((h, i) => (
              <div key={i} className="text-xs text-slate-400 font-mono truncate">
                {h}
              </div>
            ))}
          </div>
        )}
      </div>
    </AppModal>
  );
}
