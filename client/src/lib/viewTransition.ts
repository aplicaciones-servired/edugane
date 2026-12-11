import { flushSync } from 'react-dom';

type DocumentWithViewTransition = Document & {
  startViewTransition?: (updateCallback: () => void) => {
    finished: Promise<void>;
    ready: Promise<void>;
    updateCallbackDone: Promise<void>;
  };
};

/**
 * Ejecuta una actualización de estado de React dentro de la View Transitions API
 * nativa del navegador (misma base que Astro <ClientRouter />) con respaldo
 * automático si el navegador no la soporta o el usuario prefiere movimiento reducido.
 */
export function runViewTransition(updateFn: () => void): void {
  if (typeof document === 'undefined') {
    updateFn();
    return;
  }

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const doc = document as DocumentWithViewTransition;
  if (prefersReducedMotion || typeof doc.startViewTransition !== 'function') {
    updateFn();
    return;
  }

  const root = document.documentElement;
  root.dataset.vt = 'true';

  try {
    const transition = doc.startViewTransition(() => {
      flushSync(updateFn);
    });
    void transition.finished.finally(() => {
      delete root.dataset.vt;
    });
  } catch {
    delete root.dataset.vt;
    updateFn();
  }
}
