import React, { useState } from 'react';
import { LocalBackupButton } from './LocalBackupButton';
import {
  AppUserSession,
  authenticateEmailPassword,
  generateRoomToken,
} from '../lib/supabase';
import { CoupleMember, WorkspaceData } from '../types/finance';
import {
  Lock,
  Mail,
  User,
  KeyRound,
  ArrowRight,
  ShieldCheck,
  Heart,
  Users,
  RefreshCw,
} from 'lucide-react';

interface AuthScreenProps {
  members: CoupleMember[];
  roomToken?: string;
  onSuccess: (session: AppUserSession, updatedWorkspace?: WorkspaceData) => void;
}

export function AuthScreen({ members, roomToken, onSuccess }: AuthScreenProps) {
  const member1 = members.find((m) => m.role === 'me') || members[0];
  const member2 = members.find((m) => m.role === 'partner') || members[1];

  const isMember1Registered = Boolean(member1?.isRegistered);
  const isMember2Registered = Boolean(member2?.isRegistered);
  const bothRegistered = isMember1Registered && isMember2Registered;

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [customOrInputToken, setCustomOrInputToken] = useState(() =>
    !isMember1Registered ? roomToken || generateRoomToken() : ''
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      if (mode === 'register') {
        if (!name.trim()) {
          setError('Por favor, informe seu nome.');
          return;
        }
        if (isMember1Registered && !customOrInputToken.trim()) {
          setError(
            `Informe o Token da Sala fornecido por ${member1?.name || 'seu par'}.`
          );
          return;
        }

        const res = await authenticateEmailPassword(
          'register',
          email,
          password,
          name.trim(),
          customOrInputToken.trim()
        );

        if (res.error) {
          setError(res.error);
        } else if (res.session) {
          onSuccess(res.session, res.updatedWorkspace);
        }
      } else {
        const res = await authenticateEmailPassword('login', email, password);
        if (res.error) {
          setError(res.error);
        } else if (res.session) {
          onSuccess(res.session, res.updatedWorkspace);
        }
      }
    } catch (err: any) {
      setError(err?.message || 'Ocorreu um erro ao conectar. Tente novamente.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen mf-canvas flex items-center justify-center p-4">
      <LocalBackupButton />
      <div className="w-full max-w-md mf-card rounded-2xl p-6 sm:p-8 shadow-xl animate-modal-panel">
        {/* Brand Header */}
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl mb-3 shadow-md">
            <img src="/icon.svg" alt="DuoFin Logo" className="w-14 h-14 rounded-2xl" />
          </div>
          <h1 className="text-2xl font-extrabold text-white tracking-tight">
            Duo<span className="text-[#1877F2]">Fin</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Gestão Financeira Pessoal e do Casal
          </p>
        </div>

        {/* Toggle Login / Cadastro */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-black/25 border border-white/10 mb-5">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
            }}
            className={`py-2.5 rounded-lg text-xs font-bold transition cursor-pointer ${
              mode === 'login'
                ? 'btn-vivid-blue on-vivid'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Entrar (Já tenho conta)
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError('');
              if (!isMember1Registered && !customOrInputToken) {
                setCustomOrInputToken(roomToken || generateRoomToken());
              } else if (isMember1Registered) {
                setCustomOrInputToken('');
              }
            }}
            className={`py-2.5 rounded-lg text-xs font-bold transition cursor-pointer ${
              mode === 'register'
                ? 'btn-vivid-blue on-vivid'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Cadastrar
          </button>
        </div>

        {error && (
          <div className="mb-4 p-3.5 rounded-xl bg-[#D94332]/15 border border-[#D94332]/50 text-xs font-semibold text-[#D94332] space-y-2">
            <div>{error}</div>
            {mode === 'login' && error.includes('não está cadastrado') && (
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError('');
                }}
                className="underline font-bold text-[#1877F2] cursor-pointer block"
              >
                Ir para Cadastro agora →
              </button>
            )}
          </div>
        )}

        {mode === 'register' && bothRegistered ? (
          <div className="p-5 rounded-xl bg-white/5 border border-white/10 text-center space-y-3">
            <div className="w-11 h-11 rounded-xl bg-[#1877F2]/15 border border-[#1877F2]/30 flex items-center justify-center mx-auto text-[#1877F2]">
              <Users size={20} />
            </div>
            <h4 className="text-sm font-extrabold text-white">
              Sala do Casal Completa!
            </h4>
            <p className="text-xs text-slate-300 leading-relaxed">
              Os dois perfis ({member1.name} e {member2.name}) já estão cadastrados nesta sala. Acesse com seu e-mail e senha na aba Entrar.
            </p>
            <button
              type="button"
              onClick={() => setMode('login')}
              className="w-full py-2.5 rounded-xl btn-vivid-blue on-vivid text-xs font-bold cursor-pointer"
            >
              Ir para o Login
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <>
                <div className="p-3.5 rounded-xl bg-[#1877F2]/12 border border-[#1877F2]/30 text-xs">
                  {isMember1Registered ? (
                    <div className="flex items-start gap-2.5 text-slate-200">
                      <Heart size={16} className="text-[#D94332] shrink-0 mt-0.5" />
                      <div>
                        <span className="font-bold text-white">
                          Entrando na Sala de {member1.name}
                        </span>
                        <p className="text-slate-300 mt-0.5">
                          Informe seus dados e digite o <strong>Token da Sala</strong> que está com {member1.name}. Após cadastrar, {member1.name} aprovará sua entrada.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start gap-2.5 text-slate-200">
                      <ShieldCheck size={16} className="text-[#109868] shrink-0 mt-0.5" />
                      <div>
                        <span className="font-bold text-white">
                          Criando Sala Financeira (1º Parceiro)
                        </span>
                        <p className="text-slate-300 mt-0.5">
                          Você será o anfitrião da sala e receberá um <strong>Token de Convite</strong> para compartilhar com seu par.
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Seu Nome
                  </label>
                  <div className="relative">
                    <User
                      size={16}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                    />
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Ex: Kayke, Mariana..."
                      className="w-full mf-input rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder-slate-400"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                E-mail
              </label>
              <div className="relative">
                <Mail
                  size={16}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="seuemail@exemplo.com"
                  className="w-full mf-input rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder-slate-400"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Senha
              </label>
              <div className="relative">
                <Lock
                  size={16}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="password"
                  required
                  minLength={4}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full mf-input rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder-slate-400"
                />
              </div>
            </div>

            {mode === 'register' && (
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  {isMember1Registered
                    ? `Token da Sala (fornecido por ${member1.name})`
                    : 'Token / Senha da Sua Sala (para convidar seu par)'}
                </label>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <KeyRound
                      size={16}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#1877F2]"
                    />
                    <input
                      type="text"
                      required
                      value={customOrInputToken}
                      onChange={(e) =>
                        setCustomOrInputToken(e.target.value.toUpperCase())
                      }
                      placeholder="Ex: DUO-4829"
                      className="w-full mf-input rounded-xl pl-10 pr-4 py-2.5 text-sm font-bold tracking-wider uppercase text-white placeholder-slate-400"
                    />
                  </div>
                  {!isMember1Registered && (
                    <button
                      type="button"
                      onClick={() => setCustomOrInputToken(generateRoomToken())}
                      title="Gerar outro código"
                      className="p-2.5 rounded-xl mf-card-interactive text-slate-300 hover:text-white cursor-pointer"
                    >
                      <RefreshCw size={16} />
                    </button>
                  )}
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl btn-vivid-blue on-vivid text-sm font-bold flex items-center justify-center gap-2 cursor-pointer mt-2"
            >
              {loading
                ? 'Validando...'
                : mode === 'login'
                ? 'Entrar no Meu Perfil'
                : isMember1Registered
                ? 'Cadastrar e Solicitar Entrada na Sala'
                : 'Criar Conta e Abrir Sala'}
              <ArrowRight size={16} />
            </button>
          </form>
        )}

        <div className="mt-6 pt-4 border-t border-white/10 text-center">
          <p className="text-[11px] text-slate-400 flex items-center justify-center gap-1.5">
            <ShieldCheck size={14} className="text-[#109868]" />
            Autenticação estrita • Protegido por Token de Sala
          </p>
        </div>
      </div>
    </div>
  );
}
