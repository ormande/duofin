export function LocalBackupButton() {
  const downloadBackup = () => {
    const entries = Object.fromEntries(
      Object.keys(localStorage)
        .filter((key) => key.startsWith('financas_pro_casal_') || key.startsWith('duofin_'))
        .map((key) => [key, localStorage.getItem(key)])
    );
    const payload = {
      format: 'duofin-local-storage-backup-v1',
      exportedAt: new Date().toISOString(),
      origin: location.origin,
      entries,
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
      className="fixed bottom-4 right-4 z-[100] rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-xl hover:bg-emerald-500"
      title="O arquivo pode conter dados financeiros e senhas antigas. Guarde-o em local privado."
    >
      Baixar backup completo
    </button>
  );
}
