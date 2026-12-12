import { useEffect, useState } from 'react';
import { ALargeSmall, Check, Cloud, Download, Type, Upload, UserRound } from 'lucide-react';
import { WorkspaceData } from '../types/finance';
import { LocalBackupButton } from './LocalBackupButton';
import {
  FONT_OPTIONS,
  FONT_SIZE_OPTIONS,
  FontName,
  FontSizeId,
  fontStack,
  getSavedFont,
  getSavedFontSize,
  loadFont,
  saveFont,
  saveFontSize,
} from '../lib/fontPreference';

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

  const [font, setFont] = useState<FontName>(() => getSavedFont());
  const [fontSize, setFontSize] = useState<FontSizeId>(() => getSavedFontSize());

  useEffect(() => setName(userName), [userName]);

  // Carrega todas as opções para que cada nome apareça na própria fonte
  useEffect(() => {
    FONT_OPTIONS.forEach((option) => loadFont(option.name));
  }, []);

  const chooseFont = (name: FontName) => {
    setFont(name);
    saveFont(name);
  };

  const chooseFontSize = (sizeId: FontSizeId) => {
    setFontSize(sizeId);
    saveFontSize(sizeId);
  };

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
        <h2 className="max-lg:hidden mf-page-title text-xl font-extrabold text-slate-900 dark:text-white">Configurações</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">Perfil, aparência, backup e sincronização dos seus dados.</p>
      </div>
      <section className="mf-card rounded-2xl p-5">
        <div className="flex items-start gap-3 mb-4">
          <UserRound size={20} className="text-blue-500" />
          <div>
            <h3 className="mf-title font-bold text-slate-900 dark:text-white">Nome de usuário</h3>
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
      <section className="mf-card rounded-2xl p-5">
        <div className="flex items-start gap-3 mb-4">
          <ALargeSmall size={20} className="text-[#1877F2] shrink-0 mt-0.5" />
          <div>
            <h3 className="mf-title font-bold text-slate-900 dark:text-white">Tamanho da fonte</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400">Ajusta textos e valores em todo o sistema. Vale só para este aparelho.</p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5" role="radiogroup" aria-label="Tamanho da fonte">
          {FONT_SIZE_OPTIONS.map((option) => {
            const active = option.id === fontSize;
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => chooseFontSize(option.id)}
                className={`flex items-center justify-between gap-3 text-left px-4 py-3 cursor-pointer transition ${
                  active
                    ? 'bg-[#1877F2]/15 text-[#1877F2] dark:text-[#60A5FA]'
                    : 'mf-card-interactive text-slate-800 dark:text-slate-100'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span
                    className="w-9 h-9 rounded-full bg-slate-200/70 dark:bg-white/10 flex items-center justify-center font-bold shrink-0 leading-none"
                    style={{ fontSize: `${option.samplePx}px` }}
                    aria-hidden="true"
                  >
                    Aa
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold leading-normal truncate">{option.label}</span>
                    <span className="block text-xs opacity-70 leading-normal truncate">{option.note}</span>
                  </span>
                </span>
                {active && <Check size={16} className="shrink-0" />}
              </button>
            );
          })}
        </div>
      </section>
      <section className="mf-card rounded-2xl p-5">
        <div className="flex items-start gap-3 mb-4">
          <Type size={20} className="text-violet-500 shrink-0 mt-0.5" />
          <div>
            <h3 className="mf-title font-bold text-slate-900 dark:text-white">Fonte do app</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400">Vale só para este aparelho.</p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" role="radiogroup" aria-label="Fonte do app">
          {FONT_OPTIONS.map((option) => {
            const active = option.name === font;
            return (
              <button
                key={option.name}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => chooseFont(option.name)}
                className={`flex items-center justify-between gap-3 text-left px-4 py-2.5 cursor-pointer transition ${
                  active
                    ? 'bg-[#1877F2]/15 text-[#1877F2] dark:text-[#60A5FA]'
                    : 'mf-card-interactive text-slate-800 dark:text-slate-100'
                }`}
              >
                <span className="min-w-0">
                  <span className="block text-sm font-semibold leading-normal truncate" style={{ fontFamily: fontStack(option.name) }}>
                    {option.name}
                  </span>
                  <span className="block text-xs opacity-70 leading-normal truncate" style={{ fontFamily: fontStack(option.name) }}>
                    {option.note}
                  </span>
                </span>
                {active && <Check size={16} className="shrink-0" />}
              </button>
            );
          })}
        </div>
      </section>
      <section className="mf-card rounded-2xl p-5 space-y-5">
        <div className="flex items-start gap-3">
          <Cloud size={20} className={cloudConnected ? 'text-emerald-500' : 'text-amber-500'} />
          <div>
            <h3 className="mf-title font-bold text-slate-900 dark:text-white">Sincronização</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {cloudConnected ? 'Dados sincronizados com o Supabase.' : 'Sem sincronização no momento. Confira a conexão antes de sair.'}
            </p>
          </div>
        </div>
        <div className="border-t border-slate-200 dark:border-white/10 pt-5 space-y-3">
          <div className="flex items-start gap-3">
            <Download size={20} className="text-emerald-500" />
            <div>
              <h3 className="mf-title font-bold text-slate-900 dark:text-white">Exportar dados</h3>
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
              <h3 className="mf-title font-bold text-slate-900 dark:text-white">Importar backup</h3>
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
