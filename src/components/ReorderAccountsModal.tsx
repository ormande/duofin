import React, { useState } from 'react';
import { AppModal } from './ui/AppModal';
import { BankAccount } from '../types/finance';
import { DynamicIcon } from '../lib/icons';
import { ChevronUp, ChevronDown, Check, ListOrdered } from 'lucide-react';

interface ReorderAccountsModalProps {
  isOpen: boolean;
  onClose: () => void;
  accounts: BankAccount[];
  onSaveOrder: (reordered: BankAccount[]) => void;
}

export function ReorderAccountsModal({
  isOpen,
  onClose,
  accounts,
  onSaveOrder,
}: ReorderAccountsModalProps) {
  const activeAccounts = accounts.filter((a) => !a.archivedAt);
  const archivedAccounts = accounts.filter((a) => Boolean(a.archivedAt));

  const [orderedList, setOrderedList] = useState<BankAccount[]>(() => [...activeAccounts]);

  // Sincronizar ao abrir
  React.useEffect(() => {
    if (isOpen) {
      setOrderedList([...accounts.filter((a) => !a.archivedAt)]);
    }
  }, [isOpen, accounts]);

  const handleMove = (index: number, direction: 'up' | 'down') => {
    const target = direction === 'up' ? index - 1 : index + 1;
    if (target < 0 || target >= orderedList.length) return;

    const copy = [...orderedList];
    const item = copy[index];
    copy[index] = copy[target];
    copy[target] = item;
    setOrderedList(copy);
  };

  const handleConfirm = () => {
    // Reatribuir sortOrder sequencial com folga de 1000
    const reindexedActive = orderedList.map((acc, idx) => ({
      ...acc,
      sortOrder: (idx + 1) * 1000,
    }));
    onSaveOrder([...reindexedActive, ...archivedAccounts]);
    onClose();
  };

  return (
    <AppModal
      isOpen={isOpen}
      onClose={onClose}
      title="Configurar Ordem das Contas"
      subtitle="Defina a ordem em que as contas aparecem no aplicativo"
      maxWidth="md"
    >
      <div className="space-y-4">
        <p className="text-xs text-slate-400">
          Utilize as setas para mover as contas para cima ou para baixo conforme sua preferência de visualização.
        </p>

        <div className="space-y-1.5 max-h-[50vh] overflow-y-auto pr-1">
          {orderedList.map((acc, index) => (
            <div
              key={acc.id}
              className="p-3 rounded-xl bg-black/20 border border-white/10 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="text-xs font-mono font-bold text-slate-500 w-5 text-center shrink-0">
                  {index + 1}
                </span>
                <div
                  className="w-8 h-8 rounded-full flex items-center justify-center text-white shrink-0 shadow-sm"
                  style={{ backgroundColor: acc.color }}
                >
                  <DynamicIcon name={acc.icon} size={15} />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white truncate">
                    {acc.name}
                  </div>
                  <div className="text-[10px] text-slate-400 truncate">
                    {acc.owner === 'both' ? 'Casal' : 'Individual'}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  disabled={index === 0}
                  onClick={() => handleMove(index, 'up')}
                  className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 disabled:opacity-20 disabled:cursor-not-allowed text-slate-300 hover:text-white cursor-pointer transition"
                  title="Mover para cima"
                >
                  <ChevronUp size={16} />
                </button>
                <button
                  type="button"
                  disabled={index === orderedList.length - 1}
                  onClick={() => handleMove(index, 'down')}
                  className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 disabled:opacity-20 disabled:cursor-not-allowed text-slate-300 hover:text-white cursor-pointer transition"
                  title="Mover para baixo"
                >
                  <ChevronDown size={16} />
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/10">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-bold text-slate-400 hover:text-white cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="px-5 py-2.5 rounded-xl btn-vivid-blue text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
          >
            <Check size={14} />
            <span>Salvar Nova Ordem</span>
          </button>
        </div>
      </div>
    </AppModal>
  );
}
