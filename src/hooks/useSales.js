import { useState, useCallback, useEffect } from 'react';
import { listVentas } from '../services/dataProvider';

/**
 * Hook para manejar ventas
 */
export const useSales = () => {
  const [ventas, setVentas] = useState([]);

  const refreshVentas = useCallback(async () => {
    const result = await listVentas();
    setVentas(result.data || []);
  }, []);

  useEffect(() => {
    refreshVentas();
  }, [refreshVentas]);

  return {
    ventas,
    setVentas,
    refreshVentas
  };
};
