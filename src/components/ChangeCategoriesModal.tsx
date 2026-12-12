import { useEffect, useMemo, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { ArrowDown } from 'lucide-react';
import { Category, Transaction, WorkspaceData } from '../types/finance';
import { AppModal } from './ui/AppModal';
import { AppSelect, SelectOption } from './ui/AppSelect';

interface ChangeCategoriesModalProps {
  isOpen: boolean;
  onClose: () => void;
  workspace: WorkspaceData;
  type: 'expense' | 'income';
  selectedMonth: string;
  dateFilterMode: 'dueDate' | 'registrationDate';
  /** Recebe os ids das transações e a categoria/subcategoria de destino. */
  onApply: (ids: string[], categoryId: string, subcategoryId: string | undefined) => void;
}

const ANY_SUB = '__any__';
const NO_SUB = '__none__';

function txMonth(tx: Transaction, dateFilterMode: 'dueDate' | 'registrationDate') {
  if (tx.paymentMethod === 'credit_card' && tx.invoiceMonth && dateFilterMode === 'dueDate') return tx.invoiceMonth;
  return (dateFilterMode === 'dueDate' ? tx.dueDate : tx.registrationDate).slice(0, 7);
}

const toOption = (c: Category): SelectOption => ({ value: c.id, label: c.name, icon: c.icon, color: c.color });

/** "Alterar categorias": move em massa os lançamentos de uma categoria para outra. */
export function ChangeCategoriesModal({
  isOpen,
  onClose,
  workspace,
  type,
  selectedMonth,
  dateFilterMode,
  onApply,
}: ChangeCategoriesModalProps) {
  const parents = useMemo(
    () =>
      workspace.categories
        .filter((c) => c.type === type && !c.parentId)
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
    [workspace.categories, type]
  );
  const childrenOf = (id: string) =>
    workspace.categories
      .filter((c) => c.parentId === id)
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

  const [fromCat, setFromCat] = useState('');
  const [fromSub, setFromSub] = useState(ANY_SUB);
  const [toCat, setToCat] = useState('');
  const [toSub, setToSub] = useState(NO_SUB);
  const [scope, setScope] = useState<'month' | 'all'>('month');

  // Reabre sempre limpo, já na primeira categoria do tipo.
  useEffect(() => {
    if (!isOpen) return;
    setFromCat(parents[0]?.id || '');
    setFromSub(ANY_SUB);
    setToCat(parents[0]?.id || '');
    setToSub(NO_SUB);
    setScope('month');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, type]);

  const matches = useMemo(() => {
    if (!fromCat) return [];
    return workspace.transactions.filter((tx) => {
      if (tx.type !== type || tx.categoryId !== fromCat) return false;
      if (fromSub === NO_SUB && tx.subcategoryId) return false;
      if (fromSub !== ANY_SUB && fromSub !== NO_SUB && tx.subcategoryId !== fromSub) return false;
      return scope === 'all' || txMonth(tx, dateFilterMode) === selectedMonth;
    });
  }, [workspace.transactions, type, fromCat, fromSub, scope, selectedMonth, dateFilterMode]);

  const destSub = toSub === NO_SUB ? undefined : toSub;
  // Nada a fazer quando todos já estão no destino.
  const toChange = matches.filter((tx) => tx.categoryId !== toCat || (tx.subcategoryId || undefined) !== destSub);
  const sameAsOrigin = fromCat === toCat && fromSub === toSub;

  const fromSubOptions: SelectOption[] = [
    { value: ANY_SUB, label: 'Todas as subcategorias' },
    { value: NO_SUB, label: 'Sem subcategoria' },
    ...childrenOf(fromCat).map(toOption),
  ];
  const toSubOptions: SelectOption[] = [{ value: NO_SUB, label: 'Sem subcategoria' }, ...childrenOf(toCat).map(toOption)];
  const monthName = format(parseISO(`${selectedMonth}-01`), "MMMM 'de' yyyy", { locale: ptBR });
  const monthLabel = monthName.charAt(0).toUpperCase() + monthName.slice(1);

  const box = 'rounded-2xl border border-slate-200 dark:border-white/10 p-4 space-y-3';
  const legend = 'text-[11px] font-bold uppercase tracking-wide text-slate-400';
  const scopeBtn = (active: boolean) =>
    `flex-1 py-2 rounded-xl text-xs font-bold cursor-pointer transition ${
      active
        ? 'bg-[#1877F2]/10 text-[#1877F2] ring-1 ring-[#1877F2]/40'
        : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5'
    }`;

  return (
    <AppModal isOpen={isOpen} onClose={onClose} title="Alterar categorias" maxWidth="md">
      <div className="space-y-4">
        <div className="flex gap-2 rounded-2xl bg-slate-50 dark:bg-black/20 p-1">
          <button type="button" className={scopeBtn(scope === 'month')} onClick={() => setScope('month')}>
            {monthLabel}
          </button>
          <button type="button" className={scopeBtn(scope === 'all')} onClick={() => setScope('all')}>
            Todos os meses
          </button>
        </div>

        <div className={box}>
          <div className={legend}>Origem</div>
          <AppSelect
            label="Categoria"
            value={fromCat}
            onChange={(v) => {
              setFromCat(v);
              setFromSub(ANY_SUB);
            }}
            options={parents.map(toOption)}
            searchable
          />
          <AppSelect label="Subcategoria" value={fromSub} onChange={setFromSub} options={fromSubOptions} />
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Lançamentos encontrados: <strong className="text-slate-800 dark:text-slate-100">{matches.length}</strong>
          </div>
        </div>

        <div className="flex justify-center text-slate-400">
          <ArrowDown size={18} />
        </div>

        <div className={box}>
          <div className={legend}>Destino</div>
          <AppSelect
            label="Categoria"
            value={toCat}
            onChange={(v) => {
              setToCat(v);
              setToSub(NO_SUB);
            }}
            options={parents.map(toOption)}
            searchable
          />
          <AppSelect label="Subcategoria" value={toSub} onChange={setToSub} options={toSubOptions} />
        </div>

        <button
          type="button"
          disabled={toChange.length === 0 || sameAsOrigin}
          onClick={() => {
            onApply(
              toChange.map((tx) => tx.id),
              toCat,
              destSub
            );
            onClose();
          }}
          className={`w-full py-3 rounded-2xl text-sm font-bold text-white transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 ${
            type === 'expense' ? 'bg-[#D94332] hover:bg-[#c23a2b]' : 'bg-[#109868] hover:bg-[#0d8559]'
          }`}
        >
          {toChange.length > 0 && !sameAsOrigin
            ? `Alterar ${toChange.length} ${toChange.length === 1 ? 'lançamento' : 'lançamentos'}`
            : 'Nada para alterar'}
        </button>
      </div>
    </AppModal>
  );
}
