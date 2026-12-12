import React, { useState, useEffect, useCallback } from 'react';
import { AppModal } from './ui/AppModal';
import { Copy, Check, RotateCcw, Delete } from 'lucide-react';
import { formatCurrency } from '../lib/financeUtils';

interface CalculatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** 'default' = calculadora geral; 'balance' = adaptada para definir saldo inicial */
  mode?: 'default' | 'balance';
  /** Valor inicial carregado ao abrir (usado no modo balance) */
  initialValue?: number;
  /** Callback chamado ao confirmar o saldo calculado (modo balance) */
  onApply?: (value: number) => void;
}

export function CalculatorModal({
  isOpen,
  onClose,
  mode = 'default',
  initialValue = 0,
  onApply,
}: CalculatorModalProps) {
  const isBalanceMode = mode === 'balance';
  const [display, setDisplay] = useState('0');
  const [prevValue, setPrevValue] = useState<number | null>(null);
  const [operation, setOperation] = useState<string | null>(null);
  const [waitingForOperand, setWaitingForOperand] = useState(false);
  const [copied, setCopied] = useState(false);
  const [history, setHistory] = useState<string[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    if (isBalanceMode) {
      const normalized = Number.isFinite(initialValue) ? Number(initialValue.toFixed(2)) : 0;
      setDisplay(String(normalized));
      setPrevValue(null);
      setOperation(null);
      setWaitingForOperand(false);
    }
  }, [isOpen, isBalanceMode, initialValue]);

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
      setDisplay(display === '0' ? digit : display === '-0' ? `-${digit}` : display + digit);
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
      if (val === 0) {
        setDisplay(display.startsWith('-') ? '0' : '-0');
      } else {
        setDisplay(String(-val));
      }
    }
  };

  const handlePercentage = () => {
    const current = parseFloat(display);
    if (isNaN(current)) return;
    if (prevValue !== null && operation) {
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
    } else if (operation && !waitingForOperand) {
      const result = calculate(prevValue, inputValue, operation);
      setPrevValue(result);
      setDisplay(String(Number(result.toFixed(6))));
      if (!isBalanceMode) {
        setHistory((prev) => [
          `${prevValue} ${operation} ${inputValue} = ${Number(result.toFixed(4))}`,
          ...prev.slice(0, 4),
        ]);
      }
    }

    setWaitingForOperand(true);
    setOperation(nextOp);
  };

  const handleEquals = (): number => {
    const inputValue = parseFloat(display);
    if (prevValue === null || !operation) return isNaN(inputValue) ? 0 : inputValue;

    const result = calculate(prevValue, inputValue, operation);
    const cleanResult = Number(result.toFixed(6));
    setDisplay(String(cleanResult));
    if (!isBalanceMode) {
      setHistory((prev) => [
        `${prevValue} ${operation} ${inputValue} = ${Number(result.toFixed(4))}`,
        ...prev.slice(0, 4),
      ]);
    }
    setPrevValue(null);
    setOperation(null);
    setWaitingForOperand(true);
    return cleanResult;
  };

  const handleApplyBalance = () => {
    const finalVal = prevValue !== null && operation && !waitingForOperand
      ? handleEquals()
      : parseFloat(display);
    const safeVal = Number.isFinite(finalVal) ? Number(finalVal.toFixed(2)) : 0;
    onApply?.(safeVal);
    onClose();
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
      } else if (e.key === '.' || e.key === ',') {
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
        if (isBalanceMode && e.key === 'Enter' && (prevValue === null || !operation)) {
          handleApplyBalance();
        } else {
          handleEquals();
        }
      } else if (e.key === 'Backspace') {
        handleBackspace();
      }
    },
    [isOpen, isBalanceMode, display, prevValue, operation, waitingForOperand]
  );

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  const numVal = parseFloat(display);
  const formattedCurrencyPreview = !isNaN(numVal) ? formatCurrency(numVal) : 'R$ 0,00';
  const displayBr = display.replace('.', ',');

  return (
    <AppModal
      isOpen={isOpen}
      onClose={onClose}
      title={isBalanceMode ? 'Calcular saldo inicial' : 'Calculadora Financeira'}
      subtitle={isBalanceMode ? 'Use ± para informar saldo negativo' : 'Cálculos rápidos sem sair do aplicativo'}
      maxWidth="sm"
    >
      <div className="space-y-4">
        {/* Visor de Cálculo (mesma fonte do app + tabular-nums) */}
        <div className="p-4 rounded-2xl bg-black/40 border border-white/10 text-right space-y-1">
          <div className="text-xs text-slate-400 h-4 truncate tabular-nums">
            {prevValue !== null && operation ? `${String(prevValue).replace('.', ',')} ${operation}` : ' '}
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-white truncate tabular-nums tracking-tight">
            {displayBr}
          </div>
          <div className="flex items-center justify-between pt-1.5 border-t border-white/5">
            <span className="text-xs text-slate-400">{isBalanceMode ? 'Saldo final:' : 'Em moeda:'}</span>
            <span className={`text-sm font-bold tabular-nums ${!isNaN(numVal) && numVal < 0 ? 'text-[#D94332]' : 'text-[#60A5FA]'}`}>
              {formattedCurrencyPreview}
            </span>
          </div>
        </div>

        {/* Ações rápidas (somente na calculadora geral) */}
        {!isBalanceMode && (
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
              <span>Limpar</span>
            </button>
          </div>
        )}

        {/* Teclado */}
        <div className="grid grid-cols-4 gap-2 text-base font-bold tabular-nums">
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
            title="Alternar positivo / negativo"
            className="py-3 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 cursor-pointer transition"
          >
            ±
          </button>
          {isBalanceMode ? (
            <button
              type="button"
              onClick={handleBackspace}
              title="Apagar último dígito"
              className="py-3 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 flex items-center justify-center cursor-pointer transition"
            >
              <Delete size={17} />
            </button>
          ) : (
            <button
              type="button"
              onClick={handlePercentage}
              className="py-3 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 cursor-pointer transition"
            >
              %
            </button>
          )}
          <button
            type="button"
            onClick={() => handleOperation('÷')}
            className={`py-3 rounded-xl cursor-pointer transition ${
              operation === '÷' ? 'bg-[#1877F2] text-white' : 'bg-white/10 hover:bg-[#1877F2]/30 text-[#60A5FA]'
            }`}
          >
            ÷
          </button>

          {['7', '8', '9'].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => handleDigit(d)}
              className="py-3 rounded-xl bg-white/5 hover:bg-white/15 text-white cursor-pointer transition"
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            onClick={() => handleOperation('×')}
            className={`py-3 rounded-xl cursor-pointer transition ${
              operation === '×' ? 'bg-[#1877F2] text-white' : 'bg-white/10 hover:bg-[#1877F2]/30 text-[#60A5FA]'
            }`}
          >
            ×
          </button>

          {['4', '5', '6'].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => handleDigit(d)}
              className="py-3 rounded-xl bg-white/5 hover:bg-white/15 text-white cursor-pointer transition"
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            onClick={() => handleOperation('-')}
            className={`py-3 rounded-xl cursor-pointer transition ${
              operation === '-' ? 'bg-[#1877F2] text-white' : 'bg-white/10 hover:bg-[#1877F2]/30 text-[#60A5FA]'
            }`}
          >
            -
          </button>

          {['1', '2', '3'].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => handleDigit(d)}
              className="py-3 rounded-xl bg-white/5 hover:bg-white/15 text-white cursor-pointer transition"
            >
              {d}
            </button>
          ))}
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

        {/* Botão de confirmação no modo saldo */}
        {isBalanceMode && (
          <button
            type="button"
            onClick={handleApplyBalance}
            className="w-full py-3 rounded-full btn-vivid-blue text-sm font-bold text-white flex items-center justify-center gap-2 cursor-pointer transition"
          >
            <Check size={16} />
            Aplicar saldo ({formattedCurrencyPreview})
          </button>
        )}

        {/* Histórico Recente (somente na calculadora geral) */}
        {!isBalanceMode && history.length > 0 && (
          <div className="p-2.5 rounded-xl bg-black/20 border border-white/5 space-y-1">
            <div className="mf-label text-xs font-bold text-slate-500">
              Histórico
            </div>
            {history.map((h, i) => (
              <div key={i} className="text-xs text-slate-400 tabular-nums truncate">
                {h}
              </div>
            ))}
          </div>
        )}
      </div>
    </AppModal>
  );
}
