import React, { useEffect, useRef, useState } from 'react';
import { Collapse, Pop, useIsMobile } from '../lib/motion';
import { BottomSheet } from './ui/BottomSheet';
import { useDismissLayer } from '../lib/useDismissLayer';
import { format, addMonths, subMonths, parseISO } from 'date-fns';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Menu,
  MoreVertical,
  Pencil,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { formatMonthLabel, formatMonthNameOnly } from '../lib/financeUtils';
import type { MenuEntry, MenuNode, TopbarConfig } from '../lib/topbarConfig';
import { AppSwitch } from './ui/AppSwitch';

/** Contexto que o App fornece para resolver estado e ações dos itens do menu. */
export interface TopbarMenuContext {
  run: (id: string) => void;
  checked: (id: string) => boolean;
  /** Texto secundário de um item (ex.: "Vencimento") */
  detail?: (id: string) => string | undefined;
}

interface TopbarProps {
  config: TopbarConfig;
  /** Identifica a seção/sub-aba atual; ao mudar, os menus abertos são fechados */
  configKey: string;
  selectedMonth: string;
  onChangeMonth: (month: string) => void;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  menu: TopbarMenuContext;
  /** Estado do switch da pílula (toggle) */
  toggleChecked: boolean;
  onToggleChange: (id: string, value: boolean) => void;
  onOpenSidebar: () => void;
  onOpenProfile: () => void;
  /** Botão de editar no modo detalhe (omitido quando o usuário não pode editar) */
  onEdit?: () => void;
  onBack?: () => void;
  /** Título grande da seção na barra do celular */
  sectionTitle?: string;
  isSidebarCollapsed: boolean;
  member: { name: string; avatarColor?: string };
}

const ROUND_BTN =
  'w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center transition cursor-pointer shadow-sm shrink-0';
const SOFT_BTN =
  'bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900 border border-slate-200/80 dark:bg-[var(--mf-options)] dark:hover:bg-[var(--mf-options-hover)] dark:text-white dark:border-transparent';
const SOFT_BTN_ACTIVE =
  'bg-slate-200 text-slate-900 shadow-[0_2px_8px_rgba(15,23,42,0.18)] dark:bg-[var(--mf-options)] dark:text-white';

const MENU_PANEL =
  'absolute right-0 top-12 z-40 rounded-2xl bg-white dark:bg-[var(--bg-surface)] border border-slate-200 dark:border-white/15 shadow-2xl p-1.5 space-y-0.5 text-xs text-left';
const ITEM_BASE =
  'w-full px-3 py-2 rounded-full flex items-center gap-2.5 font-medium text-left transition';
const ITEM_ENABLED =
  'text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer';
const ITEM_DISABLED = 'text-slate-400 dark:text-slate-500 opacity-60 cursor-not-allowed';

function MenuCheckbox({ checked }: { checked: boolean }) {
  return (
    <span
      className={`w-[15px] h-[15px] rounded-[4px] border flex items-center justify-center shrink-0 transition-all duration-150 ${
        checked
          ? 'bg-[#1877F2] border-[#1877F2] text-white'
          : 'border-slate-300 dark:border-white/25 bg-white dark:bg-white/5'
      }`}
    >
      {checked && (
        <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
          <path d="M1.5 5.2L4 7.5L8.5 2.5" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </span>
  );
}

function MenuItem({
  entry,
  menu,
  onClose,
}: {
  entry: MenuEntry;
  menu: TopbarMenuContext;
  onClose: () => void;
}) {
  const [subOpen, setSubOpen] = useState(false);
  const disabled = Boolean(entry.pending);
  const Icon = entry.icon;
  const detail = menu.detail?.(entry.id);

  const content = (
    <>
      {entry.checkbox && <MenuCheckbox checked={menu.checked(entry.id)} />}
      {Icon && entry.iconColor && (
        <span
          className="mf-icon w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-white on-vivid"
          style={{ backgroundColor: entry.iconColor }}
        >
          <Icon size={14} />
        </span>
      )}
      <span className="flex-1 min-w-0 flex flex-col">
        <span className={entry.danger ? 'text-rose-600 dark:text-rose-400' : ''}>{entry.label}</span>
        {detail && (
          <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400 capitalize">
            {detail}
          </span>
        )}
      </span>
      {entry.children && <ChevronRight size={13} className="text-slate-400 shrink-0" />}
    </>
  );

  if (entry.children) {
    return (
      <div
        className="relative"
        onMouseEnter={() => setSubOpen(true)}
        onMouseLeave={() => setSubOpen(false)}
      >
        <button
          type="button"
          onClick={() => setSubOpen((v) => !v)}
          className={`${ITEM_BASE} ${ITEM_ENABLED}`}
        >
          {content}
        </button>
        <Pop
          open={subOpen}
          origin="top right"
          className="absolute right-full top-0 mr-1 w-52 rounded-2xl bg-white dark:bg-[var(--bg-surface)] border border-slate-200 dark:border-white/15 shadow-2xl p-1.5 space-y-0.5 text-xs z-50"
        >
          {entry.children.map((child) => (
            <MenuItem key={child.id} entry={child} menu={menu} onClose={onClose} />
          ))}
        </Pop>
      </div>
    );
  }

  return (
    <button
      type="button"
      disabled={disabled}
      title={disabled ? 'Em breve' : undefined}
      onClick={() => {
        if (disabled) return;
        onClose();
        menu.run(entry.id);
      }}
      className={`${ITEM_BASE} ${disabled ? ITEM_DISABLED : ITEM_ENABLED}`}
    >
      {content}
    </button>
  );
}

function MenuList({
  nodes,
  menu,
  onClose,
  width,
  open,
}: {
  nodes: Array<MenuNode>;
  menu: TopbarMenuContext;
  onClose: () => void;
  width: string;
  open: boolean;
}) {
  return (
    <Pop open={open} onClick={(e) => e.stopPropagation()} className={`${MENU_PANEL} ${width}`}>
      {nodes.map((node, index) =>
        node === 'divider' ? (
          <div key={`div-${index}`} className="h-px bg-slate-200 dark:bg-white/10 my-1" />
        ) : (
          <MenuItem key={node.id} entry={node} menu={menu} onClose={onClose} />
        )
      )}
    </Pop>
  );
}

/** Item do menu ⋮ no celular: linha grande; submenus abrem logo abaixo. */
function SheetMenuItem({
  entry,
  menu,
  onClose,
  nested = false,
}: {
  entry: MenuEntry;
  menu: TopbarMenuContext;
  onClose: () => void;
  nested?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const Icon = entry.icon;
  const detail = menu.detail?.(entry.id);
  const disabled = Boolean(entry.pending);
  return (
    <div>
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          if (entry.children) return setOpen((v) => !v);
          if (!entry.checkbox) onClose();
          menu.run(entry.id);
        }}
        className={`btn-square w-full flex items-center gap-3 ${nested ? 'pl-11 pr-4 py-3' : 'px-4 py-3.5'} text-left cursor-pointer active:bg-slate-200/70 dark:active:bg-white/10 transition-colors ${
          disabled ? 'opacity-40' : ''
        }`}
      >
        {entry.checkbox && <MenuCheckbox checked={menu.checked(entry.id)} />}
        {Icon && entry.iconColor && (
          <span
            className="mf-icon w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-white on-vivid"
            style={{ backgroundColor: entry.iconColor }}
          >
            <Icon size={15} />
          </span>
        )}
        <span className="flex-1 min-w-0">
          <span
            className={`block text-[15px] ${nested ? 'font-normal' : 'font-medium'} ${
              entry.danger ? 'text-[#D94332]' : 'text-slate-900 dark:text-white'
            }`}
          >
            {entry.label}
          </span>
          {detail && <span className="block text-xs text-slate-500 dark:text-slate-400 capitalize">{detail}</span>}
        </span>
        {entry.children && (
          <ChevronRight
            size={17}
            className="text-slate-400 shrink-0 transition-transform duration-200"
            style={{ transform: open ? 'rotate(90deg)' : undefined }}
          />
        )}
      </button>
      {entry.children && (
        <Collapse open={open}>
          {entry.children.map((child) => (
            <SheetMenuItem key={child.id} entry={child} menu={menu} onClose={onClose} nested />
          ))}
        </Collapse>
      )}
    </div>
  );
}

/** Menu ⋮ no celular: folha de ações com grupos arredondados (divisores viram blocos). */
function SheetMenu({
  open,
  onClose,
  nodes,
  menu,
  title,
}: {
  open: boolean;
  onClose: () => void;
  nodes: MenuNode[];
  menu: TopbarMenuContext;
  title?: string;
}) {
  const groups: MenuEntry[][] = [[]];
  for (const node of nodes) {
    if (node === 'divider') groups.push([]);
    else groups[groups.length - 1].push(node);
  }
  return (
    <BottomSheet open={open} onClose={onClose} title={title}>
      <div className="space-y-2.5 pt-1 pb-1">
        {groups
          .filter((g) => g.length > 0)
          .map((group, i) => (
            <div
              key={i}
              className="mx-1 rounded-[18px] overflow-hidden bg-slate-100 dark:bg-[var(--bg-elevated)] divide-y divide-slate-200/70 dark:divide-white/5"
            >
              {group.map((entry) => (
                <SheetMenuItem key={entry.id} entry={entry} menu={menu} onClose={onClose} />
              ))}
            </div>
          ))}
      </div>
    </BottomSheet>
  );
}

function MonthPicker({
  selectedMonth,
  onChangeMonth,
  wide = false,
  compact = false,
}: {
  selectedMonth: string;
  onChangeMonth: (month: string) => void;
  /** Só o nome do mês (quando divide a linha com outra pílula) */
  compact?: boolean;
  /** Celular: ocupa a largura disponível, com setas maiores para o dedo */
  wide?: boolean;
}) {
  const shift = (delta: number) =>
    onChangeMonth(format(addMonths(parseISO(`${selectedMonth}-01`), delta), 'yyyy-MM'));
  const arrow = `${wide ? 'w-9 h-9 mf-press' : 'w-7 h-7'} rounded-full hover:bg-slate-200 dark:hover:bg-white/10 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer transition shrink-0`;

  if (wide) {
    return (
      <div className="flex-1 min-w-0 flex items-center justify-between bg-slate-200/70 dark:bg-white/[0.07] rounded-full p-0.5">
        <button type="button" onClick={() => shift(-1)} className={arrow} aria-label="Mês anterior">
          <ChevronLeft size={19} />
        </button>
        <span className="flex-1 min-w-0 text-[15px] font-semibold text-slate-900 dark:text-white text-center truncate capitalize select-none">
          {compact ? formatMonthNameOnly(selectedMonth) : formatMonthLabel(selectedMonth)}
        </span>
        <button type="button" onClick={() => shift(1)} className={arrow} aria-label="Próximo mês">
          <ChevronRight size={19} />
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-between w-[150px] sm:w-[170px] shrink-0 bg-slate-100 dark:bg-black/30 border border-slate-200 dark:border-white/10 rounded-full p-0.5 sm:p-1 shadow-sm">
      <button type="button" onClick={() => shift(-1)} className={arrow} title="Mês anterior">
        <ChevronLeft size={16} />
      </button>
      <span
        className="w-[88px] sm:w-[104px] text-xs sm:text-sm font-extrabold text-slate-800 dark:text-white text-center whitespace-nowrap select-none truncate"
        title={formatMonthLabel(selectedMonth)}
      >
        {formatMonthNameOnly(selectedMonth)}
      </span>
      <button type="button" onClick={() => shift(1)} className={arrow} title="Próximo mês">
        <ChevronRight size={16} />
      </button>
    </div>
  );
}

type OpenMenu = 'plus' | 'options' | null;

/**
 * Topbar única e dinâmica (padrão Minhas Finanças): cada seção define quais controles
 * aparecem (busca, mês, botões extras, "+" e "⋮") em `getTopbarConfig`.
 * No modo "detail" (detalhe do cartão) vira: ← | título central | mês, +, ✏️, ⋮.
 */
export function Topbar({
  config,
  configKey,
  selectedMonth,
  onChangeMonth,
  searchQuery,
  onSearchChange,
  menu,
  toggleChecked,
  onToggleChange,
  onOpenSidebar,
  onOpenProfile,
  onEdit,
  onBack,
  sectionTitle,
  isSidebarCollapsed,
  member,
}: TopbarProps) {
  const [openMenu, setOpenMenu] = useState<OpenMenu>(null);
  const isMobile = useIsMobile();
  const [sheetOpen, setSheetOpen] = useState(false);
  useEffect(() => setSheetOpen(false), [configKey]);
  const rootRef = useRef<HTMLDivElement>(null);

  // Fecha menus ao trocar de seção/modo
  useEffect(() => {
    setOpenMenu(null);
  }, [configKey]);

  // Fecha ao clicar fora (sem repassar o clique) ou pressionar Esc
  useDismissLayer(openMenu !== null, () => setOpenMenu(null), [rootRef]);

  const isDetail = config.mode === 'detail';
  const closeMenus = () => setOpenMenu(null);

  const plus = config.plus && (
    <div className="relative">
      <button
        type="button"
        title={config.plus.title}
        onClick={() => {
          if (config.plus?.directActionId) {
            closeMenus();
            menu.run(config.plus.directActionId);
          } else {
            setOpenMenu((prev) => (prev === 'plus' ? null : 'plus'));
          }
        }}
        className={`${ROUND_BTN} text-white on-vivid ${
          openMenu === 'plus' ? 'shadow-[0_4px_14px_rgba(0,0,0,0.30)] rotate-45' : 'hover:brightness-110'
        }`}
        style={{ backgroundColor: config.plus.color }}
      >
        <Plus size={18} className="transition-transform duration-200" />
      </button>
      {config.plus.items && (
        <MenuList open={openMenu === 'plus'} nodes={config.plus.items} menu={menu} onClose={closeMenus} width="w-56" />
      )}
    </div>
  );

  const options = config.options && config.options.length > 0 && (
    <div className="relative">
      <button
        type="button"
        title="Mais opções"
        onClick={() => setOpenMenu((prev) => (prev === 'options' ? null : 'options'))}
        className={`${ROUND_BTN} ${openMenu === 'options' ? SOFT_BTN_ACTIVE : SOFT_BTN}`}
      >
        <MoreVertical size={18} />
      </button>
      <MenuList open={openMenu === 'options'} nodes={config.options} menu={menu} onClose={closeMenus} width="w-72" />
    </div>
  );

  /* =========================================================
     CELULAR (estilo iOS)
     Linha 1: [←] título grande | extras, ✏️, ⋮, perfil
     Linha 2: mês (largura toda) + busca + pílula
     O "+" fica no centro da barra de abas embaixo.
     ========================================================= */
  if (isMobile) {
    const iconBtn =
      'mf-press w-9 h-9 rounded-full flex items-center justify-center shrink-0 cursor-pointer text-slate-700 dark:text-white bg-slate-200/70 dark:bg-white/[0.08]';
    const title = isDetail ? config.title : sectionTitle;
    const hasRow2 = config.month || config.search || config.toggle;
    return (
      <div ref={rootRef} className="w-full">
        <div className="flex items-center gap-2 h-11">
          {isDetail && (
            <button type="button" onClick={onBack} aria-label="Voltar" className={`${iconBtn} -ml-1`}>
              <ArrowLeft size={20} />
            </button>
          )}
          <h1
            className={`flex-1 min-w-0 truncate font-bold tracking-tight text-slate-900 dark:text-white ${
              isDetail ? 'text-[19px]' : 'text-[28px] leading-none'
            }`}
          >
            {title}
          </h1>

          {config.extraButtons.map((btn) => {
            const Icon = btn.icon;
            const isOn = menu.checked(btn.id);
            return (
              <button
                key={btn.id}
                type="button"
                disabled={btn.pending}
                aria-label={btn.label}
                aria-pressed={isOn || undefined}
                onClick={() => menu.run(btn.id)}
                className={`${iconBtn} ${isOn ? '!bg-[#1877F2] !text-white' : ''}`}
              >
                <Icon size={17} />
              </button>
            );
          })}
          {onEdit && (
            <button type="button" onClick={onEdit} aria-label="Editar" className={iconBtn}>
              <Pencil size={16} />
            </button>
          )}
          {config.options && config.options.length > 0 && (
            <button type="button" onClick={() => setSheetOpen(true)} aria-label="Mais opções" className={iconBtn}>
              <MoreVertical size={18} />
            </button>
          )}
          {!isDetail && (
            <button
              type="button"
              onClick={onOpenProfile}
              className="mf-press mf-icon w-9 h-9 rounded-full flex items-center justify-center cursor-pointer shrink-0"
              style={{ backgroundColor: member.avatarColor || '#1877F2' }}
              aria-label={`Perfil de ${member.name}`}
            >
              <span className="text-sm font-bold text-white">{member.name.charAt(0).toUpperCase()}</span>
            </button>
          )}
        </div>

        {hasRow2 && (
          <div className="flex items-center gap-2 mt-2.5">
            {config.month && (
              <MonthPicker selectedMonth={selectedMonth} onChangeMonth={onChangeMonth} wide compact={Boolean(config.toggle)} />
            )}
            {config.search && (
              <div className={`relative ${config.month ? 'w-[42%] shrink-0' : 'flex-1'}`}>
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder="Buscar"
                  enterKeyHint="search"
                  className="w-full h-10 pl-9 pr-8 rounded-full bg-slate-200/70 dark:bg-white/[0.07] text-[16px] text-slate-900 dark:text-white placeholder-slate-400 outline-none [&::-webkit-search-cancel-button]:hidden"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => onSearchChange('')}
                    aria-label="Limpar busca"
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full flex items-center justify-center text-slate-400 cursor-pointer"
                  >
                    <X size={15} />
                  </button>
                )}
              </div>
            )}
            {config.toggle && (
              <label className="flex items-center gap-2 shrink-0 pl-3 pr-1 h-10 rounded-full bg-slate-200/70 dark:bg-white/[0.07]">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                  {config.toggle.label}
                </span>
                <AppSwitch
                  checked={toggleChecked}
                  disabled={config.toggle.pending}
                  onChange={(value) => onToggleChange(config.toggle!.id, value)}
                  color="#1877F2"
                />
              </label>
            )}
          </div>
        )}

        {config.options && (
          <SheetMenu
            open={sheetOpen}
            onClose={() => setSheetOpen(false)}
            nodes={config.options}
            menu={menu}
            title={title}
          />
        )}
      </div>
    );
  }

  /* =========================================================
     MODO DETALHE (ex.: Detalhes do cartão)
     ← à esquerda | título centralizado | mês, +, ✏️, ⋮ à direita
     ========================================================= */
  if (isDetail) {
    return (
      <div ref={rootRef} className="relative flex items-center justify-between gap-3 w-full max-w-[1920px] mx-auto">
        <button
          type="button"
          onClick={onBack}
          title="Voltar para a lista"
          aria-label="Voltar"
          className={`${ROUND_BTN} ${SOFT_BTN} shadow-none`}
        >
          <ArrowLeft size={20} />
        </button>

        <h1 className="hidden sm:block absolute left-1/2 -translate-x-1/2 text-sm sm:text-base font-semibold text-slate-800 dark:text-white pointer-events-none select-none">
          {config.title}
        </h1>

        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0 ml-auto">
          {config.month && <MonthPicker selectedMonth={selectedMonth} onChangeMonth={onChangeMonth} />}
          {plus}
          {onEdit && (
            <button
              type="button"
              onClick={onEdit}
              title="Editar cartão"
              className={`${ROUND_BTN} ${SOFT_BTN}`}
            >
              <Pencil size={16} />
            </button>
          )}
          {options}
        </div>
      </div>
    );
  }

  /* =========================================================
     MODO PADRÃO
     ========================================================= */
  return (
    <div ref={rootRef} className="flex items-center justify-between gap-3 w-full max-w-[1920px] mx-auto">
      {/* Esquerda: menu lateral + marca */}
      <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
        <button
          type="button"
          onClick={onOpenSidebar}
          className="topbar-on-blue w-10 h-10 rounded-full flex items-center justify-center hover:bg-slate-100 dark:hover:bg-white/10 max-lg:hover:bg-white/15 text-slate-700 dark:text-white cursor-pointer transition shrink-0"
          title={isSidebarCollapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
          aria-label="Menu lateral"
        >
          <Menu size={20} />
        </button>

        <div className="topbar-on-blue flex items-center gap-2.5 select-none">
          {/* Marca do Kofre: K com fechadura (mesmo desenho de public/icon.svg) */}
          <span
            className="mf-icon w-8 h-8 rounded-[10px] bg-[#1877F2] max-lg:[html.light_&]:bg-white/20 flex items-center justify-center shrink-0"
            aria-hidden
          >
            <svg viewBox="0 0 512 512" className="w-[22px] h-[22px]" fill="currentColor">
              <path transform="translate(-22 0)" fillRule="evenodd" d="M132 112H244V196L338 112H424L300 252L424 400H334L244 316V400H132ZM174 247.9A26 26 0 1 1 202 247.9L214 310H162Z" />
            </svg>
          </span>
          <h1 className="text-base font-extrabold text-slate-900 dark:text-white tracking-tight leading-none">
            <span className="text-[#1877F2]">K</span>ofre
          </h1>
        </div>
      </div>

      {/* Direita: busca > mês > toggle > extras > + > ⋮ > perfil */}
      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        {config.search && (
          <div className="relative w-32 sm:w-48 md:w-60">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
              <Search size={14} />
            </div>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Pesquisar"
              className="w-full pl-9 pr-8 py-2 rounded-full bg-slate-100 dark:bg-black/25 border border-slate-200 dark:border-white/10 focus:border-[#1877F2] focus:shadow-[var(--shadow-focus)] text-xs text-slate-900 dark:text-white placeholder-slate-400 outline-none transition"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                title="Limpar pesquisa"
              >
                <X size={14} />
              </button>
            )}
          </div>
        )}

        {config.month && <MonthPicker selectedMonth={selectedMonth} onChangeMonth={onChangeMonth} />}

        {config.toggle && (
          <div
            title={config.toggle.pending ? 'Em breve' : undefined}
            className={`hidden md:flex items-center gap-2 bg-slate-100 dark:bg-black/30 border border-slate-200 dark:border-white/10 rounded-full pl-3 pr-1.5 py-1 shadow-sm shrink-0 ${
              config.toggle.pending ? 'opacity-60' : ''
            }`}
          >
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 select-none whitespace-nowrap">
              {config.toggle.label}
            </span>
            <AppSwitch
              checked={toggleChecked}
              disabled={config.toggle.pending}
              onChange={(value) => onToggleChange(config.toggle!.id, value)}
              color="#1877F2"
            />
          </div>
        )}

        {config.extraButtons.map((btn) => {
          const Icon = btn.icon;
          // Botão liga/desliga (ex.: "Evolução" do Extrato) fica azul quando ativo.
          const isOn = menu.checked(btn.id);
          return (
            <button
              key={btn.id}
              type="button"
              disabled={btn.pending}
              title={btn.pending ? `${btn.label} (em breve)` : btn.label}
              aria-label={btn.label}
              aria-pressed={isOn || undefined}
              onClick={() => menu.run(btn.id)}
              className={`${ROUND_BTN} ${isOn ? 'bg-[#1877F2] text-white hover:brightness-110' : SOFT_BTN} ${btn.pending ? 'opacity-50 cursor-not-allowed' : ''}`}
            >
              <Icon size={17} />
            </button>
          );
        })}

        {plus}
        {options}

        {/* Perfil: sempre abre o mesmo modal "Meu perfil" em todas as seções */}
        <button
          type="button"
          onClick={onOpenProfile}
          className="mf-icon w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center cursor-pointer transition hover:brightness-110 shrink-0"
          style={{ backgroundColor: member.avatarColor || '#1877F2' }}
          title={`Perfil de ${member.name}`}
        >
          <span className="text-xs sm:text-sm font-extrabold text-white">
            {member.name.charAt(0).toUpperCase()}
          </span>
        </button>
      </div>
    </div>
  );
}
