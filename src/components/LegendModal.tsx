import React from 'react';
import { AppModal } from './ui/AppModal';
import { Paperclip, FileText } from 'lucide-react';

interface LegendModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function LegendModal({ isOpen, onClose }: LegendModalProps) {
  const legendItems = [
    {
      type: 'dot' as const,
      color: '#109868',
      label: 'Conta padrão',
    },
    {
      type: 'dot' as const,
      color: '#0D9488',
      label: 'Efetivar automaticamente quando vencer',
    },
    {
      type: 'dot' as const,
      color: '#4F46E5',
      label: 'Ignorar em Orçamentos',
    },
    {
      type: 'dot' as const,
      color: '#EC4899',
      label: 'Ignorar em Economia Mensal',
    },
    {
      type: 'dot' as const,
      color: '#EAB308',
      label: 'Excluído a partir do mês seguinte',
    },
    {
      type: 'dot' as const,
      color: '#0284C7',
      label: 'Fixas',
    },
    {
      type: 'dot' as const,
      color: '#64748B',
      label: 'Ignorar nos gráficos',
    },
    {
      type: 'dot' as const,
      color: '#D94332',
      label: 'Ignorar nos totais',
    },
    {
      type: 'dot' as const,
      color: '#854D0E',
      label: 'Conta para investimentos',
    },
    {
      type: 'dot' as const,
      color: '#8B5CF6',
      label: 'Adicionada a um calendário externo',
    },
    {
      type: 'icon' as const,
      icon: Paperclip,
      label: 'Anexo',
    },
    {
      type: 'icon' as const,
      icon: FileText,
      label: 'Observações',
    },
  ];

  return (
    <AppModal
      isOpen={isOpen}
      onClose={onClose}
      title="Legenda"
      maxWidth="md"
      headerColor="#1877F2"
    >
      <div className="space-y-4">
        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
          Veja o que as bolinhas coloridas que aparecem nos registros significam:
        </p>

        <div className="space-y-3 py-1">
          {legendItems.map((item, idx) => (
            <div key={idx} className="flex items-center gap-3">
              <div className="w-6 flex items-center justify-center shrink-0">
                {item.type === 'dot' ? (
                  <span
                    className="w-3 h-3 rounded-full inline-block shadow-xs"
                    style={{ backgroundColor: item.color }}
                  />
                ) : (
                  <item.icon size={16} className="text-slate-400 dark:text-slate-500" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <span className="text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200">
                  {item.label}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </AppModal>
  );
}
