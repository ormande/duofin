/**
 * Fonte e tamanho do texto do app: Figtree e tamanho "Padrão" (um pouco maior)
 * são os padrões; o usuário pode trocar em Configurações.
 * As escolhas ficam salvas neste navegador e são aplicadas antes do app desenhar.
 */

export const DEFAULT_FONT = 'Figtree';
const STORAGE_KEY = 'duofin_font';
const SIZE_STORAGE_KEY = 'duofin_font_size';
const FALLBACK = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";

export const FONT_SIZE_OPTIONS = [
  { id: 'compact', label: 'Pequena', note: 'Mais compacta', scale: '100%', samplePx: 14 },
  { id: 'normal', label: 'Padrão', note: 'Recomendada · leitura confortável', scale: '106.25%', samplePx: 15 },
  { id: 'large', label: 'Grande', note: 'Textos e números maiores', scale: '112.5%', samplePx: 17 },
  { id: 'xlarge', label: 'Extra grande', note: 'Máxima legibilidade', scale: '118.75%', samplePx: 19 },
] as const;

export type FontSizeId = (typeof FONT_SIZE_OPTIONS)[number]['id'];
export const DEFAULT_FONT_SIZE: FontSizeId = 'normal';

export const FONT_OPTIONS = [
  { name: 'Figtree', note: 'Padrão · limpa, pesos bem distintos', query: 'Figtree:wght@400..800' },
  { name: 'Inter', note: 'Neutra, ótima em números', query: 'Inter:wght@400..800' },
  { name: 'Manrope', note: 'Moderna e suave', query: 'Manrope:wght@400..800' },
  { name: 'Plus Jakarta Sans', note: 'Simpática, arredondada', query: 'Plus+Jakarta+Sans:wght@400..800' },
  { name: 'Nunito Sans', note: 'A mais macia', query: 'Nunito+Sans:opsz,wght@6..12,400..800' },
  { name: 'DM Sans', note: 'Geométrica, mais compacta', query: 'DM+Sans:opsz,wght@9..40,400..800' },
] as const;

export type FontName = (typeof FONT_OPTIONS)[number]['name'];

export function fontStack(name: string) {
  return `'${name}', ${FALLBACK}`;
}

/** Carrega a fonte do Google Fonts (a Figtree já vem pelo index.css). */
export function loadFont(name: string) {
  const font = FONT_OPTIONS.find((f) => f.name === name);
  if (!font || font.name === DEFAULT_FONT) return;
  const id = `font-${font.query.split(':')[0]}`;
  if (document.getElementById(id)) return;
  const link = document.createElement('link');
  link.id = id;
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${font.query}&display=swap`;
  document.head.appendChild(link);
}

export function getSavedFont(): FontName {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    const match = FONT_OPTIONS.find((f) => f.name === saved);
    return match ? match.name : DEFAULT_FONT;
  } catch {
    return DEFAULT_FONT;
  }
}

export function applyFont(name: string) {
  const valid = FONT_OPTIONS.find((f) => f.name === name)?.name ?? DEFAULT_FONT;
  loadFont(valid);
  const root = document.documentElement;
  if (valid === DEFAULT_FONT) {
    root.style.removeProperty('--font-sans');
    root.style.removeProperty('--font-display');
  } else {
    root.style.setProperty('--font-sans', fontStack(valid));
    root.style.setProperty('--font-display', fontStack(valid));
  }
}

export function saveFont(name: FontName) {
  try {
    localStorage.setItem(STORAGE_KEY, name);
  } catch {
    /* navegador sem armazenamento: aplica só nesta sessão */
  }
  applyFont(name);
}

export function getSavedFontSize(): FontSizeId {
  try {
    const saved = localStorage.getItem(SIZE_STORAGE_KEY);
    const match = FONT_SIZE_OPTIONS.find((opt) => opt.id === saved);
    return match ? match.id : DEFAULT_FONT_SIZE;
  } catch {
    return DEFAULT_FONT_SIZE;
  }
}

export function applyFontSize(sizeId: string) {
  const option = FONT_SIZE_OPTIONS.find((opt) => opt.id === sizeId) ?? FONT_SIZE_OPTIONS.find((opt) => opt.id === DEFAULT_FONT_SIZE)!;
  const root = document.documentElement;
  root.style.setProperty('--mf-font-scale', option.scale);
  root.dataset.fontSize = option.id;
}

export function saveFontSize(sizeId: FontSizeId) {
  try {
    localStorage.setItem(SIZE_STORAGE_KEY, sizeId);
  } catch {
    /* navegador sem armazenamento: aplica só nesta sessão */
  }
  applyFontSize(sizeId);
}
