import { useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  CreditCard as CardIcon,
  LayoutDashboard,
  LayoutGrid,
  ListOrdered,
  LogOut,
  Moon,
  Plus,
  Sun,
} from 'lucide-react';
import { BottomSheet } from './ui/BottomSheet';
import { AppSwitch } from './ui/AppSwitch';
import type { PlusConfig } from '../lib/topbarConfig';

export interface MobileNavItem {
  id: string;
  label: string;
  icon: LucideIcon;
  badge?: number;
}

const PRIMARY: MobileNavItem[] = [
  { id: 'dashboard', label: 'Resumo', icon: LayoutDashboard },
  { id: 'transactions', label: 'Transações', icon: ListOrdered },
];
const SECONDARY: MobileNavItem[] = [{ id: 'cards', label: 'Cartões', icon: CardIcon }];

/**
 * Barra de abas do celular (padrão iOS): Resumo, Transações, "+", Cartões e Mais.
 * O "+" é o mesmo da seção atual: abre direto ou mostra uma folha com as opções.
 * "Mais" reúne as outras telas, o tema e a saída da conta.
 */
export function MobileTabBar({
  activeTab,
  onNavigate,
  plus,
  onRunAction,
  moreItems,
  theme,
  onToggleTheme,
  onLogout,
}: {
  activeTab: string;
  onNavigate: (tab: string) => void;
  plus?: PlusConfig;
  onRunAction: (id: string) => void;
  moreItems: MobileNavItem[];
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onLogout: () => void;
}) {
  const [plusOpen, setPlusOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreActive = moreItems.some((i) => i.id === activeTab);
  const moreBadge = moreItems.reduce((s, i) => s + (i.badge || 0), 0);

  const tab = (item: MobileNavItem) => {
    const active = activeTab === item.id;
    const Icon = item.icon;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => onNavigate(item.id)}
        aria-current={active ? 'page' : undefined}
        className={`mf-press flex-1 h-full flex flex-col items-center justify-center gap-1 cursor-pointer ${
          active ? 'text-[#1877F2] dark:text-[#5B9DF8]' : 'text-slate-400 dark:text-slate-500'
        }`}
      >
        <Icon size={23} strokeWidth={active ? 2.3 : 1.9} />
        <span className="text-[10.5px] font-semibold leading-none">{item.label}</span>
      </button>
    );
  };

  const handlePlus = () => {
    if (!plus) return;
    if (plus.directActionId) onRunAction(plus.directActionId);
    else setPlusOpen(true);
  };

  return (
    <>
      <nav
        aria-label="Navegação principal"
        className="mf-tabbar lg:hidden fixed inset-x-0 bottom-0 z-40"
        style={{ paddingBottom: 'var(--safe-bottom)', paddingLeft: 'var(--safe-left)', paddingRight: 'var(--safe-right)' }}
      >
        <div className="flex items-stretch h-[var(--tabbar-h)] max-w-xl mx-auto px-1">
          {PRIMARY.map(tab)}

          <div className="flex-1 flex items-center justify-center">
            <button
              type="button"
              onClick={handlePlus}
              disabled={!plus}
              aria-label={plus?.title || 'Novo'}
              title={plus?.title}
              className="mf-press w-[52px] h-[52px] -mt-1 rounded-full flex items-center justify-center text-white cursor-pointer disabled:opacity-40 transition-[background-color,box-shadow] duration-300"
              style={{
                backgroundColor: plus?.color || '#1877F2',
                boxShadow: `0 6px 18px ${(plus?.color || '#1877F2')}55`,
              }}
            >
              <Plus
                size={26}
                strokeWidth={2.4}
                className="transition-transform duration-300"
                style={{ transform: plusOpen ? 'rotate(135deg)' : undefined }}
              />
            </button>
          </div>

          {SECONDARY.map(tab)}

          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-current={moreActive ? 'page' : undefined}
            className={`mf-press relative flex-1 h-full flex flex-col items-center justify-center gap-1 cursor-pointer ${
              moreActive ? 'text-[#1877F2] dark:text-[#5B9DF8]' : 'text-slate-400 dark:text-slate-500'
            }`}
          >
            <LayoutGrid size={23} strokeWidth={moreActive ? 2.3 : 1.9} />
            <span className="text-[10.5px] font-semibold leading-none">Mais</span>
            {moreBadge > 0 && (
              <span className="absolute top-2 left-1/2 ml-2 min-w-4 h-4 px-1 rounded-full bg-[#D94332] text-white text-[9px] font-bold flex items-center justify-center">
                {moreBadge}
              </span>
            )}
          </button>
        </div>
      </nav>

      {/* "+": opções da seção atual */}
      <BottomSheet open={plusOpen} onClose={() => setPlusOpen(false)} title={plus?.title}>
        <div className="grid grid-cols-2 gap-2.5 px-1 pt-2 pb-2">
          {(plus?.items || []).map((item) => {
            const Icon = item.icon || Plus;
            return (
              <button
                key={item.id}
                type="button"
                disabled={item.pending}
                onClick={() => {
                  setPlusOpen(false);
                  onRunAction(item.id);
                }}
                className="btn-square mf-press flex flex-col items-start gap-3 p-4 rounded-[20px] bg-slate-100 dark:bg-[var(--bg-elevated)] text-left cursor-pointer disabled:opacity-40"
              >
                <span
                  className="mf-icon w-11 h-11 rounded-full flex items-center justify-center text-white"
                  style={{ backgroundColor: item.iconColor || '#1877F2' }}
                >
                  <Icon size={21} />
                </span>
                <span className="text-[15px] font-semibold text-slate-900 dark:text-white">{item.label}</span>
              </button>
            );
          })}
        </div>
      </BottomSheet>

      {/* "Mais": outras telas, tema e sair */}
      <BottomSheet open={moreOpen} onClose={() => setMoreOpen(false)} title="Mais">
        <div className="grid grid-cols-3 gap-2.5 px-1 pt-2">
          {moreItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onNavigate(item.id);
                }}
                className={`btn-square mf-press relative flex flex-col items-center justify-center gap-2 py-4 px-1 rounded-[20px] cursor-pointer ${
                  active ? 'bg-[#1877F2]/12 dark:bg-[#1877F2]/20' : 'bg-slate-100 dark:bg-[var(--bg-elevated)]'
                }`}
              >
                <Icon size={24} className={active ? 'text-[#1877F2] dark:text-[#5B9DF8]' : 'text-slate-600 dark:text-slate-300'} />
                <span
                  className={`text-[12.5px] font-semibold text-center leading-tight ${
                    active ? 'text-[#1877F2] dark:text-[#5B9DF8]' : 'text-slate-800 dark:text-slate-100'
                  }`}
                >
                  {item.label}
                </span>
                {item.badge ? (
                  <span className="absolute top-2 right-2 min-w-5 h-5 px-1 rounded-full bg-[#D94332] text-white text-[10px] font-bold flex items-center justify-center">
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="mt-3 mx-1 rounded-[20px] bg-slate-100 dark:bg-[var(--bg-elevated)] divide-y divide-slate-200/70 dark:divide-white/5">
          <div className="flex items-center justify-between gap-3 px-4 py-3.5">
            <span className="flex items-center gap-3 text-[15px] font-medium text-slate-900 dark:text-white">
              {theme === 'dark' ? <Moon size={19} className="text-[#5B9DF8]" /> : <Sun size={19} className="text-[#F0B400]" />}
              Modo escuro
            </span>
            <AppSwitch checked={theme === 'dark'} onChange={onToggleTheme} color="#1877F2" />
          </div>
          <button
            type="button"
            onClick={() => {
              setMoreOpen(false);
              onLogout();
            }}
            className="btn-square w-full flex items-center gap-3 px-4 py-3.5 text-[15px] font-medium text-[#D94332] cursor-pointer"
          >
            <LogOut size={19} />
            Sair da conta
          </button>
        </div>
      </BottomSheet>
    </>
  );
}
