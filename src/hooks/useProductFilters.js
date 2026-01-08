import { useState, useEffect } from 'react';
import { CATEGORIAS } from '../utils/constants';

/**
 * Hook para manejar filtros de productos
 */
export const useProductFilters = () => {
  const [busqueda, setBusqueda] = useState('');
  const [filtroCategoria, setFiltroCategoria] = useState('todas');
  const [ordenProductos, setOrdenProductos] = useState('recientes');
  const [showDisabledProducts, setShowDisabledProducts] = useState(false);
  const [productoVista, setProductoVista] = useState('galeria');

  // Restaurar filtros desde localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem('productosFilters');
      if (saved) {
        const f = JSON.parse(saved);
        if (f.busqueda !== undefined) setBusqueda(f.busqueda);
        if (f.filtroCategoria !== undefined) setFiltroCategoria(f.filtroCategoria);
        if (f.ordenProductos !== undefined) setOrdenProductos(f.ordenProductos);
        if (f.showDisabledProducts !== undefined) setShowDisabledProducts(f.showDisabledProducts);
        if (f.productoVista !== undefined) setProductoVista(f.productoVista);
      }
    } catch (e) {
      console.error('Error restaurando filtros:', e);
    }
  }, []);

  // Persistir filtros
  useEffect(() => {
    try {
      localStorage.setItem('productosFilters', JSON.stringify({
        busqueda,
        filtroCategoria,
        ordenProductos,
        showDisabledProducts,
        productoVista
      }));
    } catch (e) {
      console.error('Error guardando filtros:', e);
    }
  }, [busqueda, filtroCategoria, ordenProductos, showDisabledProducts, productoVista]);

  return {
    busqueda,
    setBusqueda,
    filtroCategoria,
    setFiltroCategoria,
    ordenProductos,
    setOrdenProductos,
    showDisabledProducts,
    setShowDisabledProducts,
    productoVista,
    setProductoVista,
    categorias: CATEGORIAS
  };
};
