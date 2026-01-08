import React, { useEffect, useState } from 'react';
import { listVentas, deleteVenta } from '../services/dataProvider';

function metodoPagoLabel(mp) {
  switch (mp) {
    case 'efectivo': return 'Efectivo';
    case 'debito': return 'Tarjeta Débito';
    case 'credito': return 'Tarjeta Crédito';
    case 'transferencia': return 'Transferencia';
    case 'mercado_pago': return 'Mercado Pago';
    default: return 'Otro';
  }
}

export default function Historial() {
  const [ventas, setVentas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function cargar() {
    try {
      setLoading(true);
      console.log('Historial: Cargando ventas...');
      const vs = await listVentas();
      console.log('Historial: Ventas cargadas:', vs);
      // Asegurar orden por fecha desc si el provider local no lo hace
      const ordenadas = [...(vs || [])].sort((a,b) => new Date(b.fecha) - new Date(a.fecha));
      console.log('Historial: Ventas ordenadas:', ordenadas);
      setVentas(ordenadas);
    } catch (e) {
      console.error('Historial: Error cargando ventas:', e);
      setError(e?.message || 'Error cargando ventas');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    cargar();
  }, []);

  async function eliminarVentaHandler(v) {
    if (!v) return;
    const ok = window.confirm(`¿Eliminar la venta #${v.id}? Esto restaurará el stock correspondiente.`);
    if (!ok) return;
    try {
      await deleteVenta(v);
      await cargar();
    } catch (e) {
      alert(e?.message || 'Error al eliminar la venta');
    }
  }

  return (
    <div className="min-h-screen bg-gray-100">
      <header className="bg-white shadow">
        <div className="max-w-7xl mx-auto py-6 px-4 sm:px-6 lg:px-8">
          <h1 className="text-3xl font-bold text-gray-900">Historial de Ventas</h1>
        </div>
      </header>

      <main>
        <div className="max-w-7xl mx-auto py-6 sm:px-6 lg:px-8">
          <div className="px-4 py-6 sm:px-0">
            <div className="border-4 border-dashed border-gray-200 rounded-lg p-4">
              {loading && (
                <p className="text-gray-600">Cargando...</p>
              )}
              {error && (
                <p className="text-red-600 mb-3">{error}</p>
              )}

              {!loading && !error && (
                <div className="bg-white rounded-lg shadow-md">
                  <div className="p-6 border-b">
                    <div className="flex justify-between items-center">
                      <h3 className="text-xl font-semibold">Historial de Ventas</h3>
                      <button
                        onClick={cargar}
                        className="px-3 py-1 bg-blue-600 text-white rounded hover:bg-blue-700 text-sm"
                        disabled={loading}
                      >
                        Recargar
                      </button>
                    </div>
                  </div>
                  <div className="divide-y">
                    {ventas.length === 0 && (
                      <div className="p-6 text-gray-500">
                        No hay ventas registradas.
                        <br />
                        <small className="text-gray-400">Verifica la consola del navegador para más detalles.</small>
                      </div>
                    )}
                    {ventas.map((venta) => (
                      <div key={venta.id} className="p-6">
                        <div className="flex justify-between items-start mb-3">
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
                              onClick={() => eliminarVentaHandler(venta)}
                              className="px-3 py-1 bg-red-600 text-white rounded hover:bg-red-700 text-sm"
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
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
