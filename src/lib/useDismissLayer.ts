import { RefObject, useEffect, useRef } from 'react';

/**
 * Regra única para calendários, listas suspensas e menus:
 * - Só um fica aberto por vez: abrir outro fecha o anterior.
 * - Clique fora dele só fecha; o clique não chega ao que estava embaixo
 *   (não abre outro calendário, não fecha o modal, não aperta botão).
 * - Esc fecha só o suspenso, não o modal por trás.
 */

let closeActiveLayer: (() => void) | null = null;

export function useDismissLayer(
  isOpen: boolean,
  close: () => void,
  refs: Array<RefObject<HTMLElement | null>>
) {
  const closeRef = useRef(close);
  closeRef.current = close;
  const refsRef = useRef(refs);
  refsRef.current = refs;

  useEffect(() => {
    if (!isOpen) return;

    // Fecha qualquer outro suspenso aberto e assume o lugar dele
    const myClose = () => closeRef.current();
    if (closeActiveLayer && closeActiveLayer !== myClose) closeActiveLayer();
    closeActiveLayer = myClose;

    const isInside = (target: EventTarget | null) =>
      target instanceof Node && refsRef.current.some((r) => r.current?.contains(target));

    let swallowing = false;
    const swallow = (e: Event) => {
      if (!swallowing) return;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
    };

    const onPointerDown = (e: PointerEvent) => {
      if (isInside(e.target)) return;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      swallowing = true;
      // Encerra a "engolida" depois que o clique terminar
      window.setTimeout(() => {
        swallowing = false;
      }, 400);
      myClose();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      e.stopImmediatePropagation();
      myClose();
    };

    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('mousedown', swallow, true);
    document.addEventListener('mouseup', swallow, true);
    document.addEventListener('click', swallow, true);
    window.addEventListener('keydown', onKeyDown, true);

    return () => {
      if (closeActiveLayer === myClose) closeActiveLayer = null;
      document.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
      // Mantém a "engolida" do clique em andamento mesmo depois de fechar
      window.setTimeout(() => {
        document.removeEventListener('mousedown', swallow, true);
        document.removeEventListener('mouseup', swallow, true);
        document.removeEventListener('click', swallow, true);
      }, 400);
    };
  }, [isOpen]);
}
