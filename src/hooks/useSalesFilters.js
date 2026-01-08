import { useState, useEffect } from 'react';

/**
 * Hook para manejar filtros de ventas/historial
 */
export const useSalesFilters = () => {
  const [filtroMetodoPago, setFiltroMetodoPago] = useState('todos');
  const [filtroFechaTipo, setFiltroFechaTipo] = useState('todos');
  
  const now = new Date();
  const [filtroMes, setFiltroMes] = useState(now.getMonth());
  const [filtroAnio, setFiltroAnio] = useState(now.getFullYear());
  const [rangoInicio, setRangoInicio] = useState('');
  const [rangoFin, setRangoFin] = useState('');

  // Restaurar filtros desde localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem('ventasFilters');
      if (saved) {
        const f = JSON.parse(saved);
        if (f.filtroMetodoPago !== undefined) setFiltroMetodoPago(f.filtroMetodoPago);
        if (f.filtroFechaTipo !== undefined) setFiltroFechaTipo(f.filtroFechaTipo);
        if (f.filtroMes !== undefined) setFiltroMes(f.filtroMes);
        if (f.filtroAnio !== undefined) setFiltroAnio(f.filtroAnio);
        if (f.rangoInicio !== undefined) setRangoInicio(f.rangoInicio);
        if (f.rangoFin !== undefined) setRangoFin(f.rangoFin);
      }
    } catch (e) {
      console.error('Error restaurando filtros de ventas:', e);
    }
  }, []);

  // Persistir filtros
  useEffect(() => {
    try {
      localStorage.setItem('ventasFilters', JSON.stringify({
        filtroMetodoPago,
        filtroFechaTipo,
        filtroMes,
        filtroAnio,
        rangoInicio,
        rangoFin
      }));
    } catch (e) {
      console.error('Error guardando filtros de ventas:', e);
    }
  }, [filtroMetodoPago, filtroFechaTipo, filtroMes, filtroAnio, rangoInicio, rangoFin]);

  return {
    filtroMetodoPago,
    setFiltroMetodoPago,
    filtroFechaTipo,
    setFiltroFechaTipo,
    filtroMes,
    setFiltroMes,
    filtroAnio,
    setFiltroAnio,
    rangoInicio,
    setRangoInicio,
    rangoFin,
    setRangoFin
  };
};
