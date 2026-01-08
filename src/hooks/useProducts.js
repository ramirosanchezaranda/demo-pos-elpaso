import { useState, useCallback, useEffect } from 'react';
import { listProductosPaginated } from '../services/dataProvider';
import { PROD_PAGE_SIZE } from '../utils/constants';

/**
 * Hook para manejar la carga y gestión de productos
 */
export const useProducts = (showToast) => {
  const [productos, setProductos] = useState([]);
  const [prodLoading, setProdLoading] = useState(false);
  const [prodPageSize] = useState(PROD_PAGE_SIZE);

  const loadProductosPage = useCallback(async (page = 1, pageSize = prodPageSize, retryCount = 0) => {
    const maxRetries = 3;
    console.log(`[loadProductosPage] Iniciando carga: page=${page}, pageSize=${pageSize}, intento=${retryCount + 1}/${maxRetries + 1}`);
    
    setProdLoading(true);
    try {
      const result = await listProductosPaginated({ page, pageSize });
      
      if (result.error) {
        throw result.error;
      }
      
      const prods = result.data || [];
      console.log(`[loadProductosPage] ✓ Cargados ${prods.length} productos`);
      setProductos(prods);
      return prods;
      
    } catch (e) {
      console.error('[loadProductosPage] ✗ Error completo:', e);
      console.error('[loadProductosPage] ✗ Tipo de error:', typeof e);
      console.error('[loadProductosPage] ✗ Stack:', e?.stack);
      
      const errorCode = e?.code || e?.error?.code;
      const errorMessage = e?.message || e?.error?.message || 'Error desconocido';
      
      console.error('[loadProductosPage] ✗ Mensaje formateado:', errorMessage);
      
      // Si es timeout (código 57014) y no hemos agotado reintentos
      if (errorCode === '57014' && retryCount < maxRetries) {
        console.log(`[loadProductosPage] ⏳ Timeout detectado. Reintentando en 1s... (intento ${retryCount + 2}/${maxRetries + 1})`);
        await new Promise(resolve => setTimeout(resolve, 1000));
        return loadProductosPage(page, pageSize, retryCount + 1);
      }
      
      // Si agotamos reintentos o es otro error
      const userMsg = errorCode === '57014'
        ? 'La consulta está tardando demasiado. Intenta reducir el número de productos o revisa tu conexión.'
        : errorMessage;
      
      showToast?.(userMsg, 'error', 7000);
      return [];
      
    } finally {
      setProdLoading(false);
    }
  }, [prodPageSize, showToast]);

  const refreshProductos = useCallback(async () => {
    await loadProductosPage(1, prodPageSize);
  }, [loadProductosPage, prodPageSize]);

  // Cargar productos al montar
  useEffect(() => {
    loadProductosPage(1, prodPageSize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
    productos,
    setProductos,
    prodLoading,
    loadProductosPage,
    refreshProductos,
    prodPageSize
  };
};
