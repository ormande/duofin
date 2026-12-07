import React, { useState } from 'react';
import { AppModal } from './ui/AppModal';
import { AppCheckbox } from './ui/AppCheckbox';
import { BankAccount } from '../types/finance';
import { DynamicIcon } from '../lib/icons';
import { FolderTree, Check, Plus, Layers } from 'lucide-react';

interface GroupAccountsModalProps {
  isOpen: boolean;
  onClose: () => void;
  accounts: BankAccount[];
  onSaveAccount: (account: BankAccount, isEdit: boolean) => void;
}

export function GroupAccountsModal({
  isOpen,
  onClose,
  accounts,
  onSaveAccount,
}: GroupAccountsModalProps) {
  const activeAccounts = accounts.filter((a) => !a.archivedAt);

  // Selecionar conta mãe
  const [selectedParentId, setSelectedParentId] = useState<string>(() => {
    return activeAccounts.find((a) => !a.parentAccountId)?.id || '';
  });

  // Subcontas selecionadas para esta conta mãe
  const [selectedChildIds, setSelectedChildIds] = useState<string[]>([]);

  // Atualizar subcontas selecionadas quando a conta mãe muda
  React.useEffect(() => {
    if (selectedParentId) {
      const currentChildren = activeAccounts
        .filter((a) => a.parentAccountId === selectedParentId)
        .map((a) => a.id);
      setSelectedChildIds(currentChildren);
    }
  }, [selectedParentId, activeAccounts]);

  const parentAccount = activeAccounts.find((a) => a.id === selectedParentId);
  const candidateChildren = activeAccounts.filter((a) => a.id !== selectedParentId);

  const toggleChild = (accId: string) => {
    setSelectedChildIds((prev) =>
      prev.includes(accId) ? prev.filter((id) => id !== accId) : [...prev, accId]
    );
  };

  const handleSave = () => {
    if (!selectedParentId) return;

    // Atualizar cada conta: se estiver em selectedChildIds -> parentAccountId = selectedParentId; se já apontava para selectedParentId mas foi desmarcada -> parentAccountId = null
    for (const acc of candidateChildren) {
      const isSelected = selectedChildIds.includes(acc.id);
      const wasChildOfThis = acc.parentAccountId === selectedParentId;

      if (isSelected && !wasChildOfThis) {
        onSaveAccount({ ...acc, parentAccountId: selectedParentId }, true);
      } else if (!isSelected && wasChildOfThis) {
        onSaveAccount({ ...acc, parentAccountId: null }, true);
      }
    }

    onClose();
  };

  return (
    <AppModal
      isOpen={isOpen}
      onClose={onClose}
      title="Criar Grupo de Contas"
      subtitle="Vincule subcontas (caixinhas, metas) a uma conta mãe principal"
      maxWidth="md"
      headerColor="#3B82F6"
    >
      <div className="space-y-4">
        {/* Escolha da Conta Mãe */}
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-slate-300">
            Selecione a Conta Mãe (Grupo Principal):
          </label>
          <div className="grid grid-cols-1 gap-2">
            {activeAccounts
              .filter((a) => !a.parentAccountId || a.id === selectedParentId)
              .map((acc) => (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => setSelectedParentId(acc.id)}
                  className={`p-3 rounded-xl border text-left flex items-center justify-between cursor-pointer transition ${
                    selectedParentId === acc.id
                      ? 'bg-[#1877F2]/20 border-[#1877F2] ring-1 ring-[#1877F2]'
                      : 'bg-black/20 border-white/10 hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <div
                      className="w-8 h-8 rounded-full flex items-center justify-center text-white shrink-0 shadow-sm"
                      style={{ backgroundColor: acc.color }}
                    >
                      <DynamicIcon name={acc.icon} size={15} />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-white">{acc.name}</div>
                      <div className="text-[10px] text-slate-400">
                        {acc.owner === 'both' ? 'Casal' : 'Individual'}
                      </div>
                    </div>
                  </div>
                  {selectedParentId === acc.id && (
                    <span className="text-xs font-bold text-[#60A5FA] flex items-center gap-1">
                      <Check size={14} />
                      Conta Mãe
                    </span>
                  )}
                </button>
              ))}
          </div>
        </div>

        {/* Seleção de Subcontas Vinculadas */}
        {parentAccount && (
          <div className="space-y-2 pt-2 border-t border-white/10">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-300">
                Selecione as subcontas vinculadas a {parentAccount.name}:
              </label>
              <span className="text-[11px] text-[#60A5FA] font-bold">
                {selectedChildIds.length} {selectedChildIds.length === 1 ? 'vinculada' : 'vinculadas'}
              </span>
            </div>

            <div className="space-y-1.5 max-h-[35vh] overflow-y-auto pr-1">
              {candidateChildren.map((acc) => {
                const isChecked = selectedChildIds.includes(acc.id);

                return (
                  <label
                    key={acc.id}
                    className={`p-2.5 rounded-xl border flex items-center justify-between cursor-pointer select-none transition ${
                      isChecked
                        ? 'bg-purple-500/15 border-purple-500/40 text-purple-200'
                        : 'bg-black/20 border-white/10 text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <AppCheckbox
                        checked={isChecked}
                        onChange={() => toggleChild(acc.id)}
                        color="#8B5CF6"
                      />
                      <div
                        className="w-7 h-7 rounded-full flex items-center justify-center text-white shrink-0 shadow-sm"
                        style={{ backgroundColor: acc.color }}
                      >
                        <DynamicIcon name={acc.icon} size={13} />
                      </div>
                      <span className="text-xs font-bold truncate">{acc.name}</span>
                    </div>

                    {acc.parentAccountId && acc.parentAccountId !== selectedParentId && (
                      <span className="text-[10px] text-slate-500">
                        (Moverá de outro grupo)
                      </span>
                    )}
                  </label>
                );
              })}
            </div>
          </div>
        )}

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
            onClick={handleSave}
            disabled={!selectedParentId}
            className="px-5 py-2.5 rounded-xl btn-vivid-blue text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Check size={14} />
            <span>Salvar Grupo</span>
          </button>
        </div>
      </div>
    </AppModal>
  );
}
