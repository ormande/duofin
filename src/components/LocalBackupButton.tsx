import { WorkspaceData } from '../types/finance';
import { toPersonalWorkspace } from '../lib/supabase';

export function LocalBackupButton({ workspace }: { workspace: WorkspaceData }) {
  const downloadBackup = () => {
    const payload = {
      format: 'duofin-personal-backup-v2',
      exportedAt: new Date().toISOString(),
      workspace: toPersonalWorkspace(workspace),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `duofin-backup-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <button
      type="button"
      onClick={downloadBackup}
      className="settings-action-button btn-vivid-emerald inline-flex items-center justify-center px-5 py-2.5 text-sm font-bold"
      title="Baixa seus dados financeiros em JSON, sem senhas."
    >
      Exportar backup completo
    </button>
  );
}
