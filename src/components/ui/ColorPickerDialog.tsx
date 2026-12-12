import React, { useState } from 'react';
import { Check, Palette, Hash } from 'lucide-react';
import { DynamicIcon } from '../../lib/icons';
import { AppModal } from './AppModal';

/**
 * Paleta com cores bem distintas entre si (uma por família), para não
 * existirem dois tons quase iguais lado a lado.
 */
export const MINHAS_FINANCAS_PALETTE = [
  { name: 'Azul', hex: '#1877F2' },
  { name: 'Azul-marinho', hex: '#1E40AF' },
  { name: 'Índigo', hex: '#4F46E5' },
  { name: 'Roxo', hex: '#7C3AED' },
  { name: 'Magenta', hex: '#C026D3' },
  { name: 'Rosa', hex: '#DB2777' },
  { name: 'Vinho', hex: '#9F1239' },
  { name: 'Vermelho', hex: '#D94332' },
  { name: 'Laranja', hex: '#F97316' },
  { name: 'Amarelo', hex: '#EAB308' },
  { name: 'Verde-limão', hex: '#65A30D' },
  { name: 'Verde', hex: '#109868' },
  { name: 'Turquesa', hex: '#0D9488' },
  { name: 'Ciano', hex: '#0891B2' },
  { name: 'Marrom', hex: '#92400E' },
  { name: 'Grafite', hex: '#64748B' },
];

interface ColorPickerDialogProps {
  isOpen: boolean;
  onClose: () => void;
  currentColor: string;
  onSelectColor: (color: string) => void;
  title?: string;
  /** Ícone mostrado na prévia, para ver a cor como ela vai ficar no app */
  previewIcon?: string;
}

export function ColorPickerDialog({
  isOpen,
  onClose,
  currentColor,
  onSelectColor,
  title = 'Selecionar cor',
  previewIcon,
}: ColorPickerDialogProps) {
  const [selectedHex, setSelectedHex] = useState(currentColor || '#1877F2');
  const [customHex, setCustomHex] = useState(currentColor || '#1877F2');
  const [showCustomInput, setShowCustomInput] = useState(false);

  // Sincronizar quando abrir
  React.useEffect(() => {
    if (isOpen) {
      setSelectedHex(currentColor || '#1877F2');
      setCustomHex(currentColor || '#1877F2');
    }
  }, [isOpen, currentColor]);

  const handlePick = (hex: string) => {
    setSelectedHex(hex);
    setCustomHex(hex);
    onSelectColor(hex);
    onClose();
  };

  const handleApplyCustom = () => {
    let clean = customHex.trim();
    if (!clean.startsWith('#')) clean = `#${clean}`;
    if (/^#[0-9A-Fa-f]{6}$/.test(clean)) {
      handlePick(clean);
    }
  };

  return (
    <AppModal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      maxWidth="sm"
      headerRight={
        <button
          type="button"
          onClick={() => handlePick(selectedHex)}
          className="px-4 py-1.5 rounded-full text-xs font-bold text-white bg-[#1877F2] shadow-sm cursor-pointer hover:brightness-110 transition"
        >
          Confirmar
        </button>
      }
    >
      <div className="space-y-4 pt-1">
        {/* Prévia da cor selecionada */}
        <div className="p-3.5 rounded-2xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className="mf-icon w-11 h-11 rounded-full flex items-center justify-center text-white shrink-0 transition-all duration-300"
              style={{ backgroundColor: selectedHex }}
            >
              {previewIcon ? <DynamicIcon name={previewIcon} size={20} /> : <Palette size={20} />}
            </span>
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
                Cor selecionada
              </div>
              <div className="text-sm font-extrabold text-slate-900 dark:text-white font-mono uppercase">
                {selectedHex}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowCustomInput((v) => !v)}
            className="text-xs font-bold text-[#1877F2] dark:text-[#60A5FA] hover:underline flex items-center gap-1 cursor-pointer shrink-0"
          >
            <Hash size={13} />
            {showCustomInput ? 'Paleta' : 'Personalizar'}
          </button>
        </div>

        {/* Campo de Código Hexadecimal personalizado (se ativo) */}
        {showCustomInput ? (
          <div className="p-3.5 rounded-2xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 space-y-2.5">
            <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400">
              Código Hexadecimal (#RRGGBB)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={customHex}
                onChange={(e) => {
                  setCustomHex(e.target.value);
                  if (/^#[0-9A-Fa-f]{6}$/.test(e.target.value.trim())) {
                    setSelectedHex(e.target.value.trim());
                  }
                }}
                placeholder="#1877F2"
                maxLength={7}
                className="flex-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-sm font-mono text-slate-900 dark:text-white focus:outline-hidden focus:border-[#1877F2]"
              />
              <button
                type="button"
                onClick={handleApplyCustom}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-[#1877F2] hover:brightness-110 cursor-pointer transition shrink-0"
              >
                Aplicar
              </button>
            </div>
          </div>
        ) : null}

        {/* Grade de Cores do Minhas Finanças */}
        <div>
          <div className="mf-label mb-2.5 px-0.5">Cores</div>
          <div className="grid grid-cols-8 gap-2.5 p-1">
            {MINHAS_FINANCAS_PALETTE.map((c) => {
              const active = selectedHex.toLowerCase() === c.hex.toLowerCase();
              return (
                <button
                  key={c.hex}
                  type="button"
                  onClick={() => handlePick(c.hex)}
                  title={`${c.name} (${c.hex})`}
                  className={`btn-square aspect-square w-full rounded-full flex items-center justify-center transition-all duration-200 cursor-pointer shadow-sm relative group ${
                    active
                      ? 'scale-110 shadow-[0_6px_18px_rgba(15,23,42,0.40)] z-10'
                      : 'hover:scale-110 hover:shadow-md opacity-90 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: c.hex }}
                >
                  {active && <Check size={18} className="text-white drop-shadow-md stroke-[3]" />}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </AppModal>
  );
}
