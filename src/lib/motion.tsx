import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

/**
 * Ritmo único de animação do app.
 * - Curva S: começa devagar, acelera no meio e freia no fim.
 * - Saída um pouco mais rápida que a entrada (parece mais responsivo).
 * - Nunca animar posição (left/top): só opacidade, escala e altura.
 * Os mesmos valores existem em CSS (--ease-s, --dur-in, --dur-out) no index.css.
 */
export const EASE_S = 'cubic-bezier(0.65, 0, 0.35, 1)';
export const DUR_IN = 240;
export const DUR_OUT = 170;
export const DUR_EXPAND = 280;

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Mantém um elemento montado enquanto a animação de saída roda.
 * `closing` fica true durante a saída; depois de `exitMs` ele é desmontado.
 */
export function usePresence(open: boolean, exitMs: number = DUR_OUT) {
  const [mounted, setMounted] = useState(open);

  useEffect(() => {
    if (open) {
      setMounted(true);
      return;
    }
    if (!mounted) return;
    const t = window.setTimeout(() => setMounted(false), prefersReducedMotion() ? 120 : exitMs);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return { mounted: open || mounted, closing: !open && mounted };
}

/**
 * Expande e recolhe o conteúdo animando a altura com a curva S.
 * Nada aparece ou some "de uma vez": o card cresce e encolhe suavemente.
 * Enquanto fecha, mostra o último conteúdo que tinha (não pisca vazio).
 */
export function Collapse({
  open,
  children,
  className = '',
  duration = DUR_EXPAND,
  onOpened,
}: {
  open: boolean;
  children: React.ReactNode;
  className?: string;
  duration?: number;
  /** Chamado quando a expansão termina (ex.: focar o campo que apareceu) */
  onOpened?: () => void;
}) {
  const { mounted } = usePresence(open, duration);
  const ref = useRef<HTMLDivElement>(null);
  const anim = useRef<Animation | null>(null);
  const lastChildren = useRef(children);
  if (open) lastChildren.current = children;
  const isFirst = useRef(true);
  const wasMounted = useRef(false);
  const onOpenedRef = useRef(onOpened);
  onOpenedRef.current = onOpened;

  useLayoutEffect(() => {
    const el = ref.current;
    const justMounted = !wasMounted.current && !!el;
    wasMounted.current = !!el;
    const first = isFirst.current;
    isFirst.current = false;
    if (!el) return;
    // Já aberto na primeira renderização (ex.: editar lançamento parcelado): sem animação
    if (first && open) return;

    const from = justMounted ? 0 : el.getBoundingClientRect().height;
    const fromOpacity = justMounted ? 0 : Number(getComputedStyle(el).opacity);
    anim.current?.cancel();
    const to = open ? el.scrollHeight : 0;

    if (prefersReducedMotion()) {
      anim.current = el.animate(
        [{ opacity: fromOpacity }, { opacity: open ? 1 : 0 }],
        { duration: 120, fill: open ? 'none' : 'forwards' }
      );
      if (open) onOpenedRef.current?.();
      return;
    }

    el.style.overflow = 'hidden';
    const a = el.animate(
      [
        { height: `${from}px`, opacity: fromOpacity },
        { height: `${to}px`, opacity: open ? 1 : 0 },
      ],
      { duration: open ? duration : Math.round(duration * 0.8), easing: EASE_S, fill: open ? 'none' : 'forwards' }
    );
    anim.current = a;
    a.onfinish = () => {
      if (anim.current !== a) return;
      if (open) {
        el.style.overflow = '';
        onOpenedRef.current?.();
      }
    };
  }, [open, mounted]);

  if (!mounted) return null;
  return (
    <div ref={ref} className={className} inert={!open ? true : undefined}>
      {open ? children : lastChildren.current}
    </div>
  );
}

/**
 * Anima a altura de um bloco quando `trigger` muda e o conteúdo é trocado
 * (ex.: Despesa → Cartão). A altura vai da antiga para a nova com a curva S
 * e o conteúdo novo entra com um fade curto.
 */
export function useHeightMorph<T extends HTMLElement>(trigger: unknown) {
  const ref = useRef<T>(null);
  const lastHeight = useRef<number | null>(null);
  const observed = useRef<T | null>(null);
  const observer = useRef<ResizeObserver | null>(null);
  const shownAt = useRef(0);

  const isMorphing = (el: HTMLElement) =>
    el.getAnimations().some((a) => a.id === 'height-morph');

  // 1) Quando o gatilho muda: anima da altura antiga para a nova
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const from = lastHeight.current;
    // Logo que o bloco aparece (modal abrindo) não anima: o modal já tem a própria entrada
    if (from == null || performance.now() - shownAt.current < 450) return;
    el.getAnimations().forEach((a) => a.id === 'height-morph' && a.cancel());
    const to = el.getBoundingClientRect().height;
    lastHeight.current = to;

    const reduced = prefersReducedMotion();
    el.animate([{ opacity: 0.35 }, { opacity: 1 }], {
      duration: reduced ? 120 : DUR_IN,
      easing: EASE_S,
    });
    if (reduced || Math.abs(from - to) < 1) return;

    el.style.overflow = 'hidden';
    const a = el.animate([{ height: `${from}px` }, { height: `${to}px` }], {
      duration: DUR_EXPAND,
      easing: EASE_S,
    });
    a.id = 'height-morph';
    a.onfinish = () => {
      if (el.getAnimations().some((x) => x.id === 'height-morph' && x !== a)) return;
      el.style.overflow = '';
      lastHeight.current = el.getBoundingClientRect().height;
    };
  }, [trigger]);

  // 2) A cada renderização: acompanha o elemento e guarda a altura atual
  useLayoutEffect(() => {
    const el = ref.current;
    if (el !== observed.current) {
      observer.current?.disconnect();
      observed.current = el;
      lastHeight.current = null;
      if (el && typeof ResizeObserver !== 'undefined') {
        shownAt.current = performance.now();
        observer.current = new ResizeObserver(() => {
          if (!isMorphing(el)) lastHeight.current = el.getBoundingClientRect().height;
        });
        observer.current.observe(el);
      }
    }
    if (el && !isMorphing(el)) lastHeight.current = el.getBoundingClientRect().height;
  });

  useEffect(() => () => observer.current?.disconnect(), []);

  return ref;
}

/**
 * Menu, aviso ou painel flutuante que entra e sai com animação (mf-pop-in / mf-pop-out).
 * Enquanto sai, mantém o último conteúdo para não piscar vazio.
 */
export function Pop({
  open,
  className = '',
  origin = 'top right',
  children,
  onClick,
  role,
}: {
  open: boolean;
  className?: string;
  /** Ponto de onde o elemento cresce (CSS transform-origin). */
  origin?: string;
  children: React.ReactNode;
  onClick?: React.MouseEventHandler<HTMLDivElement>;
  role?: string;
}) {
  const { mounted, closing } = usePresence(open, 150);
  const last = useRef(children);
  if (open) last.current = children;
  if (!mounted) return null;
  return (
    <div
      role={role}
      onClick={onClick}
      inert={closing ? true : undefined}
      className={`${className} ${closing ? 'mf-pop-out' : 'mf-pop-in'}`}
      style={{ transformOrigin: origin }}
    >
      {open ? children : last.current}
    </div>
  );
}

/** True abaixo de 1024 px (celular e tablet em pé): o app troca para o layout de celular. */
export function useIsMobile(breakpoint = 1024) {
  const query = `(max-width: ${breakpoint - 1}px)`;
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(query).matches
  );
  useEffect(() => {
    const mq = window.matchMedia(query);
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, [query]);
  return isMobile;
}

/**
 * Arrastar uma folha para baixo para fechar (como no iOS).
 * Passe `handlers` na alça/cabeçalho e `ref` no painel. Soltar depois de ~110 px
 * (ou com um puxão rápido) fecha; antes disso a folha volta ao lugar.
 */
export function useSheetDrag<T extends HTMLElement>(onClose: () => void, enabled = true) {
  const ref = useRef<T>(null);
  const start = useRef<{ y: number; t: number } | null>(null);
  const delta = useRef(0);

  const onPointerDown = (e: React.PointerEvent) => {
    if (!enabled || e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button, input, select, textarea, a')) return;
    start.current = { y: e.clientY, t: performance.now() };
    delta.current = 0;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const el = ref.current;
    if (!start.current || !el) return;
    // Para cima resiste (borracha); para baixo acompanha o dedo
    const raw = e.clientY - start.current.y;
    delta.current = raw < 0 ? raw / 6 : raw;
    el.style.transition = 'none';
    el.style.transform = `translate3d(0, ${delta.current}px, 0)`;
  };
  const onPointerUp = () => {
    const el = ref.current;
    if (!start.current || !el) return;
    const elapsed = performance.now() - start.current.t;
    const velocity = delta.current / Math.max(1, elapsed);
    start.current = null;
    if (delta.current > 110 || (delta.current > 30 && velocity > 0.6)) {
      // Já saiu da tela pelo arraste: a animação de saída não deve recomeçar do topo
      el.dataset.dragClosed = 'true';
      el.style.transition = `transform 200ms ${EASE_S}`;
      el.style.transform = 'translate3d(0, 100%, 0)';
      window.setTimeout(onClose, 120);
    } else {
      el.style.transition = 'transform 260ms cubic-bezier(0.32, 0.72, 0, 1)';
      el.style.transform = '';
    }
  };
  return {
    ref,
    handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp },
  };
}
