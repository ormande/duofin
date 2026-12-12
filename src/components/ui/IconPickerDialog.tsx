import { matchesSearch } from '../../lib/search';
import { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { AppModal } from './AppModal';
import { DynamicIcon, ICON_CATALOG } from '../../lib/icons';

interface IconPickerDialogProps {
  isOpen: boolean;
  onClose: () => void;
  currentIcon: string;
  /** Cor da categoria: o ícone escolhido aparece sempre nela, como vai ficar no app */
  color: string;
  onSelectIcon: (icon: string) => void;
  title?: string;
}

/**
 * Escolha de ícone com a cor real da categoria:
 * - prévia no topo igual ao ícone final;
 * - na grade, os ícones ficam neutros e só o escolhido aparece na cor da categoria.
 */
export function IconPickerDialog({
  isOpen,
  onClose,
  currentIcon,
  color,
  onSelectIcon,
  title = 'Escolher ícone',
}: IconPickerDialogProps) {
  const [selected, setSelected] = useState(currentIcon);
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (isOpen) {
      setSelected(currentIcon);
      setSearch('');
    }
  }, [isOpen, currentIcon]);

  const groups = useMemo(() => {
    const term = search.trim().toLowerCase();
    const map = new Map<string, string[]>();
    Object.entries(ICON_CATALOG).forEach(([key, info]) => {
      if (term && !matchesSearch(term, info.label, info.group, key)) {
        return;
      }
      map.set(info.group, [...(map.get(info.group) || []), key]);
    });
    return Array.from(map.entries());
  }, [search]);

  const confirm = () => {
    onSelectIcon(selected);
    onClose();
  };

  return (
    <AppModal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      maxWidth="md"
      headerRight={
        <button
          type="button"
          onClick={confirm}
          className="px-4 py-1.5 rounded-full text-xs font-bold text-white bg-[#1877F2] shadow-sm cursor-pointer hover:brightness-110 transition"
        >
          Confirmar
        </button>
      }
    >
      <div className="space-y-4">
        {/* Prévia: exatamente como o ícone vai aparecer */}
        <div className="flex items-center gap-3">
          <span
            className="mf-icon w-12 h-12 rounded-full flex items-center justify-center shrink-0"
            style={{ backgroundColor: color }}
          >
            <DynamicIcon name={selected} size={22} />
          </span>
          <div className="min-w-0">
            <div className="mf-label">Ícone escolhido</div>
            <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
              {ICON_CATALOG[selected]?.label || 'Nenhum'}
            </div>
          </div>
        </div>

        <div className="relative">
          <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar ícone..."
            className="w-full mf-input rounded-full pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-white placeholder-slate-400"
          />
        </div>

        <div className="max-h-[50vh] overflow-y-auto space-y-4 pr-1">
          {groups.length === 0 && (
            <div className="py-6 text-center text-sm text-slate-400">Nenhum ícone encontrado</div>
          )}
          {groups.map(([group, keys]) => (
            <div key={group}>
              <div className="mf-label mb-2">{group}</div>
              <div className="grid grid-cols-6 sm:grid-cols-8 gap-2">
                {keys.map((key) => {
                  const active = key === selected;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSelected(key)}
                      onDoubleClick={() => {
                        onSelectIcon(key);
                        onClose();
                      }}
                      title={ICON_CATALOG[key].label}
                      aria-pressed={active}
                      className={`btn-square aspect-square rounded-full flex items-center justify-center cursor-pointer transition ${
                        active
                          ? 'mf-icon scale-110'
                          : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10'
                      }`}
                      style={active ? { backgroundColor: color } : undefined}
                    >
                      <DynamicIcon name={key} size={18} />
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </AppModal>
  );
}
