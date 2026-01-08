import React from 'react';
import { DollarSign, Calendar, BarChart3, AlertCircle, TrendingDown, TrendingUp, Filter, Package } from 'lucide-react';

const StatsSection = ({
  ventas,
  productos,
  categorias,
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
  setRangoFin,
  ventasFiltradas,
  totalVentas,
  ventasHoy,
  productosActivos,
  promedioVentaDiaria,
  productosSinStock,
  productosStockBajo,
  ventasPorCategoria,
  ventasUltimos7Dias,
  ventasPorHora,
  topHorasVentas,
  heatmapData,
  topHoursMetric,
  setTopHoursMetric,
  topDaysWithTopHours,
  peakWindowMinutes,
  setPeakWindowMinutes,
  peakWindows,
  now,
  metodoPagoLabel,
  refreshVentas,
  // ... otros props necesarios
}) => {
  // calcular alertas de inventario: asegurar que contamos correctamente si los props vienen como número o arrays
  const sinStockCount = typeof productosSinStock === 'number' ? productosSinStock : (Array.isArray(productosSinStock) ? productosSinStock.length : 0);
  const bajoStockCount = typeof productosStockBajo === 'number' ? productosStockBajo : (Array.isArray(productosStockBajo) ? productosStockBajo.length : 0);
  const singleCount = Array.isArray(productos) ? productos.filter(p => Number(p.stock) === 1).length : 0;
  const totalInventoryAlerts = sinStockCount + bajoStockCount + singleCount;

  return (
    <div>
      {/* Aquí va todo el JSX de la sección 'estadisticas' extraído de PosMaxikiosco.jsx */}
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-3 mb-6">
        <h2 className="text-3xl font-bold text-gray-800">Dashboard de Ventas</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          <div className="flex items-center gap-2">
            <label className="text-sm text-gray-700 whitespace-nowrap">Método:</label>
            <select
              value={filtroMetodoPago}
              onChange={(e) => setFiltroMetodoPago(e.target.value)}
              className="border rounded-lg px-3 py-2 w-full"
            >
              <option value="todos">Todos</option>
              <option value="efectivo">Efectivo</option>
              <option value="debito">Tarjeta Débito</option>
              <option value="credito">Tarjeta Crédito</option>
              <option value="mercado_pago">Mercado Pago</option>
              <option value="qr">QR</option>
              <option value="transferencia">Transferencia</option>
            </select>
          </div>
          <div className="flex items-center gap-2">
            <label className="text-sm text-gray-700 whitespace-nowrap">Fecha:</label>
            <select
              value={filtroFechaTipo}
              onChange={(e) => setFiltroFechaTipo(e.target.value)}
              className="border rounded-lg px-3 py-2 w-full"
            >
              <option value="todos">Todos</option>
              <option value="hoy">Hoy</option>
              <option value="semana">Últimos 7 días</option>
              <option value="mes_actual">Mes actual</option>
              <option value="anio_actual">Año actual</option>
              <option value="mes">Mes específico</option>
              <option value="rango">Rango personalizado</option>
            </select>
          </div>
          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={() => {
                setFiltroMetodoPago('todos');
                setFiltroFechaTipo('todos');
                setFiltroMes(now.getMonth());
                setFiltroAnio(now.getFullYear());
                setRangoInicio('');
                setRangoFin('');
              }}
              className="px-4 py-2 bg-gray-200 text-gray-800 rounded-lg hover:bg-gray-300"
              title="Restablecer todos los filtros de ventas"
            >
              Reiniciar filtros
            </button>
            <button
              type="button"
              onClick={() => {
                try {
                  // Generar HTML simple con los datos visibles
                  const ahora = new Date();
                  const fecha = ahora.toLocaleDateString('es-AR');
                  const hora = ahora.toLocaleTimeString('es-AR');
                  let html = `<!doctype html><html><head><meta charset="utf-8"><title>Estadísticas</title>`;
                  html += `<style>body{font-family:Arial,sans-serif;color:#111} .wrap{width:960px;margin:0 auto} table{width:100%;border-collapse:collapse} th,td{border:1px solid #ccc;padding:6px 8px}</style>`;
                  html += `</head><body><div class="wrap"><h1>Estadísticas</h1><div class="meta">Fecha: ${fecha} · Hora: ${hora}</div>`;
                  html += `<h2>Ventas por categoría</h2><table><thead><tr><th>Categoría</th><th>Unidades</th><th>Ingresos</th></tr></thead><tbody>`;
                  (ventasPorCategoria || []).forEach(c => { html += `<tr><td>${(c.categoria||'').replace(/</g,'&lt;')}</td><td>${c.ventas||0}</td><td>$${Number(c.ingresos||0).toLocaleString()}</td></tr>`; });
                  html += `</tbody></table>`;
                  // Top productos: calcular rápido
                  const prodMap = new Map((productos || []).map(p => [Number(p.id), p]));
                  const salesMap = new Map();
                  (ventasFiltradas || []).forEach(venta => { (venta.productos||[]).forEach(item => { const id = Number(item.id); const qty = Number(item.cantidad)||0; const price = Number(item.precio)||0; if (!salesMap.has(id)) { const prod = prodMap.get(id)||{}; salesMap.set(id, { id, nombre: item.nombre||prod.nombre||'N/D', categoria: prod.categoria||item.categoria||'Sin categoría', ventas: 0, ingresos: 0 }); } const r = salesMap.get(id); r.ventas += qty; r.ingresos += qty*price; }); });
                  const top = Array.from(salesMap.values()).sort((a,b)=>b.ventas-a.ventas).slice(0,50);
                  html += `<h2>Productos más vendidos</h2><table><thead><tr><th>#</th><th>Producto</th><th>Categoría</th><th>Unidades</th><th>Ingresos</th></tr></thead><tbody>`;
                  top.forEach((p, i) => { html += `<tr><td>${i+1}</td><td>${(p.nombre||'').replace(/</g,'&lt;')}</td><td>${(p.categoria||'').replace(/</g,'&lt;')}</td><td>${p.ventas}</td><td>$${Number(p.ingresos||0).toLocaleString()}</td></tr>`; });
                  html += `</tbody></table></div></body></html>`;
                  const w = window.open('', '_blank', 'width=800,height=600'); if (!w) return; w.document.open(); w.document.write(html); w.document.close(); w.focus(); w.print();
                } catch (err) { console.error('generateStatsPDF failed', err); }
              }}
              className="ml-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
              title="Descargar estadísticas (PDF) con filtros aplicados"
            >
              Descargar estadísticas (PDF)
            </button>
          </div>
        </div>
      </div>

      {/* KPIs principales */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <div className="bg-white p-4 rounded-lg shadow border">
          <div className="flex items-center gap-3">
            <DollarSign className="w-8 h-8 text-green-600" />
            <div>
              <p className="text-sm font-medium text-gray-600">Total Ventas</p>
              <p className="text-2xl font-bold text-gray-900">${totalVentas.toLocaleString()}</p>
            </div>
          </div>
        </div>
        <div className="bg-white p-4 rounded-lg shadow border">
          <div className="flex items-center gap-3">
            <TrendingUp className="w-8 h-8 text-blue-600" />
            <div>
              <p className="text-sm font-medium text-gray-600">Ventas Hoy</p>
              <p className="text-2xl font-bold text-gray-900">${ventasHoy.toLocaleString()}</p>
            </div>
          </div>
        </div>
        <div className="bg-white p-4 rounded-lg shadow border">
          <div className="flex items-center gap-3">
            <Package className="w-8 h-8 text-yellow-600" />
            <div>
              <p className="text-sm font-medium text-gray-600">Productos Activos</p>
              <p className="text-2xl font-bold text-gray-900">{productosActivos.length}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Ventas por categoría */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <div className="bg-white p-4 rounded-lg shadow border">
          <h3 className="text-lg font-semibold mb-4">Ventas por Categoría</h3>
          <div className="space-y-2">
            {ventasPorCategoria.slice(0, 8).map((cat) => (
              <div key={cat.categoria} className="flex justify-between items-center">
                <span className="text-sm">{cat.categoria}</span>
                <span className="font-semibold">${cat.ingresos.toLocaleString()}</span>
              </div>
            ))}
            {ventasPorCategoria.length > 8 && (
              <div className="text-center text-sm text-gray-500">+ {ventasPorCategoria.length - 8} más</div>
            )}
          </div>
        </div>

        <div className="bg-white p-4 rounded-lg shadow border">
          <h3 className="text-lg font-semibold mb-4">Ventas Últimos 7 Días</h3>
          <div className="space-y-2">
            {ventasUltimos7Dias.map((dia) => (
              <div key={dia.fecha} className="flex justify-between items-center">
                <span className="text-sm">{dia.fecha}</span>
                <span className="font-semibold">${dia.ventas.toLocaleString()}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Horarios de mayor venta */}
      <div className="bg-white p-4 rounded-lg shadow border mb-6">
        <h3 className="text-lg font-semibold mb-4">Horarios de Mayor Venta</h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {topHorasVentas.map((hora) => (
            <div key={hora.hora} className="text-center">
              <p className="text-sm text-gray-600">{formatHour(hora.hora)}</p>
              <p className="font-semibold">${hora.total.toLocaleString()}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Heatmap */}
      <div className="bg-white p-4 rounded-lg shadow border mb-6">
        <h3 className="text-lg font-semibold mb-4">Heatmap de Ventas (por día y hora)</h3>
        <div className="overflow-x-auto">
          <table className="min-w-full border-collapse">
            <thead>
              <tr>
                <th className="border p-2 text-left">Día</th>
                {Array.from({length: 24}, (_, h) => (
                  <th key={h} className="border p-1 text-center text-xs rotate-45 origin-bottom-left" style={{writingMode: 'vertical-rl', textOrientation: 'mixed'}}>
                    {formatHour(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'].map((dia, dow) => (
                <tr key={dow}>
                  <td className="border p-2 font-medium">{dia}</td>
                  {Array.from({length: 24}, (_, h) => {
                    const intensity = heatmapData.totals[dow][h] / (heatmapData.maxTotal || 1);
                    const color = `hsl(120, 70%, ${50 + intensity * 50}%)`;
                    return (
                      <td key={h} className="border p-1" style={{backgroundColor: color}}>
                        <div className="text-xs text-center">{heatmapData.counts[dow][h]}</div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Días con más ventas */}
      <div className="bg-white p-4 rounded-lg shadow border mb-6">
        <h3 className="text-lg font-semibold mb-4">Días con Más Ventas</h3>
        <div className="space-y-4">
          {topDaysWithTopHours.map((dia) => (
            <div key={dia.key} className="border rounded-lg p-4">
              <div className="flex justify-between items-center mb-2">
                <span className="font-semibold">{dia.dateLabel}</span>
                <span className="text-lg font-bold">${dia.total.toLocaleString()}</span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-sm">
                {dia.topHours.slice(0, 3).map((h) => (
                  <div key={h.hour} className="text-center">
                    <p className="text-xs text-gray-600">{formatHour(h.hour)}</p>
                    <p className="font-semibold">${h.total.toLocaleString()}</p>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Ventanas de alta densidad */}
      <div className="bg-white p-4 rounded-lg shadow border">
        <h3 className="text-lg font-semibold mb-4">Ventanas de Alta Densidad (últimos {peakWindowMinutes} min)</h3>
        <div className="space-y-3">
          {peakWindows.map((win, idx) => (
            <div key={idx} className="border rounded-lg p-3">
              <div className="flex justify-between items-center mb-1">
                <span className="text-sm">{win.start.toLocaleTimeString('es-AR', {hour: '2-digit', minute: '2-digit'})} - {win.end.toLocaleTimeString('es-AR', {hour: '2-digit', minute: '2-digit'})}</span>
                <span className="font-semibold">${win.total.toLocaleString()}</span>
              </div>
              <p className="text-xs text-gray-600">Transacciones: {win.count}</p>
            </div>
          ))}
        </div>
        <div className="mt-4 flex items-center gap-2">
          <label className="text-sm">Ventana (min):</label>
          <input
            type="number"
            min={5}
            max={60}
            value={peakWindowMinutes}
            onChange={(e) => setPeakWindowMinutes(Number(e.target.value))}
            className="w-16 border rounded px-2 py-1"
          />
        </div>
      </div>
    </div>
  );
};

export default StatsSection;
