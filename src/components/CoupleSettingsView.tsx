import React, { useState } from 'react';
import {
  CoupleMember,
  MovementApproval,
  PersonRole,
  WorkspaceData,
} from '../types/finance';
import { VIVID_PALETTE } from '../lib/icons';
import { generateRoomToken } from '../lib/supabase';
import {
  Check,
  Cloud,
  RefreshCw,
  RotateCcw,
  Save,
  KeyRound,
  Copy,
  UserCheck,
  ShieldCheck,
} from 'lucide-react';

interface CoupleSettingsViewProps {
  workspace: WorkspaceData;
  sessionRole?: PersonRole;
  cloudConnected: boolean;
  onSaveMembers: (members: CoupleMember[]) => void;
  onUpdateRoomToken?: (newToken: string) => void;
  onApprovePartnerJoin?: (approval: MovementApproval) => void;
  onResetDemoData: () => void;
  onForceSync: () => void;
}

export function CoupleSettingsView({
  workspace,
  sessionRole = 'me',
  cloudConnected,
  onSaveMembers,
  onUpdateRoomToken,
  onApprovePartnerJoin,
  onResetDemoData,
  onForceSync,
}: CoupleSettingsViewProps) {
  const me = workspace.members.find((m) => m.role === 'me') || {
    id: 'member-me',
    name: 'Membro 1',
    role: 'me' as const,
    avatarColor: '#1877F2',
    email: '',
    isRegistered: true,
  };
  const partner = workspace.members.find((m) => m.role === 'partner') || {
    id: 'member-partner',
    name: 'Membro 2',
    role: 'partner' as const,
    avatarColor: '#EC4899',
    email: '',
    isRegistered: false,
  };

  const [myName, setMyName] = useState(me.name);
  const [myEmail, setMyEmail] = useState(me.email);
  const [myColor, setMyColor] = useState(me.avatarColor);

  const [partnerName, setPartnerName] = useState(partner.name);
  const [partnerEmail, setPartnerEmail] = useState(partner.email);
  const [partnerColor, setPartnerColor] = useState(partner.avatarColor);
  const [savedNotice, setSavedNotice] = useState(false);
  const [copiedToken, setCopiedToken] = useState(false);

  const currentToken = workspace.roomToken || 'DUO-CASAL';

  const pendingJoinApproval = (workspace.approvals || []).find(
    (a) => a.targetType === 'partner_join' && a.status === 'pending'
  );

  const handleCopyToken = () => {
    navigator.clipboard?.writeText(currentToken);
    setCopiedToken(true);
    setTimeout(() => setCopiedToken(false), 2000);
  };

  const handleRegenerateToken = () => {
    if (!onUpdateRoomToken) return;
    const next = generateRoomToken();
    onUpdateRoomToken(next);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveMembers([
      {
        ...me,
        id: 'member-me',
        role: 'me',
        name: myName.trim() || 'Membro 1',
        email: myEmail.trim(),
        avatarColor: myColor,
      },
      {
        ...partner,
        id: 'member-partner',
        role: 'partner',
        name: partnerName.trim() || 'Membro 2',
        email: partnerEmail.trim(),
        avatarColor: partnerColor,
      },
    ]);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  return (
    <div className="space-y-4 pb-20">
      {/* Header Solid Card */}
      <div className="mf-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-extrabold text-white">
            Perfis do casal & Token da Sala
          </h2>
          <p className="text-xs text-slate-400">
            Configure os perfis, compartilhe o Token da Sala e sincronize em nuvem
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-2">
          <button
            type="button"
            onClick={onForceSync}
            className="px-3.5 py-2.5 rounded-xl mf-card-interactive text-xs font-bold text-[#1877F2] hover:text-white flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw size={13} />
            Sincronizar
          </button>

          <button
            type="button"
            onClick={onResetDemoData}
            className="px-3.5 py-2.5 rounded-xl mf-card-interactive text-xs font-bold text-[#F0B400] hover:text-white flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw size={13} />
            Zerar banco
          </button>
        </div>
      </div>

      {/* Card do Token da Sala (Para convidar o 2º Parceiro) */}
      <div className="mf-card p-5 border-l-4 border-l-[#1877F2] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-full bg-[#1877F2]/15 text-[#1877F2] flex items-center justify-center shrink-0">
              <KeyRound size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm sm:text-base font-extrabold text-white">
                  Token de Convite da Sala do Casal
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#1877F2]/15 text-[#1877F2]">
                  Acesso Seguro
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5 max-w-xl">
                Envie este código para seu par. Ao se cadastrar na opção{' '}
                <strong>"Entrar com Token"</strong>, você receberá uma solicitação para aprovar o vínculo na sala.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 bg-black/25 border border-white/15 rounded-xl p-2 sm:px-3.5 self-start sm:self-center">
            <span className="font-mono text-base sm:text-lg font-extrabold tracking-widest text-[#1877F2] px-2">
              {currentToken}
            </span>
            <button
              type="button"
              onClick={handleCopyToken}
              className="px-3 py-1.5 rounded-lg btn-vivid-blue text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
            >
              {copiedToken ? <Check size={13} /> : <Copy size={13} />}
              {copiedToken ? 'Copiado!' : 'Copiar'}
            </button>
            {sessionRole === 'me' && onUpdateRoomToken && (
              <button
                type="button"
                onClick={handleRegenerateToken}
                title="Gerar novo código"
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white cursor-pointer"
              >
                <RefreshCw size={13} />
              </button>
            )}
          </div>
        </div>

        {/* Se houver solicitação de entrada pendente do 2º parceiro, mostra botão direto de aprovação */}
        {pendingJoinApproval && sessionRole === 'me' && onApprovePartnerJoin && (
          <div className="p-3.5 rounded-xl bg-[#109868]/15 border border-[#109868]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs">
              <ShieldCheck size={18} className="text-[#109868] shrink-0" />
              <div>
                <strong className="text-white">
                  {pendingJoinApproval.payload?.name || partner.name} ({pendingJoinApproval.payload?.email || partner.email})
                </strong>{' '}
                usou o Token da Sala e aguarda sua aprovação!
              </div>
            </div>
            <button
              type="button"
              onClick={() => onApprovePartnerJoin(pendingJoinApproval)}
              className="px-4 py-2 rounded-xl btn-vivid-emerald text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
            >
              <UserCheck size={14} />
              Aprovar Entrada Agora
            </button>
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Perfil 1 */}
        <div className="mf-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div
                className="w-11 h-11 rounded-full text-white flex items-center justify-center text-base font-extrabold shadow-sm"
                style={{ backgroundColor: myColor }}
              >
                {myName.charAt(0).toUpperCase()}
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-extrabold text-white">
                  Anfitrião da Sala (Membro 1)
                </h3>
                <p className="text-xs text-slate-400">
                  {me.isRegistered ? 'Cadastro ativo' : 'Aguardando cadastro'}
                </p>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              Nome / Apelido
            </label>
            <input
              type="text"
              required
              value={myName}
              onChange={(e) => setMyName(e.target.value)}
              className="w-full mf-input rounded-xl px-4 py-2.5 text-sm font-bold text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              E-mail de Login
            </label>
            <input
              type="email"
              value={myEmail}
              onChange={(e) => setMyEmail(e.target.value)}
              className="w-full mf-input rounded-xl px-4 py-2.5 text-sm text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-2">
              Cor do Perfil
            </label>
            <div className="flex flex-wrap gap-2">
              {VIVID_PALETTE.slice(0, 8).map((c) => {
                const isSelected = myColor.toLowerCase() === c.hex.toLowerCase();
                return (
                  <button
                    key={c.hex}
                    type="button"
                    onClick={() => setMyColor(c.hex)}
                    className={`w-8 h-8 rounded-full text-white flex items-center justify-center cursor-pointer transition ${
                      isSelected
                        ? 'ring-2 ring-offset-2 ring-offset-[#1E293B] ring-[#1877F2] scale-110 shadow-md'
                        : 'opacity-75 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: c.hex }}
                  >
                    {isSelected && <Check size={14} strokeWidth={3} />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Perfil 2 */}
        <div className="mf-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div
                className="w-11 h-11 rounded-full text-white flex items-center justify-center text-base font-extrabold shadow-sm"
                style={{ backgroundColor: partnerColor }}
              >
                {partnerName.charAt(0).toUpperCase()}
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-extrabold text-white">
                  Parceiro(a) Convidado(a) (Membro 2)
                </h3>
                <p className="text-xs text-slate-400">
                  {partner.isRegistered
                    ? 'Vinculado e aprovado na sala'
                    : pendingJoinApproval
                    ? 'Aguardando aprovação do anfitrião'
                    : 'Convidar usando o Token da Sala'}
                </p>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              Nome / Apelido
            </label>
            <input
              type="text"
              required
              value={partnerName}
              onChange={(e) => setPartnerName(e.target.value)}
              className="w-full mf-input rounded-xl px-4 py-2.5 text-sm font-bold text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              E-mail de Login
            </label>
            <input
              type="email"
              value={partnerEmail}
              onChange={(e) => setPartnerEmail(e.target.value)}
              className="w-full mf-input rounded-xl px-4 py-2.5 text-sm text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-2">
              Cor do Perfil
            </label>
            <div className="flex flex-wrap gap-2">
              {VIVID_PALETTE.slice(0, 8).map((c) => {
                const isSelected = partnerColor.toLowerCase() === c.hex.toLowerCase();
                return (
                  <button
                    key={c.hex}
                    type="button"
                    onClick={() => setPartnerColor(c.hex)}
                    className={`w-8 h-8 rounded-full text-white flex items-center justify-center cursor-pointer transition ${
                      isSelected
                        ? 'ring-2 ring-offset-2 ring-offset-[#1E293B] ring-[#1877F2] scale-110 shadow-md'
                        : 'opacity-75 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: c.hex }}
                  >
                    {isSelected && <Check size={14} strokeWidth={3} />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer Solid Card (Corrigido no mobile para não esmagar o botão em 4 linhas!) */}
        <div className="lg:col-span-2 mf-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-slate-300">
            <Cloud
              size={18}
              className={`shrink-0 ${cloudConnected ? 'text-[#109868]' : 'text-[#1877F2]'}`}
            />
            <span>
              Sincronização Supabase:{' '}
              <strong className="text-white">
                {cloudConnected
                  ? 'Conectado e sincronizando em nuvem'
                  : 'Salvo localmente e pronto para sincronizar'}
              </strong>
            </span>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            {savedNotice && (
              <span className="text-xs font-bold text-[#109868] text-center">
                ✓ Perfis salvos!
              </span>
            )}
            <button
              type="submit"
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl btn-vivid-blue text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Save size={15} />
              Salvar perfis do casal
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
