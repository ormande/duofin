import React, { useState } from 'react';
import {
  MovementApproval,
  PersonRole,
  WorkspaceData,
} from '../types/finance';
import { formatCurrency, formatDateBR } from '../lib/financeUtils';
import {
  ShieldCheck,
  Clock,
  CheckCircle2,
  XCircle,
  Trash2,
  Edit3,
  PlusCircle,
  KeyRound,
  UserCheck,
} from 'lucide-react';

interface ApprovalsViewProps {
  workspace: WorkspaceData;
  sessionRole: PersonRole;
  onApprove: (approval: MovementApproval) => void;
  onReject: (approval: MovementApproval) => void;
  onCancelRequest: (approvalId: string) => void;
}

export function ApprovalsView({
  workspace,
  sessionRole,
  onApprove,
  onReject,
  onCancelRequest,
}: ApprovalsViewProps) {
  const [filterTab, setFilterTab] = useState<'pending' | 'history'>('pending');

  const meMember = workspace.members.find((m) => m.role === 'me') || {
    name: 'Membro 1',
    avatarColor: '#1877F2',
  };
  const partnerMember = workspace.members.find((m) => m.role === 'partner') || {
    name: 'Membro 2',
    avatarColor: '#EC4899',
  };

  const otherMember = sessionRole === 'me' ? partnerMember : meMember;

  const approvals = workspace.approvals || [];

  const pendingApprovals = approvals.filter((a) => a.status === 'pending');
  const historyApprovals = approvals.filter(
    (a) => a.status === 'approved' || a.status === 'rejected'
  );

  const displayedList = filterTab === 'pending' ? pendingApprovals : historyApprovals;

  const waitingForMeCount = pendingApprovals.filter(
    (a) => a.requestedBy !== sessionRole
  ).length;

  return (
    <div className="space-y-4 pb-20">
      {/* Top Header */}
      <div className="mf-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-[#1877F2]/15 text-[#1877F2] flex items-center justify-center shrink-0">
            <ShieldCheck size={20} />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-white">
              Aprovações do casal
            </h2>
            <p className="text-xs text-slate-400">
              Autorize a entrada do par na sala e movimentações compartilhadas
            </p>
          </div>
        </div>

        {/* Tabs de Filtro: Pendentes / Histórico */}
        <div className="grid grid-cols-2 sm:flex items-center bg-black/25 border border-white/10 rounded-xl p-1 gap-1">
          <button
            type="button"
            onClick={() => setFilterTab('pending')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              filterTab === 'pending'
                ? 'bg-[#1877F2] text-white shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Clock size={14} />
            <span>Pendentes</span>
            {pendingApprovals.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-[#D94332] text-white">
                {pendingApprovals.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setFilterTab('history')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              filterTab === 'history'
                ? 'bg-[#1877F2] text-white shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <CheckCircle2 size={14} />
            <span>Histórico</span>
            {historyApprovals.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-white/20 text-white">
                {historyApprovals.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Info Banner se houver pendências para o usuário logado */}
      {filterTab === 'pending' && waitingForMeCount > 0 && (
        <div className="p-4 rounded-2xl bg-[#1877F2]/15 border border-[#1877F2]/40 flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-[#1877F2] text-white flex items-center justify-center shrink-0 font-bold">
            !
          </div>
          <div className="text-xs">
            <span className="font-bold text-white">
              Você tem {waitingForMeCount} solicitação{waitingForMeCount > 1 ? 'ões' : ''} aguardando sua autorização!
            </span>
            <p className="text-slate-300 mt-0.5">
              Confira os itens abaixo e aprove ou recuse.
            </p>
          </div>
        </div>
      )}

      {/* Lista de Aprovações */}
      {displayedList.length === 0 ? (
        <div className="mf-card p-10 text-center space-y-2">
          <div className="w-14 h-14 rounded-full bg-white/5 border border-white/10 flex items-center justify-center mx-auto mb-2 text-slate-400">
            <ShieldCheck size={28} />
          </div>
          <h3 className="text-base font-extrabold text-white">
            {filterTab === 'pending'
              ? 'Tudo em dia! Nenhuma aprovação pendente'
              : 'Nenhum histórico de aprovações registrado'}
          </h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            {filterTab === 'pending'
              ? 'Quando seu par entrar com o Token da Sala ou alterar uma despesa compartilhada, o pedido aparecerá aqui para autorização.'
              : 'As decisões de aprovação ou recusa do casal ficam arquivadas nesta aba para controle e transparência.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5">
          {displayedList.map((item) => {
            const isRequester = item.requestedBy === sessionRole;
            const requester = item.requestedBy === 'me' ? meMember : partnerMember;
            const reviewer = item.reviewedBy === 'me' ? meMember : partnerMember;
            const isPartnerJoin = item.targetType === 'partner_join';

            const actionLabel = isPartnerJoin
              ? 'Acesso à Sala (Token)'
              : item.action === 'create'
              ? 'Novo Lançamento'
              : item.action === 'edit'
              ? 'Edição de Lançamento'
              : 'Exclusão de Lançamento';

            const actionIcon = isPartnerJoin ? (
              <KeyRound size={13} />
            ) : item.action === 'create' ? (
              <PlusCircle size={13} />
            ) : item.action === 'edit' ? (
              <Edit3 size={13} />
            ) : (
              <Trash2 size={13} />
            );

            return (
              <div
                key={item.id}
                className={`mf-card p-4 sm:p-5 space-y-3.5 transition ${
                  isPartnerJoin && item.status === 'pending'
                    ? 'ring-2 ring-[#109868]'
                    : ''
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    {/* Badge Solicitante */}
                    <div
                      className="w-10 h-10 rounded-full text-white flex items-center justify-center font-extrabold text-sm shrink-0 shadow-sm"
                      style={{
                        backgroundColor: isPartnerJoin
                          ? item.payload?.avatarColor || '#EC4899'
                          : requester.avatarColor,
                      }}
                    >
                      {(isPartnerJoin
                        ? item.payload?.name || requester.name
                        : requester.name
                      )
                        .charAt(0)
                        .toUpperCase()}
                    </div>

                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-extrabold text-white">
                          {item.description}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 ${
                            isPartnerJoin
                              ? 'bg-[#109868]/20 text-[#109868]'
                              : 'bg-white/10 text-slate-300'
                          }`}
                        >
                          {actionIcon}
                          {actionLabel}
                        </span>
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5 flex flex-wrap items-center gap-2">
                        <span>
                          Solicitado por{' '}
                          <strong className="text-slate-200">
                            {isRequester
                              ? 'Você'
                              : isPartnerJoin
                              ? item.payload?.name || requester.name
                              : requester.name}
                          </strong>
                        </span>
                        <span>•</span>
                        <span>{item.createdAt}</span>
                      </div>
                    </div>
                  </div>

                  {/* Valor e Status Badge */}
                  <div className="flex items-center justify-between sm:justify-end gap-3">
                    {item.amount !== undefined && !isPartnerJoin && (
                      <div className="text-base font-extrabold text-[#1877F2]">
                        {formatCurrency(item.amount)}
                      </div>
                    )}

                    {item.status === 'pending' ? (
                      <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-[#F0B400]/20 text-[#F0B400] flex items-center gap-1.5">
                        <Clock size={12} />
                        {isRequester
                          ? `Aguardando ${otherMember.name}`
                          : 'Aguardando sua autorização'}
                      </span>
                    ) : item.status === 'approved' ? (
                      <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-[#109868]/20 text-[#109868] flex items-center gap-1.5">
                        <CheckCircle2 size={12} />
                        Aprovado por {reviewer.name}
                      </span>
                    ) : (
                      <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-[#D94332]/20 text-[#D94332] flex items-center gap-1.5">
                        <XCircle size={12} />
                        Recusado por {reviewer.name}
                      </span>
                    )}
                  </div>
                </div>

                {/* Detalhes da Movimentação ou Entrada na Sala */}
                {item.payload && (
                  <div className="p-3 rounded-xl bg-black/20 border border-white/10 text-xs text-slate-300 space-y-1">
                    {isPartnerJoin ? (
                      <div className="flex flex-wrap items-center gap-4 text-xs">
                        <div>
                          Parceiro(a):{' '}
                          <strong className="text-white">{item.payload.name}</strong>
                        </div>
                        <div>
                          E-mail:{' '}
                          <strong className="text-white">{item.payload.email}</strong>
                        </div>
                        <div className="text-[#109868] font-semibold">
                          Validou o Token da Sala e aguarda liberação do acesso compartilhado.
                        </div>
                      </div>
                    ) : item.targetType === 'transaction' ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 text-[11px] text-slate-300">
                        {item.payload.dueDate && (
                          <div>
                            Vencimento:{' '}
                            <strong className="text-white">
                              {formatDateBR(item.payload.dueDate)}
                            </strong>
                          </div>
                        )}
                        {item.payload.responsibility && (
                          <div>
                            Divisão:{' '}
                            <strong className="text-white">
                              {item.payload.responsibility === 'split'
                                ? `Casal (${meMember.name} ${formatCurrency(
                                    item.payload.myShareAmount || 0
                                  )} / ${partnerMember.name} ${formatCurrency(
                                    item.payload.partnerShareAmount || 0
                                  )})`
                                : item.payload.responsibility === 'me'
                                ? meMember.name
                                : partnerMember.name}
                            </strong>
                          </div>
                        )}
                        {item.payload.notes && (
                          <div className="col-span-full">
                            Observações:{' '}
                            <span className="text-slate-400">{item.payload.notes}</span>
                          </div>
                        )}
                      </div>
                    ) : null}
                  </div>
                )}

                {/* Ações (Apenas em status pending) */}
                {item.status === 'pending' && (
                  <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-end gap-2">
                    {!isRequester ? (
                      <>
                        <button
                          type="button"
                          onClick={() => onReject(item)}
                          className="px-4 py-2 rounded-xl bg-[#D94332]/15 border border-[#D94332]/40 hover:bg-[#D94332]/30 text-[#D94332] text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
                        >
                          <XCircle size={14} />
                          {isPartnerJoin ? 'Recusar Acesso' : 'Recusar'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onApprove(item)}
                          className="px-5 py-2 rounded-xl btn-vivid-emerald text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-sm transition"
                        >
                          {isPartnerJoin ? <UserCheck size={14} /> : <CheckCircle2 size={14} />}
                          {isPartnerJoin ? 'Aprovar Entrada na Sala' : 'Aprovar Movimentação'}
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onCancelRequest(item.id)}
                        className="px-4 py-2 rounded-xl mf-card-interactive text-xs font-bold text-slate-300 hover:text-[#D94332] flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 size={13} />
                        Cancelar Solicitação
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
