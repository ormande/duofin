export interface BankLogoOption {
  id: string;
  /** Valor salvo em BankAccount.icon (ex: "bank:nubank") */
  iconKey: string;
  name: string;
  /** Cor oficial da instituição (usada em detalhes/acentos da conta) */
  color: string;
  /** Fundo do círculo da logo para contraste perfeito */
  badgeBg: string;
  /** Caminho do SVG oficial em public/banks/ */
  logo: string;
  /** true quando o SVG já preenche o fundo inteiro */
  fullBleed?: boolean;
}

export const BANK_LOGOS: BankLogoOption[] = [
  // Bancos já presentes no app + 10 maiores instituições do Brasil
  { id: 'caixa', iconKey: 'bank:caixa', name: 'Caixa', color: '#005CA9', badgeBg: '#005CA9', logo: '/banks/caixa.svg', fullBleed: true },
  { id: 'nubank', iconKey: 'bank:nubank', name: 'Nubank', color: '#820AD1', badgeBg: '#820AD1', logo: '/banks/nubank.svg', fullBleed: true },
  { id: 'picpay', iconKey: 'bank:picpay', name: 'PicPay', color: '#11C76F', badgeBg: '#11C76F', logo: '/banks/picpay.svg' },
  { id: 'infinitepay', iconKey: 'bank:infinitepay', name: 'InfinitePay', color: '#171527', badgeBg: '#FFFFFF', logo: '/banks/infinitepay.svg' },
  { id: 'bradesco', iconKey: 'bank:bradesco', name: 'Bradesco', color: '#CC092F', badgeBg: '#CC2229', logo: '/banks/bradesco.svg', fullBleed: true },
  { id: 'itau', iconKey: 'bank:itau', name: 'Itaú', color: '#EC7000', badgeBg: '#003DA5', logo: '/banks/itau.svg', fullBleed: true },
  { id: 'bb', iconKey: 'bank:bb', name: 'Banco do Brasil', color: '#F8D117', badgeBg: '#F8D117', logo: '/banks/bb.svg', fullBleed: true },
  { id: 'santander', iconKey: 'bank:santander', name: 'Santander', color: '#EC0000', badgeBg: '#EC0000', logo: '/banks/santander.svg', fullBleed: true },
  { id: 'inter', iconKey: 'bank:inter', name: 'Inter', color: '#FF7A00', badgeBg: '#FFFFFF', logo: '/banks/inter.svg' },
  { id: 'btg', iconKey: 'bank:btg', name: 'BTG Pactual', color: '#001E61', badgeBg: '#FFFFFF', logo: '/banks/btg.svg' },
  { id: 'c6', iconKey: 'bank:c6', name: 'C6 Bank', color: '#18181B', badgeBg: '#18181B', logo: '/banks/c6.svg' },
  { id: 'mercadopago', iconKey: 'bank:mercadopago', name: 'Mercado Pago', color: '#009EE3', badgeBg: '#FFFFFF', logo: '/banks/mercadopago.svg' },
  { id: 'pagbank', iconKey: 'bank:pagbank', name: 'PagBank', color: '#00A868', badgeBg: '#FFFFFF', logo: '/banks/pagbank.svg' },
  { id: 'sicoob', iconKey: 'bank:sicoob', name: 'Sicoob', color: '#003B43', badgeBg: '#FFFFFF', logo: '/banks/sicoob.svg' },
  { id: 'midway', iconKey: 'bank:midway', name: 'Midway (Riachuelo)', color: '#004C49', badgeBg: '#004C49', logo: '/banks/midway.svg', fullBleed: true },
  { id: 'sicredi', iconKey: 'bank:sicredi', name: 'Sicredi', color: '#146E37', badgeBg: '#FFFFFF', logo: '/banks/sicredi.svg' },
];

const BANK_BY_ICON_KEY = new Map(BANK_LOGOS.map((b) => [b.iconKey, b]));

export function getBankLogoByIcon(iconName?: string | null): BankLogoOption | undefined {
  if (!iconName) return undefined;
  return BANK_BY_ICON_KEY.get(iconName);
}

/**
 * Cartões com emissor (logo de banco) usam sempre a cor oficial do banco:
 * o formulário esconde o seletor de cor nesse caso, mas cartões antigos
 * podem ter ficado com outra cor salva.
 */
export function withIssuerColors<T extends { cards: { icon?: string | null; color: string }[] }>(data: T): T {
  let changed = false;
  const cards = data.cards.map((card) => {
    const bank = getBankLogoByIcon(card.icon);
    if (!bank || card.color === bank.color) return card;
    changed = true;
    return { ...card, color: bank.color };
  });
  return changed ? { ...data, cards } : data;
}

/** Emissores de cartão de crédito selecionáveis no formulário de cartão (15). */
const CARD_ISSUER_IDS = [
  'nubank', 'itau', 'bradesco', 'santander', 'bb', 'caixa', 'inter', 'c6',
  'btg', 'mercadopago', 'picpay', 'pagbank', 'sicoob', 'sicredi', 'midway',
];

export const CARD_ISSUER_LOGOS: BankLogoOption[] = CARD_ISSUER_IDS
  .map((id) => BANK_LOGOS.find((b) => b.id === id))
  .filter((b): b is BankLogoOption => Boolean(b));
