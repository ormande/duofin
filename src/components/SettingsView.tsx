import { useEffect, useState } from 'react';
import { Cloud, Download, Upload, UserRound } from 'lucide-react';
import { WorkspaceData } from '../types/finance';
import { LocalBackupButton } from './LocalBackupButton';

interface SettingsViewProps {
  cloudConnected: boolean;
  workspace: WorkspaceData;
  onImport: (file: File) => Promise<WorkspaceData>;
  userName: string;
  onSaveName: (name: string) => Promise<void>;
}

export function SettingsView({ cloudConnected, workspace, onImport, userName, onSaveName }: SettingsViewProps) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState('');
  const [name, setName] = useState(userName);
  const [nameBusy, setNameBusy] = useState(false);
  const [nameResult, setNameResult] = useState('');

  useEffect(() => setName(userName), [userName]);

  const saveName = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextName = name.trim().replace(/\s+/g, ' ');
    if (nextName.length < 2 || nextName.length > 60) {
      setNameResult('Use um nome de 2 a 60 caracteres.');
      return;
    }
    setNameBusy(true);
    setNameResult('');
    try {
      await onSaveName(nextName);
      setNameResult('Nome atualizado.');
    } catch (error) {
      setNameResult(error instanceof Error ? error.message : 'Não foi possível atualizar o nome.');
    } finally {
      setNameBusy(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-5 pb-8">
      <div>
        <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">Configurações</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">Perfil, backup e sincronização dos seus dados.</p>
      </div>
      <section className="mf-card rounded-2xl p-5">
        <div className="flex items-start gap-3 mb-4">
          <UserRound size={20} className="text-blue-500" />
          <div>
            <h3 className="font-bold text-slate-900 dark:text-white">Nome de usuário</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400">Nome exibido no app.</p>
          </div>
        </div>
        <form onSubmit={saveName} className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
          <input
            type="text"
            aria-label="Nome de usuário"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={60}
            autoComplete="nickname"
            className="mf-input w-full sm:flex-1 px-4 py-2.5 text-sm"
          />
          <button type="submit" disabled={nameBusy || name.trim() === userName}
            className="settings-action-button btn-vivid-blue px-5 py-2.5 text-sm font-bold disabled:opacity-50">
            {nameBusy ? 'Salvando...' : 'Salvar nome'}
          </button>
        </form>
        {nameResult && <p role="status" className="mt-2 text-sm text-slate-700 dark:text-slate-200">{nameResult}</p>}
      </section>
      <section className="mf-card rounded-2xl p-5 space-y-5">
        <div className="flex items-start gap-3">
          <Cloud size={20} className={cloudConnected ? 'text-emerald-500' : 'text-amber-500'} />
          <div>
            <h3 className="font-bold text-slate-900 dark:text-white">Sincronização</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {cloudConnected ? 'Dados sincronizados com o Supabase.' : 'Sem sincronização no momento. Confira a conexão antes de sair.'}
            </p>
          </div>
        </div>
        <div className="border-t border-slate-200 dark:border-white/10 pt-5 space-y-3">
          <div className="flex items-start gap-3">
            <Download size={20} className="text-emerald-500" />
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white">Exportar dados</h3>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Baixa uma cópia local em JSON. Guarde o arquivo em um lugar privado.
              </p>
            </div>
          </div>
          <LocalBackupButton workspace={workspace} />
        </div>
        <div className="border-t border-slate-200 dark:border-white/10 pt-5 space-y-3">
          <div className="flex items-start gap-3">
            <Upload size={20} className="text-blue-500" />
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white">Importar backup</h3>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Disponível para uma conta vazia. O arquivo original não é alterado.
              </p>
            </div>
          </div>
          <label className="settings-action-button btn-vivid-blue inline-flex cursor-pointer items-center justify-center px-5 py-2.5 text-sm font-bold">
            {busy ? 'Importando...' : 'Selecionar arquivo JSON'}
            <input type="file" accept=".json,application/json" className="hidden" disabled={busy}
              onChange={async (event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                setBusy(true);
                setResult('');
                try {
                  const restored = await onImport(file);
                  setResult(`Importado: ${restored.accounts.length} contas, ${restored.cards.length} cartão(ões) e ${restored.transactions.length} transações.`);
                } catch (error) {
                  setResult(error instanceof Error ? error.message : 'Falha ao importar.');
                } finally {
                  setBusy(false);
                  event.target.value = '';
                }
              }} />
          </label>
          {result && <p role="status" className="text-sm text-slate-700 dark:text-slate-200">{result}</p>}
        </div>
      </section>
    </div>
  );
}
