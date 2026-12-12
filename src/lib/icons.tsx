import React from 'react';
import { getBankLogoByIcon } from './bankLogos';
import {
  Wallet, CreditCard, Landmark, PiggyBank, Banknote, Coins, TrendingUp, TrendingDown,
  ShoppingCart, ShoppingBag, Utensils, Coffee, Pizza, Wine, Home, Key, Lightbulb,
  Wifi, Tv, Smartphone, Car, Fuel, Bus, Plane, MapPin, HeartPulse, Pill, Stethoscope,
  Dumbbell, GraduationCap, BookOpen, Gamepad2, Film, Music, Ticket, Gift, Sparkles,
  Dog, Cat, Scissors, Shirt, Watch, Wrench,Hammer, ShieldCheck, Briefcase, Laptop,
  Award, DollarSign, Percent, Receipt, Tag, Target, Flame, Zap, Star, Crown, Gem,
  Calendar, Clock, Bell, Users, User, Heart, Smile, Sun, Umbrella, Camera, Headphones,
  Package, Truck, Globe, Layers, CircleDollarSign, HandCoins, ArrowLeftRight
} from 'lucide-react';

export const VIVID_PALETTE = [
  { name: 'Azul Elétrico', hex: '#0052FF' },
  { name: 'Ciano Neon', hex: '#00D4FF' },
  { name: 'Verde Esmeralda', hex: '#00E676' },
  { name: 'Verde Limão Vivo', hex: '#10B981' },
  { name: 'Vermelho Carmesim', hex: '#FF1744' },
  { name: 'Rosa Choque Vivo', hex: '#FF2E93' },
  { name: 'Roxo Intenso', hex: '#7C3AED' },
  { name: 'Violeta Elétrico', hex: '#A855F7' },
  { name: 'Laranja Solar', hex: '#FF6D00' },
  { name: 'Âmbar Ouro', hex: '#FFB300' },
  { name: 'Turquesa Oceano', hex: '#00BFA5' },
  { name: 'Índigo Profundo', hex: '#3D5AFE' },
  { name: 'Coral Vibrante', hex: '#FF5252' },
  { name: 'Magenta Vivo', hex: '#D500F9' },
  { name: 'Azul Royal', hex: '#2563EB' },
  { name: 'Amarelo Cyber', hex: '#FFD600' },
];

export const ICON_CATALOG: Record<string, { component: React.ComponentType<{ className?: string; size?: number; style?: React.CSSProperties }>; label: string; group: string }> = {
  // Finanças & Contas
  Wallet: { component: Wallet, label: 'Carteira', group: 'Finanças' },
  Landmark: { component: Landmark, label: 'Banco', group: 'Finanças' },
  CreditCard: { component: CreditCard, label: 'Cartão', group: 'Finanças' },
  PiggyBank: { component: PiggyBank, label: 'Cofre / Reserva', group: 'Finanças' },
  Banknote: { component: Banknote, label: 'Dinheiro', group: 'Finanças' },
  Coins: { component: Coins, label: 'Moedas', group: 'Finanças' },
  TrendingUp: { component: TrendingUp, label: 'Investimento', group: 'Finanças' },
  TrendingDown: { component: TrendingDown, label: 'Baixa', group: 'Finanças' },
  CircleDollarSign: { component: CircleDollarSign, label: 'Cifrão', group: 'Finanças' },
  HandCoins: { component: HandCoins, label: 'Proventos', group: 'Finanças' },
  DollarSign: { component: DollarSign, label: 'Dólar / Real', group: 'Finanças' },
  Percent: { component: Percent, label: 'Juros / Taxa', group: 'Finanças' },
  Receipt: { component: Receipt, label: 'Boleto / Fatura', group: 'Finanças' },
  ArrowLeftRight: { component: ArrowLeftRight, label: 'Transferência', group: 'Finanças' },

  // Alimentação
  ShoppingCart: { component: ShoppingCart, label: 'Supermercado', group: 'Alimentação' },
  Utensils: { component: Utensils, label: 'Restaurante', group: 'Alimentação' },
  Coffee: { component: Coffee, label: 'Café / Padaria', group: 'Alimentação' },
  Pizza: { component: Pizza, label: 'Delivery / Lanche', group: 'Alimentação' },
  Wine: { component: Wine, label: 'Bar / Bebidas', group: 'Alimentação' },

  // Casa & Contas Fixas
  Home: { component: Home, label: 'Moradia / Casa', group: 'Moradia' },
  Key: { component: Key, label: 'Aluguel', group: 'Moradia' },
  Lightbulb: { component: Lightbulb, label: 'Energia / Luz', group: 'Moradia' },
  Wifi: { component: Wifi, label: 'Internet', group: 'Moradia' },
  Tv: { component: Tv, label: 'Streaming / TV', group: 'Moradia' },
  Smartphone: { component: Smartphone, label: 'Celular', group: 'Moradia' },
  Wrench: { component: Wrench, label: 'Manutenção', group: 'Moradia' },
  Hammer: { component: Hammer, label: 'Reforma', group: 'Moradia' },

  // Transporte & Viagem
  Car: { component: Car, label: 'Carro / Uber', group: 'Transporte' },
  Fuel: { component: Fuel, label: 'Combustível', group: 'Transporte' },
  Bus: { component: Bus, label: 'Transporte Público', group: 'Transporte' },
  Plane: { component: Plane, label: 'Viagem / Avião', group: 'Transporte' },
  MapPin: { component: MapPin, label: 'Passeio / Pedágio', group: 'Transporte' },

  // Saúde & Bem-estar
  HeartPulse: { component: HeartPulse, label: 'Saúde', group: 'Saúde' },
  Pill: { component: Pill, label: 'Farmácia', group: 'Saúde' },
  Stethoscope: { component: Stethoscope, label: 'Consulta / Exame', group: 'Saúde' },
  Dumbbell: { component: Dumbbell, label: 'Academia / Esporte', group: 'Saúde' },
  Scissors: { component: Scissors, label: 'Salão / Barbearia', group: 'Saúde' },

  // Lazer, Compras & Estilo
  ShoppingBag: { component: ShoppingBag, label: 'Compras', group: 'Lazer & Compras' },
  Shirt: { component: Shirt, label: 'Roupas', group: 'Lazer & Compras' },
  Watch: { component: Watch, label: 'Acessórios', group: 'Lazer & Compras' },
  Gamepad2: { component: Gamepad2, label: 'Jogos / Games', group: 'Lazer & Compras' },
  Film: { component: Film, label: 'Cinema', group: 'Lazer & Compras' },
  Music: { component: Music, label: 'Show / Música', group: 'Lazer & Compras' },
  Ticket: { component: Ticket, label: 'Ingresso / Evento', group: 'Lazer & Compras' },
  Gift: { component: Gift, label: 'Presente', group: 'Lazer & Compras' },
  Camera: { component: Camera, label: 'Fotografia', group: 'Lazer & Compras' },
  Headphones: { component: Headphones, label: 'Assinatura Áudio', group: 'Lazer & Compras' },

  // Educação & Trabalho
  GraduationCap: { component: GraduationCap, label: 'Educação / Curso', group: 'Trabalho & Estudo' },
  BookOpen: { component: BookOpen, label: 'Livros', group: 'Trabalho & Estudo' },
  Briefcase: { component: Briefcase, label: 'Trabalho / Salário', group: 'Trabalho & Estudo' },
  Laptop: { component: Laptop, label: 'Freelance / Tech', group: 'Trabalho & Estudo' },
  Award: { component: Award, label: 'Bônus / Prêmio', group: 'Trabalho & Estudo' },

  // Família, Pets & Metas
  Heart: { component: Heart, label: 'Amor / Encontro', group: 'Pessoal & Metas' },
  Users: { component: Users, label: 'Família', group: 'Pessoal & Metas' },
  User: { component: User, label: 'Pessoal', group: 'Pessoal & Metas' },
  Dog: { component: Dog, label: 'Pet / Cachorro', group: 'Pessoal & Metas' },
  Cat: { component: Cat, label: 'Gato / Vet', group: 'Pessoal & Metas' },
  Target: { component: Target, label: 'Meta / Objetivo', group: 'Pessoal & Metas' },
  Sparkles: { component: Sparkles, label: 'Sonho / Especial', group: 'Pessoal & Metas' },
  Flame: { component: Flame, label: 'Urgente / Destaque', group: 'Pessoal & Metas' },
  Zap: { component: Zap, label: 'Rápido', group: 'Pessoal & Metas' },
  Star: { component: Star, label: 'Favorito', group: 'Pessoal & Metas' },
  Crown: { component: Crown, label: 'Premium', group: 'Pessoal & Metas' },
  Gem: { component: Gem, label: 'Joia / Casamento', group: 'Pessoal & Metas' },
  ShieldCheck: { component: ShieldCheck, label: 'Seguro / Reserva', group: 'Pessoal & Metas' },
  Tag: { component: Tag, label: 'Etiqueta', group: 'Pessoal & Metas' },
  Package: { component: Package, label: 'Encomenda', group: 'Pessoal & Metas' },
  Truck: { component: Truck, label: 'Frete / Mudança', group: 'Pessoal & Metas' },
  Globe: { component: Globe, label: 'Internacional', group: 'Pessoal & Metas' },
  Layers: { component: Layers, label: 'Outros', group: 'Pessoal & Metas' },
  Calendar: { component: Calendar, label: 'Mensalidade', group: 'Pessoal & Metas' },
  Clock: { component: Clock, label: 'Temporário', group: 'Pessoal & Metas' },
  Bell: { component: Bell, label: 'Lembrete', group: 'Pessoal & Metas' },
  Smile: { component: Smile, label: 'Bem-estar', group: 'Pessoal & Metas' },
  Sun: { component: Sun, label: 'Férias / Verão', group: 'Pessoal & Metas' },
  Umbrella: { component: Umbrella, label: 'Imprevisto', group: 'Pessoal & Metas' },
};

export function DynamicIcon({
  name,
  size = 18,
  className = '',
  style,
}: {
  name: string;
  size?: number;
  className?: string;
  style?: React.CSSProperties;
}) {
  const bank = getBankLogoByIcon(name);
  if (bank) {
    if (bank.fullBleed) {
      return (
        <img
          src={bank.logo}
          alt={bank.name}
          draggable={false}
          className={`w-full h-full object-cover rounded-full ${className}`}
          style={style}
        />
      );
    }
    return (
      <span
        className={`w-full h-full rounded-full flex items-center justify-center p-1.5 overflow-hidden ${className}`}
        style={{ backgroundColor: bank.badgeBg, ...style }}
      >
        <img
          src={bank.logo}
          alt={bank.name}
          draggable={false}
          className="w-full h-full object-contain"
        />
      </span>
    );
  }
  const entry = ICON_CATALOG[name] || ICON_CATALOG.Wallet;
  const IconComponent = entry.component;
  return <IconComponent size={size} className={className} style={style} />;
}
