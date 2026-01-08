import React, { useMemo, useState } from 'react';
import { AlertCircle, Package, TrendingDown, BarChart3, RefreshCw, ChevronDown, ChevronUp } from 'lucide-react';
import { CATEGORIAS } from '../utils/constants';

const StockSection = ({ productos = [], ventas = [], refreshProductos }) => {
  // Controles fijos internos (sin UI)
  const periodoDias = 30;
  const periodoCortoDias = 7;
  const targetCoverageDays = 14;
  // UI state: colapsables por card y tooltips
  const [openAgotados, setOpenAgotados] = useState(false);
  const [openPocoStock, setOpenPocoStock] = useState(false);
  const [openUnoConVentas, setOpenUnoConVentas] = useState(false);
  const [openUnoSinVentas, setOpenUnoSinVentas] = useState(false);
  const [openSuficiente, setOpenSuficiente] = useState(false);
  const [openAlertas, setOpenAlertas] = useState(false);
  const [openTopVendidos, setOpenTopVendidos] = useState(false);
  const [openPocasCard, setOpenPocasCard] = useState(false);
  const [openSinMovimiento, setOpenSinMovimiento] = useState(false);
  const [tooltipKPI, setTooltipKPI] = useState(null); // null | 'total' | 'top10' | 'movimiento' | 'sinVentas'
  
  // Estados de filtros
  const [filtroNombre, setFiltroNombre] = useState('');
  const [filtroCategoria, setFiltroCategoria] = useState('');
  const [filtroVentas, setFiltroVentas] = useState('todos'); // 'todos' | 'con-ventas' | 'sin-ventas'

  const pocoMax = 10; // 'Poco' fijo entre 2 y 10

  // Productos con 1 unidad pero con ventas en la ventana corta
  const desdeCorto = Date.now() - 1000 * 60 * 60 * 24 * periodoCortoDias;
  const ventasPorProductoCorto = useMemo(() => {
    const map = new Map();
    for (const v of ventas || []) {
      try {
        const fecha = new Date(v.fecha);
        if (isNaN(fecha)) continue;
        if (fecha.getTime() < desdeCorto) continue;
        for (const it of v.productos || []) {
          const id = it.id;
          const qty = Number(it.cantidad) || 0;
          const prev = map.get(id) || 0;
          map.set(id, prev + qty);
        }
      } catch (e) { }
    }
    return map;
  }, [ventas, periodoCortoDias]);

  // Ventas por producto en la ventana seleccionada (30 días)
  const ventasPorProducto = useMemo(() => {
    const map = new Map();
    const desde = Date.now() - 1000 * 60 * 60 * 24 * periodoDias;
    for (const v of ventas || []) {
      try {
        const fecha = new Date(v.fecha);
        if (isNaN(fecha)) continue;
        if (fecha.getTime() < desde) continue;
        for (const it of v.productos || []) {
          const id = it.id;
          const qty = Number(it.cantidad) || 0;
          const prev = map.get(id) || 0;
          map.set(id, prev + qty);
        }
      } catch (e) {
        // ignore malformaciones
      }
    }
    return map;
  }, [ventas, periodoDias]);

  // Aplicar filtros a productos
  const productosFiltrados = useMemo(() => {
    let filtered = productos;
    
    // Filtro por nombre
    if (filtroNombre.trim()) {
      const search = filtroNombre.toLowerCase();
      filtered = filtered.filter(p => 
        (p.nombre || '').toLowerCase().includes(search)
      );
    }
    
    // Filtro por categoría
    if (filtroCategoria && filtroCategoria !== 'todas') {
      filtered = filtered.filter(p => p.categoria === filtroCategoria);
    }
    
    // Filtro por ventas
    if (filtroVentas === 'con-ventas') {
      filtered = filtered.filter(p => (ventasPorProducto.get(p.id) || 0) > 0);
    } else if (filtroVentas === 'sin-ventas') {
      filtered = filtered.filter(p => (ventasPorProducto.get(p.id) || 0) === 0);
    }
    
    return filtered;
  }, [productos, filtroNombre, filtroCategoria, filtroVentas, ventasPorProducto]);

  // Categorías predefinidas del sistema (con acentos correctos)
  const categoriasUnicas = CATEGORIAS;

  // Conteos y listas basados en productos filtrados
  const productosSinStock = productosFiltrados.filter(p => Number(p.stock || 0) <= 0);
  const productosBajoStockRange = productosFiltrados.filter(p => {
    const s = Number(p.stock || 0);
    return s >= 2 && s <= pocoMax;
  });
  const productosSoloUno = productosFiltrados.filter(p => Number(p.stock || 0) === 1);
  const unoConVentas = productosSoloUno.filter(p => (ventasPorProductoCorto.get(p.id) || 0) > 0);
  const unoSinVentas = productosSoloUno.filter(p => (ventasPorProductoCorto.get(p.id) || 0) === 0);
  const productosMasDe10 = productosFiltrados.filter(p => Number(p.stock || 0) > pocoMax);

  // Ventas históricas totales (sin límite de tiempo) para Top 10
  const ventasHistoricas = useMemo(() => {
    const map = new Map();
    for (const v of ventas || []) {
      try {
        for (const it of v.productos || []) {
          const id = it.id;
          const qty = Number(it.cantidad) || 0;
          const prev = map.get(id) || 0;
          map.set(id, prev + qty);
        }
      } catch (e) {
        // ignore malformaciones
      }
    }
    return map;
  }, [ventas]);

  // Estimaciones de stock: usar periodoDias para promedio diario (con productos filtrados)
  const stockEstimates = useMemo(() => {
    const arr = [];
    for (const p of productosFiltrados || []) {
      const totalPeriodo = ventasPorProducto.get(p.id) || 0;
      const avgPerDay = periodoDias > 0 ? totalPeriodo / periodoDias : 0;
      const diasRestantes = avgPerDay > 0 ? (Number(p.stock || 0) / avgPerDay) : Number.POSITIVE_INFINITY;
      // Clasificar para aplicar colores y prioridades en la UI
      const stock = Number(p.stock || 0);
      const hasSalesShort = (ventasPorProductoCorto.get(p.id) || 0) > 0 || (ventasPorProducto.get(p.id) || 0) > 0;
  let category = 'default';
  if (stock <= 0) category = 'agotado';
  else if (stock === 1 && hasSalesShort) category = 'uno_con_ventas';
  else if (stock === 1 && !hasSalesShort) category = 'uno_sin_ventas';
  else if (stock > pocoMax) category = 'suficiente';
  else if (stock >= 2 && stock <= pocoMax) category = 'poco';
      arr.push({ id: p.id, nombre: p.nombre, stock, avgPerDay, diasRestantes, category });
    }
    arr.sort((a, b) => a.diasRestantes - b.diasRestantes);
    return arr;
  }, [productosFiltrados, ventasPorProducto, periodoDias, ventasPorProductoCorto, pocoMax]);

  // Top vendidos en el periodo (limit 15) - filtrado
  const topVendidos = useMemo(() => {
    const arr = [];
    for (const [id, qty] of ventasPorProducto.entries()) {
      const p = productosFiltrados.find(x => x.id === id);
      if (p) { // Solo incluir si está en productos filtrados
        arr.push({ id, nombre: p.nombre || `ID ${id}`, qty });
      }
    }
    arr.sort((a, b) => b.qty - a.qty);
    return arr.slice(0, 15);
  }, [ventasPorProducto, productosFiltrados]);

  // Top vendidos en ventana corta (ej: 1-7 días) para detectar "más vendidas en menor tiempo" - aumentado a 15
  const topVendidosCorto = useMemo(() => {
    const arr = [];
    for (const [id, qty] of ventasPorProductoCorto.entries()) {
      const p = productos.find(x => x.id === id);
      arr.push({ id, nombre: p?.nombre || `ID ${id}`, qty });
    }
    arr.sort((a, b) => b.qty - a.qty);
    return arr.slice(0, 15);
  }, [ventasPorProductoCorto, productos]);

  // Top 10 históricos (todas las ventas, sin límite de tiempo)
  const top10Historicos = useMemo(() => {
    const arr = [];
    for (const [id, qty] of ventasHistoricas.entries()) {
      const p = productos.find(x => x.id === id);
      arr.push({ id, nombre: p?.nombre || `ID ${id}`, qty });
    }
    arr.sort((a, b) => b.qty - a.qty);
    return arr.slice(0, 10);
  }, [ventasHistoricas, productos]);

  // Se eliminaron las recomendaciones automáticas (según tu pedido). El UI mostrará datos y leyenda.

  // Resumen rapido con estadísticas útiles
  const resumen = useMemo(() => {
    const total = productos.length;
    // Productos con movimiento (vendidos en últimos 30 días) - ordenados por más ventas
    const conMovimiento = stockEstimates.filter(s => (ventasPorProducto.get(s.id) || 0) > 0).length;
    const productosConMovimiento = stockEstimates
      .filter(s => (ventasPorProducto.get(s.id) || 0) > 0)
      .map(s => ({ ...s, ventasPeriodo: ventasPorProducto.get(s.id) || 0 }))
      .sort((a, b) => b.ventasPeriodo - a.ventasPeriodo)
      .slice(0, 10); // Top 10 con más movimiento
    
    // Productos sin ventas (sin ventas en 30 días) - ordenados por más stock, TODOS
    const sinMovimiento = total - conMovimiento;
    const productosSinMovimiento = stockEstimates
      .filter(s => (ventasPorProducto.get(s.id) || 0) === 0)
      .sort((a, b) => b.stock - a.stock); // Mayor stock primero, TODOS los productos
    
    // Top 10 ventas históricas: suma de unidades vendidas de los 10 productos más vendidos de todos los tiempos
    const top10Ventas = top10Historicos.reduce((acc, t) => acc + t.qty, 0);
    
    // Sin stock con muchas ventas: stock = 0 pero con ventas en 30 días
    const sinStockConVentas = stockEstimates.filter(s => s.stock === 0 && (ventasPorProducto.get(s.id) || 0) > 0).length;
    const productosSinStockConVentas = stockEstimates
      .filter(s => s.stock === 0 && (ventasPorProducto.get(s.id) || 0) > 0)
      .map(s => ({ ...s, ventasPeriodo: ventasPorProducto.get(s.id) || 0 }))
      .sort((a, b) => b.ventasPeriodo - a.ventasPeriodo)
      .slice(0, 10);
    
    // Poco stock con muchas ventas: stock entre 1-5 con ventas altas
    const pocoStockConVentas = stockEstimates.filter(s => s.stock >= 1 && s.stock <= 5 && (ventasPorProducto.get(s.id) || 0) > 0).length;
    const productosPocoStockConVentas = stockEstimates
      .filter(s => s.stock >= 1 && s.stock <= 5 && (ventasPorProducto.get(s.id) || 0) > 0)
      .map(s => ({ ...s, ventasPeriodo: ventasPorProducto.get(s.id) || 0 }))
      .sort((a, b) => b.ventasPeriodo - a.ventasPeriodo)
      .slice(0, 10);
    
    return { 
      total, 
      conMovimiento, 
      sinMovimiento, 
      top10Ventas,
      productosConMovimiento,
      productosSinMovimiento,
      top10Lista: top10Historicos,
      sinStockConVentas,
      productosSinStockConVentas,
      pocoStockConVentas,
      productosPocoStockConVentas
    };
  }, [productos, stockEstimates, ventasPorProducto, top10Historicos]);

  // Función helper para descargar card como PDF usando window.print
  const downloadCardAsPDF = (title, items) => {
    const rows = items.map(item => {
      const nombre = item.nombre || item.name || '';
      const stock = item.stock !== undefined ? item.stock : '—';
      const extra = item.qty ? `${item.qty} vendidos` : item.ventasPeriodo ? `${item.ventasPeriodo} vendidos` : '';
      return `<tr><td>${nombre}</td><td>${stock}</td><td>${extra}</td></tr>`;
    }).join('');
    
    const html = `
      <html>
        <head>
          <meta charset="utf-8" />
          <title>${title}</title>
          <style>
            body{font-family:Arial,sans-serif;padding:20px}
            h2{color:#333;margin-bottom:10px}
            table{width:100%;border-collapse:collapse;margin-top:15px}
            th,td{border:1px solid #ddd;padding:8px;text-align:left}
            th{background:#f3f4f6;font-weight:bold}
          </style>
        </head>
        <body>
          <h2>${title}</h2>
          <p>Generado: ${new Date().toLocaleString()}</p>
          <table>
            <thead><tr><th>Producto</th><th>Stock</th><th>Información</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
          <script>window.onload = () => { window.print(); window.onafterprint = () => window.close(); }</script>
        </body>
      </html>
    `;
    const w = window.open('', '_blank', 'width=800,height=600');
    if (!w) { alert('No se pudo abrir la ventana. Permite popups.'); return; }
    w.document.write(html);
    w.document.close();
  };

  // Vista imprimible: genera HTML con recomendaciones actuales y abre ventana
  const openPrintView = () => {
    try {
      const rows = stockEstimates.map(s => ({ id: s.id, nombre: s.nombre, stock: s.stock, diasRestantes: Number.isFinite(s.diasRestantes) ? Math.round(s.diasRestantes) : '', category: s.category }));
      const htmlRows = rows.map(r => `<tr><td>${r.id}</td><td>${r.nombre}</td><td>${r.stock}</td><td>${r.diasRestantes}</td><td>${r.category}</td></tr>`).join('');
      const html = `
        <html>
          <head>
            <meta charset="utf-8" />
            <title>Stock - Imprimir</title>
            <style>body{font-family:Arial,sans-serif;padding:20px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #ddd;padding:8px;text-align:left}th{background:#f3f4f6}</style>
          </head>
          <body>
            <h2>Stock</h2>
            <p>Generado: ${new Date().toLocaleString()}</p>
            <table>
              <thead><tr><th>ID</th><th>Nombre</th><th>Stock</th><th>Días restantes</th><th>Categoría</th></tr></thead>
              <tbody>
                ${htmlRows}
              </tbody>
            </table>
            <script>window.onload = () => { window.print(); }</script>
          </body>
        </html>
      `;
      const w = window.open('', '_blank', 'noopener');
      if (!w) { alert('No se pudo abrir la ventana. Permite popups.'); return; }
      w.document.write(html);
      w.document.close();
    } catch (e) {
      console.error(e);
      alert('Error al generar vista imprimible');
    }
  };

  return (
    <div className="p-4">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-2xl font-bold text-gray-800">Stock</h2>
        <button onClick={refreshProductos} title="Actualizar datos" className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition flex items-center gap-2">
          <RefreshCw size={16}/>
          Actualizar
        </button>
      </div>

      {/* Filtros de búsqueda */}
      <div className="mb-6 bg-white p-4 rounded-lg border border-gray-200 shadow-sm">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Filtro por nombre */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Buscar por nombre
            </label>
            <input
              type="text"
              value={filtroNombre}
              onChange={(e) => setFiltroNombre(e.target.value)}
              placeholder="Ej: Coca Cola..."
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>

          {/* Filtro por categoría */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Categoría
            </label>
            <select
              value={filtroCategoria}
              onChange={(e) => setFiltroCategoria(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value="">Todas las categorías</option>
              {categoriasUnicas.map(cat => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>

          {/* Filtro por ventas */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Estado de ventas
            </label>
            <select
              value={filtroVentas}
              onChange={(e) => setFiltroVentas(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value="todos">Todos</option>
              <option value="con-ventas">Con ventas (30 días)</option>
              <option value="sin-ventas">Sin ventas (30 días)</option>
            </select>
          </div>
        </div>

        {/* Indicador de filtros activos */}
        {(filtroNombre || filtroCategoria || filtroVentas !== 'todos') && (
          <div className="mt-3 flex items-center gap-2">
            <span className="text-sm text-gray-600">Filtros activos:</span>
            {filtroNombre && (
              <span className="inline-flex items-center gap-1 px-2 py-1 bg-blue-100 text-blue-700 text-xs rounded">
                Nombre: "{filtroNombre}"
                <button onClick={() => setFiltroNombre('')} className="hover:text-blue-900">×</button>
              </span>
            )}
            {filtroCategoria && (
              <span className="inline-flex items-center gap-1 px-2 py-1 bg-green-100 text-green-700 text-xs rounded">
                Cat: {filtroCategoria}
                <button onClick={() => setFiltroCategoria('')} className="hover:text-green-900">×</button>
              </span>
            )}
            {filtroVentas !== 'todos' && (
              <span className="inline-flex items-center gap-1 px-2 py-1 bg-purple-100 text-purple-700 text-xs rounded">
                {filtroVentas === 'con-ventas' ? 'Con ventas' : 'Sin ventas'}
                <button onClick={() => setFiltroVentas('todos')} className="hover:text-purple-900">×</button>
              </span>
            )}
            <button
              onClick={() => {
                setFiltroNombre('');
                setFiltroCategoria('');
                setFiltroVentas('todos');
              }}
              className="text-xs text-red-600 hover:text-red-800 underline ml-2"
            >
              Limpiar todos
            </button>
          </div>
        )}
      </div>

      {/* Leyenda para tooltips */}
      <div className="mb-3 flex items-center gap-2 text-sm text-gray-600">
        <span className="inline-block w-2 h-2 bg-blue-500 rounded-full animate-pulse"></span>
        <span className="italic">Pasa el mouse sobre cada KPI para ver un resumen</span>
      </div>

      {/* KPIs resumen de stock con tooltips */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
        {/* Total Productos - SIN TOOLTIP */}
        <div className="bg-gradient-to-br from-blue-50 to-blue-100 p-4 rounded-lg border border-blue-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600 font-medium">Total Productos</p>
              <p className="text-3xl font-bold text-blue-900">{resumen.total}</p>
            </div>
            <Package size={32} className="text-blue-600 opacity-50" />
          </div>
        </div>
        
        {/* Top 10 Ventas históricas */}
        <div 
          className="relative bg-gradient-to-br from-green-50 to-green-100 p-4 rounded-lg border border-green-200 cursor-pointer"
          onMouseEnter={() => setTooltipKPI('top10')}
          onMouseLeave={() => setTooltipKPI(null)}
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600 font-medium">Top 10 Ventas</p>
              <p className="text-3xl font-bold text-green-900">{resumen.top10Ventas}</p>
              <p className="text-xs text-gray-500">unidades vendidas (histórico)</p>
            </div>
            <TrendingDown size={32} className="text-green-600 opacity-50" />
          </div>
          {tooltipKPI === 'top10' && (
            <div className="absolute z-50 top-full mt-2 left-0 right-0 bg-white border border-gray-300 rounded-lg shadow-lg p-3">
              <p className="text-xs font-semibold text-gray-700 mb-2">Top 10 productos más vendidos</p>
              <div className="space-y-1">
                {resumen.top10Lista.map((item, idx) => (
                  <div key={item.id} className="text-xs text-gray-600 flex items-center gap-2">
                    <span className="font-bold text-green-600 w-4 flex-shrink-0">{idx + 1}.</span>
                    <span className="flex-1 truncate min-w-0" title={item.nombre}>{item.nombre}</span>
                    <span className="font-semibold text-green-700 flex-shrink-0">{item.qty} uds</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
        
        {/* Productos con Movimiento */}
        <div 
          className="relative bg-gradient-to-br from-purple-50 to-purple-100 p-4 rounded-lg border border-purple-200 cursor-pointer"
          onMouseEnter={() => setTooltipKPI('movimiento')}
          onMouseLeave={() => setTooltipKPI(null)}
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600 font-medium">Con Movimiento</p>
              <p className="text-3xl font-bold text-purple-900">{resumen.conMovimiento}</p>
              <p className="text-xs text-gray-500">vendidos últimos 30 días</p>
            </div>
            <TrendingDown size={32} className="text-purple-600 opacity-50" />
          </div>
          {tooltipKPI === 'movimiento' && (
            <div className="absolute z-50 top-full mt-2 left-0 right-0 bg-white border border-gray-300 rounded-lg shadow-lg p-3">
              <p className="text-xs font-semibold text-gray-700 mb-2">Top 10 con más movimiento (30 días)</p>
              <div className="space-y-1">
                {resumen.productosConMovimiento.map((p, idx) => (
                  <div key={p.id} className="text-xs text-gray-600 flex items-center gap-2">
                    <span className="font-bold text-purple-600 w-4 flex-shrink-0">{idx + 1}.</span>
                    <span className="flex-1 truncate min-w-0" title={p.nombre}>{p.nombre}</span>
                    <span className="font-semibold text-purple-700 flex-shrink-0">{p.ventasPeriodo} uds</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
        
        {/* Sin Ventas */}
        <div 
          className="relative bg-gradient-to-br from-gray-50 to-gray-100 p-4 rounded-lg border border-gray-300 cursor-pointer"
          onMouseEnter={() => setTooltipKPI('sinVentas')}
          onMouseLeave={() => setTooltipKPI(null)}
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600 font-medium">Sin Ventas</p>
              <p className="text-3xl font-bold text-gray-900">{resumen.sinMovimiento}</p>
              <p className="text-xs text-gray-500">sin ventas en 30 días</p>
            </div>
            <Package size={32} className="text-gray-500 opacity-50" />
          </div>
          {tooltipKPI === 'sinVentas' && (
            <div className="absolute z-50 top-full mt-2 left-0 right-0 bg-white border border-gray-300 rounded-lg shadow-lg p-3 max-h-96 overflow-y-auto">
              <p className="text-xs font-semibold text-gray-700 mb-2">Productos sin ventas (mayor stock)</p>
              <div className="space-y-1">
                {resumen.productosSinMovimiento.slice(0, 10).map((p, idx) => (
                  <div key={p.id} className="text-xs text-gray-600 flex items-center gap-2">
                    <span className="font-bold text-gray-600 w-4 flex-shrink-0">{idx + 1}.</span>
                    <span className="flex-1 truncate min-w-0" title={p.nombre}>{p.nombre}</span>
                    <span className="font-semibold text-gray-700 flex-shrink-0">{p.stock} uds</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Sin stock con muchas ventas */}
        <div 
          className="relative bg-gradient-to-br from-red-50 to-red-100 p-4 rounded-lg border border-red-200 cursor-pointer"
          onMouseEnter={() => setTooltipKPI('sinStockVentas')}
          onMouseLeave={() => setTooltipKPI(null)}
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600 font-medium">Sin Stock + Ventas</p>
              <p className="text-3xl font-bold text-red-900">{resumen.sinStockConVentas}</p>
              <p className="text-xs text-gray-500">agotados con demanda</p>
            </div>
            <AlertCircle size={32} className="text-red-600 opacity-50" />
          </div>
          {tooltipKPI === 'sinStockVentas' && (
            <div className="absolute z-50 top-full mt-2 left-0 right-0 bg-white border border-gray-300 rounded-lg shadow-lg p-3">
              <p className="text-xs font-semibold text-gray-700 mb-2">Top 10 sin stock pero con ventas</p>
              <div className="space-y-1">
                {resumen.productosSinStockConVentas.map((p, idx) => (
                  <div key={p.id} className="text-xs text-gray-600 flex items-center gap-2">
                    <span className="font-bold text-red-600 w-4 flex-shrink-0">{idx + 1}.</span>
                    <span className="flex-1 truncate min-w-0" title={p.nombre}>{p.nombre}</span>
                    <span className="font-semibold text-red-700 flex-shrink-0">{p.ventasPeriodo} vend.</span>
                  </div>
                ))}
                {resumen.productosSinStockConVentas.length === 0 && <p className="text-xs text-gray-500">No hay productos sin stock con ventas</p>}
              </div>
            </div>
          )}
        </div>

        {/* Poco stock con muchas ventas */}
        <div 
          className="relative bg-gradient-to-br from-orange-50 to-orange-100 p-4 rounded-lg border border-orange-200 cursor-pointer"
          onMouseEnter={() => setTooltipKPI('pocoStockVentas')}
          onMouseLeave={() => setTooltipKPI(null)}
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600 font-medium">Poco Stock + Ventas</p>
              <p className="text-3xl font-bold text-orange-900">{resumen.pocoStockConVentas}</p>
              <p className="text-xs text-gray-500">1-5 uds con demanda</p>
            </div>
            <TrendingDown size={32} className="text-orange-600 opacity-50" />
          </div>
          {tooltipKPI === 'pocoStockVentas' && (
            <div className="absolute z-50 top-full mt-2 left-0 right-0 bg-white border border-gray-300 rounded-lg shadow-lg p-3">
              <p className="text-xs font-semibold text-gray-700 mb-2">Top 10 poco stock (1-5) con ventas</p>
              <div className="space-y-1">
                {resumen.productosPocoStockConVentas.map((p, idx) => (
                  <div key={p.id} className="text-xs text-gray-600 flex items-center gap-2">
                    <span className="font-bold text-orange-600 w-4 flex-shrink-0">{idx + 1}.</span>
                    <span className="flex-1 truncate min-w-0" title={p.nombre}>{p.nombre}</span>
                    <span className="font-semibold text-orange-700 flex-shrink-0">{p.stock} uds | {p.ventasPeriodo} vend.</span>
                  </div>
                ))}
                {resumen.productosPocoStockConVentas.length === 0 && <p className="text-xs text-gray-500">No hay productos con poco stock y ventas</p>}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Cards ordenadas según requerimiento: Agotados, 1 con ventas, Pocas con ventas, Top vendidos, resto */}
      <div className="space-y-3 mb-6">
        {/* 1. Agotados */}
        <div className="bg-white border-l-4 border-t border-r border-b border-red-500 border-l-red-500 rounded-lg overflow-hidden shadow-md">
          <div 
            onClick={() => setOpenAgotados(!openAgotados)}
            className="flex items-center justify-between p-4 cursor-pointer hover:bg-gray-50 transition"
          >
            <div className="flex items-center gap-3">
              <div className="w-2 h-2 rounded-full bg-red-600"></div>
              <span className="font-medium text-gray-800">Agotados</span>
              <span className="text-sm font-bold text-red-600">{productosSinStock.length}</span>
            </div>
            {openAgotados ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
          </div>
          {openAgotados && (
            <div className="border-t bg-gray-50 p-4 space-y-2">
              <div className="flex justify-end mb-2">
                <button 
                  onClick={() => downloadCardAsPDF('Productos Agotados', productosSinStock)}
                  className="text-xs px-3 py-1 bg-red-600 text-white rounded hover:bg-red-700 transition"
                >
                  Descargar PDF
                </button>
              </div>
              {productosSinStock.length === 0 && <div className="text-sm text-gray-500">No hay productos agotados</div>}
              {productosSinStock.map(p => (
                <div key={p.id} className="flex justify-between items-center text-sm p-2 bg-white rounded border">
                  <span>{p.nombre}</span>
                  <span className="text-red-600 font-semibold">{p.stock} uds</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 2. 1 unidad con ventas */}
        <div className="bg-white border-l-4 border-t border-r border-b border-violet-500 border-l-violet-500 rounded-lg overflow-hidden shadow-md">
          <div 
            onClick={() => setOpenUnoConVentas(!openUnoConVentas)}
            className="flex items-center justify-between p-4 cursor-pointer hover:bg-gray-50 transition"
          >
            <div className="flex items-center gap-3">
              <div className="w-2 h-2 rounded-full bg-violet-600"></div>
              <span className="font-medium text-gray-800">1 unidad con ventas</span>
              <span className="text-sm font-bold text-violet-600">{unoConVentas.length}</span>
            </div>
            {openUnoConVentas ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
          </div>
          {openUnoConVentas && (
            <div className="border-t bg-gray-50 p-4 space-y-2">
              <div className="flex justify-end mb-2">
                <button 
                  onClick={() => downloadCardAsPDF('1 Unidad con Ventas', unoConVentas)}
                  className="text-xs px-3 py-1 bg-violet-600 text-white rounded hover:bg-violet-700 transition"
                >
                  Descargar PDF
                </button>
              </div>
              {unoConVentas.length === 0 && <div className="text-sm text-gray-500">No hay productos con 1 unidad y ventas recientes</div>}
              {unoConVentas.map(p => (
                <div key={p.id} className="flex justify-between items-center text-sm p-2 bg-white rounded border">
                  <span>{p.nombre}</span>
                  <span className="text-violet-600 font-semibold">{p.stock} ud</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 3. Pocas unidades con ventas */}
        <div className="bg-white border-l-4 border-t border-r border-b border-amber-500 border-l-amber-500 rounded-lg overflow-hidden shadow-md">
          <div 
            onClick={() => setOpenPocasCard(!openPocasCard)}
            className="flex items-center justify-between p-4 cursor-pointer hover:bg-gray-50 transition"
          >
            <div className="flex items-center gap-3">
              <Package size={20} className="text-amber-600" />
              <span className="font-medium text-gray-800">Pocas unidades con ventas</span>
              <span className="text-sm font-bold text-amber-600">
                {stockEstimates.filter(s => s.stock < 10 && (ventasPorProductoCorto.get(s.id) || 0) > 0).length}
              </span>
            </div>
            {openPocasCard ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
          </div>
          {openPocasCard && (
            <div className="border-t bg-gray-50 p-4 space-y-3">
              <div className="flex justify-end mb-2">
                <button 
                  onClick={() => downloadCardAsPDF('Pocas Unidades con Ventas', stockEstimates.filter(s => s.stock < 10 && (ventasPorProductoCorto.get(s.id) || 0) > 0))}
                  className="text-xs px-3 py-1 bg-amber-600 text-white rounded hover:bg-amber-700 transition"
                >
                  Descargar PDF
                </button>
              </div>
              <div>
                <div className="text-sm font-medium text-gray-700 mb-2">Menores a 5 uds</div>
                {stockEstimates.filter(s => s.stock < 5 && (ventasPorProductoCorto.get(s.id) || 0) > 0).length === 0 && <div className="text-sm text-gray-500 ml-2">Sin productos</div>}
                <div className="space-y-1">
                  {stockEstimates.filter(s => s.stock < 5 && (ventasPorProductoCorto.get(s.id) || 0) > 0).map(s => (
                    <div key={s.id} className="flex justify-between items-center text-sm p-2 bg-white rounded border ml-2">
                      <span>{s.nombre}</span>
                      <span className="text-amber-600 font-semibold">{s.stock} uds</span>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <div className="text-sm font-medium text-gray-700 mb-2">Entre 5 y 9 uds</div>
                {stockEstimates.filter(s => s.stock >= 5 && s.stock < 10 && (ventasPorProductoCorto.get(s.id) || 0) > 0).length === 0 && <div className="text-sm text-gray-500 ml-2">Sin productos</div>}
                <div className="space-y-1">
                  {stockEstimates.filter(s => s.stock >= 5 && s.stock < 10 && (ventasPorProductoCorto.get(s.id) || 0) > 0).map(s => (
                    <div key={s.id} className="flex justify-between items-center text-sm p-2 bg-white rounded border ml-2">
                      <span>{s.nombre}</span>
                      <span className="text-amber-600 font-semibold">{s.stock} uds</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* 4. Top vendidos (últimos 7d) */}
        <div className="bg-white border-l-4 border-t border-r border-b border-blue-500 border-l-blue-500 rounded-lg overflow-hidden shadow-md">
          <div 
            onClick={() => setOpenTopVendidos(!openTopVendidos)}
            className="flex items-center justify-between p-4 cursor-pointer hover:bg-gray-50 transition"
          >
            <div className="flex items-center gap-3">
              <TrendingDown size={20} className="text-blue-600" />
              <span className="font-medium text-gray-800">Top vendidos (últimos 7d)</span>
              <span className="text-sm font-bold text-blue-600">{topVendidosCorto.length}</span>
            </div>
            {openTopVendidos ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
          </div>
          {openTopVendidos && (
            <div className="border-t bg-gray-50 p-4 space-y-2">
              <div className="flex justify-end mb-2">
                <button 
                  onClick={() => downloadCardAsPDF('Top Vendidos (7 días)', topVendidosCorto)}
                  className="text-xs px-3 py-1 bg-blue-600 text-white rounded hover:bg-blue-700 transition"
                >
                  Descargar PDF
                </button>
              </div>
              {topVendidosCorto.length === 0 && <div className="text-sm text-gray-500">Sin ventas recientes</div>}
              {topVendidosCorto.map(t => (
                <div key={t.id} className="flex justify-between items-center text-sm p-2 bg-white rounded border">
                  <span>{t.nombre}</span>
                  <span className="text-blue-600 font-semibold">{t.qty} uds</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 5. Poco stock (2-10 uds) */}
        <div className="bg-white border-l-4 border-t border-r border-b border-amber-500 border-l-amber-500 rounded-lg overflow-hidden shadow-md">
          <div 
            onClick={() => setOpenPocoStock(!openPocoStock)}
            className="flex items-center justify-between p-4 cursor-pointer hover:bg-gray-50 transition"
          >
            <div className="flex items-center gap-3">
              <div className="w-2 h-2 rounded-full bg-amber-600"></div>
              <span className="font-medium text-gray-800">Poco stock (2-10)</span>
              <span className="text-sm font-bold text-amber-600">{productosBajoStockRange.length}</span>
            </div>
            {openPocoStock ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
          </div>
          {openPocoStock && (
            <div className="border-t bg-gray-50 p-4 space-y-2">
              <div className="flex justify-end mb-2">
                <button onClick={() => downloadCardAsPDF('Poco Stock (2-10)', productosBajoStockRange)} className="text-xs px-3 py-1 bg-amber-600 text-white rounded hover:bg-amber-700 transition">Descargar PDF</button>
              </div>
              {productosBajoStockRange.length === 0 && <div className="text-sm text-gray-500">No hay productos con poco stock</div>}
              {productosBajoStockRange.map(p => (
                <div key={p.id} className="flex justify-between items-center text-sm p-2 bg-white rounded border">
                  <span>{p.nombre}</span>
                  <span className="text-amber-600 font-semibold">{p.stock} uds</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 6. 1 unidad sin ventas */}
        <div className="bg-white border-l-4 border-t border-r border-b rounded-lg overflow-hidden shadow-md" style={{borderLeftColor: '#8b5e3c', borderTopColor: '#e5e7eb', borderRightColor: '#e5e7eb', borderBottomColor: '#e5e7eb'}}>
          <div 
            onClick={() => setOpenUnoSinVentas(!openUnoSinVentas)}
            className="flex items-center justify-between p-4 cursor-pointer hover:bg-gray-50 transition"
          >
            <div className="flex items-center gap-3">
              <div className="w-2 h-2 rounded-full" style={{backgroundColor: '#8b5e3c'}}></div>
              <span className="font-medium text-gray-800">1 unidad sin ventas</span>
              <span className="text-sm font-bold" style={{color: '#8b5e3c'}}>{unoSinVentas.length}</span>
            </div>
            {openUnoSinVentas ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
          </div>
          {openUnoSinVentas && (
            <div className="border-t bg-gray-50 p-4 space-y-2">
              <div className="flex justify-end mb-2">
                <button 
                  onClick={() => downloadCardAsPDF('1 Unidad Sin Ventas', unoSinVentas)}
                  className="text-xs px-3 py-1 text-white rounded hover:opacity-90 transition"
                  style={{backgroundColor: '#8b5e3c'}}
                >
                  Descargar PDF
                </button>
              </div>
              {unoSinVentas.length === 0 && <div className="text-sm text-gray-500">No hay productos con 1 unidad sin ventas recientes</div>}
              {unoSinVentas.map(p => (
                <div key={p.id} className="flex justify-between items-center text-sm p-2 bg-white rounded border">
                  <span>{p.nombre}</span>
                  <span className="font-semibold" style={{color: '#8b5e3c'}}>{p.stock} ud</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 7. Alertas de inventario */}
        <div className="bg-white border-l-4 border-t border-r border-b border-orange-500 border-l-orange-500 rounded-lg overflow-hidden shadow-md">
          <div 
            onClick={() => setOpenAlertas(!openAlertas)}
            className="flex items-center justify-between p-4 cursor-pointer hover:bg-gray-50 transition"
          >
            <div className="flex items-center gap-3">
              <AlertCircle size={20} className="text-orange-600" />
              <span className="font-medium text-gray-800">Alertas de inventario</span>
              <span className="text-sm font-bold text-orange-600">{stockEstimates.filter(s => s.diasRestantes <= targetCoverageDays).length}</span>
            </div>
            {openAlertas ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
          </div>
          {openAlertas && (
            <div className="border-t bg-gray-50 p-4 space-y-2">
              <div className="flex justify-end mb-2">
                <button 
                  onClick={() => downloadCardAsPDF('Alertas de Inventario', stockEstimates.filter(s => s.diasRestantes <= targetCoverageDays).slice(0, 50))}
                  className="text-xs px-3 py-1 bg-orange-600 text-white rounded hover:bg-orange-700 transition"
                >
                  Descargar PDF
                </button>
              </div>
              {stockEstimates.filter(s => s.diasRestantes <= targetCoverageDays).length === 0 && <div className="text-sm text-gray-500">No hay alertas de inventario</div>}
              {stockEstimates.filter(s => s.diasRestantes <= targetCoverageDays).slice(0, 50).map(p => (
                <div key={p.id} className="flex justify-between items-center text-sm p-3 bg-white rounded border">
                  <div>
                    <div className="font-medium">{p.nombre}</div>
                    <div className="text-xs text-gray-500">Stock: {p.stock} uds · Consumo: {p.avgPerDay ? p.avgPerDay.toFixed(2) : '0'} uds/día</div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-gray-600">{Number.isFinite(p.diasRestantes) ? `${Math.max(0, Math.round(p.diasRestantes))} días` : '—'}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 8. Sin Ventas (sin ventas en 30 días) */}
        <div className="bg-white border-l-4 border-t border-r border-b border-gray-500 border-l-gray-500 rounded-lg overflow-hidden shadow-md">
          <div 
            onClick={() => setOpenSinMovimiento(!openSinMovimiento)}
            className="flex items-center justify-between p-4 cursor-pointer hover:bg-gray-50 transition"
          >
            <div className="flex items-center gap-3">
              <Package size={20} className="text-gray-500" />
              <span className="font-medium text-gray-800">Sin Ventas</span>
              <span className="text-sm font-bold text-gray-600">{resumen.sinMovimiento}</span>
            </div>
            {openSinMovimiento ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
          </div>
          {openSinMovimiento && (
            <div className="border-t bg-gray-50 p-4 space-y-2">
              <div className="flex justify-between items-center mb-2">
                <p className="text-xs text-gray-600 italic">Ordenados por mayor stock</p>
                <button 
                  onClick={() => downloadCardAsPDF('Sin Ventas', resumen.productosSinMovimiento)}
                  className="text-xs px-3 py-1 bg-gray-600 text-white rounded hover:bg-gray-700 transition"
                >
                  Descargar PDF
                </button>
              </div>
              {resumen.sinMovimiento === 0 && <div className="text-sm text-gray-500">No hay productos sin ventas</div>}
              {resumen.productosSinMovimiento.map(p => (
                <div key={p.id} className="flex justify-between items-center text-sm p-2 bg-white rounded border">
                  <span>{p.nombre}</span>
                  <span className="text-gray-600 font-semibold">{p.stock} uds</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 9. Stock suficiente */}
        <div className="bg-white border-l-4 border-t border-r border-b border-green-500 border-l-green-500 rounded-lg overflow-hidden shadow-md">
          <div 
            onClick={() => setOpenSuficiente(!openSuficiente)}
            className="flex items-center justify-between p-4 cursor-pointer hover:bg-gray-50 transition"
          >
            <div className="flex items-center gap-3">
              <div className="w-2 h-2 rounded-full bg-green-600"></div>
              <span className="font-medium text-gray-800">Stock suficiente (&gt;10)</span>
              <span className="text-sm font-bold text-green-600">{productosMasDe10.length}</span>
            </div>
            {openSuficiente ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
          </div>
          {openSuficiente && (
            <div className="border-t bg-gray-50 p-4 space-y-2">
              <div className="flex justify-end mb-2">
                <button 
                  onClick={() => downloadCardAsPDF('Stock Suficiente (>10)', productosMasDe10)}
                  className="text-xs px-3 py-1 bg-green-600 text-white rounded hover:bg-green-700 transition"
                >
                  Descargar PDF
                </button>
              </div>
              {productosMasDe10.length === 0 && <div className="text-sm text-gray-500">No hay productos con stock suficiente</div>}
              {productosMasDe10.map(p => (
                <div key={p.id} className="flex justify-between items-center text-sm p-2 bg-white rounded border">
                  <span>{p.nombre}</span>
                  <span className="text-green-600 font-semibold">{p.stock} uds</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default StockSection;
