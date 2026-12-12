import { useEffect, useState } from 'react';
import { DEFAULT_STATEMENT_PREFS, STATEMENT_PREF_LABELS, StatementPrefs } from '../lib/statementPrefs';
import { AppModal } from './ui/AppModal';
import { AppCheckbox } from './ui/AppCheckbox';

interface StatementSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  prefs: StatementPrefs;
  onSave: (prefs: StatementPrefs) => void;
}

/** "Configurar extrato": o que aparece no Extrato e como o saldo do dia é calculado. */
export function StatementSettingsModal({ isOpen, onClose, prefs, onSave }: StatementSettingsModalProps) {
  const [draft, setDraft] = useState(prefs);
  useEffect(() => {
    if (isOpen) setDraft(prefs);
  }, [isOpen, prefs]);

  const noneVisible = !draft.showPaid && !draft.showPending;

  return (
    <AppModal
      isOpen={isOpen}
      onClose={onClose}
      title="Configurar extrato"
      maxWidth="md"
      headerRight={
        <button
          type="button"
          disabled={noneVisible}
          onClick={() => {
            onSave(draft);
            onClose();
          }}
          className="px-4 py-1.5 rounded-full bg-[#1877F2] hover:bg-[#1466d8] text-white text-sm font-bold cursor-pointer transition disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Salvar
        </button>
      }
    >
      <div className="space-y-1">
        {STATEMENT_PREF_LABELS.map(({ key, label }) => (
          <div key={key} className="px-2 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/5">
            <AppCheckbox
              checked={draft[key]}
              onChange={(v) => setDraft({ ...draft, [key]: v })}
              label={label}
              className="w-full"
              labelClassName="text-sm text-slate-800 dark:text-slate-100"
            />
          </div>
        ))}
        {noneVisible && (
          <p className="text-xs text-[#D94332] px-2 pt-1">Marque efetivadas, pendentes ou as duas.</p>
        )}
        <div className="pt-3">
          <button
            type="button"
            onClick={() => setDraft({ ...DEFAULT_STATEMENT_PREFS })}
            className="text-xs font-semibold text-[#1877F2] hover:underline cursor-pointer px-2"
          >
            Restaurar padrão
          </button>
        </div>
      </div>
    </AppModal>
  );
}
