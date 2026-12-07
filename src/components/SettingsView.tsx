import { useState } from 'react';
import { Cloud, Download, Upload } from 'lucide-react';
import { WorkspaceData } from '../types/finance';
import { LocalBackupButton } from './LocalBackupButton';

interface SettingsViewProps {
  cloudConnected: boolean;
  workspace: WorkspaceData;
  onImport: (file: File) => Promise<WorkspaceData>;
}

export function SettingsView({ cloudConnected, workspace, onImport }: SettingsViewProps) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState('');

  return (
    <div className="max-w-2xl mx-auto space-y-5 pb-8">
      <div>
        <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">Configurações</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">Backup e sincronização dos seus dados.</p>
      </div>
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
          <label className="inline-flex cursor-pointer items-center rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white hover:bg-blue-500">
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
