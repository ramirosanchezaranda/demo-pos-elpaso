import React from 'react';
import { Users, Plus, Edit, Trash2, X } from 'lucide-react';

const ProvidersSection = ({
  proveedores,
  productos,
  categorias,
  refreshProveedores,
  agregarProveedor,
  editarProveedor,
  eliminarProveedor,
  asignarProductoAProveedor,
  quitarProveedorDeProducto,
  showAddProvider,
  setShowAddProvider,
  showEditProvider,
  setShowEditProvider,
  newProvider,
  setNewProvider,
  isAddingProvider,
  addProvStep,
  setAddProvStep,
  editProvTab,
  setEditProvTab,
  editProviderProducts,
  setEditProviderProducts,
  agregarProductoProveedor,
  actualizarProductoProveedor,
  eliminarProductoProveedor,
  guardarEdicionProveedor,
  proveedoresCategoriaFiltro,
  setProveedoresCategoriaFiltro,
  providerPickerCategoria,
  setProviderPickerCategoria,
  providerPickerQuery,
  setProviderPickerQuery,
  editingProvider,
  setEditingProvider,
  // ... otros props necesarios
}) => {
  return (
    <div>
      {/* Aquí va todo el JSX de la sección 'proveedores' extraído de PosMaxikiosco.jsx */}
      <div className="mb-6">
        <div className="flex items-center justify-between">
          <h2 className="text-3xl font-bold text-gray-800">Proveedores</h2>
          <button
            onClick={() => setShowAddProvider(true)}
            className="flex items-center gap-2 px-4 py-2 bg-gray-900 text-white rounded-lg hover:bg-gray-700"
          >
            <Plus size={16} />
            Agregar Proveedor
          </button>
        </div>
        <div className="mt-3">
          <label className="block text-sm font-semibold text-gray-700 mb-2">Filtrar por categoría de productos</label>
          <select
            value={proveedoresCategoriaFiltro}
            onChange={(e) => setProveedoresCategoriaFiltro(e.target.value)}
            className="border rounded-lg px-3 py-2"
          >
            <option value="todas">Todas las categorías</option>
            {categorias.map(cat => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Lista de proveedores */}
      <div className="bg-white rounded-lg border overflow-hidden">
        <div className="divide-y">
          {(proveedores || []).length === 0 && (
            <div className="p-6 text-gray-500">
              No hay proveedores registrados.
            </div>
          )}
          {(proveedores || [])
            .filter(p => proveedoresCategoriaFiltro === 'todas' || (p.productos || []).some(pp => categorias.includes(pp.categoria || '')))
            .sort((a, b) => a.nombre.localeCompare(b.nombre))
            .map((proveedor) => (
              <div key={proveedor.id} className="p-4 sm:p-6">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 mb-3">
                  <div>
                    <p className="font-semibold">{proveedor.nombre}</p>
                    <p className="text-sm text-gray-600">{proveedor.direccion}</p>
                    <p className="text-sm text-gray-600">Tel: {proveedor.telefono}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs bg-blue-200 text-blue-800 px-2 py-1 rounded-full">
                      {proveedor.productos?.length || 0} productos
                    </span>
                    <button
                      onClick={() => editarProveedor(proveedor)}
                      className="px-3 py-1 bg-blue-600 text-white rounded hover:bg-blue-700 text-sm"
                    >
                      Editar
                    </button>
                    <button
                      onClick={() => eliminarProveedor(proveedor)}
                      className="px-3 py-1 bg-red-600 text-white rounded hover:bg-red-700 text-sm"
                    >
                      Eliminar
                    </button>
                  </div>
                </div>
                {/* Productos del proveedor */}
                <div className="text-sm text-gray-600">
                  <p className="mb-1">Productos:</p>
                  {(proveedor.productos || []).map((pp) => (
                    <p key={pp.productoId} className="ml-4">
                      • {pp.nombre} - Precio prov.: ${pp.precioProveedor || 0}
                    </p>
                  ))}
                </div>
              </div>
            ))}
        </div>
      </div>

      {/* Modal para agregar proveedor */}
      {showAddProvider && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white p-6 rounded-lg shadow-xl max-w-md w-full mx-4">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-xl font-semibold">Nuevo Proveedor</h3>
              <button 
                onClick={() => setShowAddProvider(false)}
                className="text-gray-500 hover:text-gray-700"
              >
                <X size={24} />
              </button>
            </div>
            <div className="space-y-4">
              <input
                type="text"
                placeholder="Nombre del proveedor"
                value={newProvider.nombre}
                onChange={(e) => setNewProvider({...newProvider, nombre: e.target.value})}
                className="w-full border rounded-lg px-3 py-2"
              />
              <input
                type="text"
                placeholder="Dirección"
                value={newProvider.direccion}
                onChange={(e) => setNewProvider({...newProvider, direccion: e.target.value})}
                className="w-full border rounded-lg px-3 py-2"
              />
              <input
                type="tel"
                placeholder="Teléfono"
                value={newProvider.telefono}
                onChange={(e) => setNewProvider({...newProvider, telefono: e.target.value})}
                className="w-full border rounded-lg px-3 py-2"
              />
              {/* Paso 2: Productos (opcional) */}
              {addProvStep === 2 && (
                <div>
                  <label className="block text-sm font-semibold mb-2">Productos (opcional)</label>
                  <div className="space-y-2">
                    {newProvider.productos.map((pp, idx) => (
                      <div key={idx} className="flex gap-2">
                        <select
                          value={String(pp.productoId || '')}
                          onChange={(e) => {
                            const newProds = [...newProvider.productos];
                            const parsed = e.target.value === '' ? '' : parseInt(e.target.value, 10);
                            const prod = productos.find(p => p.id === parsed);
                            newProds[idx] = { ...newProds[idx], productoId: parsed, nombre: prod ? prod.nombre : '' };
                            setNewProvider({...newProvider, productos: newProds});
                          }}
                          className="flex-1 border rounded-lg px-3 py-2"
                        >
                          <option value="">Seleccionar producto</option>
                          {productos.map(p => (
                            <option key={p.id} value={String(p.id)}>{p.nombre}</option>
                          ))}
                        </select>
                        <input
                          type="number"
                          placeholder="Precio prov."
                          value={pp.precioProveedor}
                          onChange={(e) => {
                            const newProds = [...newProvider.productos];
                            // Guardar como número (o empty string si vacío)
                            newProds[idx].precioProveedor = e.target.value === '' ? '' : parseInt(e.target.value, 10);
                            setNewProvider({...newProvider, productos: newProds});
                          }}
                          className="w-24 border rounded-lg px-3 py-2"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const newProds = newProvider.productos.filter((_, i) => i !== idx);
                            setNewProvider({...newProvider, productos: newProds});
                          }}
                          className="px-3 py-2 bg-red-600 text-white rounded-lg"
                        >
                          Quitar
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => setNewProvider({...newProvider, productos: [...newProvider.productos, { productoId: '', nombre: '', precioProveedor: '' }]})}
                      className="px-3 py-2 bg-gray-200 text-gray-800 rounded-lg"
                    >
                      + Agregar producto
                    </button>
                  </div>
                </div>
              )}
            </div>
            <div className="flex gap-2 mt-6">
              {addProvStep === 1 && (
                <button
                  onClick={() => setAddProvStep(2)}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg"
                >
                  Siguiente: Productos
                </button>
              )}
              <button
                onClick={agregarProveedor}
                disabled={isAddingProvider || !newProvider.nombre || !newProvider.direccion || !newProvider.telefono}
                className={`px-4 py-2 rounded-lg text-white ${isAddingProvider || !newProvider.nombre || !newProvider.direccion || !newProvider.telefono ? 'bg-gray-400 cursor-not-allowed' : 'bg-gray-900 hover:bg-gray-700'}`}
              >
                {isAddingProvider ? 'Agregando…' : 'Agregar Proveedor'}
              </button>
              <button
                onClick={() => setShowAddProvider(false)}
                className="px-4 py-2 bg-gray-200 text-gray-800 rounded-lg hover:bg-gray-300"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal para editar proveedor */}
      {showEditProvider && editingProvider && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white p-6 rounded-lg shadow-xl max-w-2xl w-full mx-4">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-xl font-semibold">Editar Proveedor</h3>
              <button 
                onClick={() => setShowEditProvider(false)}
                className="text-gray-500 hover:text-gray-700"
              >
                <X size={24} />
              </button>
            </div>
            <div className="space-y-4">
              <input
                type="text"
                placeholder="Nombre del proveedor"
                value={editingProvider.nombre}
                onChange={(e) => setEditingProvider({...editingProvider, nombre: e.target.value})}
                className="w-full border rounded-lg px-3 py-2"
              />
              <input
                type="text"
                placeholder="Dirección"
                value={editingProvider.direccion}
                onChange={(e) => setEditingProvider({...editingProvider, direccion: e.target.value})}
                className="w-full border rounded-lg px-3 py-2"
              />
              <input
                type="tel"
                placeholder="Teléfono"
                value={editingProvider.telefono}
                onChange={(e) => setEditingProvider({...editingProvider, telefono: e.target.value})}
                className="w-full border rounded-lg px-3 py-2"
              />
              {/* Tabs: Datos | Productos */}
              <div className="flex border-b">
                <button
                  onClick={() => setEditProvTab('datos')}
                  className={`px-4 py-2 -mb-px border-b-2 ${editProvTab === 'datos' ? 'border-blue-500 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
                >
                  Datos
                </button>
                <button
                  onClick={() => setEditProvTab('productos')}
                  className={`px-4 py-2 -mb-px border-b-2 ${editProvTab === 'productos' ? 'border-blue-500 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
                >
                  Productos ({editingProvider.productos?.length || 0})
                </button>
              </div>
              {editProvTab === 'datos' && (
                <div className="pt-4">
                  {/* Datos básicos ya arriba */}
                </div>
              )}
              {editProvTab === 'productos' && (
                <div className="pt-4">
                  <div className="space-y-2">
                    {editProviderProducts.map((pp, idx) => (
                      <div key={idx} className="flex gap-2">
                        <select
                          value={String(pp.productoId || '')}
                          onChange={(e) => actualizarProductoProveedor(idx, 'productoId', e.target.value)}
                          className="flex-1 border rounded-lg px-3 py-2"
                        >
                          <option value="">Seleccionar producto</option>
                          {productos.map(p => (
                            <option key={p.id} value={String(p.id)}>{p.nombre}</option>
                          ))}
                        </select>
                        <input
                          type="number"
                          placeholder="Precio prov."
                          value={pp.precioProveedor}
                          onChange={(e) => actualizarProductoProveedor(idx, 'precioProveedor', e.target.value)}
                          className="w-24 border rounded-lg px-3 py-2"
                        />
                        <button
                          type="button"
                          onClick={() => eliminarProductoProveedor(idx)}
                          className="px-3 py-2 bg-red-600 text-white rounded-lg"
                        >
                          Quitar
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={agregarProductoProveedor}
                      className="px-3 py-2 bg-gray-200 text-gray-800 rounded-lg"
                    >
                      + Agregar producto
                    </button>
                  </div>
                </div>
              )}
            </div>
            <div className="flex gap-2 mt-6">
              <button
                onClick={guardarEdicionProveedor}
                className="px-4 py-2 bg-gray-900 text-white rounded-lg hover:bg-gray-700"
              >
                Guardar Cambios
              </button>
              <button
                onClick={() => setShowEditProvider(false)}
                className="px-4 py-2 bg-gray-200 text-gray-800 rounded-lg hover:bg-gray-300"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Comparativa de proveedores */}
      <ProveedorComparativo proveedores={proveedores || []} productos={productos || []} />
    </div>
  );
};

export default ProvidersSection;
