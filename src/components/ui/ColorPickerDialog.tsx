import React, { useState } from 'react';
import { Check, Palette, Sparkles, Hash } from 'lucide-react';
import { AppModal } from './AppModal';

/**
 * Paleta curada padrão Minhas Finanças / Fintechs
 * Extraída do SQLite oficial (despesas_cat, receitas_cat, contas_cat, cartoes_credito)
 */
export const MINHAS_FINANCAS_PALETTE = [
  // Ciano / Petróleo / Teal (Clássico Minhas Finanças #00838F)
  { name: 'Petróleo MF', hex: '#00838F' },
  { name: 'Verde Petróleo', hex: '#00897B' },
  { name: 'Teal Escuro', hex: '#009688' },
  { name: 'Ciano Vibrante', hex: '#00BCD4' },

  // Verdes (Dinheiro, Receita, Investimento)
  { name: 'Verde Esmeralda', hex: '#14A05D' },
  { name: 'Verde Floresta', hex: '#109868' },
  { name: 'Verde Folha', hex: '#4CAF50' },
  { name: 'Verde Limão', hex: '#2BAF2B' },

  // Azuis (Institucional, Bancos, Cartões)
  { name: 'Azul Real', hex: '#1877F2' },
  { name: 'Azul Safira', hex: '#1E88E5' },
  { name: 'Azul Céu', hex: '#2196F3' },
  { name: 'Azul Marinho', hex: '#1565C0' },

  // Roxos / Violetas / Nubank
  { name: 'Roxo Nubank', hex: '#820AD1' },
  { name: 'Violeta MF', hex: '#7E57C2' },
  { name: 'Índigo Profundo', hex: '#3F51B5' },
  { name: 'Índigo Médio', hex: '#5C6BC0' },

  // Vermelhos / Rosas / Coral
  { name: 'Vermelho Coral', hex: '#EF5350' },
  { name: 'Vermelho Carmesim', hex: '#DD4E3E' },
  { name: 'Rosa Orquídea', hex: '#AB47BC' },
  { name: 'Rosa Choque', hex: '#E91E63' },

  // Laranjas / Amarelos / Inter
  { name: 'Laranja Inter', hex: '#FF7A00' },
  { name: 'Laranja Quente', hex: '#FFA726' },
  { name: 'Amarelo Ouro', hex: '#FBC02D' },
  { name: 'Amarelo Mostarda', hex: '#FDD835' },

  // Neutros / Terrosos / Titânio / C6
  { name: 'Marrom Terra', hex: '#795548' },
  { name: 'Marrom Claro', hex: '#8D6E63' },
  { name: 'Ardósia / Slate', hex: '#78909C' },
  { name: 'Grafite Titânio', hex: '#374151' },
];

interface ColorPickerDialogProps {
  isOpen: boolean;
  onClose: () => void;
  currentColor: string;
  onSelectColor: (color: string) => void;
  title?: string;
}

export function ColorPickerDialog({
  isOpen,
  onClose,
  currentColor,
  onSelectColor,
  title = 'Selecionar cor',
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
              className="w-11 h-11 rounded-2xl flex items-center justify-center text-white shrink-0 shadow-md transition-all duration-300"
              style={{ backgroundColor: selectedHex }}
            >
              <Palette size={20} />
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
          <div className="p-3.5 rounded-2xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 space-y-2.5 animate-in fade-in duration-200">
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
          <div className="text-xs font-bold text-slate-500 dark:text-slate-400 mb-2.5 px-0.5">
            Cores do Sistema
          </div>
          <div className="grid grid-cols-7 gap-2.5 p-1">
            {MINHAS_FINANCAS_PALETTE.map((c) => {
              const active = selectedHex.toLowerCase() === c.hex.toLowerCase();
              return (
                <button
                  key={c.hex}
                  type="button"
                  onClick={() => handlePick(c.hex)}
                  title={`${c.name} (${c.hex})`}
                  className={`w-10 h-10 rounded-full flex items-center justify-center transition-all duration-200 cursor-pointer shadow-sm relative group ${
                    active
                      ? 'scale-110 ring-3 ring-offset-2 ring-offset-white dark:ring-offset-[#1E2536] ring-[#1877F2] shadow-md z-10'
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
