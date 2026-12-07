import React from 'react';
import {
  ArrowLeftRight,
  Check,
  Copy,
  LogOut,
  Moon,
  ShieldCheck,
  Sun,
  User,
  Users,
} from 'lucide-react';
import { GlobalViewFilter, PersonRole } from '../types/finance';
import { AppModal } from './ui/AppModal';

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  member: { name: string; avatarColor?: string };
  email?: string;
  role: PersonRole;
  partnerName: string;
  meName: string;
  viewFilter: GlobalViewFilter;
  onChangeViewFilter: (filter: GlobalViewFilter) => void;
  onSwitchRole: () => void;
  roomToken?: string;
  tokenCopied: boolean;
  onCopyToken: () => void;
  pendingApprovals: number;
  onGoTo: (tab: 'settings' | 'approvals') => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onLogout: () => void;
}

const ROW =
  'w-full px-4 py-3 flex items-center gap-3 text-sm text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/5 transition cursor-pointer text-left';
const ROW_ICON =
  'w-8 h-8 rounded-full bg-slate-200/70 dark:bg-white/10 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0';

/**
 * Modal "Meu perfil": é o mesmo em todas as seções do app (padrão Minhas Finanças).
 */
export function ProfileModal({
  isOpen,
  onClose,
  member,
  email,
  role,
  partnerName,
  meName,
  viewFilter,
  onChangeViewFilter,
  onSwitchRole,
  roomToken,
  tokenCopied,
  onCopyToken,
  pendingApprovals,
  onGoTo,
  theme,
  onToggleTheme,
  onLogout,
}: ProfileModalProps) {
  return (
    <AppModal isOpen={isOpen} onClose={onClose} title="Meu perfil" maxWidth="md">
      <div className="space-y-4">
        {/* Avatar + identificação */}
        <div className="flex flex-col items-center text-center gap-1.5">
          <div
            className="w-20 h-20 rounded-full text-white flex items-center justify-center font-extrabold text-3xl ring-4 ring-[#1877F2]/25"
            style={{ backgroundColor: member.avatarColor || '#1877F2' }}
          >
            {member.name.charAt(0).toUpperCase()}
          </div>
          <div className="text-base font-extrabold text-slate-900 dark:text-white">{member.name}</div>
          <div className="text-xs text-slate-500 dark:text-slate-400">{email || 'Conectado'}</div>
          <span className="inline-block text-[10px] px-2.5 py-0.5 rounded-full bg-[#1877F2]/15 text-[#1877F2] dark:text-[#60A5FA] font-bold">
            {role === 'me' ? 'Anfitrião' : 'Parceiro(a)'}
          </span>
        </div>

        {/* Filtro de visualização */}
        <div className="space-y-1.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-1">
            Filtro de visualização
          </div>
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-full bg-slate-100 dark:bg-black/25 border border-slate-200 dark:border-white/10">
            <button
              type="button"
              onClick={() => onChangeViewFilter('all')}
              className={`py-2 rounded-full text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                viewFilter === 'all'
                  ? 'bg-[#1877F2] text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Users size={13} />
              Casal
            </button>
            <button
              type="button"
              onClick={() => onChangeViewFilter(role)}
              className={`py-2 rounded-full text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer truncate ${
                viewFilter === role
                  ? 'bg-[#1877F2] text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <User size={13} />
              <span className="truncate">{member.name}</span>
            </button>
          </div>
        </div>

        {/* Ações */}
        <div className="rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200/70 dark:border-white/10 overflow-hidden divide-y divide-slate-200/70 dark:divide-white/10">
          <button type="button" onClick={onSwitchRole} className={ROW}>
            <span className={ROW_ICON}>
              <ArrowLeftRight size={15} />
            </span>
            <span className="flex-1">Alternar para {role === 'me' ? partnerName : meName}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onGoTo('settings');
            }}
            className={ROW}
          >
            <span className={ROW_ICON}>
              <Users size={15} />
            </span>
            <span className="flex-1">Casal &amp; Token</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onGoTo('approvals');
            }}
            className={ROW}
          >
            <span className={ROW_ICON}>
              <ShieldCheck size={15} />
            </span>
            <span className="flex-1">Aprovações</span>
            {pendingApprovals > 0 && (
              <span className="min-w-5 h-5 px-1.5 rounded-full bg-[#D94332] text-white text-[10px] font-extrabold flex items-center justify-center">
                {pendingApprovals}
              </span>
            )}
          </button>

          <button type="button" onClick={onToggleTheme} className={ROW}>
            <span className={ROW_ICON}>{theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}</span>
            <span className="flex-1">{theme === 'dark' ? 'Modo claro' : 'Modo escuro'}</span>
          </button>

          {roomToken && (
            <div className="px-4 py-3 flex items-center gap-3">
              <span className={ROW_ICON}>
                <Copy size={15} />
              </span>
              <div className="flex-1 min-w-0 text-sm text-slate-800 dark:text-slate-100">
                Token da sala:{' '}
                <span className="font-mono font-bold text-[#1877F2] dark:text-[#60A5FA]">{roomToken}</span>
              </div>
              <button
                type="button"
                onClick={onCopyToken}
                className="px-3 py-1.5 rounded-full bg-white dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/20 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer transition flex items-center gap-1.5"
              >
                {tokenCopied ? <Check size={13} className="text-[#109868]" /> : <Copy size={13} />}
                {tokenCopied ? 'Copiado' : 'Copiar'}
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              onClose();
              onLogout();
            }}
            className={`${ROW} text-rose-600 dark:text-rose-300`}
          >
            <span className="w-8 h-8 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-300 flex items-center justify-center shrink-0">
              <LogOut size={15} />
            </span>
            <span className="flex-1 font-semibold">Encerrar sessão</span>
          </button>
        </div>
      </div>
    </AppModal>
  );
}
