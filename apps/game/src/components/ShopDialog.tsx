import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { ReactNode } from 'react';
import { Icon } from './Icons';

/** 상점은 강화 창이나 결과 화면 위에서도 열린다. 맨 위 창 안에서만 키보드를 처리한다. */
export function useDialogKeys<T extends HTMLElement>(onClose: () => void) {
  const dialog = useRef<T>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const previous = document.activeElement;
    const el = dialog.current!;
    el.focus({ preventScroll: true });
    const key = (event: KeyboardEvent) => {
      const layers = document.querySelectorAll('.scrim');
      if (layers[layers.length - 1] !== el.parentElement) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        close.current();
      }
      if (event.key !== 'Tab') return;
      const buttons = Array.from(el.querySelectorAll<HTMLElement>('button:enabled, summary, select, [href], [tabindex="0"]')).filter(b => b.offsetHeight > 0);
      const first = buttons[0];
      const last = buttons[buttons.length - 1];
      if (event.shiftKey ? document.activeElement === first || document.activeElement === el : document.activeElement === last) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    };
    window.addEventListener('keydown', key, true);
    return () => {
      window.removeEventListener('keydown', key, true);
      if (previous instanceof HTMLElement && previous.isConnected && (el.contains(document.activeElement) || document.activeElement === document.body)) {
        previous.focus({ preventScroll: true });
      }
    };
  }, []);
  return dialog;
}

export function ShopDialog({ title, onClose, wide, children }: { title: string; onClose: () => void; wide?: boolean; children: ReactNode }) {
  const dialog = useDialogKeys<HTMLElement>(onClose);
  return createPortal(<div className="scrim shop-scrim" onClick={onClose} data-shop-layer="">
    <section className={`sheet sheet-center ${wide ? 'shop-main' : 'shop-dialog'}`} ref={dialog} tabIndex={-1}
      role="dialog" aria-modal="true" aria-label={title} onClick={event => event.stopPropagation()}>
      <header className="sheet-head">
        <h2>{title}</h2>
        <button className="icon-btn" onClick={onClose} aria-label="닫기" data-back="close"><Icon name="close" /></button>
      </header>
      {children}
    </section>
  </div>, document.body);
}
