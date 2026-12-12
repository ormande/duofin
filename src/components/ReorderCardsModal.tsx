import { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { CreditCard } from '../types/finance';
import { sortCards } from '../lib/cardOrder';
import { AppModal } from './ui/AppModal';
import { CardIssuerLogo } from './ui/CardPicker';

interface ReorderCardsModalProps {
  isOpen: boolean;
  onClose: () => void;
  cards: CreditCard[];
  onSave: (cards: CreditCard[]) => void;
}

/** "Ordenar": define a ordem dos cartões ativos (os arquivados mantêm a deles). */
export function ReorderCardsModal({ isOpen, onClose, cards, onSave }: ReorderCardsModalProps) {
  const [list, setList] = useState<CreditCard[]>([]);
  useEffect(() => {
    if (isOpen) setList(sortCards(cards.filter((c) => !c.archivedAt)));
  }, [isOpen, cards]);

  const move = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= list.length) return;
    const copy = [...list];
    [copy[index], copy[target]] = [copy[target], copy[index]];
    setList(copy);
  };

  const sortAlpha = () => setList([...list].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')));

  const arrow =
    'w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-200 dark:hover:bg-white/10 cursor-pointer transition disabled:opacity-30 disabled:cursor-not-allowed';

  return (
    <AppModal
      isOpen={isOpen}
      onClose={onClose}
      title="Ordenar cartões"
      subtitle="Ordem em que os cartões aparecem na lista"
      maxWidth="md"
      headerRight={
        <button
          type="button"
          onClick={() => {
            const ordered = list.map((c, i) => ({ ...c, sortOrder: (i + 1) * 1000 }));
            const archived = cards.filter((c) => c.archivedAt);
            onSave([...ordered, ...archived]);
            onClose();
          }}
          className="px-4 py-1.5 rounded-full bg-[#1877F2] hover:bg-[#1466d8] text-white text-sm font-bold cursor-pointer transition"
        >
          Salvar
        </button>
      }
    >
      <div className="space-y-3">
        <div className="flex justify-end">
          <button type="button" onClick={sortAlpha} className="text-xs font-semibold text-[#1877F2] hover:underline cursor-pointer">
            Ordem alfabética
          </button>
        </div>
        <div className="space-y-1.5">
          {list.map((card, i) => (
            <div
              key={card.id}
              className="flex items-center gap-3 px-3 py-2 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-black/10"
            >
              <span className="text-xs font-bold text-slate-400 w-4 text-center">{i + 1}</span>
              <CardIssuerLogo card={card} size={32} />
              <span className="flex-1 min-w-0 text-sm font-semibold text-slate-900 dark:text-white truncate">{card.name}</span>
              <button type="button" className={arrow} disabled={i === 0} onClick={() => move(i, -1)} title="Subir">
                <ChevronUp size={17} />
              </button>
              <button type="button" className={arrow} disabled={i === list.length - 1} onClick={() => move(i, 1)} title="Descer">
                <ChevronDown size={17} />
              </button>
            </div>
          ))}
          {list.length === 0 && <p className="text-sm text-slate-500 text-center py-6">Nenhum cartão ativo.</p>}
        </div>
      </div>
    </AppModal>
  );
}
