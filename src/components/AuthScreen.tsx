import React, { useState } from 'react';
import { AppUserSession, authenticateEmailPassword } from '../lib/supabase';
import { CoupleMember } from '../types/finance';
import { LocalBackupButton } from './LocalBackupButton';

interface AuthScreenProps {
  members?: CoupleMember[];
  roomToken?: string;
  onSuccess: (session: AppUserSession) => void;
}

export function AuthScreen({ onSuccess }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      const result = await authenticateEmailPassword(mode, email, password, name);
      if (result.error) setMessage(result.error);
      else if (result.session) onSuccess(result.session);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível autenticar.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen mf-canvas flex items-center justify-center p-4">
      <LocalBackupButton />
      <div className="w-full max-w-md mf-card rounded-2xl p-7 shadow-xl">
        <div className="text-center mb-6">
          <img src="/icon.svg" alt="DuoFin" className="w-14 h-14 mx-auto mb-3 rounded-2xl" />
          <h1 className="text-2xl font-extrabold text-white">DuoFin</h1>
          <p className="text-sm text-slate-400">Suas finanças pessoais</p>
        </div>
        <div className="grid grid-cols-2 gap-2 mb-5">
          <button type="button" onClick={() => { setMode('login'); setMessage(''); }}
            className={`rounded-xl p-2.5 text-sm font-bold ${mode === 'login' ? 'btn-vivid-blue on-vivid' : 'text-slate-400'}`}>
            Entrar
          </button>
          <button type="button" onClick={() => { setMode('register'); setMessage(''); }}
            className={`rounded-xl p-2.5 text-sm font-bold ${mode === 'register' ? 'btn-vivid-blue on-vivid' : 'text-slate-400'}`}>
            Criar conta
          </button>
        </div>
        <form onSubmit={submit} className="space-y-4">
          {mode === 'register' && (
            <label className="block text-sm text-slate-300">Nome
              <input className="mt-1 w-full mf-input rounded-xl p-3 text-white" required value={name}
                onChange={(event) => setName(event.target.value)} />
            </label>
          )}
          <label className="block text-sm text-slate-300">E-mail
            <input type="email" className="mt-1 w-full mf-input rounded-xl p-3 text-white" required value={email}
              onChange={(event) => setEmail(event.target.value)} />
          </label>
          <label className="block text-sm text-slate-300">Senha
            <input type="password" className="mt-1 w-full mf-input rounded-xl p-3 text-white" required
              value={password} minLength={mode === 'register' ? 6 : 1}
              onChange={(event) => setPassword(event.target.value)} />
          </label>
          {message && <p role="alert" className="text-sm text-amber-300">{message}</p>}
          <button type="submit" disabled={busy}
            className="w-full rounded-xl btn-vivid-blue on-vivid p-3 font-bold disabled:opacity-60">
            {busy ? 'Aguarde...' : mode === 'login' ? 'Entrar' : 'Criar conta'}
          </button>
        </form>
        <p className="mt-5 text-xs text-slate-400 text-center">
          Os dados antigos continuam no navegador até serem importados após o login.
        </p>
      </div>
    </div>
  );
}
