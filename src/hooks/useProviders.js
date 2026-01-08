import { useState, useCallback, useEffect, useMemo } from 'react';
import { listProveedores } from '../services/dataProvider';

/**
 * Hook para manejar proveedores
 */
export const useProviders = () => {
  const [proveedores, setProveedores] = useState([]);

  const refreshProveedores = useCallback(async () => {
    const result = await listProveedores();
    setProveedores(result.data || []);
  }, []);

  const proveedoresOrdenados = useMemo(() => {
    return (proveedores || []).slice().sort((a, b) =>
      (a?.nombre || '').localeCompare(b?.nombre || '', 'es', { sensitivity: 'base' })
    );
  }, [proveedores]);

  useEffect(() => {
    refreshProveedores();
  }, [refreshProveedores]);

  return {
    proveedores,
    setProveedores,
    proveedoresOrdenados,
    refreshProveedores
  };
};
