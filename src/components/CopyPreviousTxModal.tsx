import { useEffect, useState } from 'react';
import { parseISO, format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { AppModal } from './ui/AppModal';
import { AppCheckbox } from './ui/AppCheckbox';
import { formatCurrency } from '../lib/financeUtils';
import { BankAccount, Category, CreditCard, TagItem, Transaction } from '../types/finance';

/** Dados de um lançamento anterior que podem ser copiados para o novo. */
export type CopyField = 'amount' | 'category' | 'payment' | 'tags' | 'notes' | 'recurrence' | 'dueDay';

const STORAGE_KEY = 'kofre_copy_tx_fields';
const DEFAULT_FIELDS: CopyField[] = ['amount', 'category', 'payment', 'tags', 'notes'];

function loadFields(): CopyField[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as CopyField[];
  } catch {
    /* usa o padrão */
  }
  return DEFAULT_FIELDS;
}

interface Props {
  source: Transaction | null;
  onClose: () => void;
  onApply: (source: Transaction, fields: CopyField[]) => void;
  categories: Category[];
  accounts: BankAccount[];
  cards: CreditCard[];
  tags: TagItem[];
}

/** Pergunta quais dados do lançamento anterior o novo lançamento deve manter. */
export function CopyPreviousTxModal({ source, onClose, onApply, categories, accounts, cards, tags }: Props) {
  const [fields, setFields] = useState<CopyField[]>(loadFields);
  useEffect(() => {
    if (source) setFields(loadFields());
  }, [source]);

  // Mantém o último lançamento visível enquanto o modal fecha
  const [shown, setShown] = useState<Transaction | null>(source);
  useEffect(() => {
    if (source) setShown(source);
  }, [source]);
  const tx = source || shown;

  const toggle = (f: CopyField, on: boolean) =>
    setFields((prev) => (on ? [...new Set([...prev, f])] : prev.filter((x) => x !== f)));

  const options: Array<{ key: CopyField; label: string; detail: string }> = [];
  if (tx) {
    const name = (id?: string) => categories.find((c) => c.id === id)?.name;
    const isCard = tx.paymentMethod === 'credit_card';
    const category = [name(tx.categoryId), name(tx.subcategoryId)].filter(Boolean).join(' › ');
    const payment = isCard
      ? cards.find((c) => c.id === tx.cardId)?.name
      : tx.type === 'transfer'
      ? [accounts.find((a) => a.id === tx.accountId)?.name, accounts.find((a) => a.id === tx.destinationAccountId)?.name]
          .filter(Boolean)
          .join(' → ')
      : accounts.find((a) => a.id === tx.accountId)?.name;
    const tagNames = (tx.tags || []).map((id) => tags.find((t) => t.id === id)?.name).filter(Boolean).join(', ');
    const recurrence =
      tx.recurrenceType === 'installment'
        ? `Parcelada em ${tx.totalInstallments || 2}x`
        : tx.recurrenceType === 'fixed'
        ? 'Fixa (repete todo mês)'
        : '';

    options.push({ key: 'amount', label: 'Valor', detail: formatCurrency(tx.amount) });
    if (category) options.push({ key: 'category', label: 'Categoria', detail: category });
    if (payment) options.push({ key: 'payment', label: isCard ? 'Cartão' : 'Conta', detail: payment });
    if (tagNames) options.push({ key: 'tags', label: 'Tags', detail: tagNames });
    if (tx.notes) options.push({ key: 'notes', label: 'Observação', detail: tx.notes });
    if (recurrence) options.push({ key: 'recurrence', label: 'Repetição', detail: recurrence });
    if (!isCard) {
      const day = parseISO(tx.dueDate).getDate();
      options.push({ key: 'dueDay', label: 'Dia do vencimento', detail: `Dia ${day}, no mês do novo lançamento` });
    }
  }

  const selected = options.filter((o) => fields.includes(o.key)).map((o) => o.key);

  const apply = () => {
    if (!tx) return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(fields));
    onApply(tx, selected);
  };

  const lastDate = tx ? format(parseISO(tx.dueDate), "d 'de' MMM 'de' yyyy", { locale: ptBR }) : '';

  return (
    <AppModal
      isOpen={Boolean(source)}
      onClose={onClose}
      title="Usar lançamento anterior"
      subtitle={tx ? `${tx.description.replace(/\s*\(\d+\/\d+\)$/, '')} · ${lastDate}` : undefined}
      maxWidth="sm"
    >
      <div className="space-y-4">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Marque o que o novo lançamento deve manter. As datas continuam as do lançamento novo.
        </p>
        <div className="space-y-1">
          {options.map((o) => (
            <div key={o.key} className="rounded-xl px-3 py-2 hover:bg-slate-100 dark:hover:bg-white/5">
              <AppCheckbox
                checked={fields.includes(o.key)}
                onChange={(v) => toggle(o.key, v)}
                label={o.label}
                description={o.detail}
                className="w-full"
              />
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={() => setFields(selected.length === options.length ? [] : options.map((o) => o.key))}
            className="text-xs font-bold text-[#1877F2] dark:text-[#60A5FA] cursor-pointer hover:underline"
          >
            {selected.length === options.length ? 'Desmarcar tudo' : 'Marcar tudo'}
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-full text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
            >
              Só o nome
            </button>
            <button
              type="button"
              onClick={apply}
              className="px-4 py-2 rounded-full text-xs font-bold text-white bg-[#1877F2] hover:brightness-110 cursor-pointer"
              style={{ backgroundColor: '#1877F2' }}
            >
              Usar dados
            </button>
          </div>
        </div>
      </div>
    </AppModal>
  );
}
