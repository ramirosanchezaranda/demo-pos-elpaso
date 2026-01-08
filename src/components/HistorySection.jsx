import React from 'react';
import { Trash2, X } from 'lucide-react';

const HistorySection = ({
  ventas,
  refreshVentas,
  eliminarVenta,
  fmtFechaHora,
  metodoPagoLabel,
  // ... otros props necesarios
}) => {
  const generateHistoryPDF = () => {
    try {
      const ahora = new Date();
      const fecha = ahora.toLocaleDateString('es-AR');
      const hora = ahora.toLocaleTimeString('es-AR');
      const rows = (ventas || []).slice().sort((a,b) => new Date(b.fecha) - new Date(a.fecha)).map(v => {
        const d = new Date(v.fecha);
        const f = d.toLocaleDateString('es-AR');
        const h = d.toLocaleTimeString('es-AR');
        const productosHtml = (v.productos || []).map(p => `${p.nombre} (x${p.cantidad}) - $${Number(p.precio||0).toLocaleString()}`).join('<br>');
        return `<tr><td>#${v.id}</td><td>${f} ${h}</td><td>${metodoPagoLabel ? metodoPagoLabel(v.metodoPago) : (v.metodoPago||'N/D')}</td><td style="text-align:right;">$${Number(v.total||0).toLocaleString()}</td><td>${productosHtml}</td></tr>`;
      }).join('');

      const total = (ventas || []).reduce((s,v)=> s + (Number(v.total)||0), 0);
      const html = `<!doctype html><html><head><meta charset="utf-8"><title>Historial de Ventas</title>`+
        `<style>body{font-family:Arial,sans-serif;color:#111} .wrap{width:960px;margin:0 auto} table{width:100%;border-collapse:collapse} th,td{border:1px solid #ccc;padding:6px 8px} th{background:#f3f4f6}</style>`+
        `</head><body><div class="wrap"><h1>Historial de Ventas</h1><div class="meta">Fecha: ${fecha} · Hora: ${hora} · Total: $${Number(total).toLocaleString()}</div>`+
        `<table><thead><tr><th>ID</th><th>Fecha</th><th>Método</th><th style="text-align:right;">Total</th><th>Productos</th></tr></thead><tbody>${rows || '<tr><td colspan="5" style="text-align:center;color:#666">Sin ventas</td></tr>'}</tbody></table></div></body></html>`;

      const w = window.open('', '_blank', 'width=900,height=700');
      if (!w) return;
      w.document.open();
      w.document.write(html);
      w.document.close();
      w.focus();
      w.print();
    } catch (err) {
      console.error('[generateHistoryPDF] error', err);
    }
  };
  return (
    <div>
      {/* Aquí va todo el JSX de la sección 'historial' extraído de PosMaxikiosco.jsx */}
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-2xl font-bold text-gray-800">Historial de Ventas</h2>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={refreshVentas}
            className="px-3 py-2 text-sm border rounded-lg bg-white hover:bg-gray-100"
            title="Recargar ventas"
          >
            Recargar
          </button>
          <button
            type="button"
            onClick={generateHistoryPDF}
            className="px-3 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700"
            title="Descargar historial (PDF)"
          >
            Descargar historial (PDF)
          </button>
        </div>
      </div>

      <div className="bg-white rounded-lg border overflow-hidden">
        <div className="divide-y">
          {(ventas || []).length === 0 && (
            <div className="p-6 text-gray-500">
              No hay ventas registradas.
            </div>
          )}
          {(ventas || [])
            .slice()
            .sort((a,b) => new Date(b.fecha) - new Date(a.fecha))
            .map((venta) => (
              <div key={venta.id} className="p-4 sm:p-6">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 mb-3">
                  <div>
                    <p className="font-semibold">Venta #{venta.id}</p>
                    <p className="text-sm text-gray-600">
                      {(() => { const d = new Date(venta.fecha); return `${d.toLocaleDateString('es-AR')} - ${d.toLocaleTimeString('es-AR')}`; })()}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs bg-gray-200 text-gray-800 px-2 py-1 rounded-full">
                      {metodoPagoLabel(venta.metodoPago)}
                    </span>
                    <p className="text-lg font-bold text-green-600">${venta.total}</p>
                    <button
                      type="button"
                      onClick={() => eliminarVenta(venta.id)}
                      className="px-3 py-1 bg-red-600 text-white rounded hover:bg-red-700 text-sm"
                      title="Eliminar venta"
                    >
                      Eliminar
                    </button>
                  </div>
                </div>
                <div className="text-sm text-gray-600">
                  <p className="mb-1">Productos:</p>
                  {(venta.productos || []).map((producto) => (
                    <p key={producto.id} className="ml-4">
                      • {producto.nombre} - Cantidad: {producto.cantidad} - ${producto.precio} c/u
                    </p>
                  ))}
                </div>
              </div>
            ))}
        </div>
      </div>
    </div>
  );
};

export default HistorySection;
