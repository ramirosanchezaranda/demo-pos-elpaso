import { useState, useCallback } from 'react';

/**
 * Hook para manejar toast notifications
 */
export const useToast = () => {
  const [toasts, setToasts] = useState([]);

  const showToast = useCallback((message, type = 'success', duration = 2000) => {
    // Para errores, asegurar una duración mínima de ~6s
    const effectiveDuration = type === 'error' ? Math.max(duration, 6000) : duration;
    const id = Date.now() + Math.random();
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, effectiveDuration);
  }, []);

  return { toasts, showToast };
};
