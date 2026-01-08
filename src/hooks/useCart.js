import { useState, useCallback, useMemo } from 'react';
import { subtotalItem } from '../utils/calculations';

/**
 * Hook para manejar el carrito de compras
 */
export const useCart = (showToast) => {
  const [carrito, setCarrito] = useState([]);
  const [metodoPago, setMetodoPago] = useState('');
  const [efectivoRecibido, setEfectivoRecibido] = useState('');
  const [abonaJusto, setAbonaJusto] = useState(false);
  const [isProcessingSale, setIsProcessingSale] = useState(false);

  const totalCarrito = useMemo(
    () => carrito.reduce((sum, item) => sum + subtotalItem(item), 0),
    [carrito]
  );

  const agregarAlCarrito = useCallback((producto) => {
    if (!producto || !producto.id) {
      showToast?.('Producto inválido', 'error');
      return;
    }

    setCarrito(prev => {
      const existe = prev.find(item => item.id === producto.id);
      if (existe) {
        return prev.map(item =>
          item.id === producto.id
            ? { ...item, cantidad: item.cantidad + 1 }
            : item
        );
      }
      return [...prev, { ...producto, cantidad: 1 }];
    });

    showToast?.(`${producto.nombre} agregado al carrito`, 'success', 1500);
  }, [showToast]);

  const quitarDelCarrito = useCallback((id) => {
    setCarrito(prev => prev.filter(item => item.id !== id));
  }, []);

  const limpiarCarrito = useCallback(() => {
    setCarrito([]);
    setMetodoPago('');
    setEfectivoRecibido('');
    setAbonaJusto(false);
  }, []);

  return {
    carrito,
    setCarrito,
    metodoPago,
    setMetodoPago,
    efectivoRecibido,
    setEfectivoRecibido,
    abonaJusto,
    setAbonaJusto,
    isProcessingSale,
    setIsProcessingSale,
    totalCarrito,
    agregarAlCarrito,
    quitarDelCarrito,
    limpiarCarrito
  };
};
