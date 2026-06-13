import { useEffect } from 'react';

/**
 * Guard against accidental navigation when form is dirty.
 * Uses browser-level beforeunload (works with <BrowserRouter>).
 */
export function useImportGuard(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);
}
