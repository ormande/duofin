import { LogOut, Moon, Sun, User } from 'lucide-react';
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

export function ProfileModal({
  isOpen, onClose, member, email, theme, onToggleTheme, onLogout,
}: ProfileModalProps) {
  return (
    <AppModal isOpen={isOpen} onClose={onClose} title="Meu perfil" maxWidth="md">
      <div className="space-y-5 text-center">
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full text-white"
          style={{ backgroundColor: member.avatarColor || '#1877F2' }}>
          <User size={32} />
        </div>
        <div>
          <div className="font-bold text-slate-900 dark:text-white">{member.name}</div>
          <div className="text-sm text-slate-500 dark:text-slate-400">{email}</div>
        </div>
        <button type="button" onClick={onToggleTheme}
          className="flex w-full items-center gap-3 rounded-xl p-3 text-left text-slate-800 dark:text-white hover:bg-slate-100 dark:hover:bg-white/10">
          {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          {theme === 'dark' ? 'Modo claro' : 'Modo escuro'}
        </button>
        <button type="button" onClick={() => { onClose(); onLogout(); }}
          className="flex w-full items-center gap-3 rounded-xl p-3 text-left text-red-600 hover:bg-red-500/10">
          <LogOut size={18} /> Sair da conta
        </button>
      </div>
    </AppModal>
  );
}
