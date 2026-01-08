import React, { useState, lazy, Suspense } from 'react';
import { ShoppingCart, Package, TrendingUp, Users, BarChart3, Box } from 'lucide-react';

// Lazy load de secciones para mejor rendimiento
const ProductsSection = lazy(() => import('./ProductsSection'));
const StatsSection = lazy(() => import('./StatsSection'));
const StockSection = lazy(() => import('./StockSection'));
const HistorySection = lazy(() => import('./HistorySection'));
const ProvidersSection = lazy(() => import('./ProvidersSection'));

// Hooks personalizados
import { useToast, useProducts, useCart, useSales, useProviders, useProductFilters, useSalesFilters } from '../hooks';

// Componentes de UI
import { Toast, NavButton, LoadingSpinner } from './ui';

/**
 * Componente Principal POS - Refactorizado y optimizado
 * Este componente ahora delega la mayor parte de la lógica a hooks personalizados
 * y divide las secciones en componentes separados para mejor rendimiento
 */
const PosMaxikiosco = () => {
  // Estado de navegación
  const [currentPage, setCurrentPage] = useState('productos');

  // Hooks personalizados - Toda la lógica está encapsulada
  const { toasts, showToast } = useToast();
  const productsState = useProducts(showToast);
  const cartState = useCart(showToast);
  const salesState = useSales();
  const providersState = useProviders();
  const productFiltersState = useProductFilters();
  const salesFiltersState = useSalesFilters();

  // Combinar todos los estados en un objeto para pasar a los componentes hijos
  const appState = {
    ...productsState,
    ...cartState,
    ...salesState,
    ...providersState,
    ...productFiltersState,
    ...salesFiltersState,
    showToast,
    currentPage,
    setCurrentPage
  };

  return (
    <div className="min-h-screen bg-gray-50 font-sans text-gray-900">
      {/* Sistema de notificaciones */}
      <Toast toasts={toasts} />

      {/* Header */}
      <header className="bg-white text-gray-900 p-3 sm:p-4 border-b border-gray-200" />

      {/* Navegación */}
      <nav className="bg-white border-b border-gray-200 p-2 sm:p-3 sticky top-0 z-20">
        <div className="max-w-7xl mx-auto">
          {/* Navegación móvil */}
          <div className="block sm:hidden">
            <div className="grid grid-cols-4 gap-1">
              <NavButton
                page="productos"
                currentPage={currentPage}
                icon={Package}
                label="Productos"
                onClick={() => setCurrentPage('productos')}
              />
              <NavButton
                page="estadisticas"
                currentPage={currentPage}
                icon={TrendingUp}
                label="Estadísticas"
                onClick={() => setCurrentPage('estadisticas')}
              />
              <NavButton
                page="stock"
                currentPage={currentPage}
                icon={Box}
                label="Stock"
                onClick={() => setCurrentPage('stock')}
              />
              <NavButton
                page="historial"
                currentPage={currentPage}
                icon={BarChart3}
                label="Historial"
                onClick={() => setCurrentPage('historial')}
              />
              <NavButton
                page="proveedores"
                currentPage={currentPage}
                icon={Users}
                label="Proveedores"
                onClick={() => setCurrentPage('proveedores')}
              />
            </div>
          </div>

          {/* Navegación desktop */}
          <div className="hidden sm:block">
            <div className="flex gap-2 sm:gap-3">
              <NavButton
                page="productos"
                currentPage={currentPage}
                icon={Package}
                label="Productos"
                onClick={() => setCurrentPage('productos')}
              />
              <NavButton
                page="estadisticas"
                currentPage={currentPage}
                icon={TrendingUp}
                label="Estadísticas"
                onClick={() => setCurrentPage('estadisticas')}
              />
              <NavButton
                page="stock"
                currentPage={currentPage}
                icon={Box}
                label="Stock"
                onClick={() => setCurrentPage('stock')}
              />
              <NavButton
                page="historial"
                currentPage={currentPage}
                icon={BarChart3}
                label="Historial"
                onClick={() => setCurrentPage('historial')}
              />
              <NavButton
                page="proveedores"
                currentPage={currentPage}
                icon={Users}
                label="Proveedores"
                onClick={() => setCurrentPage('proveedores')}
              />
            </div>
          </div>
        </div>
      </nav>

      {/* Contenido principal */}
      <main className="max-w-7xl mx-auto p-3 sm:p-4">
        <Suspense fallback={<LoadingSpinner size="lg" message="Cargando..." />}>
          {currentPage === 'productos' && <ProductsSection {...appState} />}
          {currentPage === 'estadisticas' && <StatsSection {...appState} />}
          {currentPage === 'stock' && <StockSection {...appState} />}
          {currentPage === 'historial' && <HistorySection {...appState} />}
          {currentPage === 'proveedores' && <ProvidersSection {...appState} />}
        </Suspense>

        {/* Barra fija de carrito en móviles */}
        {cartState.carrito.length > 0 && (
          <div className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-gray-200 px-3 py-2">
            <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <ShoppingCart size={18} className="text-gray-700" />
                <span className="text-sm text-gray-700">
                  {cartState.carrito.reduce((sum, i) => sum + i.cantidad, 0)} items · Total ${cartState.totalCarrito.toLocaleString()}
                </span>
              </div>
              <button
                onClick={() => setCurrentPage('productos')}
                className="px-4 py-2 bg-gray-900 text-white rounded-lg text-sm font-semibold active:scale-[0.99]"
              >
                Ver carrito
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="bg-gray-800 text-white p-4 mt-8">
        <div className="max-w-7xl mx-auto text-center">
          <p>&copy; 2024 Maxikiosco El Paso - Sistema P.O.S.</p>
        </div>
      </footer>
    </div>
  );
};

export default PosMaxikiosco;
