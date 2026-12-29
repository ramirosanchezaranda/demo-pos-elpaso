import React, { useState, useEffect, useRef, useMemo, useCallback, lazy, Suspense } from 'react';
import { ShoppingCart, Package, TrendingUp, Users, Plus, Trash2, Edit, Archive, RotateCcw, BarChart3, DollarSign, Calendar, TrendingDown, AlertCircle, X, Filter, Box } from 'lucide-react';
// Lazy load de StockSection - solo se carga cuando se navega a esa sección
const StockSection = lazy(() => import('./StockSection'));
import { CATEGORIAS, DEFAULT_CATEGORIA } from '../utils/constants';
import {
  listProductosPaginated,
  addProducto as addProductoSrv,
  updateProducto as updateProductoSrv,
  softDeleteProducto as softDeleteProductoSrv,
  reactivateProducto as reactivateProductoSrv,
  findProductoByCodigo,
  listVentas,
  listVentasPaginated,
  addVenta as addVentaSrv,
  deleteVenta as deleteVentaSrv,
  listProveedores,
  addProveedor as addProveedorSrv,
  updateProveedor as updateProveedorSrv,
  deleteProveedor as deleteProveedorSrv,
  getProductoDetalle,
  fetchImagenesForIds,
} from '../services/dataProvider';

const PosMaxikiosco = () => {
  // Estados principales
  const [currentPage, setCurrentPage] = useState('productos');
  
  // Estados de datos
  const [productos, setProductos] = useState([]);
  const [carrito, setCarrito] = useState([]);
  const [ventas, setVentas] = useState([]);
  const [ventasAll, setVentasAll] = useState(null); // all ventas fetched for global search (null = not fetched)
  const [ventasFilteredAll, setVentasFilteredAll] = useState(null); // filtered result from all ventas
  const [ventasDisplayedCount, setVentasDisplayedCount] = useState(20); // cuántas mostrar cuando se busca en todo
  const [ventasTotalCount, setVentasTotalCount] = useState(null); // total de ventas en BD
  const [loadingAllVentas, setLoadingAllVentas] = useState(false);
  // Estados para la acción "Cargar todas las ventas"
  const [loadingFullVentas, setLoadingFullVentas] = useState(false);
  const ventasLoadCancelRef = useRef({ cancel: false });
  const [ventasLoadProgress, setVentasLoadProgress] = useState(null); // { page, collected }
  // Estados para eliminar todas las ventas
  const [deletingAllVentas, setDeletingAllVentas] = useState(false);
  const deleteVentasCancelRef = useRef({ cancel: false });
  const [deleteVentasProgress, setDeleteVentasProgress] = useState(null); // { processed, deleted, errors }
  const [showDeleteAllModal, setShowDeleteAllModal] = useState(false);
  const [ventasPage, setVentasPage] = useState(1);
  const [ventasPageSize] = useState(50);
  const [ventasHasMore, setVentasHasMore] = useState(false);
  const [ventasLoading, setVentasLoading] = useState(false);
  const [proveedores, setProveedores] = useState([]);

  // Handlers: cambiar vista con comportamiento de carga específico
  const handleSetVistaGaleria = async () => {
    if (productoVista !== 'galeria') {
      setProductoVista('galeria');
      // Recargar manteniendo el tamaño actual seleccionado
      await loadProductosPage(1, prodPageSize);
    }
  };
  const handleSetVistaLista = async () => {
    if (productoVista !== 'lista') {
      setProductoVista('lista');
      // Recargar manteniendo el tamaño actual seleccionado
      await loadProductosPage(1, prodPageSize);
    }
  };

  // Helper para formatear errores
  const formatError = (e) => {
    if (!e) return 'Error desconocido';
    const msg = e.message || e.msg || e.error || '';
    const details = e.details || e.detail || '';
    const hint = e.hint || '';
    if (msg || details || hint) {
      return [msg, details, hint].filter(Boolean).join(' | ');
    }
    try { return JSON.stringify(e); } catch { return String(e); }
  };

  // Búsqueda: helpers para coincidencia letra por letra (insensible a acentos y mayúsculas)
  const normalizeTxt = (s) => (s ?? '')
    .toString()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
  const tokenize = (s) => normalizeTxt(s).split(/\s+/).filter(Boolean);
  const productHaystack = (p) => normalizeTxt(`${p?.nombre ?? ''} ${p?.codigoBarras ?? ''} ${p?.categoria ?? ''}`);
  const matchesQuery = (p, q) => {
    const tokens = tokenize(q);
    if (tokens.length === 0) return true;
    const hay = productHaystack(p);
    return tokens.every(t => hay.includes(t));
  };

  // Persistencia en localStorage (orden y anchos)
  // Mantener una referencia a la última versión de procesarCodigoEscaneado para usar en el listener

  // Productos: tamaño de página por defecto (puede ser grande). Ajustado a 1000 para traer hasta ~1000 productos.
  // El fetch de imágenes se hace por separado en batches para controlar egress.
  const [prodPageSize] = useState(1000);
  const [prodLoading, setProdLoading] = useState(false);
  
  // Toasts - definir antes de usar en useEffect
  const [toasts, setToasts] = useState([]);
  const showToast = useCallback((message, type = 'success', duration = 2000) => {
    // Para errores, asegurar una duración mínima de ~6s (pedido: 5-7s)
    const effectiveDuration = type === 'error' ? Math.max(duration, 6000) : duration;
    const id = Date.now() + Math.random();
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, effectiveDuration);
  }, []);
  
  // Toasts genéricos según transición de carga (desactivados para evitar saturación)
  const didMountRef = useRef(false);
  useEffect(() => {
    if (!didMountRef.current) { didMountRef.current = true; return; }
    // Toast de carga desactivado - solo mostrar errores específicos
    // if (prodLoading) {
    //   showToast('Cargando productos...', 'info', 15000);
    // } else {
    //   showToast('Carga completada', 'success', 2000);
    // }
  }, [prodLoading, showToast]);

  const loadProductosPage = useCallback(async (page = 1, pageSize = prodPageSize, retryCount = 0) => {
    const maxRetries = 4; // Máximo 4 intentos para 1000 productos (más tolerante)
    const baseDelay = 1500; // Delay base de 1.5 segundos (más tiempo entre reintentos)
    
    console.log(`[loadProductosPage] Iniciando carga: page=${page}, pageSize=${pageSize}, intento=${retryCount + 1}/${maxRetries + 1}`);
    setProdLoading(true);
    try {
      // Si pedimos página > 1, usar keyset pagination enviando lastId (id del último item actual)
      const lastId = (page > 1 && Array.isArray(productos) && productos.length > 0)
        ? productos[productos.length - 1]?.id || null
        : null;

      const { items } = await listProductosPaginated(page, pageSize, lastId);
      console.log(`[loadProductosPage] ✓ ${items?.length || 0} productos cargados exitosamente`);
      setProductos(Array.isArray(items) ? items : []);
    } catch (e) {
      console.error('[loadProductosPage] ✗ Error completo:', e);
      console.error('[loadProductosPage] ✗ Tipo de error:', typeof e);
      console.error('[loadProductosPage] ✗ Stack:', e?.stack);
      
      const errorMsg = formatError(e);
      console.error('[loadProductosPage] ✗ Mensaje formateado:', errorMsg);
      
      // Verificar si es un timeout
      const isTimeout = errorMsg.includes('timeout') || errorMsg.includes('statement timeout') || errorMsg.includes('canceling statement');
      
      if (isTimeout && retryCount < maxRetries) {
        // Calcular delay con backoff exponencial: 1s, 2s, 4s
        const delay = baseDelay * Math.pow(2, retryCount);
        console.log(`[loadProductosPage] ⏳ Timeout detectado. Reintentando en ${delay/1000}s... (intento ${retryCount + 2}/${maxRetries + 1})`);
        
        try {
          showToast(`Reintentando carga... (intento ${retryCount + 2}/${maxRetries + 1})`, 'warning', delay);
        } catch (err) {
          console.debug('showToast fallo', err);
        }
        
        // Esperar el delay y reintentar
        await new Promise(resolve => setTimeout(resolve, delay));
        setProdLoading(false); // Liberar el loading antes del reintento
        return loadProductosPage(page, pageSize, retryCount + 1);
      } else if (isTimeout) {
        // Se agotaron los reintentos
        try { 
          showToast(`No se pudieron cargar los productos. Intenta recargar la página.`, 'error', 8000); 
        } catch (err) { 
          console.debug('showToast fallo', err); 
        }
      } else {
        // Error que no es timeout
        try { 
          showToast(`Error: ${errorMsg}. Verifica tu conexión o contacta soporte.`, 'error', 8000); 
        } catch (err) { 
          console.debug('showToast fallo', err); 
        }
      }
      setProductos([]);
    } finally {
      setProdLoading(false);
    }
  }, [prodPageSize, showToast]);

  const refreshProductos = useCallback(async () => {
    await loadProductosPage(1, prodPageSize);
  }, [loadProductosPage, prodPageSize]);

  // Botón/trigger para cargar todas las imágenes: arrancar en background al montar si quieres
  useEffect(() => {
    // Auto-start background image load can be enabled here. Disabled by default to avoid egress sin control.
    // Si quieres que se inicie automáticamente, descomenta la línea siguiente:
    // loadAllProductImages();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // --- Imagenes lazy-load: traer imagen completa solo bajo demanda ---
  const fetchingImgsRef = useRef(new Set());
  const fetchImagenForProducto = useCallback(async (id) => {
    if (!id) return;
    if (fetchingImgsRef.current.has(id)) return;
    // Si ya tenemos la imagen en el estado, no volver a pedir
    const existing = (productos || []).find(p => p.id === id);
    if (existing && existing.imagen) return;
    try {
      fetchingImgsRef.current.add(id);
      const detalle = await getProductoDetalle(id, { includeImagen: true });
      if (detalle && detalle.imagen) {
        setProductos(prev => (prev || []).map(p => (p.id === id ? { ...p, imagen: detalle.imagen } : p)));
      }
    } catch (err) {
      console.debug('[fetchImagenForProducto] fallo al obtener imagen para id=', id, err);
    } finally {
      fetchingImgsRef.current.delete(id);
    }
  }, [productos]);

  // --- Cargar todas las imágenes (eficiente: batches + cache) ---
  const allImagesLoadingRef = useRef({ cancel: false });
  const [allImagesProgress, setAllImagesProgress] = useState(null);
  const loadAllProductImages = useCallback(async () => {
    try {
      allImagesLoadingRef.current.cancel = false;
      showToast('Inicio: descargando imágenes para todos los productos (en background)', 'info', 3000);

      // 1) Recolectar todos los items (metadatos) recorriendo páginas con keyset
      const allItems = [];
      let page = 1;
      let lastId = null;
      while (true) {
        if (allImagesLoadingRef.current.cancel) break;
        const { items, hasMore } = await listProductosPaginated(page, prodPageSize, lastId);
        if (Array.isArray(items) && items.length > 0) {
          allItems.push(...items);
        }
        if (!hasMore) break;
        lastId = items && items.length ? items[items.length - 1].id : null;
        page += 1;
      }

      if (allItems.length === 0) {
        showToast('No hay productos para descargar imágenes', 'warning');
        return;
      }

      // Volcar metadatos en el estado de productos para que la UI tenga el total
      setProductos(allItems);

      // 2) Descargar imágenes por batches usando dataProvider.fetchImagenesForIds
      const ids = allItems.map(i => i.id);
      const total = ids.length;
      const batchSize = 200; // pedir 200 ids por request (ajustable)
      const concurrency = 3;  // 3 batches concurrentes
      let completed = 0;

      for (let i = 0; i < ids.length; i += batchSize) {
        if (allImagesLoadingRef.current.cancel) break;
        const batch = ids.slice(i, i + batchSize);
        const map = await fetchImagenesForIds(batch, { batchSize, concurrency, cacheTTL: 24 * 60 * 60 * 1000 });

        // Actualizar estado de productos incrementally: inyectar imágenes donde existan
        setProductos(prev => {
          if (!Array.isArray(prev)) return prev;
          return prev.map(p => {
            if (map && map[p.id]) return { ...p, imagen: map[p.id] };
            return p;
          });
        });

        completed += batch.length;
        setAllImagesProgress({ completed: Math.min(completed, total), total });
      }

      setAllImagesProgress({ completed: total, total });
      showToast('Descarga de imágenes completada', 'success');
    } catch (err) {
      console.error('[loadAllProductImages] error:', err);
      showToast('Error descargando imágenes completas', 'error');
    } finally {
      // limpiar flag
      allImagesLoadingRef.current.cancel = false;
      setTimeout(() => setAllImagesProgress(null), 2000);
    }
  }, [fetchImagenForProducto, prodPageSize, showToast]);

  const cancelLoadAllImages = useCallback(() => {
    allImagesLoadingRef.current.cancel = true;
    showToast('Cancelando descarga de imágenes...', 'warning');
  }, [showToast]);

  // Prefetch de primeras imágenes visibles (limitado)
  useEffect(() => {
    if (!Array.isArray(productos) || productos.length === 0) return;
    const limit = Math.min(12, productos.length);
    for (let i = 0; i < limit; i++) {
      const p = productos[i];
      if (p && !p.imagen) fetchImagenForProducto(p.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productos]);

  // IntersectionObserver: cargar imágenes al hacer scroll (viewport)
  const observerRef = useRef(null);
  useEffect(() => {
    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) return;
    // desconectar observer previo
    if (observerRef.current && observerRef.current.disconnect) observerRef.current.disconnect();

    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          const el = entry.target;
          const id = el?.dataset?.productId;
          if (id) {
            try {
              fetchImagenForProducto(Number(id));
            } catch (err) {
              console.debug('[IntersectionObserver] fetchImagenForProducto error', err);
            }
          }
          // dejar de observar este elemento
          try { io.unobserve(el); } catch (_) { }
        }
      }
    }, { root: null, rootMargin: '300px', threshold: 0.1 });

    observerRef.current = io;

    // Observar elementos actuales
    const nodes = document.querySelectorAll('[data-product-id].product-image');
    nodes.forEach(n => {
      // Solo observar si no tiene imagen ya
      const hasImg = n.getAttribute('data-has-img');
      if (!hasImg || hasImg === 'false') io.observe(n);
    });

    return () => {
      try { io.disconnect(); } catch (_) { }
    };
    // Re-observar cada vez que cambian productos
  }, [productos, fetchImagenForProducto]);

  // Utilidades: impresión y exportación CSV
  const tiendaNombre = 'Maxikiosco El Paso';
  const fmtFechaHora = (d) => {
    try {
      const dd = new Date(d);
      const fecha = dd.toLocaleDateString('es-AR');
      const hora = dd.toLocaleTimeString('es-AR');
      return { fecha, hora };
    } catch { return { fecha: '', hora: '' }; }
  };
  const openPrintWindow = (html) => {
    const w = window.open('', '_blank', 'width=480,height=600');
    if (!w) return;
    w.document.open();
    w.document.write(html);
    w.document.close();
    w.focus();
    w.print();
  };

  // Exportar lista de productos a PDF (impresión del navegador)
  const printProductosPDF = () => {
    try {
      // Construir lista visible según filtros básicos y orden actual
      const q = (busqueda || '').toLowerCase().trim();
      let items = Array.isArray(productos) ? [...productos] : [];
      if (q) {
        items = items.filter(p => matchesQuery(p, q));
      }
      if (filtroCategoria && filtroCategoria !== 'todas') {
        items = items.filter(p => p?.categoria === filtroCategoria);
      }
      if (!showDisabledProducts) {
        items = items.filter(p => p?.activo !== false);
      }
      // Ordenar por categoría (alfabético, ignora acentos y mayúsculas), categorías vacías al final; luego por nombre
      items.sort((a, b) => {
        const catA = ((a?.categoria || '').toString().trim());
        const catB = ((b?.categoria || '').toString().trim());
        const aEmpty = catA.length === 0;
        const bEmpty = catB.length === 0;
        if (aEmpty && !bEmpty) return 1;
        if (!aEmpty && bEmpty) return -1;
        const byCat = catA.localeCompare(catB, 'es', { sensitivity: 'base', numeric: true });
        if (byCat !== 0) return byCat;
        const nameA = (a?.nombre || '').toString();
        const nameB = (b?.nombre || '').toString();
        return nameA.localeCompare(nameB, 'es', { sensitivity: 'base', numeric: true });
      });

      // Armar filas de tabla
      const rows = items.map(p => {
        const oferta = Boolean(p?.ofertaActiva) && p?.precioOferta != null;
        const precioEf = oferta ? Number(p.precioOferta) : Number(p.precio || 0);
        const precioLabel = p?.pesable ? `$${precioEf.toLocaleString()} (x100g)` : `$${precioEf.toLocaleString()}`;
        const estado = p?.activo === false ? 'Inactivo' : 'Activo';
        return `
          <tr>
            <td>${(p?.nombre || '').replace(/</g,'&lt;')}</td>
            <td>${(p?.categoria || '').replace(/</g,'&lt;')}</td>
            <td>${(p?.codigoBarras || '-')}</td>
            <td style="text-align:right;">${precioLabel}</td>
            <td style="text-align:right;">${Number(p?.stock || 0)}</td>
            <td style="text-align:right;">${Number(p?.ventas || 0)}</td>
            <td>${estado}</td>
          </tr>`;
      }).join('');

      const ahora = new Date();
      const { fecha, hora } = fmtFechaHora(ahora);
      const count = items.length;
      const html = `<!doctype html><html><head><meta charset="utf-8"><title>Productos</title>
        <style>
          body{ font-family: Arial, sans-serif; color:#111; }
          .wrap{ width: 960px; margin: 0 auto; }
          h1{ font-size: 18px; margin: 8px 0 4px; text-align:center; }
          .meta{ font-size: 12px; color:#333; text-align:center; margin-bottom:10px; }
          table{ width:100%; border-collapse:collapse; font-size:12px; }
          th, td{ border:1px solid #ccc; padding:6px 8px; }
          thead th{ background:#f3f4f6; text-align:left; }
          tfoot td{ font-weight:bold; }
          @media print { .no-print { display: none; } }
        </style>
      </head><body>
        <div class="wrap">
          <h1>${tiendaNombre} — Lista de productos</h1>
          <div class="meta">Fecha: ${fecha} · Hora: ${hora} · Total: ${count}</div>
          <table>
            <thead>
              <tr>
                <th>Nombre</th>
                <th>Categoría</th>
                <th>Código</th>
                <th style="text-align:right;">Precio</th>
                <th style="text-align:right;">Stock</th>
                <th style="text-align:right;">Ventas</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>${rows || '<tr><td colspan="7" style="text-align:center; color:#666;">Sin resultados</td></tr>'}</tbody>
          </table>
        </div>
      </body></html>`;
      openPrintWindow(html);
    } catch (err) {
      console.error('[printProductosPDF] Error al generar PDF:', err);
      showToast('No se pudo generar el PDF de productos', 'error');
    }
  };

  // Generar y descargar PDF con todas las estadísticas aplicando los filtros actuales
  const generateStatsPDF = () => {
    try {
      const ahora = new Date();
      const { fecha, hora } = fmtFechaHora(ahora);
      const htmlParts = [];
      htmlParts.push(`<!doctype html><html><head><meta charset="utf-8"><title>Estadísticas</title>`);
      htmlParts.push(`<style>body{font-family:Arial,sans-serif;color:#111} .wrap{width:960px;margin:0 auto} h1{font-size:18px;text-align:center} table{width:100%;border-collapse:collapse} th,td{border:1px solid #ccc;padding:6px 8px}</style>`);
      htmlParts.push(`</head><body><div class="wrap">`);
      htmlParts.push(`<h1>${tiendaNombre} — Estadísticas</h1><div class="meta">Fecha: ${fecha} · Hora: ${hora}</div>`);

      // KPIs
      htmlParts.push(`<h2>KPI</h2><table><tr><th>Total Ventas</th><th>Ventas Hoy</th><th>Productos Activos</th></tr>`);
      htmlParts.push(`<tr><td>$${Number(totalVentas || 0).toLocaleString()}</td><td>$${Number(ventasHoy || 0).toLocaleString()}</td><td>${(productosActivos || []).length}</td></tr></table>`);

      // Ventas por categoría
      htmlParts.push(`<h2>Ventas por categoría</h2><table><thead><tr><th>Categoría</th><th>Unidades</th><th>Ingresos</th></tr></thead><tbody>`);
      (ventasPorCategoria || []).forEach(c => {
        htmlParts.push(`<tr><td>${(c.categoria || '').replace(/</g,'&lt;')}</td><td>${Number(c.ventas||0)}</td><td>$${Number(c.ingresos||0).toLocaleString()}</td></tr>`);
      });
      htmlParts.push(`</tbody></table>`);

      // Top productos vendidos
      htmlParts.push(`<h2>Productos más vendidos</h2><table><thead><tr><th>#</th><th>Producto</th><th>Categoría</th><th>Unidades</th><th>Ingresos</th></tr></thead><tbody>`);
      (topProductosMasVendidos || []).slice(0, 50).forEach((p, idx) => {
        htmlParts.push(`<tr><td>${idx+1}</td><td>${(p.nombre||'').replace(/</g,'&lt;')}</td><td>${(p.categoria||'').replace(/</g,'&lt;')}</td><td>${Number(p.ventas||0)}</td><td>$${Number(p.ingresos||0).toLocaleString()}</td></tr>`);
      });
      htmlParts.push(`</tbody></table>`);

      // Ventas últimos 7 días
      htmlParts.push(`<h2>Ventas últimos 7 días</h2><table><thead><tr><th>Fecha</th><th>Ventas ($)</th><th>Transacciones</th></tr></thead><tbody>`);
      (ventasUltimos7Dias || []).forEach(d => {
        htmlParts.push(`<tr><td>${d.fecha}</td><td>$${Number(d.ventas||0).toLocaleString()}</td><td>${d.transacciones||0}</td></tr>`);
      });
      htmlParts.push(`</tbody></table>`);

      htmlParts.push(`</div></body></html>`);
      openPrintWindow(htmlParts.join(''));
    } catch (err) {
      console.error('[generateStatsPDF] error:', err);
      showToast('No se pudo generar el PDF de estadísticas', 'error');
    }
  };

    // Generar PDF del historial de ventas (usa la lista actual paginada cargada)
    const generateHistoryPDF = () => {
      try {
        const ahora = new Date();
        const { fecha, hora } = fmtFechaHora(ahora);
        const rows = (ventas || []).slice().map(v => {
          const d = new Date(v.fecha);
          const f = d.toLocaleDateString('es-AR');
          const h = d.toLocaleTimeString('es-AR');
          const productosHtml = (v.productos || []).map(p => `${p.nombre} (x${p.cantidad}) - $${Number(p.precio||0).toLocaleString()}`).join('<br>');
          return `<tr><td>#${v.id}</td><td>${f} ${h}</td><td>${metodoPagoLabel ? metodoPagoLabel(v.metodoPago) : (v.metodoPago||'N/D')}</td><td style="text-align:right;">$${Number(v.total||0).toLocaleString()}</td><td>${productosHtml}</td></tr>`;
        }).join('');

        const total = (ventas || []).reduce((s,v) => s + (Number(v.total)||0), 0);
        const html = `<!doctype html><html><head><meta charset="utf-8"><title>Historial de Ventas</title>`+
          `<style>body{font-family:Arial,sans-serif;color:#111} .wrap{width:960px;margin:0 auto} table{width:100%;border-collapse:collapse} th,td{border:1px solid #ccc;padding:6px 8px} th{background:#f3f4f6}</style>`+
          `</head><body><div class="wrap"><h1>${tiendaNombre} — Historial de Ventas</h1><div class="meta">Fecha: ${fecha} · Hora: ${hora} · Total: $${Number(total).toLocaleString()}</div>`+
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
        showToast('No se pudo generar el PDF del historial', 'error');
      }
    };
  // Precio efectivo (respeta oferta). Para pesables, precio es por 100 g.
  // Devuelve el precio efectivo por 100g o por unidad.
  // Si el item en carrito tiene `customPrecio` (precio editado manualmente), se respeta ese valor.
  const precioEfectivo100 = useCallback((p) => {
    if (!p) return 0;
    // Si el item concreto tiene un precio editado por el usuario en el carrito, usarlo.
    if (p.customPrecio != null && !Number.isNaN(Number(p.customPrecio))) {
      return Number(p.customPrecio);
    }
    // Sino, usar la lógica de producto: oferta activa > precio normal
    return Number((p?.ofertaActiva && p?.precioOferta != null) ? p.precioOferta : p?.precio || 0);
  }, []);
  const subtotalItem = useCallback((item) => {
    if (item?.pesable) {
      const per100 = precioEfectivo100(item);
      const gramos = Number(item?.gramos || 0);
      const unidades = Number(item?.cantidad || 1);
      return per100 * (gramos / 100) * unidades;
    }
    const unidades = Number(item?.cantidad || 1);
    const perUnit = precioEfectivo100(item); // para no-pesable, precio es por unidad
    return perUnit * unidades;
  }, [precioEfectivo100]);

  const printTicket = () => {
    if (carrito.length === 0) { showToast('Carrito vacío', 'error'); return; }
    const ahora = new Date();
    const { fecha, hora } = fmtFechaHora(ahora);
    const total = carrito.reduce((s,i)=> s + subtotalItem(i), 0);
    const mpLabel = metodoPago ? metodoPagoLabel(metodoPago) : 'N/D';
    const rows = carrito.map(i => `
      <tr>
        <td style="padding:4px 0;">${i.nombre}${i.pesable ? ` (${i.gramos}g)` : ''}</td>
        <td style="text-align:right;">${i.pesable ? '-' : i.cantidad}</td>
        <td style="text-align:right; font-weight:bold;">$${subtotalItem(i).toLocaleString()}</td>
      </tr>`).join('');
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Ticket</title>
      <style>
        body{ font-family: Arial, sans-serif; }
        .ticket{ width: 280px; margin: 0 auto; }
        h1{ font-size: 16px; margin: 0 0 6px; text-align:center; }
        .meta{ font-size: 12px; color:#333; text-align:center; margin-bottom:8px; }
        table{ width:100%; border-collapse:collapse; font-size:12px; }
        th{ text-align:left; border-bottom:1px dashed #999; padding:6px 0; }
        tfoot td{ border-top:1px dashed #999; padding-top:6px; }
      </style>
    </head><body>
      <div class="ticket">
        <h1>${tiendaNombre}</h1>
        <div class="meta">Fecha: ${fecha} · Hora: ${hora}<br/>Método de pago: <strong>${mpLabel}</strong></div>
        <table>
          <thead>
            <tr>
              <th>Producto</th>
              <th style="text-align:right;">Cant.</th>
              <th style="text-align:right;">P. Unit</th>
              <th style="text-align:right;">Subtotal</th>
            </tr>
          </thead>
          <tbody>
            ${rows}
          </tbody>
          <tfoot>
            <tr>
              <td colspan="3" style="text-align:right; font-weight:bold;">Total</td>
              <td style="text-align:right; font-weight:bold;">$${total.toLocaleString()}</td>
            </tr>
          </tfoot>
        </table>
        <div class="meta" style="margin-top:10px;">¡Gracias por su compra!</div>
      </div>
    </body></html>`;
    openPrintWindow(html);
  };
  // (Export CSV helper eliminado; ahora exportamos como PDF usando impresión del navegador)

  // Columnas reordenables para tablas de proveedor en tarjetas
  const providerCardColumnsMeta = {
    producto: { label: 'Producto', align: 'left', sortable: true },
    precioProveedor: { label: 'Precio Proveedor', align: 'right', sortable: true },
    precioVenta: { label: 'Precio Venta', align: 'right', sortable: true },
    gananciaUnidad: { label: 'Ganancia por Unidad', align: 'right', sortable: true },
    margen: { label: 'Margen %', align: 'right', sortable: true },
    ventasTotales: { label: 'Ventas Totales', align: 'right', sortable: true },
    gananciaTotal: { label: 'Ganancia Total', align: 'right', sortable: true },
    acciones: { label: 'Acciones', align: 'left', sortable: false },
  };
  const [providerCardColumnsOrder, setProviderCardColumnsOrder] = useState([
    'producto','precioProveedor','precioVenta','gananciaUnidad','margen','ventasTotales','gananciaTotal','acciones'
  ]);
  const [providerCardSortKey, setProviderCardSortKey] = useState('gananciaTotal');
  const [providerCardSortDir, setProviderCardSortDir] = useState('desc'); // 'asc' | 'desc'
  const [dragProvCardCol, setDragProvCardCol] = useState(null);
  const onProvCardColDragStart = (key) => setDragProvCardCol(key);
  const onProvCardColDragOver = (e) => { e.preventDefault(); };
  const onProvCardColDrop = (key) => {
    if (!dragProvCardCol || dragProvCardCol === key) return;
    const order = [...providerCardColumnsOrder];
    const from = order.indexOf(dragProvCardCol);
    const to = order.indexOf(key);
    if (from === -1 || to === -1) return;
    order.splice(from, 1);
    order.splice(to, 0, dragProvCardCol);
    setProviderCardColumnsOrder(order);
    setDragProvCardCol(null);
  };

  // Edición inline en tarjetas de proveedor
  const [provCardEditing, setProvCardEditing] = useState(null); // { providerId, productoId, precioProveedor }

  // Lista de proveedores que ofrecen un producto dado
  const proveedoresDeProducto = (productoId) => {
    return (proveedores || []).filter(pr => (pr.productos || []).some(pp => pp.productoId === productoId));
  };

  // Eliminar relación proveedor-producto
  const quitarProveedorDeProducto = async (providerId, productoId) => {
    try {
      const prov = (proveedores || []).find(p => p.id === providerId);
      if (!prov) return;
      const lista = Array.isArray(prov.productos) ? [...prov.productos] : [];
      const nuevaLista = lista.filter(pp => pp.productoId !== productoId);
  await updateProveedorSrv(prov.id, { nombre: prov.nombre, direccion: prov.direccion, telefono: prov.telefono, productos: nuevaLista });
      await refreshProveedores();
      showToast('Relación proveedor-producto eliminada', 'success');
    } catch (e) {
      console.error(e);
      showToast('No se pudo quitar el proveedor del producto', 'error');
    }
  };
  const refreshVentas = useCallback(async () => {
    setVentasLoading(true);
    try {
      const page = 1;
      const { items, hasMore } = await listVentasPaginated(page, ventasPageSize);
      setVentas(Array.isArray(items) ? items : []);
      setVentasPage(page);
      setVentasHasMore(Boolean(hasMore));
      try {
        const total = await countVentas();
        setVentasTotalCount(total);
      } catch (err) {
        console.debug('countVentas failed', err);
      }
    } finally {
      setVentasLoading(false);
    }
  }, [ventasPageSize]);

  const loadMoreVentas = useCallback(async () => {
    if (ventasLoading || !ventasHasMore) return;
    setVentasLoading(true);
    try {
      const next = (ventasPage || 1) + 1;
      const { items, hasMore } = await listVentasPaginated(next, ventasPageSize);
      setVentas(prev => Array.isArray(prev) ? [...prev, ...(items || [])] : (items || []));
      setVentasPage(next);
      setVentasHasMore(Boolean(hasMore));
    } catch (err) {
      console.error('[loadMoreVentas] error', err);
    } finally {
      setVentasLoading(false);
    }
  }, [ventasLoading, ventasHasMore, ventasPage, ventasPageSize]);

  // Cargar todas las ventas (iterativo, con cancel y progreso)
  const cargarTodasVentas = useCallback(async ({ pageSize = 1000 } = {}) => {
    if (loadingFullVentas) return;
  const confirmado = window.confirm('Quieres cargar todas las ventas? Llevará un tiempo');
    if (!confirmado) return;
    setLoadingFullVentas(true);
    ventasLoadCancelRef.current.cancel = false;
    setVentasLoadProgress({ page: 0, collected: 0 });
    try {
      const collected = [];
      let page = 1;
      let hasMore = true;
      while (hasMore && !ventasLoadCancelRef.current.cancel) {
        const { items, hasMore: hm } = await listVentasPaginated(page, pageSize);
        if (Array.isArray(items) && items.length > 0) {
          collected.push(...items);
        }
        setVentasLoadProgress({ page, collected: collected.length });
        page += 1;
        hasMore = Boolean(hm);
        // pequeño descanso para evitar ráfagas si hay muchas páginas
        await new Promise(r => setTimeout(r, 80));
      }

      if (ventasLoadCancelRef.current.cancel) {
        try { showToast('Carga de ventas cancelada', 'warning', 4000); } catch(e){console.debug(e);}        
      } else {
        setVentas(collected);
        setVentasAll(collected);
        setVentasTotalCount(collected.length);
        try { showToast(`Cargadas ${collected.length} ventas`, 'success', 4000); } catch(e){console.debug(e);}        
      }
    } catch (err) {
      console.error('[cargarTodasVentas] error', err);
      try { showToast('Error cargando todas las ventas', 'error', 6000); } catch(e){console.debug(e);}    
    } finally {
      ventasLoadCancelRef.current.cancel = false;
      setLoadingFullVentas(false);
      setVentasLoadProgress(null);
    }
  }, [loadingFullVentas, ventasPageSize, showToast]);

  const cancelarCargarTodasVentas = useCallback(() => {
    ventasLoadCancelRef.current.cancel = true;
    try { showToast('Cancelando carga de todas las ventas...', 'warning', 3000); } catch(e){console.debug(e);}    
  }, []);

  // Eliminar todas las ventas (con confirmación exacta, progreso y cancel)
  const eliminarTodasVentas = useCallback(async ({ pageSize = 1000 } = {}) => {
    console.log('[eliminarTodasVentas] iniciado');
    const confirmado = window.confirm('Está seguro de esta acción? Esta acción es irreversible.');
    if (!confirmado) return;
    if (deletingAllVentas) return;
    setDeletingAllVentas(true);
    deleteVentasCancelRef.current.cancel = false;
    setDeleteVentasProgress({ processed: 0, deleted: 0, errors: 0 });
    try {
      let page = 1;
      let hasMore = true;
      while (hasMore && !deleteVentasCancelRef.current.cancel) {
        const { items, hasMore: hm } = await listVentasPaginated(page, pageSize);
        if (Array.isArray(items) && items.length > 0) {
          for (const v of items) {
            if (deleteVentasCancelRef.current.cancel) break;
            try {
              await deleteVentaSrv(v);
              setDeleteVentasProgress(p => ({ processed: p.processed + 1, deleted: p.deleted + 1, errors: p.errors }));
            } catch (err) {
              console.error('[eliminarTodasVentas] fallo al eliminar venta', v?.id, err);
              setDeleteVentasProgress(p => ({ processed: p.processed + 1, deleted: p.deleted, errors: p.errors + 1 }));
            }
            // leve pausa para no saturar
            await new Promise(r => setTimeout(r, 40));
          }
        }
        page += 1;
        hasMore = Boolean(hm);
        setDeleteVentasProgress(p => ({ ...p }));
      }

      if (deleteVentasCancelRef.current.cancel) {
        showToast('Eliminación cancelada. Algunas ventas pueden haber sido eliminadas.', 'warning');
      } else {
        showToast('Eliminación completa de ventas ejecutada.', 'success');
      }
      // refrescar vista
      await refreshVentas();
    } catch (err) {
      console.error('[eliminarTodasVentas] error', err);
      showToast('Error eliminando ventas', 'error');
    } finally {
      deleteVentasCancelRef.current.cancel = false;
      setDeletingAllVentas(false);
      setDeleteVentasProgress(null);
    }
  }, [deletingAllVentas, refreshVentas, showToast]);

  const cancelarEliminarTodasVentas = useCallback(() => {
    deleteVentasCancelRef.current.cancel = true;
    try { showToast('Cancelando eliminación de ventas...', 'warning'); } catch(e){console.debug(e);}    
  }, []);

  const refreshProveedores = useCallback(async () => {
    const data = await listProveedores();
    setProveedores(Array.isArray(data) ? data : []);
  }, []);

  useEffect(() => {
    // Cargar datos iniciales desde el servicio
    console.log('[PosMaxikiosco] useEffect inicial - Cargando datos...');
    (async () => {
      try {
        console.log('[PosMaxikiosco] Iniciando carga de productos, ventas y proveedores...');
        await Promise.all([loadProductosPage(1, prodPageSize), refreshVentas(), refreshProveedores()]);
        console.log('[PosMaxikiosco] ✓ Carga inicial completada');
      } catch (e) {
        console.error('[PosMaxikiosco] ✗ Error cargando datos iniciales:', e);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Ejecutar solo una vez al montar el componente

  // Suscripción en tiempo real DESHABILITADA para mejorar rendimiento
  // Re-habilitar solo si es crítico tener actualizaciones en vivo
  // Alternativa: usar un botón manual de "Refrescar" o polling cada X minutos
  useEffect(() => {
    // Realtime deshabilitado temporalmente para optimizar rendimiento
    // Para re-habilitar, descomentar el código a continuación:
    
    /*
    if (!supabase) return;
    const channel = supabase
      .channel('realtime-pos')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'productos' }, () => {
        refreshProductos();
        showToast('Actualización en vivo: Productos', 'info');
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ventas' }, () => {
        refreshVentas();
        refreshProductos();
        showToast('Actualización en vivo: Ventas', 'info');
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'proveedores' }, () => {
        refreshProveedores();
        showToast('Actualización en vivo: Proveedores', 'info');
      })
      .subscribe();

    return () => {
      // Cleanup de suscripciones
    };
    */
  }, []);

  // Seeding local deshabilitado para entorno cloud; mantener datos reales desde Supabase

  // Lista de categorías estándar (con acentos correctos)
  const [categorias] = useState(CATEGORIAS);
  const defaultCategoria = DEFAULT_CATEGORIA;
  
  // Estados para búsqueda y filtrado
  const [busqueda, setBusqueda] = useState('');
  const [filtroCategoria, setFiltroCategoria] = useState('todas');
  const [ordenProductos, setOrdenProductos] = useState('recientes'); // recientes | antiguos | precio_asc | precio_desc | mas_vendidos | menos_vendidos
  
  // Estados para UI
  const [showAddProduct, setShowAddProduct] = useState(false);
  const [showEditProduct, setShowEditProduct] = useState(false);
  const [showAddProvider, setShowAddProvider] = useState(false);
  const [showEditProvider, setShowEditProvider] = useState(false);
  // Proveedores: asistente y tabs
  const [addProvStep, setAddProvStep] = useState(1); // 1: Datos, 2: Productos (opcional)
  const [editProvTab, setEditProvTab] = useState('datos'); // 'datos' | 'productos'
  const [showDisabledProducts, setShowDisabledProducts] = useState(false);
  const [showMobileFilters, setShowMobileFilters] = useState(false);
  const [showCartPanel, setShowCartPanel] = useState(false);
  // Animación visual del carrito al agregar productos
  const [cartAnimate, setCartAnimate] = useState(false);
  // Vista de productos: 'galeria' | 'lista'
  const [productoVista, setProductoVista] = useState('galeria');
  // Evitar renderizar demasiados elementos al mismo tiempo (optimizado para rendimiento)
  const [galleryVisibleCount, setGalleryVisibleCount] = useState(50);
  const [listVisibleCount, setListVisibleCount] = useState(100);
  // Edición inline (lista)
  const [editingRowId, setEditingRowId] = useState(null);
  const [editingRowData, setEditingRowData] = useState({});
  // Orden de lista (columna/dirección)
  const [listSortKey, setListSortKey] = useState('id');
  const [listSortDir, setListSortDir] = useState('asc'); // 'asc' | 'desc'

  // Ordenar columnas en vista de lista
  const setListSort = (key) => {
    if (listSortKey === key) {
      setListSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setListSortKey(key);
      setListSortDir('asc');
    }
  };

  // Reordenamiento de columnas por drag & drop
  const columnsMeta = {
    id: { label: 'ID', align: 'left', sortable: true },
    nombre: { label: 'Nombre', align: 'left', sortable: true },
    categoria: { label: 'Categoría', align: 'left', sortable: true },
    proveedor: { label: 'Proveedor', align: 'left', sortable: true },
    precio: { label: 'Precio', align: 'right', sortable: true },
    precio_noche: { label: 'Precio Noche', align: 'right', sortable: true },
    stock: { label: 'Stock', align: 'right', sortable: true },
    ventas: { label: 'Ventas', align: 'right', sortable: true },
    codigoBarras: { label: 'Código', align: 'left', sortable: true },
    activo: { label: 'Estado', align: 'left', sortable: true },
    creadoEn: { label: 'Creado', align: 'left', sortable: true },
    acciones: { label: 'Acciones', align: 'left', sortable: false },
  };
  const [columnsOrder, setColumnsOrder] = useState([
    'id', 'nombre', 'categoria', 'proveedor', 'precio', 'precio_noche', 'stock', 'ventas', 'codigoBarras', 'activo', 'creadoEn', 'acciones'
  ]);
  const [dragCol, setDragCol] = useState(null);
  const handleColDragStart = (key) => setDragCol(key);
  const handleColDragOver = (e) => { e.preventDefault(); };
  const handleColDrop = (key) => {
    if (!dragCol || dragCol === key) return;
    const order = [...columnsOrder];
    const from = order.indexOf(dragCol);
    const to = order.indexOf(key);
    if (from === -1 || to === -1) return;
    order.splice(from, 1);
    order.splice(to, 0, dragCol);
    setColumnsOrder(order);
    setDragCol(null);
  };

  // Ancho ajustable para la columna "Nombre"
  const [nombreColWidth, setNombreColWidth] = useState(240);
  const resizeDataRef = useRef(null);
  const onNombreResizeStart = (clientX) => {
    resizeDataRef.current = { scope: 'prod', key: 'nombre', startX: clientX, startW: nombreColWidth };
  };
  const onNombreResizeMove = (clientX) => {
    if (!resizeDataRef.current) return;
    const { scope, key, startX, startW } = resizeDataRef.current;
    const delta = clientX - startX;
    const next = Math.min(800, Math.max(120, startW + delta));
    if (scope === 'prod' && key === 'nombre') {
      setNombreColWidth(next);
    }
  };
  const onNombreResizeEnd = () => {
    resizeDataRef.current = null;
  };

  // Mapas de anchos por columna para: productos (lista), comparativa y tarjetas proveedor
  const [prodColWidths, setProdColWidths] = useState({});
  const [compColWidths, setCompColWidths] = useState({});
  const [provCardColWidths, setProvCardColWidths] = useState({});

  // Persistencia de anchos
  useEffect(() => {
    try {
      const a = localStorage.getItem('prod_list_colwidths');
      const b = localStorage.getItem('comp_prov_colwidths');
      const c = localStorage.getItem('prov_card_colwidths');
      if (a) setProdColWidths(JSON.parse(a));
      if (b) setCompColWidths(JSON.parse(b));
      if (c) setProvCardColWidths(JSON.parse(c));
    } catch { /* ignore */ }
  }, []);
  useEffect(() => { try { localStorage.setItem('prod_list_colwidths', JSON.stringify(prodColWidths)); } catch { /* ignore */ } }, [prodColWidths]);
  useEffect(() => { try { localStorage.setItem('comp_prov_colwidths', JSON.stringify(compColWidths)); } catch { /* ignore */ } }, [compColWidths]);
  useEffect(() => { try { localStorage.setItem('prov_card_colwidths', JSON.stringify(provCardColWidths)); } catch { /* ignore */ } }, [provCardColWidths]);

  // Resize genérico para cualquier columna
  const onColResizeStart = (scope, key, clientX) => {
    const startW = scope === 'prod'
      ? (prodColWidths[key] ?? (key === 'nombre' ? nombreColWidth : 140))
      : scope === 'comp'
      ? (compColWidths[key] ?? 140)
      : (provCardColWidths[key] ?? 140);
    resizeDataRef.current = { scope, key, startX: clientX, startW };
  };
  const onAnyResizeMove = (clientX) => {
    if (!resizeDataRef.current) return;
    const { scope, key, startX, startW } = resizeDataRef.current;
    const delta = clientX - startX;
    const next = Math.min(800, Math.max(100, startW + delta));
    if (scope === 'prod') {
      if (key === 'nombre') setNombreColWidth(next);
      else setProdColWidths((m) => ({ ...m, [key]: next }));
    } else if (scope === 'comp') {
      setCompColWidths((m) => ({ ...m, [key]: next }));
    } else if (scope === 'provCard') {
      setProvCardColWidths((m) => ({ ...m, [key]: next }));
    }
  };

  // Eventos globales para mouse/touch durante el resize
  useEffect(() => {
    const mm = (e) => { onNombreResizeMove(e.clientX); onAnyResizeMove(e.clientX); };
    const mu = () => onNombreResizeEnd();
    const tm = (e) => {
      if (e.touches && e.touches[0]) onNombreResizeMove(e.touches[0].clientX);
    };
    const tu = () => onNombreResizeEnd();
    window.addEventListener('mousemove', mm);
    window.addEventListener('mouseup', mu);
    window.addEventListener('touchmove', tm, { passive: false });
    window.addEventListener('touchend', tu);
    return () => {
      window.removeEventListener('mousemove', mm);
      window.removeEventListener('mouseup', mu);
      window.removeEventListener('touchmove', tm);
      window.removeEventListener('touchend', tu);
    };
  }, []);

  // Persistir ancho de columna "Nombre"
  useEffect(() => {
    try {
      const saved = localStorage.getItem('pos_nombreColWidth');
      if (saved) setNombreColWidth(Number(saved) || 240);
    } catch { /* ignore */ }
  }, []);
  useEffect(() => {
    try { localStorage.setItem('pos_nombreColWidth', String(nombreColWidth)); } catch { /* ignore */ }
  }, [nombreColWidth]);

  // Persistir orden de columnas en localStorage
  const sanitizeColumnsOrder = (order) => {
    const defaults = ['id','nombre','categoria','proveedor','precio','precio_noche','stock','ventas','codigoBarras','activo','creadoEn','acciones'];
    const setKnown = new Set(defaults);
    const filtered = (Array.isArray(order) ? order : []).filter(k => setKnown.has(k));
    // Agregar cualquier columna faltante al final, respetando defaults
    for (const k of defaults) {
      if (!filtered.includes(k)) filtered.push(k);
    }
    return filtered;
  };

  useEffect(() => {
    try {
      const saved = localStorage.getItem('pos_columnsOrder');
      if (saved) {
        const parsed = JSON.parse(saved);
        const clean = sanitizeColumnsOrder(parsed);
        setColumnsOrder(clean);
      }
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('pos_columnsOrder', JSON.stringify(columnsOrder));
    } catch {
      /* ignore */
    }
  }, [columnsOrder]);

  // Restaurar UI (pestaña actual y filtros móviles)
  useEffect(() => {
    try {
      const cp = localStorage.getItem('ui_currentPage');
      const smf = localStorage.getItem('ui_showMobileFilters');
      const validPages = new Set(['productos','estadisticas','historial','proveedores']);
      if (cp && validPages.has(cp)) setCurrentPage(cp);
      if (smf !== null) setShowMobileFilters(smf === 'true');
    } catch { /* ignore */ }
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem('ui_currentPage', currentPage);
      localStorage.setItem('ui_showMobileFilters', String(showMobileFilters));
    } catch { /* ignore */ }
  }, [currentPage, showMobileFilters]);

  // Restaurar filtros de Productos
  useEffect(() => {
    try {
      const b = localStorage.getItem('prod_busqueda');
      const c = localStorage.getItem('prod_filtroCategoria');
      const o = localStorage.getItem('prod_ordenProductos');
      const d = localStorage.getItem('prod_showDisabledProducts');
      if (b !== null) setBusqueda(b);
      if (c) setFiltroCategoria(c);
      if (o) setOrdenProductos(o);
      if (d !== null) setShowDisabledProducts(d === 'true');
    } catch {
      /* ignore storage read errors */
    }
  }, []);

  // Persistir filtros de Productos
  useEffect(() => {
    try {
      localStorage.setItem('prod_busqueda', busqueda);
      localStorage.setItem('prod_filtroCategoria', filtroCategoria);
      localStorage.setItem('prod_ordenProductos', ordenProductos);
      localStorage.setItem('prod_showDisabledProducts', String(showDisabledProducts));
      localStorage.setItem('prod_vista', productoVista);
    } catch {
      /* ignore storage write errors */
    }
  }, [busqueda, filtroCategoria, ordenProductos, showDisabledProducts, productoVista]);
  const [filtroMetodoPago, setFiltroMetodoPago] = useState('todos'); // todos | efectivo | debito | credito | mercado_pago | qr | transferencia
  // Filtros de fecha
  const [filtroFechaTipo, setFiltroFechaTipo] = useState('todos'); // todos | hoy | ayer | semana | mes_actual | anio_actual | mes | rango
  const now = new Date();
  const [filtroMes, setFiltroMes] = useState(now.getMonth()); // 0-11
  const [filtroAnio, setFiltroAnio] = useState(now.getFullYear());
  const [rangoInicio, setRangoInicio] = useState(''); // YYYY-MM-DD
  const [rangoFin, setRangoFin] = useState('');
  // Nuevos filtros añadidos: producto (nombre), rango horario (hora desde/hasta) y tipo de transacción
  const [filtroProductoNombre, setFiltroProductoNombre] = useState(''); // nombre (parcial) del producto para filtrar ventas que lo contengan
  const [horaDesde, setHoraDesde] = useState(null); // 0-23
  const [horaHasta, setHoraHasta] = useState(null); // 0-23
  const [filtroTransaccion, setFiltroTransaccion] = useState('todos'); // 'todos' | 'venta' | 'anulacion' | etc.
  const [productSuggestions, setProductSuggestions] = useState([]); // Autocomplete suggestions for producto input
  const [showSuggestions, setShowSuggestions] = useState(false);
  const suggestionDebounceRef = useRef(null);
  const [suggestionIndex, setSuggestionIndex] = useState(-1);

  const startGlobalVentasSearch = useCallback(async ({ maxPages = 20, maxMatches = 200 } = {}) => {
    if (loadingAllVentas) return;
    setLoadingAllVentas(true);
    setVentasFilteredAll([]);
    try {
      let collected = [];
      let page = 1;
      let scannedPages = 0;
      while (scannedPages < maxPages) {
        const { items, hasMore } = await listVentasPaginated(page, ventasPageSize);
        scannedPages += 1;
        page += 1;

        if (!Array.isArray(items) || items.length === 0) {
          if (!hasMore) break;
          continue;
        }

        const matches = items.filter(v => {
          if (!v) return false;
          if (filtroMetodoPago && filtroMetodoPago !== 'todos' && v.metodoPago !== filtroMetodoPago) return false;

          const d = new Date(v.fecha);
          const nowLocal = new Date();
          const startOfToday = new Date(nowLocal.getFullYear(), nowLocal.getMonth(), nowLocal.getDate());
          const startOfWeek = new Date(startOfToday);
          startOfWeek.setDate(startOfToday.getDate() - 6);
          const startOfMonth = new Date(nowLocal.getFullYear(), nowLocal.getMonth(), 1);
          const startOfYear = new Date(nowLocal.getFullYear(), 0, 1);
          switch (filtroFechaTipo) {
            case 'hoy': if (d.toDateString() !== nowLocal.toDateString()) return false; break;
            case 'ayer': { const y = new Date(nowLocal); y.setDate(nowLocal.getDate() - 1); if (d.toDateString() !== y.toDateString()) return false; break; }
            case 'semana': if (!(d >= startOfWeek && d <= nowLocal)) return false; break;
            case 'mes_actual': if (!(d >= startOfMonth && d <= nowLocal)) return false; break;
            case 'anio_actual': if (!(d >= startOfYear && d <= nowLocal)) return false; break;
            case 'mes': { const s = new Date(filtroAnio, filtroMes, 1); const e = new Date(filtroAnio, filtroMes + 1, 0, 23, 59, 59, 999); if (!(d >= s && d <= e)) return false; break; }
            case 'rango': if (rangoInicio && rangoFin) { const s = new Date(rangoInicio + 'T00:00:00'); const e = new Date(rangoFin + 'T23:59:59'); if (!(d >= s && d <= e)) return false; } break;
            default: break;
          }

          if (filtroProductoNombre && String(filtroProductoNombre).trim() !== '') {
            const needle = normalizeTxt(String(filtroProductoNombre));
            const has = Array.isArray(v.productos) && v.productos.some(p => normalizeTxt(p?.nombre || '').includes(needle));
            if (!has) return false;
          }

          if (horaDesde != null && horaHasta != null) {
            try { const h = new Date(v.fecha).getHours(); if (horaDesde <= horaHasta) { if (h < horaDesde || h > horaHasta) return false; } else { if (h < horaDesde && h > horaHasta) return false; } } catch { return false; }
          }

          if (filtroTransaccion && filtroTransaccion !== 'todos') {
            const tipo = v.tipo || v.type || v.transaccion || v.transactionType || null;
            if (tipo && String(tipo) !== String(filtroTransaccion)) return false;
          }

          return true;
        });

        if (matches.length > 0) {
          collected = collected.concat(matches);
          setVentasFilteredAll([...collected]);
        }

        if (collected.length >= maxMatches) break;
        if (!hasMore) break;
      }

      if (scannedPages >= maxPages) {
        try { showToast(`Búsqueda detenida en ${maxPages} páginas. Puedes aumentar el límite si deseas buscar más.`, 'warning', 6000); } catch (e) { console.debug(e); }
      }

      setVentasDisplayedCount(20);
    } catch (err) {
      console.error('[startGlobalVentasSearch] error', err);
      showToast('Error buscando en todas las ventas', 'error');
    } finally {
      setLoadingAllVentas(false);
    }
  }, [filtroMetodoPago, filtroFechaTipo, filtroMes, filtroAnio, rangoInicio, rangoFin, filtroProductoNombre, horaDesde, horaHasta, filtroTransaccion, ventasPageSize, loadingAllVentas, showToast]);

  const clearGlobalVentasSearch = useCallback(() => {
    setVentasFilteredAll(null);
    setVentasDisplayedCount(20);
  }, []);
  
  // Restaurar filtros (ventas) al cargar
  useEffect(() => {
    try {
      const v = localStorage.getItem('prod_vista');
      if (v === 'galeria' || v === 'lista') setProductoVista(v);
      const m = localStorage.getItem('filtroMetodoPago');
      const t = localStorage.getItem('filtroFechaTipo');
      const mes = localStorage.getItem('filtroMes');
      const anio = localStorage.getItem('filtroAnio');
      const rin = localStorage.getItem('rangoInicio');
      const rfi = localStorage.getItem('rangoFin');
      if (m) setFiltroMetodoPago(m);
      if (t) setFiltroFechaTipo(t);
      if (mes !== null) setFiltroMes(parseInt(mes));
      if (anio !== null) setFiltroAnio(parseInt(anio));
      if (rin) setRangoInicio(rin);
      if (rfi) setRangoFin(rfi);
  const fpn = localStorage.getItem('filtroProductoNombre');
  const hd = localStorage.getItem('horaDesde');
  const hh = localStorage.getItem('horaHasta');
  const ft = localStorage.getItem('filtroTransaccion');
  if (fpn) setFiltroProductoNombre(fpn);
  if (hd !== null) setHoraDesde(hd === '' ? null : Number(hd));
  if (hh !== null) setHoraHasta(hh === '' ? null : Number(hh));
  if (ft) setFiltroTransaccion(ft);
    } catch {
      /* ignore storage read errors */
    }
  }, []);

  // Persistir filtros (ventas)
  useEffect(() => {
    try {
      localStorage.setItem('filtroMetodoPago', filtroMetodoPago);
      localStorage.setItem('filtroFechaTipo', filtroFechaTipo);
      localStorage.setItem('filtroMes', String(filtroMes));
      localStorage.setItem('filtroAnio', String(filtroAnio));
      localStorage.setItem('rangoInicio', rangoInicio);
      localStorage.setItem('rangoFin', rangoFin);
  try { localStorage.setItem('filtroProductoNombre', filtroProductoNombre == null ? '' : String(filtroProductoNombre)); } catch {}
      try { localStorage.setItem('horaDesde', horaDesde == null ? '' : String(horaDesde)); } catch {}
      try { localStorage.setItem('horaHasta', horaHasta == null ? '' : String(horaHasta)); } catch {}
      try { localStorage.setItem('filtroTransaccion', filtroTransaccion || 'todos'); } catch {}
    } catch {
      /* ignore storage write errors */
    }
  }, [filtroMetodoPago, filtroFechaTipo, filtroMes, filtroAnio, rangoInicio, rangoFin]);
  
  // Estados para edición
  const [editingProduct, setEditingProduct] = useState(null);
  const [editingProvider, setEditingProvider] = useState(null);
  const [editProviderProducts, setEditProviderProducts] = useState([]);
  // Filtro para el selector de productos en Proveedores
  const [providerPickerCategoria, setProviderPickerCategoria] = useState('todas');
  const [providerPickerQuery, setProviderPickerQuery] = useState('');

  // Filtro global de categoría para sección Proveedores
  const [proveedoresCategoriaFiltro, setProveedoresCategoriaFiltro] = useState('todas');
  useEffect(() => {
    try {
      const val = localStorage.getItem('prov_global_categoria');
      if (val) setProveedoresCategoriaFiltro(val);
    } catch { /* ignore */ }
  }, []);
  useEffect(() => {
    try { localStorage.setItem('prov_global_categoria', proveedoresCategoriaFiltro); } catch { /* ignore */ }
  }, [proveedoresCategoriaFiltro]);

  // Proveedor para alta de producto
  const [newProdProviderMode, setNewProdProviderMode] = useState('existing'); // 'existing' | 'new'
  const [newProdProviderId, setNewProdProviderId] = useState('');
  const [newProdProviderName, setNewProdProviderName] = useState('');
  const [newProdPrecioProv, setNewProdPrecioProv] = useState('');

  // Proveedor para edición de producto
  const [editProdProviderMode, setEditProdProviderMode] = useState('existing');
  const [editProdProviderId, setEditProdProviderId] = useState('');
  const [editProdProviderName, setEditProdProviderName] = useState('');
  const [editProdPrecioProv, setEditProdPrecioProv] = useState('');

  // Agregar proveedor extra al producto en la edición
  const [extraProvId, setExtraProvId] = useState('');
  const [extraProvPrice, setExtraProvPrice] = useState('');

  // Proveedores ordenados alfabéticamente
  const proveedoresOrdenados = (proveedores || []).slice().sort((a,b)=> (a?.nombre||'').localeCompare(b?.nombre||'', 'es', { sensitivity: 'base' }));

  // Persistencia de preferencia de proveedor (alta de producto)
  useEffect(() => {
    try {
      const m = localStorage.getItem('np_provider_mode');
      const id = localStorage.getItem('np_provider_id');
      const nm = localStorage.getItem('np_provider_name');
      const pp = localStorage.getItem('np_precio_prov');
      if (m === 'existing' || m === 'new') setNewProdProviderMode(m);
      if (id) {
        const parsed = id === '' ? '' : parseInt(id, 10);
        setNewProdProviderId(parsed);
      }
      if (nm) setNewProdProviderName(nm);
      if (pp) {
        const parsedP = pp === '' ? '' : parseInt(pp, 10);
        setNewProdPrecioProv(parsedP);
      }
    } catch { /* ignore */ }
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem('np_provider_mode', newProdProviderMode);
      localStorage.setItem('np_provider_id', newProdProviderId);
      localStorage.setItem('np_provider_name', newProdProviderName);
      localStorage.setItem('np_precio_prov', newProdPrecioProv);
    } catch { /* ignore */ }
  }, [newProdProviderMode, newProdProviderId, newProdProviderName, newProdPrecioProv]);
  
  const [newProduct, setNewProduct] = useState({
    nombre: '',
    categoria: defaultCategoria,
    precio: '',
    stock: '',
    imagen: null,
    activo: true,
    codigoBarras: '',
    pesable: false,
  });
  
  
  const [newProvider, setNewProvider] = useState({
    nombre: '',
    direccion: '',
    telefono: '',
    productos: []
  });


  // Funciones para productos
  // Vincular producto con proveedor (existente o nuevo)
  const asignarProductoAProveedor = async (productoObj, mode, providerId, providerName, precioProv) => {
    const precioProveedorNum = parseInt(precioProv) || 0;
    console.debug('[asignarProductoAProveedor] productoObj, mode, providerId, providerName, precioProv ->', productoObj, mode, providerId, providerName, precioProv);
    try {
      if (mode === 'existing') {
        const prov = proveedores.find(p => p.id === parseInt(providerId));
        if (!prov) return;
        const lista = Array.isArray(prov.productos) ? [...prov.productos] : [];
        const idx = lista.findIndex(pp => pp.productoId === productoObj.id);
        const nuevo = { productoId: productoObj.id, nombre: productoObj.nombre, precioProveedor: precioProveedorNum };
        if (idx >= 0) {
          lista[idx] = nuevo;
        } else {
          lista.push(nuevo);
        }
  await updateProveedorSrv(prov.id, { nombre: prov.nombre, direccion: prov.direccion, telefono: prov.telefono, productos: lista });
      } else if (mode === 'new') {
        if (!providerName) {
          showToast('Ingresá un nombre de proveedor', 'error');
          return;
        }
        await addProveedorSrv({
          nombre: providerName,
          direccion: '',
          telefono: '',
          productos: [{ productoId: productoObj.id, nombre: productoObj.nombre, precioProveedor: precioProveedorNum }]
        });
      }
      await refreshProveedores();
      showToast('Proveedor asignado', 'success');
    } catch (e) {
      console.error(e);
      showToast('No se pudo asignar el proveedor', 'error');
    }
  };

  const agregarProducto = async () => {
    if (isAddingProduct) return;
    if (!newProduct.nombre || !newProduct.precio || !newProduct.stock) {
      try { showToast('Completá nombre, precio y stock', 'warning'); } catch (err) { console.debug('showToast fallo', err); }
      return;
    }
    try {
      setIsAddingProduct(true);
      const producto = {
        nombre: newProduct.nombre,
        categoria: newProduct.categoria,
        precio: parseInt(newProduct.precio),
        stock: parseInt(newProduct.stock),
        imagen: newProduct.imagen || `data:image/svg+xml;base64,${btoa(`<svg width="100" height="100" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg"><rect width="100" height="100" fill="#6B7280"/><text x="50" y="55" font-family="Arial" font-size="12" fill="white" text-anchor="middle">${newProduct.nombre.substring(0, 8)}</text></svg>`)}`,
        activo: true,
        ventas: 0,
        creadoEn: new Date().toISOString(),
        codigoBarras: newProduct.codigoBarras || '',
        pesable: newProduct.pesable,
      };
      const creado = await addProductoSrv(producto);
      console.debug('[agregarProducto] creado ->', creado, 'providerMode/id/name/price', newProdProviderMode, newProdProviderId, newProdProviderName, newProdPrecioProv);
      if (creado && (newProdProviderMode === 'existing' ? newProdProviderId : newProdProviderName)) {
        await asignarProductoAProveedor(
          creado,
          newProdProviderMode,
          newProdProviderId,
          newProdProviderName,
          newProdPrecioProv
        );
      }
      setNewProduct({ nombre: '', categoria: defaultCategoria, precio: '', stock: '', imagen: null, activo: true, codigoBarras: '', pesable: false });
      setNewProdProviderMode('existing');
      setNewProdProviderId('');
      setNewProdProviderName('');
      setNewProdPrecioProv('');
      setShowAddProduct(false);
      try {
        await refreshProductos();
        showToast('Producto creado correctamente', 'success');
      } catch (e) {
        console.error('[refreshProductos] Error al refrescar productos:', e);
        showToast(`No se pudo refrescar productos: ${formatError(e)}`, 'error');
      }
    } catch (e) {
      console.error('[agregarProducto] Error al crear producto:', e);
      showToast(`No se pudo crear el producto: ${formatError(e)}`, 'error');
    } finally { setIsAddingProduct(false); }
  };

  

  const editarProducto = (producto) => {
    setEditingProduct({...producto});
    // Pre-seleccionar proveedor actual si existe
    const provActual = proveedores.find(pr => (pr.productos || []).some(pp => pp.productoId === producto.id));
    if (provActual) {
      setEditProdProviderMode('existing');
      setEditProdProviderId(String(provActual.id));
      const pp = (provActual.productos || []).find(x => x.productoId === producto.id);
      setEditProdPrecioProv(pp?.precioProveedor ? String(pp.precioProveedor) : '');
      setEditProdProviderName('');
    } else {
      setEditProdProviderMode('existing');
      setEditProdProviderId('');
      setEditProdProviderName('');
      setEditProdPrecioProv('');
    }
    setShowEditProduct(true);
  };

  const guardarEdicionProducto = async () => {
    if (isSavingProductEdit) return;
    if (editingProduct && editingProduct.nombre && editingProduct.precio && editingProduct.stock) {
      setIsSavingProductEdit(true);
      await updateProductoSrv(editingProduct.id, {
        nombre: editingProduct.nombre,
        categoria: editingProduct.categoria,
        precio: parseInt(editingProduct.precio),
        ofertaActiva: Boolean(editingProduct.ofertaActiva),
        precioOferta: editingProduct.ofertaActiva ? (editingProduct.precioOferta !== '' && editingProduct.precioOferta != null ? Number(editingProduct.precioOferta) : null) : null,
        stock: parseInt(editingProduct.stock),
        imagen: editingProduct.imagen,
        codigoBarras: editingProduct.codigoBarras || '',
        pesable: editingProduct.pesable,
      });
      // Asignar proveedor si corresponde
      if (editProdProviderMode === 'existing' ? editProdProviderId : editProdProviderName) {
        await asignarProductoAProveedor(
          editingProduct,
          editProdProviderMode,
          editProdProviderId,
          editProdProviderName,
          editProdPrecioProv
        );
      }
      setEditingProduct(null);
      setShowEditProduct(false);
      alert('Producto actualizado correctamente');
      await refreshProductos();
      setIsSavingProductEdit(false);
    }
  };

  const eliminarProducto = async (id) => {
    await softDeleteProductoSrv(id);
    await refreshProductos();
  };

  const reactivarProducto = async (id) => {
    await reactivateProductoSrv(id);
    await refreshProductos();
  };

  const handleImageUpload = (e, isEditing = false) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        if (isEditing) {
          setEditingProduct({...editingProduct, imagen: e.target.result});
        } else {
          setNewProduct({...newProduct, imagen: e.target.result});
        }
      };
      reader.readAsDataURL(file);
    }
  };

  // Funciones para carrito
  const [metodoPago, setMetodoPago] = useState(''); // debito | credito | qr | transferencia | mercado_pago | efectivo
  const [efectivoRecibido, setEfectivoRecibido] = useState('');
  const [abonaJusto, setAbonaJusto] = useState(false);
  // Loading flags para prevenir dobles envíos
  const [isAddingProduct, setIsAddingProduct] = useState(false);
  const [isAddingProvider, setIsAddingProvider] = useState(false);
  const [isProcessingSale, setIsProcessingSale] = useState(false);
  const [isSavingProductEdit, setIsSavingProductEdit] = useState(false);
  const totalCarrito = useMemo(() => carrito.reduce((sum, item) => sum + subtotalItem(item), 0), [carrito, subtotalItem]);

  // Efecto para manejar "abona justo"
  useEffect(() => {
    if (metodoPago === 'efectivo' && abonaJusto) {
      setEfectivoRecibido(totalCarrito.toString());
    }
  }, [abonaJusto, totalCarrito, metodoPago]);

  // Efecto para resetear "abona justo" cuando cambia el método de pago
  useEffect(() => {
    if (metodoPago !== 'efectivo') {
      setAbonaJusto(false);
      setEfectivoRecibido('');
    }
  }, [metodoPago]);

  const agregarAlCarrito = useCallback((producto) => {
    // Animación visible en el carrito al agregar
    try { setCartAnimate(true); setTimeout(() => setCartAnimate(false), 600); } catch { /* noop */ }
    console.info('[Carrito] Agregar producto:', { id: producto?.id, nombre: producto?.nombre, pesable: producto?.pesable });
    const existente = carrito.find(item => item.id === producto.id);
    if (existente) {
      // Si es pesable, sumar 100g; si no, aumentar cantidad
      if (producto.pesable) {
        setCarrito(carrito.map(item =>
          item.id === producto.id
            ? { ...item, gramos: Math.max(1, Number(item.gramos || 0) + 100) }
            : item
        ));
        showToast(`Se sumaron 100g: ${producto.nombre}`);
      } else {
        setCarrito(carrito.map(item => 
          item.id === producto.id 
            ? {...item, cantidad: item.cantidad + 1}
            : item
        ));
        showToast(`Se aumentó cantidad: ${producto.nombre}`);
      }
    } else {
      // Si es pesable, iniciar con 100g; si no, cantidad=1
      if (producto.pesable) {
        setCarrito([...carrito, { ...producto, cantidad: 1, gramos: 100 }]);
      } else {
        setCarrito([...carrito, { ...producto, cantidad: 1 }]);
      }
      showToast(`Agregado al carrito: ${producto.nombre}`);
    }
    
    // Abrir el desplegable del carrito automáticamente después de agregar un producto
    console.info('[Carrito] Abriendo panel del carrito...');
    setShowCartPanel(true);
  }, [carrito, showToast]);


  const quitarDelCarrito = (id) => {
    setCarrito(carrito.filter(item => item.id !== id));
  };

  const procesarVenta = async () => {
    if (carrito.length > 0) {
      if (!metodoPago) {
        showToast('Seleccioná un método de pago', 'error');
        return;
      }
      // Validación adicional para efectivo: recibido suficiente
      // Antes de procesar la venta, construimos una copia del carrito donde cada
      // item incluya el precio final que se debe registrar en la venta. Si el
      // cajero editó el precio (customPrecio), ese valor se debe guardar como
      // precio definitivo. Si no, usamos la función precioEfectivo100 para
      // obtener el precio por unidad o por 100g según corresponda.
      // Calculamos primero el totalActual usando el carrito original y
      // subtotalItem (que maneja correctamente items pesables).
      const totalActual = carrito.reduce((s, i) => s + subtotalItem(i), 0);

      const carritoParaVenta = carrito.map((item) => {
        const precioFinal = (item?.customPrecio != null && !Number.isNaN(Number(item.customPrecio)))
          ? Number(item.customPrecio)
          : Number(precioEfectivo100(item) || 0);
        if (item?.pesable) {
          const gramos = item.gramos != null ? Number(item.gramos) : 0;
          const unidades = Number(item.cantidad) || 1;
          // Para que el backend calcule total = precio * cantidad y coincida
          // con subtotalItem, enviamos cantidad = unidades * (gramos/100)
          const cantidadParaBackend = unidades * (gramos / 100);
          return {
            ...item,
            cantidad: cantidadParaBackend,
            gramos,
            precio: precioFinal,
          };
        }
        return {
          ...item,
          cantidad: Number(item.cantidad) || 0,
          gramos: item.gramos != null ? Number(item.gramos) : item.gramos,
          precio: precioFinal,
        };
      });
      const recibidoNum = Number(efectivoRecibido || 0);
      if (metodoPago === 'efectivo' && recibidoNum < totalActual) {
        showToast('El efectivo recibido es insuficiente', 'error');
        return;
      }
      if (isProcessingSale) return;
      try {
        setIsProcessingSale(true);
        // Enviamos el carrito transformado donde cada item tiene el precio que
        // queremos que quede registrado en la venta (precio final / editable).
        await addVentaSrv({ carrito: carritoParaVenta, metodoPago });

        setCarrito([]);
        setMetodoPago('');
        setEfectivoRecibido('');
        setAbonaJusto(false);
        alert('Venta procesada exitosamente');
        await Promise.all([refreshVentas(), refreshProductos()]);
      } catch (error) {
        console.error("Failed to process sale: ", error);
        alert('Error al procesar la venta. El stock no fue actualizado.');
      } finally {
        setIsProcessingSale(false);
      }
    }
  };

  // Funciones para ventas
  const eliminarVenta = async (ventaId) => {
    const venta = ventas.find(v => v.id === ventaId);
    if (venta) {
      try {
        await deleteVentaSrv(venta);
        alert('Venta eliminada y stock restaurado');
        await Promise.all([refreshVentas(), refreshProductos()]);
      } catch (error) {
        console.error("Failed to delete sale: ", error);
        alert('Error al eliminar la venta. El stock no fue restaurado.');
      }
    }
  };

  // Funciones para proveedores
  const agregarProveedor = async () => {
    if (isAddingProvider) return;
    if (newProvider.nombre && newProvider.direccion && newProvider.telefono) {
      try {
        setIsAddingProvider(true);
        const proveedor = {
          nombre: newProvider.nombre,
          direccion: newProvider.direccion,
          telefono: newProvider.telefono,
          productos: []
        };
        await addProveedorSrv(proveedor);
        setNewProvider({ nombre: '', direccion: '', telefono: '', productos: [] });
        setShowAddProvider(false);
        await refreshProveedores();
        showToast('Proveedor agregado', 'success');
      } catch (e) {
        console.error('[agregarProveedor] Error:', e);
        showToast('No se pudo agregar el proveedor', 'error');
      } finally {
        setIsAddingProvider(false);
      }
    }
  };

  const editarProveedor = (proveedor) => {
    setEditingProvider({...proveedor});
    setEditProviderProducts([...proveedor.productos]);
    setEditProvTab('datos');
    setShowEditProvider(true);
  };

  const agregarProductoProveedor = () => {
    const nuevoProductoProveedor = {
      productoId: '',
      nombre: '',
      precioProveedor: ''
    };
    setEditProviderProducts([...editProviderProducts, nuevoProductoProveedor]);
  };

  const actualizarProductoProveedor = (index, campo, valor) => {
    const nuevosProductos = [...editProviderProducts];
    if (campo === 'productoId') {
      const producto = productos.find(p => p.id === parseInt(valor));
      if (producto) {
        nuevosProductos[index] = {
          ...nuevosProductos[index],
          productoId: parseInt(valor),
          nombre: producto.nombre
        };
      }
    } else {
      nuevosProductos[index][campo] = campo === 'precioProveedor' ? parseInt(valor) : valor;
    }
    setEditProviderProducts(nuevosProductos);
  };

  const eliminarProductoProveedor = (index) => {
    setEditProviderProducts(editProviderProducts.filter((_, i) => i !== index));
  };

  const guardarEdicionProveedor = async () => {
    if (editingProvider && editingProvider.nombre && editingProvider.direccion && editingProvider.telefono) {
      // Enviamos sólo los campos que la tabla espera para evitar errores por campos desconocidos
      const proveedorActualizado = {
        nombre: editingProvider.nombre,
        direccion: editingProvider.direccion,
        telefono: editingProvider.telefono,
        productos: editProviderProducts.filter(p => p.productoId != null && p.productoId !== '' && p.precioProveedor != null && p.precioProveedor !== '')
      };
      await updateProveedorSrv(editingProvider.id, proveedorActualizado);
      
      setEditingProvider(null);
      setEditProviderProducts([]);
      setShowEditProvider(false);
      alert('Proveedor actualizado correctamente');
      await refreshProveedores();
    }
  };

  const eliminarProveedor = async (proveedor) => {
    if (!proveedor) return;
    const confirmado = window.confirm(`¿Eliminar el proveedor "${proveedor.nombre}"? Esta acción no se puede deshacer.`);
    if (!confirmado) return;
    try {
      await deleteProveedorSrv(proveedor.id);
      showToast('Proveedor eliminado', 'success');
      await refreshProveedores();
    } catch (e) {
      console.error(e);
      showToast('No se pudo eliminar el proveedor', 'error');
    }
  };

  // Filtrado por fecha
  const ventasFechaFiltradas = (ventas || []).filter(v => {
    if (!v) return false;
    const d = new Date(v.fecha);
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfWeek = new Date(startOfToday);
    startOfWeek.setDate(startOfToday.getDate() - 6);
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfYear = new Date(now.getFullYear(), 0, 1);

    switch (filtroFechaTipo) {
      case 'hoy':
        return d.toDateString() === now.toDateString();
      case 'ayer': {
        const yesterday = new Date(now);
        yesterday.setDate(now.getDate() - 1);
        return d.toDateString() === yesterday.toDateString();
      }
      case 'semana':
        return d >= startOfWeek && d <= now;
      case 'mes_actual':
        return d >= startOfMonth && d <= now;
      case 'anio_actual':
        return d >= startOfYear && d <= now;
      case 'mes': {
        const start = new Date(filtroAnio, filtroMes, 1);
        const end = new Date(filtroAnio, filtroMes + 1, 0, 23, 59, 59, 999);
        return d >= start && d <= end;
      }
      case 'rango': {
        if (!rangoInicio || !rangoFin) return true;
        const s = new Date(rangoInicio + 'T00:00:00');
        const e = new Date(rangoFin + 'T23:59:59');
        return d >= s && d <= e;
      }
      case 'todos':
      default:
        return true;
    }
  });


  // Aplicar filtros adicionales: método de pago, producto, rango horario y tipo de transacción
  const ventasFiltradas = ventasFechaFiltradas.filter(v => {
    if (!v) return false;
    // método de pago
    if (filtroMetodoPago && filtroMetodoPago !== 'todos' && v.metodoPago !== filtroMetodoPago) return false;

    // producto por nombre parcial (insensible a mayúsculas/acentos)
    if (filtroProductoNombre && String(filtroProductoNombre).trim() !== '') {
      const needle = normalizeTxt(String(filtroProductoNombre));
      const has = Array.isArray(v.productos) && v.productos.some(p => normalizeTxt(p?.nombre || '').includes(needle));
      if (!has) return false;
    }

    // rango horario: horaDesde/horaHasta (0-23) — soporta wrap-around si horaDesde > horaHasta
    if (horaDesde != null && horaHasta != null) {
      try {
        const d = new Date(v.fecha);
        const h = d.getHours();
        if (horaDesde <= horaHasta) {
          if (h < horaDesde || h > horaHasta) return false;
        } else {
          // wrap around (ej: desde 22 hasta 4)
          if (h < horaDesde && h > horaHasta) return false;
        }
      } catch (err) {
        // Si fecha malformada, excluir
        return false;
      }
    }

    // tipo de transacción (campo flexible: tipo | type | transaccion)
    if (filtroTransaccion && filtroTransaccion !== 'todos') {
      const tipo = v.tipo || v.type || v.transaccion || v.transactionType || null;
      if (tipo && String(tipo) !== String(filtroTransaccion)) return false;
      // si no existe campo 'tipo', no filtrar (permitir)
    }

    return true;
  });

  // Estadísticas avanzadas
  const totalVentas = ventasFiltradas.reduce((sum, venta) => sum + venta.total, 0);
  const ventasHoy = ventasFiltradas.filter(venta => {
    const hoy = new Date();
    const fechaVenta = new Date(venta.fecha);
    return fechaVenta.toDateString() === hoy.toDateString();
  }).reduce((sum, venta) => sum + venta.total, 0);
  
  const productosActivos = useMemo(() => (Array.isArray(productos) ? productos.filter(p => p && p.activo) : []), [productos]);
  const productosInactivos = useMemo(() => (Array.isArray(productos) ? productos.filter(p => p && !p.activo) : []), [productos]);
  const topProductosMasVendidos = useMemo(() => {
    const prodMap = new Map((productos || []).map(p => [Number(p.id), p]));
    const salesMap = new Map(); // id -> { id, nombre, categoria, ventas, ingresos, precio }
    (ventasFiltradas || []).forEach(venta => {
      (venta.productos || []).forEach(item => {
        const id = Number(item.id);
        const qty = Number(item.cantidad) || 0;
        const price = Number(item.precio) || 0;
        if (!salesMap.has(id)) {
          const prod = prodMap.get(id) || {};
          salesMap.set(id, { id, nombre: item.nombre || prod.nombre || 'N/D', categoria: prod.categoria || item.categoria || 'Sin categoría', ventas: 0, ingresos: 0, precio: prod.precio || price });
        }
        const rec = salesMap.get(id);
        rec.ventas += qty;
        rec.ingresos += qty * price;
      });
    });
    const arr = Array.from(salesMap.values()).sort((a,b) => b.ventas - a.ventas).slice(0, 20);
    return arr;
  }, [ventasFiltradas, productos]);

  // Escáner de códigos de barras
  const [codigoScan, setCodigoScan] = useState('');
  const inputScanRef = useRef(null);
  const procesarCodigoEscaneadoRef = useRef(null);

  useEffect(() => {
    if (currentPage === 'productos' && inputScanRef.current) {
      inputScanRef.current.focus();
    }
  }, [currentPage]);

  // Escaneo global: bufferiza teclas rápidas del lector y procesa con Enter
  const scanBufferRef = useRef('');
  const scanTimerRef = useRef(null);

  const procesarCodigoEscaneado = async (codigo) => {
    const clean = (codigo || '').trim();
    if (!clean || clean.length < 6) {
      setCodigoScan('');
      return;
    }
    const prod = await findProductoByCodigo(clean);
    if (prod) {
      // Agregar el producto escaneado directamente al carrito y abrir el carrito
      agregarAlCarrito(prod);
      showToast(`Producto escaneado: ${prod.nombre}`, 'success');
    } else {
      setShowAddProduct(true);
      setNewProduct(prev => ({ ...prev, codigoBarras: clean }));
      showToast('Código no encontrado. Completa el producto nuevo.', 'info');
    }
    setCodigoScan('');
  };

  useEffect(() => {
    const isEditableElement = (el) => {
      if (!el) return false;
      const tag = (el.tagName || '').toUpperCase();
      return tag === 'INPUT' || tag === 'TEXTAREA' || el.isContentEditable === true;
    };

    const clearScanTimer = () => {
      if (scanTimerRef.current) {
        clearTimeout(scanTimerRef.current);
        scanTimerRef.current = null;
      }
    };

    const resetBufferLater = () => {
      clearScanTimer();
      // Si no se confirma con Enter en 600ms, reinicia el buffer (característica típica de escáner)
      scanTimerRef.current = setTimeout(() => {
        scanBufferRef.current = '';
      }, 600);
    };

    const onGlobalKeyDown = (e) => {
      // Si el usuario está escribiendo en un campo editable, no interceptar
      const active = document.activeElement;
      if (isEditableElement(active)) return;

      const key = e.key || '';
      // Aceptar caracteres alfanuméricos del escáner
      if (key.length === 1 && /[a-zA-Z0-9]/.test(key)) {
        scanBufferRef.current += key;
        // Reflejar el buffer en el estado para feedback visual si el input está visible
        try {
          setCodigoScan(scanBufferRef.current);
        } catch { /* ignore */ }
        resetBufferLater();
        return;
      }

      if (key === 'Backspace') {
        if (scanBufferRef.current.length > 0) {
          scanBufferRef.current = scanBufferRef.current.slice(0, -1);
          try { setCodigoScan(scanBufferRef.current); } catch { /* ignore */ }
        }
        resetBufferLater();
        return;
      }

      if (key === 'Enter') {
        const code = scanBufferRef.current.trim();
        if (code) {
          e.preventDefault();
          clearScanTimer();
          scanBufferRef.current = '';
          try { setCodigoScan(''); } catch { /* ignore */ }
          // Reutiliza la lógica existente
          if (procesarCodigoEscaneadoRef.current) {
            procesarCodigoEscaneadoRef.current(code);
          }
        }
      }
    };

    window.addEventListener('keydown', onGlobalKeyDown);
    return () => {
      window.removeEventListener('keydown', onGlobalKeyDown);
      clearScanTimer();
    };
  }, []);

  const handleScanKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const q = (codigoScan || '').trim();
      // Si parece un código de barras (>=6), procesarlo como tal
      if (q.length >= 6 && /^[0-9A-Za-z]+$/.test(q)) {
        procesarCodigoEscaneado(q);
        return;
      }
      // Si es una búsqueda por nombre/código corto, aplicar el filtro
      setBusqueda(q);
      setCodigoScan('');
    }
  };
  
  // Búsqueda, filtrado y ordenamiento de productos (usa matchesQuery para coincidencia por tokens/acento-insensible)
  const listaBase = useMemo(() => (showDisabledProducts ? productosInactivos : productosActivos), [showDisabledProducts, productosInactivos, productosActivos]);
  const productosFiltrados = useMemo(() => {
    return (listaBase || [])
      .filter(p => {
        if (!busqueda) return true;
        return matchesQuery(p, busqueda);
      })
      .filter(p => filtroCategoria === 'todas' || p.categoria === filtroCategoria);
  }, [listaBase, busqueda, filtroCategoria]);

  const productosOrdenados = useMemo(() => {
    const arr = (Array.isArray(productosFiltrados) ? [...productosFiltrados] : []);
    arr.sort((a, b) => {
      switch (ordenProductos) {
        case 'precio_asc':
          return (a.precio || 0) - (b.precio || 0);
        case 'precio_desc':
          return (b.precio || 0) - (a.precio || 0);
        case 'mas_vendidos':
          return (b.ventas || 0) - (a.ventas || 0);
        case 'menos_vendidos':
          return (a.ventas || 0) - (b.ventas || 0);
        case 'antiguos': {
          const da = a.creadoEn ? new Date(a.creadoEn).getTime() : 0;
          const dbb = b.creadoEn ? new Date(b.creadoEn).getTime() : 0;
          return da - dbb;
        }
        case 'recientes':
        default: {
          const da = a.creadoEn ? new Date(a.creadoEn).getTime() : 0;
          const dbb = b.creadoEn ? new Date(b.creadoEn).getTime() : 0;
          return dbb - da;
        }
      }
    });
    return arr;
  }, [productosFiltrados, ordenProductos]);

  // Ordenamiento específico para la vista de lista (por columnas)
  const productosOrdenadosLista = useMemo(() => {
    const arr = (Array.isArray(productosFiltrados) ? [...productosFiltrados] : []);
    const dir = listSortDir === 'asc' ? 1 : -1;
    const getVal = (p) => {
      switch (listSortKey) {
        case 'id': return p.id ?? 0;
        case 'nombre': return p.nombre ?? '';
        case 'categoria': return p.categoria ?? '';
        case 'proveedor': {
          const prov = (proveedores || []).find(pr => (pr.productos || []).some(pp => pp.productoId === p.id));
          return prov?.nombre ?? '';
        }
        case 'precio': return p.precio ?? 0;
        case 'precio_noche': {
          const base = (p?.ofertaActiva && p?.precioOferta != null) ? Number(p.precioOferta) : Number(p.precio || 0);
          return Math.round(base * 1.1);
        }
        case 'stock': return p.stock ?? 0;
        case 'ventas': return p.ventas ?? 0;
        case 'codigoBarras': return p.codigoBarras ?? '';
        case 'activo': return Number(Boolean(p.activo));
        case 'creadoEn': return p.creadoEn ? new Date(p.creadoEn).getTime() : 0;
        default: return 0;
      }
    };
    arr.sort((a, b) => {
      const va = getVal(a);
      const vb = getVal(b);
      if (typeof va === 'string' && typeof vb === 'string') return va.localeCompare(vb) * dir;
      return ((va ?? 0) - (vb ?? 0)) * dir;
    });
    return arr;
  }, [productosFiltrados, listSortKey, listSortDir]);

  // Estadísticas adicionales
  const promedioVentaDiaria = (ventas && ventas.length > 0) ? totalVentas / 7 : 0; // Simulando 7 días
  const productosSinStock = productosActivos.filter(p => p.stock === 0).length;
  // Alerta de stock bajo: solo productos con stock = 1 que hayan tenido al menos 1 venta
  const productosStockBajo = productosActivos.filter(p => p.stock === 1 && (p.ventas || 0) >= 1).length;
  
  // Estados UI para desplegar alertas
  const [showSinStock, setShowSinStock] = useState(false);
  const [showStockBajo, setShowStockBajo] = useState(false);
  const [showActivos, setShowActivos] = useState(false);
  const [showSoloUno, setShowSoloUno] = useState(false);

  // Helpers
  const metodoPagoLabel = (mp) => {
    switch (mp) {
      case 'efectivo': return 'Efectivo';
      case 'debito': return 'Tarjeta Débito';
      case 'credito': return 'Tarjeta Crédito';
      case 'mercado_pago': return 'Mercado Pago';
      case 'qr': return 'QR';
      case 'transferencia': return 'Transferencia';
      default: return 'N/D';
    }
  };

  const ventasPorCategoria = useMemo(() => {
    // Calcular ventas por categoría a partir de ventasFiltradas (respeta filtros aplicados)
    const prodMap = new Map((productos || []).map(p => [Number(p.id), p]));
    const catMap = new Map();
    (ventasFiltradas || []).forEach(venta => {
      (venta.productos || []).forEach(item => {
        const id = Number(item.id);
        const qty = Number(item.cantidad) || 0;
        const price = Number(item.precio) || 0;
        const revenue = qty * price;
        const prod = prodMap.get(id) || {};
        const categoria = prod.categoria || item.categoria || 'Sin categoría';
        if (!catMap.has(categoria)) catMap.set(categoria, { categoria, ventas: 0, ingresos: 0 });
        const rec = catMap.get(categoria);
        rec.ventas += qty;
        rec.ingresos += revenue;
      });
    });
    const arr = Array.from(catMap.values()).sort((a,b) => b.ingresos - a.ingresos);
    return arr;
  }, [categorias, ventasFiltradas, productos]);

  const ventasUltimos7Dias = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const fecha = new Date();
      fecha.setDate(fecha.getDate() - i);
      const fechaStr = fecha.toDateString();
      const ventasDia = (ventasFiltradas || []).filter(v => new Date(v.fecha).toDateString() === fechaStr);
      return {
        fecha: fecha.toLocaleDateString('es-AR'),
        ventas: ventasDia.reduce((sum, v) => sum + (Number(v.total) || 0), 0),
        transacciones: ventasDia.length
      };
    }).reverse();
  }, [ventasFiltradas]);

  // Ventas por hora (para horario de mayor venta)
  const ventasPorHora = useMemo(() => {
    const arr = Array.from({ length: 24 }, () => ({ total: 0, transacciones: 0 }));
    (ventasFiltradas || []).forEach(v => {
      const d = new Date(v.fecha);
      const h = d.getHours();
      arr[h].total += Number(v.total || 0);
      arr[h].transacciones += 1;
    });
    return arr;
  }, [ventasFiltradas]);
  const formatHour = (h) => `${String(Math.floor(h)).padStart(2, '0')}:00`;
  // Top 4 horarios con más ventas
  const topHorasVentas = ventasPorHora
    .map((h, idx) => ({ hora: idx, total: h.total, transacciones: h.transacciones }))
    .filter(x => x.total > 0)
    .sort((a, b) => b.total - a.total)
    .slice(0, 4);

  // Días con más ventas y Top 5 horarios dentro de cada día (toggle por importe/transacciones)
  const [topHoursMetric, setTopHoursMetric] = useState('importe'); // 'importe' | 'transacciones'
  const topDaysWithTopHours = useMemo(() => {
    const byDay = new Map(); // key: YYYY-MM-DD -> { total, count, byHour: Map<hour,{total,count}> }
    (ventasFiltradas || []).forEach(v => {
      const d = new Date(v.fecha);
      const key = d.toISOString().slice(0,10);
      const hour = d.getHours();
      const amt = Number(v.total || 0);
      if (!byDay.has(key)) byDay.set(key, { total: 0, count: 0, byHour: new Map(), date: new Date(d.getFullYear(), d.getMonth(), d.getDate()) });
      const rec = byDay.get(key);
      rec.total += amt;
      rec.count += 1;
      const hh = rec.byHour.get(hour) || { total: 0, count: 0 };
      hh.total += amt;
      hh.count += 1;
      rec.byHour.set(hour, hh);
    });
    const arr = Array.from(byDay.entries()).map(([key, rec]) => {
      const hours = Array.from(rec.byHour.entries()).map(([h, v]) => ({ hour: Number(h), total: v.total, count: v.count }))
        .sort((a,b) => topHoursMetric === 'importe' ? (b.total - a.total) : (b.count - a.count))
        .slice(0,5);
      const dateLabel = rec.date.toLocaleDateString('es-AR', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' });
      return { key, dateLabel, total: rec.total, count: rec.count, topHours: hours };
    }).sort((a,b) => topHoursMetric === 'importe' ? (b.total - a.total) : (b.count - a.count));
    return arr.slice(0, 3); // Top 3 días por defecto
  }, [ventasFiltradas, topHoursMetric]);

  // Ventanas de alta densidad (picos en intervalos cortos) - por defecto 20 minutos
  const [peakWindowMinutes, setPeakWindowMinutes] = useState(20);
  const peakWindows = useMemo(() => {
    const sales = (ventasFiltradas || []).map(v => ({
      t: new Date(v.fecha).getTime(),
      total: Number(v.total || 0),
    })).sort((a,b) => a.t - b.t);
    if (sales.length === 0) return [];
    const win = peakWindowMinutes * 60 * 1000;
    let i = 0;
    let sum = 0;
    let best = [];
    for (let j = 0; j < sales.length; j++) {
      sum += sales[j].total;
      while (sales[j].t - sales[i].t > win) {
        sum -= sales[i].total;
        i++;
      }
      const count = j - i + 1;
      const start = new Date(sales[i].t);
      const end = new Date(sales[j].t);
      best.push({ start, end, count, total: sum });
    }
    best.sort((a,b) => b.count - a.count || b.total - a.total);
    return best.slice(0, 3);
  }, [ventasFiltradas, peakWindowMinutes]);

  // Tooltips descriptivos para cada sección
  const navTooltips = {
    productos: "Gestiona tu catálogo de productos. Agrega, edita o elimina artículos.",
    estadisticas: "Visualiza métricas de ventas, ganancias y rendimiento del negocio.",
    stock: "Controla el inventario y recibe alertas de productos con bajo stock.",
    historial: "Consulta el historial completo de ventas realizadas.",
    proveedores: "Administra la información de tus proveedores y sus productos."
  };

  // Componente de navegación mejorado con tooltips y microinteracciones
  const NavButton = React.memo(({ page, icon: IconComp, label }) => {
    const isActive = currentPage === page;
    const tooltip = navTooltips[page];
    
    return (
      <button
        onClick={() => setCurrentPage(page)}
        className={`group relative flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 px-3 sm:px-4 py-2.5 rounded-lg font-medium text-xs sm:text-sm transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 active:scale-[0.98] ${
          isActive
            ? 'bg-blue-600 text-white shadow-md'
            : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50 hover:border-gray-300 hover:-translate-y-0.5 hover:shadow-sm'
        }`}
        aria-label={label}
        aria-current={isActive ? "page" : undefined}
        title={tooltip}
      >
        <IconComp className={`w-5 h-5 sm:w-4 sm:h-4 transition-transform ${isActive ? 'animate-pulse' : 'group-hover:scale-110'}`} />
        <span className="leading-none">{label}</span>
      </button>
    );
  });

  // Subcomponente: Dashboard comparativo de proveedores
  const ProveedorComparativo = ({ proveedores, productos, hideResumen = false }) => {
    const [sortKey, setSortKey] = useState('ganancia_total');
    const [sortDir, setSortDir] = useState('desc'); // asc | desc
    const [query, setQuery] = useState('');
    const [minMargin, setMinMargin] = useState('');
    const [maxMargin, setMaxMargin] = useState('');
    // Mostrar todos los productos; se elimina Top N
    const [compCategoria, setCompCategoria] = useState('todas');
    const [resumenSortKey, setResumenSortKey] = useState('ganancia'); // proveedor | ventas | ganancia | items
    const [resumenSortDir, setResumenSortDir] = useState('desc');
    const [expandedProviders, setExpandedProviders] = useState({}); // acordeón por proveedor
    // Configuración de umbrales (editable por UI): preset balanceado por defecto
    const [preset, setPreset] = useState('balanceado'); // conservador | balanceado | agresivo | personalizado
    const [margenAlto, setMargenAlto] = useState(30);
    const [margenBajo, setMargenBajo] = useState(10);
    const [ventasAltas, setVentasAltas] = useState(20);
    const [showPresetHelp, setShowPresetHelp] = useState(false);
    const applyPreset = (p) => {
      setPreset(p);
      if (p === 'conservador') { setMargenAlto(35); setMargenBajo(8); setVentasAltas(25); }
      else if (p === 'agresivo') { setMargenAlto(25); setMargenBajo(12); setVentasAltas(15); }
      else if (p === 'balanceado') { setMargenAlto(30); setMargenBajo(10); setVentasAltas(20); }
      // personalizado mantiene los valores actuales
    };

    // Columnas reordenables como en productos (labels más claros + ayudas)
    const compColumnsMeta = {
      proveedor: { label: 'Proveedor', align: 'left', sortable: true },
      producto: { label: 'Producto', align: 'left', sortable: true },
      precio_proveedor: { label: 'Precio del proveedor', align: 'right', sortable: true, help: 'Costo que te cobra el proveedor' },
      precio_venta: { label: 'Precio de venta', align: 'right', sortable: true, help: 'Precio al público' },
      ganancia_unidad: { label: 'Ganancia por unidad', align: 'right', sortable: true, help: 'precio de venta − precio del proveedor' },
      margen: { label: 'Margen %', align: 'right', sortable: true, help: '(ganancia ÷ precio del proveedor) × 100' },
      ventas: { label: 'Unidades vendidas', align: 'right', sortable: true },
      ganancia_total: { label: 'Ganancia total', align: 'right', sortable: true },
      acciones: { label: 'Acciones', align: 'left', sortable: false },
    };
    const [compColumnsOrder, setCompColumnsOrder] = useState([
      'proveedor','producto','precio_proveedor','precio_venta','ganancia_unidad','margen','ventas','ganancia_total','acciones'
    ]);
    const [dragCompCol, setDragCompCol] = useState(null);
    const onCompColDragStart = (key) => setDragCompCol(key);
    const onCompColDragOver = (e) => { e.preventDefault(); };
    const onCompColDrop = (key) => {
      if (!dragCompCol || dragCompCol === key) return;
      const order = [...compColumnsOrder];
      const from = order.indexOf(dragCompCol);
      const to = order.indexOf(key);
      if (from === -1 || to === -1) return;
      order.splice(from, 1);
      order.splice(to, 0, dragCompCol);
      setCompColumnsOrder(order);
      setDragCompCol(null);
    };

    // Edición inline: precio_proveedor
    const [editingIdx, setEditingIdx] = useState(null);
    const [editingRow, setEditingRow] = useState({ precio_proveedor: '' });

    // Helper para ordenar columnas del comparativo
    const setSort = (key) => {
      if (sortKey === key) {
        setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
      } else {
        setSortKey(key);
        setSortDir('asc');
      }
    };

    // Construir filas: cada relación proveedor-producto
    const rows = [];
    for (const prov of proveedores) {
      const lista = prov.productos || [];
      for (const pp of lista) {
        const prod = productos.find(p => p.id === pp.productoId);
        if (!prod) continue;
        const precioProv = pp.precioProveedor || 0;
        const precioVenta = prod.precio || 0;
        const gananciaUnidad = precioVenta - precioProv;
        const margen = precioProv > 0 ? (gananciaUnidad / precioProv) * 100 : 0;
        const ventas = prod.ventas || 0;
        const gananciaTotal = gananciaUnidad * ventas;
        rows.push({
          providerId: prov.id,
          productoId: prod.id,
          proveedor: prov.nombre,
          producto: prod.nombre,
          categoria: prod.categoria || '',
          precio_proveedor: precioProv,
          precio_venta: precioVenta,
          ganancia_unidad: gananciaUnidad,
          margen,
          ventas,
          ganancia_total: gananciaTotal,
        });
      }
    }

    // Filtros
    const q = query.trim().toLowerCase();
    const minM = minMargin === '' ? -Infinity : Number(minMargin);
    const maxM = maxMargin === '' ? Infinity : Number(maxMargin);
    const filtered = rows.filter(r =>
      (!q || r.proveedor.toLowerCase().includes(q) || r.producto.toLowerCase().includes(q)) &&
      (r.margen >= minM && r.margen <= maxM) &&
      (compCategoria === 'todas' || r.categoria === compCategoria) &&
      (proveedoresCategoriaFiltro === 'todas' || r.categoria === proveedoresCategoriaFiltro)
    );

    // Filtros rápidos (chips)
    const [quickFilter, setQuickFilter] = useState('todos'); // todos | margen_negativo | margen_alto | top_ventas | oportunidades | revisar_precio
    const applyQuickFilter = (arr) => {
      switch (quickFilter) {
        case 'margen_negativo':
          return arr.filter(r => r.ganancia_unidad < 0);
        case 'margen_alto':
          return arr.filter(r => r.margen >= margenAlto);
        case 'top_ventas': {
          const byVentas = [...arr].sort((a,b)=> (b.ventas||0)-(a.ventas||0));
          return byVentas.slice(0, 20);
        }
        case 'oportunidades':
          // Margen alto y ventas altas
          return arr.filter(r => r.margen >= margenAlto && (r.ventas || 0) >= ventasAltas);
        case 'revisar_precio':
          // Margen bajo y ventas altas
          return arr.filter(r => r.margen < margenBajo && (r.ventas || 0) >= ventasAltas);
        case 'todos':
        default:
          return arr;
      }
    };
    const filteredQuick = applyQuickFilter(filtered);

    // Orden
    const sorted = [...filteredQuick].sort((a, b) => {
      const dir = sortDir === 'asc' ? 1 : -1;
      const va = a[sortKey];
      const vb = b[sortKey];
      if (typeof va === 'string' && typeof vb === 'string') {
        return va.localeCompare(vb) * dir;
      }
      return ((va || 0) - (vb || 0)) * dir;
    });

    // Resumen por proveedor
    const resumen = new Map();
    for (const r of filtered) {
      const item = resumen.get(r.proveedor) || { total_ventas: 0, total_ganancia: 0, items: 0 };
      item.total_ventas += r.ventas;
      item.total_ganancia += r.ganancia_total;
      item.items += 1;
      resumen.set(r.proveedor, item);
    }
    const resumenRows = Array.from(resumen.entries()).map(([prov, it]) => ({
      proveedor: prov,
      ventas: it.total_ventas,
      ganancia: it.total_ganancia,
      items: it.items,
    }));
    const sortedResumen = [...resumenRows].sort((a,b) => {
      const dir = resumenSortDir === 'asc' ? 1 : -1;
      const va = a[resumenSortKey];
      const vb = b[resumenSortKey];
      if (typeof va === 'string' && typeof vb === 'string') return va.localeCompare(vb) * dir;
      return ((va || 0) - (vb || 0)) * dir;
    });
    const resumenTh = (key, label) => (
      <th
        className={`p-3 ${key==='proveedor' ? 'text-left' : 'text-right'} cursor-pointer select-none`}
        onClick={() => {
          if (resumenSortKey === key) {
            setResumenSortDir(prev => prev === 'asc' ? 'desc' : 'asc');
          } else {
            setResumenSortKey(key);
            setResumenSortDir('asc');
          }
        }}
        title={`Ordenar por ${label}`}
      >
        <span className="inline-flex items-center gap-1">
          {label}
          {resumenSortKey === key && (
            <span className="text-xs text-gray-500">{resumenSortDir === 'asc' ? '↑' : '↓'}</span>
          )}
        </span>
      </th>
    );

    const printComparativaPdf = (applyFilters) => {
      const makeHtml = (rowsArr) => {
        const head = `<!doctype html><html><head><meta charset="utf-8"><title>Comparativa de Proveedores</title>
          <style>
            body{ font-family: Arial, sans-serif; }
            h1{ font-size:18px; margin:0 0 8px; }
            .meta{ font-size:12px; color:#333; margin-bottom:8px; }
            table{ width:100%; border-collapse:collapse; font-size:12px; }
            th, td{ padding:6px 8px; border-bottom:1px solid #e5e7eb; }
            th{ background:#f3f4f6; text-align:left; }
            td.num{ text-align:right; }
          </style>
        </head><body>`;
        const when = new Date();
        const { fecha, hora } = fmtFechaHora(when);
        const title = `<h1>Comparativa de Proveedores</h1>`;
        const meta = `<div class="meta">Generado: ${fecha} ${hora}${applyFilters ? ' · Con filtros' : ' · Sin filtros'}</div>`;
        const sortedRows = [...rowsArr].sort((a, b) => {
          const byCat = (a.categoria || '').localeCompare((b.categoria || ''), 'es', { sensitivity: 'base' });
          if (byCat !== 0) return byCat;
          return (a.producto || '').localeCompare((b.producto || ''), 'es', { sensitivity: 'base' });
        });
        const headerRow = `<tr>
            <th>Proveedor</th>
            <th>Producto</th>
            <th>Categoría</th>
            <th class="num">Precio Prov.</th>
            <th class="num">Precio Venta</th>
            <th class="num">Ganancia/U</th>
            <th class="num">Margen %</th>
            <th class="num">Ventas U.</th>
            <th class="num">Ganancia Total</th>
          </tr>`;
        const bodyRows = sortedRows.map(r => `<tr>
            <td>${r.proveedor}</td>
            <td>${r.producto}</td>
            <td>${r.categoria || ''}</td>
            <td class="num">$${(r.precio_proveedor||0).toLocaleString()}</td>
            <td class="num">$${(r.precio_venta||0).toLocaleString()}</td>
            <td class="num">$${(r.ganancia_unidad||0).toLocaleString()}</td>
            <td class="num">${(r.margen||0).toFixed(2)}%</td>
            <td class="num">${r.ventas||0}</td>
            <td class="num">$${(r.ganancia_total||0).toLocaleString()}</td>
          </tr>`).join('');
        const table = `<table>${headerRow}${bodyRows}</table>`;
        return `${head}${title}${meta}${table}</body></html>`;
      };
      if (applyFilters) {
        openPrintWindow(makeHtml(sorted));
      } else {
        const rowsAll = [];
        for (const prov of proveedores) {
          for (const pp of (prov.productos || [])) {
            const prod = productos.find(p => p.id === pp.productoId);
            if (!prod) continue;
            const precioProv = pp.precioProveedor || 0;
            const precioVenta = prod.precio || 0;
            const gananciaUnidad = precioVenta - precioProv;
            const margen = precioProv > 0 ? (gananciaUnidad / precioProv) * 100 : 0;
            const ventas = prod.ventas || 0;
            const gananciaTotal = gananciaUnidad * ventas;
            rowsAll.push({
              proveedor: prov.nombre,
              producto: prod.nombre,
              categoria: prod.categoria || '',
              precio_proveedor: precioProv,
              precio_venta: precioVenta,
              ganancia_unidad: gananciaUnidad,
              margen,
              ventas,
              ganancia_total: gananciaTotal,
            });
          }
        }
        openPrintWindow(makeHtml(rowsAll));
      }
    };

    // KPIs (sobre el conjunto filtrado)
    const proveedoresConProductos = new Set(filtered.map(r => r.proveedor)).size;
    const productosMargenNegativo = new Set(filtered.filter(r => r.ganancia_unidad < 0).map(r => r.producto)).size;
    const gananciaTotalEstimada = filtered.reduce((s, r) => s + (r.ganancia_total || 0), 0);
    const masRentable = filtered.reduce((best, r) => !best || (r.ganancia_total || 0) > (best.ganancia_total || 0) ? r : best, null);

    // Agrupar por proveedor para render tipo acordeón
    const groupedByProv = sorted.reduce((acc, r) => {
      (acc[r.proveedor] = acc[r.proveedor] || []).push(r);
      return acc;
    }, {});
    const providerList = Object.keys(groupedByProv);

    return (
      <div className="bg-white rounded-lg shadow-sm sm:shadow-md p-4 sm:p-6 mb-6">
        <div className="flex flex-col gap-3 mb-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <h3 className="text-lg sm:text-xl font-semibold">Comparativa de Proveedores</h3>
            <div className="text-sm text-gray-600">Filas: {sorted.length} / {filtered.length}</div>
          </div>

          {/* KPI cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 md:gap-3">
            <div className="border rounded-lg p-3 bg-gray-50">
              <div className="text-xs text-gray-600">Proveedores activos</div>
              <div className="text-xl font-semibold text-gray-900">{proveedoresConProductos}</div>
            </div>
            <div className="border rounded-lg p-3 bg-gray-50">
              <div className="text-xs text-gray-600">Productos con margen negativo</div>
              <div className="text-xl font-semibold text-red-600">{productosMargenNegativo}</div>
            </div>
            <div className="border rounded-lg p-3 bg-gray-50">
              <div className="text-xs text-gray-600">Ganancia total estimada</div>
              <div className="text-xl font-semibold text-green-700">${gananciaTotalEstimada.toLocaleString()}</div>
            </div>
            <div className="border rounded-lg p-3 bg-gray-50 truncate">
              <div className="text-xs text-gray-600">Producto más rentable</div>
              <div className="text-sm font-semibold text-gray-900 truncate">{masRentable ? masRentable.producto : '—'}</div>
            </div>
          </div>

          {/* Configuración de umbrales y presets */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label className="font-medium">Preset:</label>
            <select
              className="border rounded px-2 py-1"
              value={preset}
              onChange={(e)=>applyPreset(e.target.value)}
              title="Elegí un preset o usa personalizado para definir tus números"
            >
              <option value="conservador">Conservador (35% / 8% / 25 ventas)</option>
              <option value="balanceado">Balanceado (30% / 10% / 20 ventas)</option>
              <option value="agresivo">Agresivo (25% / 12% / 15 ventas)</option>
              <option value="personalizado">Personalizado</option>
            </select>
            <button
              type="button"
              className="w-5 h-5 rounded-full border border-gray-300 text-gray-700 hover:bg-gray-100 flex items-center justify-center"
              onClick={()=>setShowPresetHelp(p=>!p)}
              aria-label="Ayuda sobre presets"
              title="¿Qué es un preset?"
            >
              ?
            </button>

            {/* Botón para descargar todas las imágenes (background) */}
            <div className="fixed bottom-4 left-4 z-40">
              {allImagesProgress ? (
                <div className="flex items-center gap-2 bg-white border rounded-full px-3 py-2 shadow">
                  <div className="text-sm">Imágenes: {allImagesProgress.completed}/{allImagesProgress.total}</div>
                  <button className="ml-2 px-2 py-1 bg-red-500 text-white rounded" onClick={cancelLoadAllImages}>Cancelar</button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => loadAllProductImages()}
                  className="flex items-center gap-2 px-3 py-2 bg-white border rounded-full shadow hover:bg-gray-50"
                  title="Descargar imágenes de todos los productos (en background, controlado)"
                >
                  <Package size={16} />
                  <span className="text-sm">Cargar todas las imágenes</span>
                </button>
              )}
            </div>
            {showPresetHelp && (
              <div className="w-full mt-2 p-3 border rounded bg-gray-50 text-[11px] leading-relaxed">
                <div className="font-semibold mb-1">¿Qué es un preset?</div>
                <div className="mb-2">Un preset define <strong>umbrales</strong> para identificar casos rápidamente en los chips de filtro:</div>
                <ul className="list-disc pl-5 space-y-1">
                  <li><strong>Margen alto</strong>: porcentaje de ganancia considerado saludable. Los productos con margen ≥ este valor se consideran más rentables.</li>
                  <li><strong>Margen bajo</strong>: porcentaje de ganancia considerado ajustado. Los productos con margen menor a este valor conviene revisarlos.</li>
                  <li><strong>Ventas altas</strong>: cantidad de unidades a partir de la cual un producto se considera de alta rotación.</li>
                </ul>
                <div className="mt-2">Los chips usan estos umbrales, por ejemplo:</div>
                <ul className="list-disc pl-5 space-y-1">
                  <li><strong>Oportunidades</strong>: margen alto y ventas altas.</li>
                  <li><strong>Revisar precio</strong>: margen bajo y ventas altas.</li>
                </ul>
                <div className="mt-2">Podés elegir entre <em>Conservador</em>, <em>Balanceado</em> o <em>Agresivo</em>, o pasar a <em>Personalizado</em> y ajustar los números con los campos de abajo.</div>
              </div>
            )}
            <div className="flex items-center gap-2">
              <label className="text-gray-700">Margen alto ≥</label>
              <input type="number" className="w-16 border rounded px-2 py-1" value={margenAlto} onChange={(e)=>{ setMargenAlto(Number(e.target.value)); setPreset('personalizado'); }} />
              <span>%</span>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-gray-700">Margen bajo &lt;</label>
              <input type="number" className="w-16 border rounded px-2 py-1" value={margenBajo} onChange={(e)=>{ setMargenBajo(Number(e.target.value)); setPreset('personalizado'); }} />
              <span>%</span>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-gray-700">Ventas altas ≥</label>
              <input type="number" className="w-16 border rounded px-2 py-1" value={ventasAltas} onChange={(e)=>{ setVentasAltas(Number(e.target.value)); setPreset('personalizado'); }} />
              <span>u</span>
            </div>
          </div>
          {/* Controles */}
          <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
            <input
              type="text"
              value={query}
              onChange={(e)=>setQuery(e.target.value)}
              placeholder="Buscar proveedor o producto..."
              className="border rounded-lg px-3 py-2 text-xs placeholder:text-xs"
            />
            <select
              value={compCategoria}
              onChange={(e)=>setCompCategoria(e.target.value)}
              className="border rounded-lg px-3 py-2 text-xs"
              title="Filtrar por categoría"
            >
              <option value="todas">Todas las categorías</option>
              {categorias.map(cat => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] text-gray-700 mb-1 font-medium">Margen % min</label>
                <input
                  type="number"
                  step="0.1"
                  placeholder="Margen % min"
                  aria-label="Margen % min"
                  value={minMargin}
                  onChange={(e)=>setMinMargin(e.target.value)}
                  className="border rounded-lg px-3 py-2 text-xs placeholder:text-xs w-full"
                />
              </div>
              <div>
                <label className="block text-[11px] text-gray-700 mb-1 font-medium">Margen % max</label>
                <input
                  type="number"
                  step="0.1"
                  placeholder="Margen % max"
                  aria-label="Margen % max"
                  value={maxMargin}
                  onChange={(e)=>setMaxMargin(e.target.value)}
                  className="border rounded-lg px-3 py-2 text-xs placeholder:text-xs w-full"
                />
              </div>
            </div>
            {/* Descargar PDF comparativa */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="px-3 py-2 bg-white border border-gray-300 rounded-lg hover:bg-gray-100 text-sm"
                onClick={() => printComparativaPdf(true)}
                title="Descargar PDF con filtros aplicados"
              >
                PDF (con filtros)
              </button>
              <button
                type="button"
                className="px-3 py-2 bg-white border border-gray-300 rounded-lg hover:bg-gray-100 text-sm"
                onClick={() => printComparativaPdf(false)}
                title="Descargar PDF sin filtros"
              >
                PDF (sin filtros)
              </button>
            </div>
          </div>

          {/* Chips de filtros rápidos */}
          <div className="flex flex-wrap items-center gap-2 mt-1">
            {[
              { id:'todos', label:'Todos' },
              { id:'margen_negativo', label:'Margen negativo' },
              { id:'margen_alto', label:`Margen alto (≥${margenAlto}%)` },
              { id:'top_ventas', label:'Top 20 por ventas' },
              { id:'oportunidades', label:`Oportunidades (≥${margenAlto}% y ≥${ventasAltas}u)` },
              { id:'revisar_precio', label:`Revisar precio (<${margenBajo}% y ≥${ventasAltas}u)` },
            ].map(opt => (
              <button
                key={opt.id}
                type="button"
                onClick={()=>setQuickFilter(opt.id)}
                className={`px-2.5 py-1 text-xs rounded-full border ${quickFilter===opt.id ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-800 border-gray-300 hover:bg-gray-100'}`}
              >
                {opt.label}
              </button>
            ))}
            <button
              type="button"
              onClick={()=>{ setQuery(''); setCompCategoria('todas'); setMinMargin(''); setMaxMargin(''); setQuickFilter('todos'); }}
              className="ml-auto px-2.5 py-1 text-xs rounded border bg-white hover:bg-gray-100"
              title="Restablecer filtros"
            >
              Restablecer filtros
            </button>
          </div>
        </div>
        <div className="overflow-x-auto overflow-y-auto max-h-[520px] border rounded-md">
          <div className="flex justify-between items-center p-2 gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="text-xs px-2 py-1 border rounded bg-white hover:bg-gray-100"
                onClick={()=> setExpandedProviders({})}
                title="Expandir todos los proveedores"
              >
                Expandir todo
              </button>
              <button
                type="button"
                className="text-xs px-2 py-1 border rounded bg-white hover:bg-gray-100"
                onClick={()=> { const obj = {}; providerList.forEach(n => obj[n] = false); setExpandedProviders(obj); }}
                title="Contraer todos los proveedores"
              >
                Contraer todo
              </button>
            </div>
            <button type="button" className="text-xs px-2 py-1 border rounded" onClick={()=>setCompColWidths({})} title="Restablecer anchos">Restablecer anchos</button>
          </div>
          <table className="w-full min-w-[1100px] text-sm">
            <thead>
              <tr className="bg-gray-100">
                {compColumnsOrder.map((key) => {
                  const meta = compColumnsMeta[key];
                  const alignCls = meta.align === 'right' ? 'text-right' : 'text-left';
                  return (
                    <th
                      key={key}
                      draggable
                      onDragStart={() => onCompColDragStart(key)}
                      onDragOver={onCompColDragOver}
                      onDrop={() => onCompColDrop(key)}
                      onClick={() => meta.sortable && setSort(key)}
                      className={`${alignCls} p-3 cursor-pointer select-none whitespace-nowrap relative`}
                      title={`${meta.sortable ? 'Ordenar por ' : ''}${meta.label}${meta.help ? ' — ' + meta.help : ''}`}
                      style={{ width: compColWidths[key] ?? undefined, minWidth: compColWidths[key] ?? undefined }}
                    >
                      <span className="inline-flex items-center gap-1">
                        {meta.label}
                        {sortKey === key && (
                          <span className="text-xs text-gray-500">{sortDir === 'asc' ? '↑' : '↓'}</span>
                        )}
                      </span>
                      <span
                        className="absolute top-0 right-0 h-full w-2 cursor-col-resize select-none"
                        onMouseDown={(e) => { e.stopPropagation(); onColResizeStart('comp', key, e.clientX); }}
                        onTouchStart={(e) => { e.stopPropagation(); if (e.touches && e.touches[0]) onColResizeStart('comp', key, e.touches[0].clientX); }}
                        title={`Arrastrar para ajustar ancho de ${meta.label}`}
                      />
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {providerList.map((provName) => {
                const list = groupedByProv[provName] || [];
                const expanded = expandedProviders[provName] !== false; // por defecto expandido
                return (
                  <React.Fragment key={`prov-${provName}`}>
                    <tr className="bg-gray-50">
                      <td className="p-3 text-left font-semibold" colSpan={compColumnsOrder.length}>
                        <button
                          type="button"
                          className={`mr-2 inline-flex items-center justify-center w-6 h-6 rounded border ${expanded ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-800 border-gray-300'}`}
                          onClick={() => setExpandedProviders(prev => ({ ...prev, [provName]: expanded ? false : true }))}
                          title={expanded ? 'Contraer' : 'Expandir'}
                        >
                          {expanded ? '-' : '+'}
                        </button>
                        {provName}
                        <span className="ml-2 text-xs text-gray-600">{list.length} productos</span>
                      </td>
                    </tr>
                    {expanded && list.map((r, idx) => {
                      const isEditing = editingIdx === `${provName}-${idx}`;
                      const cells = {
                        proveedor: (
                          <td className="p-3 text-left">{r.proveedor}</td>
                        ),
                        producto: (
                          <td className="p-3 text-left">{r.producto}</td>
                        ),
                        precio_proveedor: (
                          <td className="p-3 text-right">
                            {isEditing ? (
                              <input
                                type="number"
                                className="border rounded px-2 py-1 w-28 text-right"
                                value={editingRow.precio_proveedor}
                                onChange={(e)=>setEditingRow({ ...editingRow, precio_proveedor: e.target.value })}
                              />
                            ) : (
                              `$${r.precio_proveedor.toLocaleString()}`
                            )}
                          </td>
                        ),
                        precio_venta: (
                          <td className="p-3 text-right">${r.precio_venta.toLocaleString()}</td>
                        ),
                        ganancia_unidad: (
                          <td className={`p-3 text-right ${r.ganancia_unidad >= 0 ? 'text-green-600' : 'text-red-600'}`}>${r.ganancia_unidad.toLocaleString()}</td>
                        ),
                        margen: (
                          <td className="p-3 text-right">
                            <span className={`${r.margen > 30 ? 'text-green-600' : r.margen > 15 ? 'text-yellow-600' : 'text-red-600'} font-semibold`}>
                              {r.margen.toFixed(1)}%
                            </span>
                          </td>
                        ),
                        ventas: (
                          <td className="p-3 text-right">{r.ventas}</td>
                        ),
                        ganancia_total: (
                          <td className="p-3 text-right font-semibold text-green-600">${r.ganancia_total.toLocaleString()}</td>
                        ),
                        acciones: (
                          <td className="p-3 text-left">
                            {!isEditing ? (
                              <button
                                type="button"
                                className="px-2 py-1 bg-gray-200 rounded hover:bg-gray-300 text-sm"
                                onClick={() => { setEditingIdx(`${provName}-${idx}`); setEditingRow({ precio_proveedor: r.precio_proveedor }); }}
                              >
                                Editar
                              </button>
                            ) : (
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  className="px-2 py-1 bg-green-600 text-white rounded hover:bg-green-700 text-sm"
                                  onClick={async () => {
                                    try {
                                      const prov = proveedores.find(p => p.id === r.providerId);
                                      if (!prov) return;
                                      const lista = Array.isArray(prov.productos) ? [...prov.productos] : [];
                                      const idxItem = lista.findIndex(pp => pp.productoId === r.productoId);
                                      if (idxItem >= 0) {
                                        const precioProveedorNum = parseInt(editingRow.precio_proveedor) || 0;
                                        lista[idxItem] = { ...lista[idxItem], precioProveedor: precioProveedorNum };
                                        await updateProveedorSrv(prov.id, { nombre: prov.nombre, direccion: prov.direccion, telefono: prov.telefono, productos: lista });
                                        await refreshProveedores();
                                        showToast('Precio de proveedor actualizado', 'success');
                                      }
                                      setEditingIdx(null);
                                      setEditingRow({ precio_proveedor: '' });
                                    } catch (e) {
                                      console.error(e);
                                      showToast('Error al actualizar precio', 'error');
                                    }
                                  }}
                                >
                                  Guardar
                                </button>
                                <button
                                  type="button"
                                  className="px-2 py-1 bg-gray-200 rounded hover:bg-gray-300 text-sm"
                                  onClick={() => { setEditingIdx(null); setEditingRow({ precio_proveedor: '' }); }}
                                >
                                  Cancelar
                                </button>
                              </div>
                            )}
                          </td>
                        ),
                      };
                      return (
                        <tr key={`${r.proveedor}-${r.producto}-${idx}`} className="border-b hover:bg-gray-50">
                          {compColumnsOrder.map((key) => cells[key])}
                        </tr>
                      );
                    })}
                  </React.Fragment>
                );
              })}
              {sorted.length === 0 && (
                <tr>
                  <td className="p-3 text-center text-gray-500" colSpan={compColumnsOrder.length}>No hay datos para mostrar</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Resumen por proveedor (ahora abajo) */}
        {!hideResumen && (
          <div className="overflow-x-auto overflow-y-auto max-h-[420px] mt-4 mb-4 border rounded-md">
            <table className="w-full min-w-[900px] text-sm">
              <thead>
                <tr className="bg-gray-100">
                  {resumenTh('proveedor', 'Proveedor')}
                  {resumenTh('ventas', 'Ventas U.')}
                  {resumenTh('ganancia', 'Ganancia Total')}
                  {resumenTh('items', 'Items')}
                </tr>
              </thead>
              <tbody>
                {sortedResumen.map((row) => (
                  <tr key={row.proveedor} className="border-b hover:bg-gray-50">
                    <td className="p-3 text-left">{row.proveedor}</td>
                    <td className="p-3 text-right">{row.ventas}</td>
                    <td className="p-3 text-right font-semibold text-green-600">${row.ganancia.toLocaleString()}</td>
                    <td className="p-3 text-right">{row.items}</td>
                  </tr>
                ))}
                {resumen.size === 0 && (
                  <tr>
                    <td className="p-3 text-center text-gray-500" colSpan={4}>Sin datos para el resumen</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        {/* Productos con más de 1 proveedor */}
        <div className="mt-6">
          <h4 className="text-base font-semibold mb-2">Productos con más de 1 proveedor</h4>
          <div className="overflow-x-auto border rounded-md">
            <table className="w-full min-w-[700px] text-sm">
              <thead>
                <tr className="bg-gray-100">
                  <th className="p-3 text-left">Producto</th>
                  <th className="p-3 text-left">Proveedores</th>
                  <th className="p-3 text-right">Cantidad</th>
                </tr>
              </thead>
              <tbody>
                {(() => {
                  const provs = proveedores || [];
                  const map = new Map(); // productoId -> { nombre, proveedores: [] }
                  for (const pr of provs) {
                    for (const pp of (pr.productos || [])) {
                      if (!pp || pp.productoId == null) continue;
                      const prod = productos.find(p => p.id === pp.productoId);
                      const entry = map.get(pp.productoId) || { nombre: prod?.nombre || `ID ${pp.productoId}`, proveedores: [] };
                      entry.proveedores.push(pr.nombre);
                      map.set(pp.productoId, entry);
                    }
                  }
                  const rowsMore = Array.from(map.entries())
                    .map(([id, v]) => ({ id, nombre: v.nombre, proveedores: Array.from(new Set(v.proveedores)) }))
                    .filter(e => e.proveedores.length > 1)
                    .sort((a,b)=> b.proveedores.length - a.proveedores.length)
                    .slice(0, 100);
                  if (rowsMore.length === 0) {
                    return (
                      <tr>
                        <td className="p-3 text-center text-gray-500" colSpan={3}>No hay productos con múltiples proveedores</td>
                      </tr>
                    );
                  }
                  return rowsMore.map(r => (
                    <tr key={r.id} className="border-b hover:bg-gray-50">
                      <td className="p-3 text-left">{r.nombre}</td>
                      <td className="p-3 text-left">
                        <div className="flex flex-wrap gap-1">
                          {r.proveedores.map(pn => (
                            <span key={pn} className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-700 text-xs border">{pn}</span>
                          ))}
                        </div>
                      </td>
                      <td className="p-3 text-right">{r.proveedores.length}</td>
                    </tr>
                  ));
                })()}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-gray-50 font-sans text-gray-900" style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
      {/* Toasts mejorados */}
      <div 
        className="fixed top-4 right-4 z-50 space-y-2 pointer-events-none"
        role="region"
        aria-label="Notificaciones"
      >
        {toasts.map((t, index) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-lg shadow-lg border bg-white transition-all duration-300 animate-in slide-in-from-right-full fade-in max-w-sm ${
              t.type === 'success' ? 'border-green-400 bg-green-50' : 
              t.type === 'error' ? 'border-red-400 bg-red-50' : 
              t.type === 'warning' ? 'border-yellow-400 bg-yellow-50' : 
              'border-blue-400 bg-blue-50'
            }`}
            style={{ animationDelay: `${index * 50}ms` }}
            role="alert"
          >
            <span className={`flex-shrink-0 w-2.5 h-2.5 rounded-full animate-pulse ${
              t.type === 'success' ? 'bg-green-500' : 
              t.type === 'error' ? 'bg-red-500' : 
              t.type === 'warning' ? 'bg-yellow-500' : 
              'bg-blue-500'
            }`} />
            <span className="text-sm font-medium">{t.message}</span>
          </div>
        ))}
      </div>
      
      {/* Header mejorado */}
      <header className="bg-white border-b border-gray-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 py-3 sm:py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center shadow-md">
                <Package className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-lg sm:text-xl font-bold text-gray-900">El Paso Maxikiosco</h1>
                <p className="text-xs text-gray-500 hidden sm:block">Sistema de Punto de Venta</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs px-2 py-1 bg-blue-50 text-blue-700 rounded-full font-medium border border-blue-200">
                {productos?.length || 0} productos
              </span>
            </div>
          </div>
        </div>
      </header>

      {/* Navegación mejorada */}
      <nav className="bg-white/95 backdrop-blur-sm border-b border-gray-200 p-2 sm:p-3 sticky top-0 z-20 shadow-sm">
        <div className="max-w-7xl mx-auto">
          {/* Nav MOBILE: grid 5 columnas, sin scroll */}
          <div className="block sm:hidden">
            <div className="grid grid-cols-3 min-[360px]:grid-cols-4 gap-1">
              <NavButton page="productos" icon={Package} label="Productos" />
              <NavButton page="estadisticas" icon={TrendingUp} label="Estadísticas" />
              <NavButton page="stock" icon={Box} label="Stock" />
              <NavButton page="historial" icon={BarChart3} label="Historial" />
              <NavButton page="proveedores" icon={Users} label="Proveedores" />
            </div>
          </div>
          {/* Nav DESKTOP/TABLET: barra con scroll suave si hace falta */}
          <div className="hidden sm:block">
            <div className="flex overflow-x-auto pb-0 hide-scrollbar">
              <div className="flex gap-2 sm:gap-3 w-max">
                <NavButton page="productos" icon={Package} label="Productos" />
                <NavButton page="estadisticas" icon={TrendingUp} label="Estadísticas" />
                <NavButton page="stock" icon={Box} label="Stock" />
                <NavButton page="historial" icon={BarChart3} label="Historial" />
                <NavButton page="proveedores" icon={Users} label="Proveedores" />
              </div>
            </div>
          </div>
        </div>
      </nav>
      <style>{`
        .hide-scrollbar::-webkit-scrollbar {
          display: none;
        }
        .hide-scrollbar {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
      `}</style>

      {/* Contenido principal */}
      <main className="max-w-7xl mx-auto p-3 sm:p-4">
        {/* Página Ofertas 
        {currentPage === 'ofertas' && (
          <div className="space-y-4">
            <div className="bg-white p-4 rounded-lg shadow border">
              <div className="flex items-center justify-between">
                <h2 className="text-2xl font-bold text-gray-800">Ofertas</h2>
                <button
                  type="button"
                  className="px-3 py-2 text-sm border rounded-lg bg-white hover:bg-gray-100"
                  onClick={refreshProductos}
                >
                  Recargar
                </button>
              </div>
              <p className="text-sm text-gray-600 mt-1">Activá o editá el precio de oferta. Al desactivar la oferta, el producto vuelve al precio base.</p>
              <div className="mt-3 grid grid-cols-1 md:grid-cols-4 gap-2">
                <div className="flex items-center gap-2">
                  <label className="text-sm text-gray-700 whitespace-nowrap">Ver:</label>
                  <select
                    value={ofertasViewFilter}
                    onChange={(e)=>setOfertasViewFilter(e.target.value)}
                    className="border rounded px-2 py-1 text-sm w-full"
                  >
                    <option value="todas">Todas</option>
                    <option value="activas">Solo activas</option>
                    <option value="sin">Sin oferta</option>
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-sm text-gray-700 whitespace-nowrap">Buscador:</label>
                  <input
                    type="text"
                    value={ofertasSearch}
                    onChange={(e)=>setOfertasSearch(e.target.value)}
                    placeholder="Nombre o código..."
                    className="border rounded px-2 py-1 text-sm w-full"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-sm text-gray-700 whitespace-nowrap">Categoría:</label>
                  <select
                    value={ofertasCategory}
                    onChange={(e)=>setOfertasCategory(e.target.value)}
                    className="border rounded px-2 py-1 text-sm w-full"
                  >
                    <option value="todas">Todas</option>
                    {categoriasOfertas.map(cat => (<option key={cat} value={cat}>{cat}</option>))}
                  </select>
                </div>
              </div>
            </div>
            <div className="bg-white rounded-lg shadow border overflow-x-auto overflow-y-auto max-h-[600px]">
              <div className="flex items-center justify-between p-2">
                <div className="text-xs text-gray-600">Mostrando {ofertasPageSize} por página</div>
                <div className="flex items-center gap-2">
                  <button type="button" className="text-xs px-2 py-1 border rounded" onClick={()=>setOfertasColWidths({})} title="Restablecer anchos">Restablecer anchos</button>
                  <select className="border rounded px-2 py-1 text-xs" value={ofertasPageSize} onChange={(e)=>{ setOfertasPageSize(Number(e.target.value)); setOfertasPage(1); }}>
                    <option value={10}>10</option>
                    <option value={15}>15</option>
                    <option value={30}>30</option>
                  </select>
                  <div className="flex items-center gap-1">
                    <button className="px-2 py-1 border rounded text-xs" onClick={()=>setOfertasPage(p=>Math.max(1,p-1))}>&lt;</button>
                    <span className="text-xs text-gray-700">{ofertasPage}</span>
                    <button className="px-2 py-1 border rounded text-xs" onClick={()=>setOfertasPage(p=>p+1)}>&gt;</button>
                  </div>
                </div>
              </div>
              <table className="w-full min-w-[900px] text-xs sm:text-sm table-fixed">
                <thead className="bg-gray-100">
                  <tr>
                    {ofertasColOrder.map((key) => {
                      const meta = ofertasColMeta[key];
                      const alignCls = meta.align === 'right' ? 'text-right' : meta.align === 'center' ? 'text-center' : 'text-left';
                      return (
                        <th
                          key={key}
                          draggable
                          onDragStart={() => onOfColDragStart(key)}
                          onDragOver={onOfColDragOver}
                          onDrop={() => onOfColDrop(key)}
                          className={`p-2 sm:p-3 ${alignCls} cursor-move select-none whitespace-nowrap relative`}
                          title={meta.label}
                          style={{ width: ofertasColWidths[key] ?? 140, minWidth: ofertasColWidths[key] ?? 140 }}
                        >
                          {meta.label}
                          <span
                            className="absolute top-0 right-0 h-full w-3 cursor-col-resize select-none"
                            onMouseDown={(e)=>{ e.stopPropagation(); onOfResizeStart(key, e.clientX); }}
                            onTouchStart={(e)=>{ e.stopPropagation(); if (e.touches && e.touches[0]) onOfResizeStart(key, e.touches[0].clientX); }}
                            title={`Arrastrar para ajustar ancho de ${meta.label}`}
                          />
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {(productos || [])
                    .filter((p)=>{
                      const q = (ofertasSearch || '').toLowerCase().trim();
                      if (q) {
                        const nombre = (p.nombre || '').toLowerCase();
                        const cod = (p.codigoBarras || '').toLowerCase();
                        if (!nombre.includes(q) && !cod.includes(q)) return false;
                      }
                      if (ofertasCategory !== 'todas' && p.categoria !== ofertasCategory) return false;
                      if (ofertasViewFilter === 'activas') return Boolean(p.ofertaActiva) && p.precioOferta != null;
                      if (ofertasViewFilter === 'sin') return !p.ofertaActiva || p.precioOferta == null;
                      return true;
                    })
                    .slice((ofertasPage-1)*ofertasPageSize, ofertasPage*ofertasPageSize)
                    .map((p) => {
                    const draft = ofertasDraft[p.id] || {};
                    const ofertaActiva = draft.ofertaActiva ?? p.ofertaActiva ?? false;
                    const precioOferta = draft.precioOferta ?? p.precioOferta ?? '';
                    const precioBase = Number(p.precio || 0);
                    const precioEfectivo = ofertaActiva && precioOferta !== '' ? Number(precioOferta) : precioBase;
                    const cells = {
                      producto: (
                        <td className="p-2 sm:p-3 text-left" style={{ width: ofertasColWidths['producto'] ?? 140, minWidth: ofertasColWidths['producto'] ?? 140 }}>
                        <div className="flex items-center gap-2">
                          <span className="font-medium">{p.nombre}</span>
                          {ofertaActiva && <span className="text-[10px] sm:text-xs px-1.5 py-0.5 rounded bg-green-100 text-green-700">Oferta</span>}
                        </div>
                        <div className="text-[11px] text-gray-500">{p.categoria || 'Sin categoría'}</div>
                      </td>
                      ),
                      precio_base: (
                        <td className="p-2 sm:p-3 text-right" style={{ width: ofertasColWidths['precio_base'] ?? 140, minWidth: ofertasColWidths['precio_base'] ?? 140 }}>${precioBase.toLocaleString()}</td>
                      ),
                      oferta_activa: (
                        <td className="p-2 sm:p-3 text-center" style={{ width: ofertasColWidths['oferta_activa'] ?? 140, minWidth: ofertasColWidths['oferta_activa'] ?? 140 }}>
                        <input
                          type="checkbox"
                          checked={Boolean(ofertaActiva)}
                          onChange={(e)=> setOfertasDraft(prev => ({
                            ...prev,
                            [p.id]: { ...prev[p.id], ofertaActiva: e.target.checked }
                          }))}
                        />
                      </td>
                      ),
                      precio_oferta: (
                        <td className="p-2 sm:p-3 text-right" style={{ width: ofertasColWidths['precio_oferta'] ?? 140, minWidth: ofertasColWidths['precio_oferta'] ?? 140 }}>
                        <input
                          type="number"
                          className="border rounded px-2 py-1 w-24 sm:w-28 text-right"
                          value={precioOferta}
                          onChange={(e)=> setOfertasDraft(prev => ({
                            ...prev,
                            [p.id]: { ...prev[p.id], precioOferta: e.target.value }
                          }))}
                          disabled={!ofertaActiva}
                        />
                      </td>
                      ),
                      precio_efectivo: (
                        <td className={`p-2 sm:p-3 text-right font-semibold ${ofertaActiva ? 'text-green-700' : ''}`} style={{ width: ofertasColWidths['precio_efectivo'] ?? 140, minWidth: ofertasColWidths['precio_efectivo'] ?? 140 }}>${precioEfectivo.toLocaleString()}</td>
                      ),
                      acciones: (
                        <td className="p-2 sm:p-3 text-left" style={{ width: ofertasColWidths['acciones'] ?? 140, minWidth: ofertasColWidths['acciones'] ?? 140 }}>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            className="px-2 py-1 bg-green-600 text-white rounded hover:bg-green-700 text-xs"
                            title="Guardar"
                            onClick={async ()=>{
                              try {
                                const patch = {
                                  ofertaActiva: Boolean(ofertaActiva),
                                  precioOferta: ofertaActiva ? Number(precioOferta || 0) : null,
                                };
                                await updateProductoSrv(p.id, patch);
                                setOfertasDraft(prev=>{ const n={...prev}; delete n[p.id]; return n; });
                                await refreshProductos();
                                showToast('Oferta actualizada', 'success');
                              } catch (e) {
                                console.error(e);
                                showToast('No se pudo guardar la oferta', 'error');
                              }
                            }}
                          >Guardar</button>
                          {ofertaActiva && (
                            <button
                              type="button"
                              className="px-2 py-1 bg-gray-200 rounded hover:bg-gray-300 text-xs"
                              title="Quitar oferta"
                              onClick={async ()=>{
                                try {
                                  await updateProductoSrv(p.id, { ofertaActiva: false, precioOferta: null });
                                  setOfertasDraft(prev=>{ const n={...prev}; delete n[p.id]; return n; });
                                  await refreshProductos();
                                  showToast('Oferta desactivada', 'info');
                                } catch (e) {
                                  console.error(e);
                                  showToast('No se pudo desactivar la oferta', 'error');
                                }
                              }}
                            >Quitar</button>
                          )}
                        </div>
                      </td>
                      ),
                    };
                    return (
                      <tr key={p.id} className="border-b hover:bg-gray-50">
                        {ofertasColOrder.map((colKey) => cells[colKey])}
                      </tr>
                    );
                  })}
                  {(!productos || productos.length === 0) && (
                    <tr>
                      <td className="p-3 text-center text-gray-500" colSpan={6}>No hay productos</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
        {/* Página Mercado 
        {currentPage === 'mercado' && (
          <div className="space-y-4">
            <div className="bg-white p-4 rounded-lg shadow border">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-lg font-semibold">Ratoneando</h3>
                <a
                  href="https://ratoneando.ar/"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 px-3 py-2 bg-white border border-gray-300 rounded-lg hover:bg-gray-100"
                  title="Abrir ratoneando.ar en una pestaña nueva"
                >
                  <ExternalLink size={16} />
                  Abrir
                </a>
              </div>
            </div>
            <div className="bg-white rounded-lg shadow border overflow-hidden">
              <iframe
                title="ratoneando"
                src="https://ratoneando.ar/"
                className="w-full"
                style={{ height: '70vh', border: '0' }}
                referrerPolicy="no-referrer"
              />
            </div>

            {/* Comparativa debajo para actualizar precios manualmente 
            <div className="bg-white p-4 rounded-lg shadow border">
              <h3 className="text-lg font-semibold mb-3">Comparativa de Proveedores</h3>
              <ProveedorComparativo proveedores={proveedores || []} productos={productos || []} hideResumen />
            </div>
          </div>
        )}
        {/* Página de Productos */}
        {currentPage === 'productos' && (
          <div>
            <div className="mb-4 sm:mb-6">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-2xl sm:text-3xl font-bold text-gray-800">Productos</h2>
                <button
                  type="button"
                  onClick={() => setShowCartPanel(true)}
                  className="flex md:hidden items-center gap-1.5 px-2 py-2 bg-white border border-gray-300 rounded-lg hover:bg-gray-100"
                  title="Abrir carrito"
                >
                  <ShoppingCart size={18} className="text-gray-700" />
                  <span className="text-sm font-semibold">Carrito</span>
                  <span className="ml-1 inline-flex items-center justify-center min-w-6 h-6 text-xs font-bold bg-gray-900 text-white rounded-full px-2">
                    {carrito.reduce((sum, item) => sum + item.cantidad, 0)}
                  </span>
                </button>
              </div>
              <div className="flex items-center gap-3 mt-2">
                <p className="text-sm text-gray-600">
                  {prodLoading ? 'Cargando...' : `${productos.length} productos cargados`}
                </p>
                {!prodLoading && (
                  <button
                    onClick={() => loadProductosPage(1, prodPageSize)}
                    className="flex items-center gap-1 px-3 py-1 bg-green-500 text-white text-xs rounded hover:bg-green-600"
                    title="Refrescar productos desde el servidor"
                  >
                    <RotateCcw size={14} /> Refrescar
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-2 mt-3 items-center">
                <button
                  onClick={() => setShowDisabledProducts(!showDisabledProducts)}
                  className="flex items-center gap-2 px-4 py-2 bg-gray-200 text-gray-800 rounded-lg hover:bg-gray-300"
                >
                  <Archive size={16} />
                  {showDisabledProducts ? 'Ocultar Desactivados' : 'Ver Desactivados'}
                </button>
                <button
                  onClick={() => setShowAddProduct(true)}
                  className="flex items-center gap-2 px-4 py-2 bg-gray-900 text-white rounded-lg hover:bg-gray-700"
                >
                  <Plus size={16} />
                  Agregar Producto
                </button>
                
                
              </div>
            </div>

            {/* Botón de carrito fijo (solo desktop/tablet) */}
            <button
              type="button"
              onClick={() => setShowCartPanel(true)}
              className={`hidden md:flex items-center gap-2 fixed bottom-4 right-4 z-40 px-4 py-3 bg-gray-900 text-white rounded-full shadow-lg hover:bg-gray-800 ${cartAnimate ? 'animate-bounce ring-2 ring-red-400' : ''}`}
              title="Abrir carrito"
            >
              <ShoppingCart size={20} className="text-white" />
              <span className="text-sm font-semibold">Carrito</span>
              <span className={`ml-1 inline-flex items-center justify-center min-w-6 h-6 text-xs font-bold bg-white text-gray-900 rounded-full px-2 ${cartAnimate ? 'animate-pulse' : ''}`}>
                {carrito.reduce((sum, item) => sum + item.cantidad, 0)}
              </span>
            </button>

            {/* Slide-over Carrito (panel derecho) */}
            {showCartPanel && (
              <>
                <div
                  className="fixed inset-0 bg-black bg-opacity-40 z-40"
                  onClick={() => setShowCartPanel(false)}
                />
                <div className="fixed inset-y-0 right-0 z-50 w-80 sm:w-96 bg-white border-l border-gray-200 shadow-xl flex flex-col">
                  <div className="p-4 flex items-center justify-between border-b">
                    <div className="flex items-center gap-2">
                      <ShoppingCart size={20} className="text-gray-700" />
                      <h3 className="text-lg font-semibold">Carrito</h3>
                    </div>
                    <button className="text-gray-500 hover:text-gray-700" onClick={() => setShowCartPanel(false)}>
                      <X size={22} />
                    </button>
                  </div>
                  <div className="flex-1 overflow-auto p-4">
                    {carrito.length === 0 ? (
                      <p className="text-center text-gray-500">El carrito está vacío</p>
                    ) : (
                      <div className="space-y-3">
                        {carrito.map(item => (
                          <div key={item.id} className="flex items-start gap-3 py-3 border-b">
                            {/* Imagen del producto */}
                            <div className="flex-shrink-0">
                              {item.imagen ? (
                                <img 
                                  src={item.imagen} 
                                  alt={item.nombre}
                                  className="w-12 h-12 object-cover rounded border border-gray-200"
                                  onMouseEnter={() => fetchImagenForProducto(item.id)}
                                  onError={(e) => { e.target.style.display = 'none'; }}
                                />
                              ) : (
                                <div className="w-12 h-12 bg-gray-100 rounded border border-gray-200 flex items-center justify-center" onMouseEnter={() => fetchImagenForProducto(item.id)}>
                                  <Package size={20} className="text-gray-400" />
                                </div>
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <h4 className="font-semibold truncate">{item.nombre}</h4>
                              {!item.pesable ? (
                                <div className="space-y-1">
                                  <p className="text-sm text-gray-600 truncate">Cantidad: {item.cantidad} × ${precioEfectivo100(item).toLocaleString()}</p>
                                  <div className="flex items-center gap-2 text-sm">
                                    <label className="inline-flex items-center gap-2 text-gray-700">
                                      <input
                                        type="checkbox"
                                        checked={Boolean(item.editingPrecio)}
                                        onChange={(e) => {
                                          const checked = e.target.checked;
                                          setCarrito(prev => prev.map(it => it.id === item.id ? { ...it, editingPrecio: checked, // keep customPrecio if exists
                                            customPrecio: checked && (it.customPrecio != null) ? it.customPrecio : it.customPrecio }
                                            : it));
                                        }}
                                      />
                                      <span className="text-xs">Editar precio</span>
                                    </label>
                                    {item.editingPrecio && (
                                      <input
                                        type="number"
                                        min={0}
                                        step={1}
                                        value={item.customPrecio != null ? item.customPrecio : precioEfectivo100(item)}
                                        onChange={(e) => {
                                          const val = e.target.value === '' ? '' : Number(e.target.value);
                                          setCarrito(prev => prev.map(it => it.id === item.id ? { ...it, customPrecio: val } : it));
                                        }}
                                        className="w-40 border rounded px-2 py-1 text-right"
                                      />
                                    )}
                                  </div>
                                </div>
                              ) : (
                                <div className="mt-6 flex flex-col gap-2 text-sm">
                                  <div className="flex items-center gap-2">
                                    <label className="text-gray-600">Gramos:</label>
                                    <input
                                      type="number"
                                      min={1}
                                      step={1}
                                      value={item.gramos || 0}
                                      onChange={(e)=>{
                                        const g = Math.max(1, Number(e.target.value || 0));
                                        setCarrito(prev => prev.map(it => it.id === item.id ? { ...it, gramos: g } : it));
                                      }}
                                      className="w-20 border rounded px-2 py-1 text-right"
                                    />
                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        className="px-2 py-1 border rounded text-xs hover:bg-gray-100"
                                        onClick={()=> setCarrito(prev => prev.map(it => it.id === item.id ? { ...it, gramos: Math.max(1, Number((it.gramos||0)) - 100) } : it))}
                                        title="-100g"
                                      >-100g</button>
                                      {[250,500,1000].map(g => (
                                        <button key={g} type="button" className="px-2 py-1 border rounded text-xs hover:bg-gray-100" onClick={()=>setCarrito(prev => prev.map(it => it.id === item.id ? { ...it, gramos: g } : it))}>{g}g</button>
                                      ))}
                                      <button
                                        type="button"
                                        className="px-2 py-1 border rounded text-xs hover:bg-gray-100"
                                        onClick={()=> setCarrito(prev => prev.map(it => it.id === item.id ? { ...it, gramos: Math.max(1, Number((it.gramos||0)) + 100) } : it))}
                                        title="+100g"
                                      >+100g</button>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-2 text-sm">
                                    <label className="inline-flex items-center gap-2 text-gray-700">
                                      <input
                                        type="checkbox"
                                        checked={Boolean(item.editingPrecio)}
                                        onChange={(e) => {
                                          const checked = e.target.checked;
                                          setCarrito(prev => prev.map(it => it.id === item.id ? { ...it, editingPrecio: checked, customPrecio: checked && (it.customPrecio != null) ? it.customPrecio : it.customPrecio } : it));
                                        }}
                                      />
                                      <span className="text-xs">Editar precio (x100g)</span>
                                    </label>
                                    {item.editingPrecio && (
                                      <input
                                        type="number"
                                        min={0}
                                        step={1}
                                        value={item.customPrecio != null ? item.customPrecio : precioEfectivo100(item)}
                                        onChange={(e) => {
                                          const val = e.target.value === '' ? '' : Number(e.target.value);
                                          setCarrito(prev => prev.map(it => it.id === item.id ? { ...it, customPrecio: val } : it));
                                        }}
                                        className="w-40 border rounded px-2 py-1 text-right"
                                      />
                                    )}
                                  </div>
                                </div>
                              )}
                              <div className="flex items-center justify-between mt-2">
                                <div className="flex items-center gap-3">
                                  {!item.pesable && (
                                    <div className="flex items-center gap-2">
                                      <button onClick={() => setCarrito(carrito.map(i => i.id === item.id ? {...i, cantidad: Math.max(1, i.cantidad - 1)} : i))} className="px-2 py-1 bg-gray-200 rounded text-sm">-</button>
                                      <span className="w-8 text-center text-sm">{item.cantidad}</span>
                                      <button onClick={() => setCarrito(carrito.map(i => i.id === item.id ? {...i, cantidad: i.cantidad + 1} : i))} className="px-2 py-1 bg-gray-200 rounded text-sm">+</button>
                                    </div>
                                  )}
                                  <p className="font-bold whitespace-nowrap">${subtotalItem(item).toLocaleString()}</p>
                                </div>
                                <button onClick={() => quitarDelCarrito(item.id)} className="text-gray-500 hover:text-red-600" title="Quitar">
                                  <Trash2 size={16} />
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  {/* Método de pago y acciones */}
                  <div className="border-t p-4 space-y-3">
                    <div>
                      <label className="block text-sm text-gray-700 mb-1">Método de pago</label>
                      <div className="grid grid-cols-2 gap-2">
                        {[ 
                          { id: 'efectivo', label: 'Efectivo' },
                          { id: 'debito', label: 'Débito' },
                          { id: 'credito', label: 'Crédito' },
                          { id: 'mercado_pago', label: 'Mercado Pago' },
                          { id: 'qr', label: 'QR' },
                          { id: 'transferencia', label: 'Transferencia' },
                        ].map(opt => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setMetodoPago(opt.id)}
                            className={`px-2 py-2 rounded-lg border text-sm ${
                              metodoPago === opt.id
                                ? 'bg-gray-900 text-white border-gray-900'
                                : 'bg-white text-gray-800 border-gray-300 hover:bg-gray-100'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-base font-semibold">Total</span>
                      <span className="text-xl font-bold">${totalCarrito.toLocaleString()}</span>
                    </div>
                    {metodoPago === 'efectivo' && (
                      <div className="space-y-2">
                        <div className="flex items-center gap-2 mb-2">
                          <input
                            type="checkbox"
                            id="abonaJusto"
                            checked={abonaJusto}
                            onChange={(e) => {
                              setAbonaJusto(e.target.checked);
                              if (!e.target.checked) {
                                setEfectivoRecibido('');
                              }
                            }}
                            className="w-4 h-4 text-gray-900 border-gray-300 rounded focus:ring-gray-900"
                          />
                          <label htmlFor="abonaJusto" className="text-sm text-gray-700 cursor-pointer select-none">
                            Abona justo
                          </label>
                        </div>
                        <div>
                          <label className="block text-sm text-gray-700 mb-1">Efectivo recibido</label>
                          <input
                            type="number"
                            min={0}
                            step={1}
                            value={efectivoRecibido}
                            onChange={(e)=> {
                              setEfectivoRecibido(e.target.value);
                              if (abonaJusto && e.target.value !== totalCarrito.toString()) {
                                setAbonaJusto(false);
                              }
                            }}
                            disabled={abonaJusto}
                            className={`w-full border-2 border-black rounded-lg px-3 py-2 text-right focus:outline-none focus:ring-0 ${abonaJusto ? 'bg-gray-100 cursor-not-allowed' : ''}`}
                            placeholder="0"
                          />
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-base">Vuelto</span>
                          <span className={`text-xl font-bold ${Number(efectivoRecibido||0) < totalCarrito ? 'text-red-600' : 'text-emerald-700'}`}>
                            ${Math.max(0, Number(efectivoRecibido||0) - totalCarrito).toLocaleString()}
                          </span>
                        </div>
                      </div>
                    )}
                    <button
                      onClick={async () => { await procesarVenta(); setShowCartPanel(false); }}
                      disabled={isProcessingSale || !metodoPago || carrito.length === 0 || (metodoPago === 'efectivo' && Number(efectivoRecibido||0) < totalCarrito)}
                      className={`w-full py-3 rounded-lg font-semibold ${
                        !isProcessingSale && metodoPago && carrito.length > 0 && (metodoPago !== 'efectivo' || Number(efectivoRecibido||0) >= totalCarrito)
                          ? 'bg-red-600 text-white hover:bg-red-700'
                          : 'bg-gray-300 text-gray-500 cursor-not-allowed'
                      }`}
                    >
                      {isProcessingSale ? 'Procesando…' : (metodoPago ? (metodoPago === 'efectivo' ? (Number(efectivoRecibido||0) >= totalCarrito ? 'Procesar Venta' : 'Efectivo insuficiente') : 'Procesar Venta') : 'Elegí un método de pago')}
                    </button>
                    {/* Botón para imprimir ticket */}
                    <button
                      onClick={printTicket}
                      disabled={carrito.length === 0}
                      className={`w-full py-3 rounded-lg font-semibold border ${carrito.length>0 ? 'bg-white text-gray-800 border-gray-300 hover:bg-gray-100' : 'bg-gray-200 text-gray-500 cursor-not-allowed'}`}
                      title="Imprimir ticket"
                    >
                      Imprimir ticket
                    </button>
                  </div>
                </div>
              </>
            )}

            {/* Formulario para agregar producto */}
            {showAddProduct && (
              <div className="bg-white p-6 rounded-lg shadow-md mb-6">
                <h3 className="text-xl font-semibold mb-4">Nuevo Producto</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  <input
                    type="text"
                    placeholder="Nombre del producto"
                    value={newProduct.nombre}
                    onChange={(e) => setNewProduct({...newProduct, nombre: e.target.value})}
                    className="border rounded-lg px-3 py-2"
                  />
                  <input
                    type="text"
                    placeholder="Código de barras (EAN/UPC)"
                    value={newProduct.codigoBarras}
                    onChange={(e) => setNewProduct({...newProduct, codigoBarras: e.target.value})}
                    className="border rounded-lg px-3 py-2"
                  />
                  <select
                    value={newProduct.categoria}
                    onChange={(e) => setNewProduct({...newProduct, categoria: e.target.value})}
                    className="border rounded-lg px-3 py-2"
                  >
                    {categorias.map(cat => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                  <input
                    type="number"
                    placeholder="Precio"
                    value={newProduct.precio}
                    onChange={(e) => setNewProduct({...newProduct, precio: e.target.value})}
                    className="border rounded-lg px-3 py-2"
                  />
                  <input
                    type="number"
                    placeholder="Stock"
                    value={newProduct.stock}
                    onChange={(e) => setNewProduct({...newProduct, stock: e.target.value})}
                    className="border rounded-lg px-3 py-2"
                  />
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleImageUpload(e, false)}
                    className="border rounded-lg px-3 py-2"
                  />
                  {/* Proveedor (nuevo producto) */}
                  <div className="md:col-span-2 lg:col-span-3 border rounded-lg p-3">
                    <label className="block text-sm font-semibold mb-2">Proveedor</label>
                    <div className="flex flex-wrap items-center gap-2 mb-3">
                      <button
                        type="button"
                        onClick={() => setNewProdProviderMode('existing')}
                        className={`px-3 py-1.5 rounded border text-sm ${newProdProviderMode==='existing' ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-800 border-gray-300'}`}
                      >
                        Proveedor existente
                      </button>
                      <button
                        type="button"
                        onClick={() => setNewProdProviderMode('new')}
                        className={`px-3 py-1.5 rounded border text-sm ${newProdProviderMode==='new' ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-800 border-gray-300'}`}
                      >
                        Nuevo proveedor
                      </button>
                    </div>
                    {newProdProviderMode === 'existing' ? (
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <select
                          value={String(newProdProviderId || '')}
                          onChange={(e)=>{
                            const v = e.target.value === '' ? '' : parseInt(e.target.value, 10);
                            setNewProdProviderId(v);
                          }}
                          className="border rounded-lg px-3 py-2"
                        >
                          <option value="">Seleccionar proveedor...</option>
                          {proveedoresOrdenados.map(p => (
                            <option key={p.id} value={String(p.id)}>{p.nombre}</option>
                          ))}
                        </select>
                        <input
                          type="number"
                          placeholder="Precio proveedor (opcional)"
                          value={newProdPrecioProv}
                          onChange={(e)=>{
                            const v = e.target.value === '' ? '' : parseInt(e.target.value, 10);
                            setNewProdPrecioProv(v);
                          }}
                          className="border rounded-lg px-3 py-2"
                        />
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <input
                          type="text"
                          placeholder="Nombre del nuevo proveedor"
                          value={newProdProviderName}
                          onChange={(e)=>setNewProdProviderName(e.target.value)}
                          className="border rounded-lg px-3 py-2"
                        />
                        <input
                          type="number"
                          placeholder="Precio proveedor (opcional)"
                          value={newProdPrecioProv}
                          onChange={(e)=>setNewProdPrecioProv(e.target.value)}
                          className="border rounded-lg px-3 py-2"
                        />
                      </div>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={agregarProducto}
                      disabled={isAddingProduct}
                      className={`px-4 py-2 rounded-lg text-white ${isAddingProduct ? 'bg-gray-400 cursor-not-allowed' : 'bg-gray-900 hover:bg-gray-700'}`}
                    >
                      {isAddingProduct ? 'Agregando…' : 'Agregar'}
                    </button>
                    <button
                      onClick={() => setShowAddProduct(false)}
                      className="px-4 py-2 bg-gray-200 text-gray-800 rounded-lg hover:bg-gray-300"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Toggle móvil para filtros */}
            <div className="md:hidden mb-3">
              <button
                onClick={() => setShowMobileFilters(v => !v)}
                className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-white border border-gray-300 rounded-lg active:bg-gray-100"
              >
                <Filter size={18} />
                {showMobileFilters ? 'Ocultar filtros' : 'Mostrar filtros'}
              </button>
            </div>

            {/* Toggle Galería | Lista (solo móvil) debajo de 'Mostrar filtros' */}
            <div className="md:hidden mb-4">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleSetVistaGaleria}
                  className={`h-12 rounded-lg border text-base font-medium w-full ${productoVista==='galeria' ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-800 border-gray-300 hover:bg-gray-100'}`}
                  title="Ver como galería"
                >
                  Galería
                </button>
                <button
                  type="button"
                  onClick={handleSetVistaLista}
                  className={`h-12 rounded-lg border text-base font-medium w-full ${productoVista==='lista' ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-800 border-gray-300 hover:bg-gray-100'}`}
                  title="Ver como lista"
                >
                  Lista
                </button>
                
              </div>
            </div>

            {/* Controles de búsqueda y orden */}
            <div className={`bg-white p-3 sm:p-4 rounded-lg border border-gray-200 mb-6 ${showMobileFilters ? '' : 'hidden'} md:block`}>
              {/* Título solo desktop para diferenciar de 'Escanear producto' */}
              <h3 className="hidden md:block text-lg font-semibold text-gray-800 mb-3">Filtros</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {/* Escanear o buscar producto */}
                <div className="md:col-span-3 border-l-4 border-red-500 pl-3">
                  <label className="block text-lg sm:text-xl font-semibold text-red-700 mb-2">Escanear o buscar producto</label>
                  <div className="md:flex md:items-start md:gap-4">
                    <div className="flex-1">
                      <div className="flex gap-2 md:block">
                        <input
                          ref={inputScanRef}
                          type="text"
                          value={codigoScan}
                          onChange={(e) => { const v = e.target.value; setCodigoScan(v); setBusqueda(v); }}
                          onKeyDown={handleScanKeyDown}
                          placeholder="Escaneá el código o escribí el nombre/código; Enter para confirmar escaneo"
                          className="w-full border border-red-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-red-500/30 focus:border-red-500 placeholder:text-red-300"
                        />
                        {/* Botón Buscar solo en mobile */}
                        <button
                          type="button"
                          onClick={() => {
                            const q = (codigoScan || '').trim();
                            if (!q) { try { showToast('Escribí algo para buscar', 'warning'); } catch (e) { console.debug('toast warn failed', e); } return; }
                            setBusqueda(q);
                            try {
                              const el = document.getElementById('busqueda-resultados');
                              if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            } catch (e) { console.debug('scrollIntoView failed', e); }
                          }}
                          className="md:hidden inline-flex items-center justify-center px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 flex-shrink-0"
                          aria-label="Buscar productos"
                        >
                          Buscar
                        </button>
                      </div>
                      <div className="mt-2">
                        <button
                          type="button"
                          onClick={() => { setBusqueda(''); setCodigoScan(''); setFiltroCategoria('todas'); loadProductosPage(1, prodPageSize); }}
                          className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 active:scale-[0.99]"
                          title="Limpiar consulta y recargar"
                        >
                          Limpiar consulta
                        </button>
                      </div>
                    </div>
                  </div>
                  {/* Resultados como cards debajo del botón */}
                  {((busqueda || '').trim() ? (
                    <div id="busqueda-resultados" className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {(() => {
                        try {
                          let items = Array.isArray(productos) ? [...productos] : [];
                          const q = (busqueda || '').toLowerCase().trim();
                          if (q) {
                            items = items.filter(p => matchesQuery(p, q));
                          }
                          // Si estamos en búsqueda, intentar cargar imágenes para los resultados (batch)
                          try {
                            const idsToFetch = items.filter(p => !p.imagen).slice(0, 200).map(p => p.id);
                            if (idsToFetch.length > 0) {
                              // Ejecutar en background sin bloquear el render
                              setTimeout(() => {
                                fetchImagenesForIds(idsToFetch, { batchSize: 100, concurrency: 2 })
                                  .then(map => {
                                    if (!map) return;
                                    setProductos(prev => {
                                      if (!Array.isArray(prev)) return prev;
                                      return prev.map(px => {
                                        if (map[px.id]) return { ...px, imagen: map[px.id] };
                                        return px;
                                      });
                                    });
                                  })
                                  .catch(err => { console.debug('[search] fetchImagenesForIds error', err); });
                              }, 50);
                            }
                          } catch (err) { console.debug('[search] schedule fetch error', err); }
                          if (filtroCategoria && filtroCategoria !== 'todas') {
                            items = items.filter(p => p?.categoria === filtroCategoria);
                          }
                          if (!showDisabledProducts) {
                            items = items.filter(p => p?.activo !== false);
                          }
                          const byNum = (v) => Number(v) || 0;
                          items.sort((a,b) => {
                            switch (ordenProductos) {
                              case 'antiguos': return byNum(a.id) - byNum(b.id);
                              case 'precio_asc': return byNum(a.precio) - byNum(b.precio);
                              case 'precio_desc': return byNum(b.precio) - byNum(a.precio);
                              case 'mas_vendidos': return byNum(b.ventas) - byNum(a.ventas);
                              case 'menos_vendidos': return byNum(a.ventas) - byNum(b.ventas);
                              case 'recientes':
                              default:
                                return byNum(b.id) - byNum(a.id);
                            }
                          });
                          const top = items.slice(0, 3);
                          if (top.length === 0) return <div className="text-sm text-gray-500 col-span-full">Sin resultados</div>;
                          return top.map((p) => {
                            const oferta = Boolean(p?.ofertaActiva) && p?.precioOferta != null;
                            const precioEf = oferta ? Number(p.precioOferta) : Number(p.precio || 0);
                            const precioNoche = Math.round(precioEf * 1.1);
                            const precioLabel = p?.pesable ? `$${precioEf.toLocaleString()} (x100g)` : `$${precioEf.toLocaleString()}`;
                            const estado = p?.activo === false ? 'Inactivo' : 'Activo';
                            const imgUrl = p?.imagen || p?.imageUrl || p?.fotoUrl || p?.foto || p?.urlImagen || p?.img || p?.imagen_url || '';
                            return (
                              <div key={p.id} className="rounded-md border border-gray-200 p-3 bg-white shadow-sm">
                                <div className="flex items-start gap-3">
                                  <div className="w-16 h-16 rounded-md overflow-hidden bg-gray-100 flex-shrink-0">
                                    {imgUrl ? (
                                      <img src={imgUrl} alt={p?.nombre || 'Producto'} className="w-full h-full object-cover" />
                                    ) : (
                                      <div className="w-full h-full grid place-items-center text-gray-400 text-xs">Sin imagen</div>
                                    )}
                                  </div>
                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-start justify-between gap-2">
                                      <div className="min-w-0">
                                        <div className="font-semibold text-gray-900 leading-snug line-clamp-2">{p?.nombre || '—'}</div>
                                        <div className="text-xs text-gray-500 truncate">{p?.categoria || 'Sin categoría'}</div>
                                      </div>
                                      {oferta && <span className="text-[10px] px-1.5 py-0.5 rounded bg-green-100 text-green-700 flex-shrink-0">Oferta</span>}
                                    </div>
                                    <div className="mt-1 text-sm truncate"><span className="text-gray-500">Código:</span> {p?.codigoBarras || '-'}</div>
                                    <div className="mt-1 text-base font-bold">{precioLabel}</div>
                                    <div className="mt-0.5 text-xs text-gray-600">Noche: ${precioNoche.toLocaleString()} (+10%)</div>
                                    <div className="mt-1 text-xs text-gray-600">Stock: {Number(p?.stock || 0)} · Ventas: {Number(p?.ventas || 0)}</div>
                                    <div className="mt-1 text-xs">
                                      <span className={`px-2 py-0.5 rounded ${estado === 'Activo' ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-200 text-gray-700'}`}>{estado}</span>
                                    </div>
                                  </div>
                                </div>
                                <div className="mt-3">
                                  <button
                                    type="button"
                                    className="inline-flex items-center gap-2 px-3 py-2 rounded-md bg-red-600 text-white hover:bg-red-700"
                                    title="Agregar al carrito"
                                    onClick={() => agregarAlCarrito(p)}
                                  >
                                    <ShoppingCart size={16} />
                                    Agregar al carrito
                                  </button>
                                </div>
                              </div>
                            );
                          });
                        } catch {
                          return <div className="text-sm text-gray-500 col-span-full">Sin resultados</div>;
                        }
                      })()}
                    </div>
                  ) : null)}
                </div>
                <div>
                  <label className="block text-xs sm:text-sm font-semibold text-gray-700 mb-1">Categorías</label>
                  <select
                    value={filtroCategoria}
                    onChange={(e) => setFiltroCategoria(e.target.value)}
                    className="w-full border rounded-lg px-3 py-2"
                  >
                    <option value="todas">Todas las categorías</option>
                    {categorias.map(cat => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs sm:text-sm font-semibold text-gray-700 mb-1">Ordenar por</label>
                  <select
                    value={ordenProductos}
                    onChange={(e) => setOrdenProductos(e.target.value)}
                    className="w-full border rounded-lg px-3 py-2"
                  >
                    <option value="recientes">Recién agregados</option>
                    <option value="antiguos">Más antiguos</option>
                    <option value="precio_asc">Menor a mayor precio</option>
                    <option value="precio_desc">Mayor a menor precio</option>
                    <option value="mas_vendidos">Más vendidos</option>
                    <option value="menos_vendidos">Menos vendidos</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Toggle Galería | Lista (solo desktop/tablet) debajo de filtros */}
            <div className="hidden md:block mb-6">
              <div className="grid grid-cols-2 gap-3 max-w-sm">
                <button
                  type="button"
                  onClick={() => setProductoVista('galeria')}
                  className={`h-12 rounded-lg border text-base font-medium w-full ${productoVista==='galeria' ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-800 border-gray-300 hover:bg-gray-100'}`}
                  title="Ver como galería"
                >
                  Galería
                </button>
                <button
                  type="button"
                  onClick={() => setProductoVista('lista')}
                  className={`h-12 rounded-lg border text-base font-medium w-full ${productoVista==='lista' ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-800 border-gray-300 hover:bg-gray-100'}`}
                  title="Ver como lista"
                >
                  Lista
                </button>
                <button
                  onClick={printProductosPDF}
                  className="flex items-center gap-4 px-4 py-2 bg-white border border-gray-300 text-gray-800 rounded-lg hover:bg-gray-100"
                  title="Exportar lista de productos a PDF"
                >
                  <BarChart3 size={16} />
                  Exportar PDF
                </button>
                {/* Paginación removida: se muestran todos los productos */}
                
              </div>
            </div>

            {/* Modal para editar producto */}
            {showEditProduct && editingProduct && (
              <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
                <div className="bg-white p-6 rounded-lg shadow-xl max-w-2xl w-full mx-4">
                  <div className="flex justify-between items-center mb-4">
                    <h3 className="text-xl font-semibold">Editar Producto</h3>
                    <button 
                      onClick={() => setShowEditProduct(false)}
                      className="text-gray-500 hover:text-gray-700"
                    >
                      <X size={24} />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <input
                      type="text"
                      placeholder="Nombre del producto"
                      value={editingProduct.nombre}
                      onChange={(e) => setEditingProduct({...editingProduct, nombre: e.target.value})}
                      className="border rounded-lg px-3 py-2"
                    />
                    <select
                      value={editingProduct.categoria}
                      onChange={(e) => setEditingProduct({...editingProduct, categoria: e.target.value})}
                      className="border rounded-lg px-3 py-2"
                    >
                      {categorias.map(cat => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                    <input
                      type="text"
                      placeholder="Código de barras (EAN/UPC)"
                      value={editingProduct.codigoBarras || ''}
                      onChange={(e) => setEditingProduct({...editingProduct, codigoBarras: e.target.value})}
                      className="border rounded-lg px-3 py-2"
                    />
                    <input
                      type="number"
                      placeholder="Precio base"
                      value={editingProduct.precio}
                      onChange={(e) => setEditingProduct({...editingProduct, precio: e.target.value})}
                      className="border rounded-lg px-3 py-2"
                    />
                    {/* Oferta */}
                    <div className="md:col-span-2 border rounded-lg p-3">
                      <label className="block text-sm font-semibold mb-2">Oferta</label>
                      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
                        <label className="inline-flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={Boolean(editingProduct.ofertaActiva)}
                            onChange={(e)=> setEditingProduct({ ...editingProduct, ofertaActiva: e.target.checked })}
                          />
                          <span>Oferta activa</span>
                        </label>
                        <input
                          type="number"
                          placeholder="Precio oferta"
                          value={editingProduct.precioOferta ?? ''}
                          onChange={(e)=> setEditingProduct({ ...editingProduct, precioOferta: e.target.value })}
                          className="border rounded-lg px-3 py-2 w-40"
                          disabled={!editingProduct.ofertaActiva}
                        />
                        {editingProduct.ofertaActiva && (
                          <span className="text-sm text-gray-600">Precio efectivo: ${Number(editingProduct.precioOferta || editingProduct.precio || 0).toLocaleString()}</span>
                        )}
                      </div>
                    </div>
                    <input
                      type="number"
                      placeholder="Stock"
                      value={editingProduct.stock}
                      onChange={(e) => setEditingProduct({...editingProduct, stock: e.target.value})}
                      className="border rounded-lg px-3 py-2"
                    />
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleImageUpload(e, true)}
                      className="border rounded-lg px-3 py-2 md:col-span-2"
                    />
                    {/* Proveedor (editar producto) */}
                    <div className="md:col-span-2 border rounded-lg p-3">
                      <label className="block text-sm font-semibold mb-2">Proveedor</label>
                      <div className="flex flex-wrap items-center gap-2 mb-3">
                        <button
                          type="button"
                          onClick={() => setEditProdProviderMode('existing')}
                          className={`px-3 py-1.5 rounded border text-sm ${editProdProviderMode==='existing' ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-800 border-gray-300'}`}
                        >
                          Proveedor existente
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditProdProviderMode('new')}
                          className={`px-3 py-1.5 rounded border text-sm ${editProdProviderMode==='new' ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-800 border-gray-300'}`}
                        >
                          Nuevo proveedor
                        </button>
                      </div>
                      {editProdProviderMode === 'existing' ? (
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          <select
                            value={String(editProdProviderId || '')}
                            onChange={(e)=>{
                              const v = e.target.value === '' ? '' : parseInt(e.target.value, 10);
                              setEditProdProviderId(v);
                            }}
                            className="border rounded-lg px-3 py-2"
                          >
                            <option value="">Seleccionar proveedor...</option>
                            {proveedoresOrdenados.map(p => (
                              <option key={p.id} value={String(p.id)}>{p.nombre}</option>
                            ))}
                          </select>
                          <input
                            type="number"
                            placeholder="Precio proveedor (opcional)"
                            value={editProdPrecioProv}
                            onChange={(e)=>{
                              const v = e.target.value === '' ? '' : parseInt(e.target.value, 10);
                              setEditProdPrecioProv(v);
                            }}
                            className="border rounded-lg px-3 py-2"
                          />
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          <input
                            type="text"
                            placeholder="Nombre del nuevo proveedor"
                            value={editProdProviderName}
                            onChange={(e)=>setEditProdProviderName(e.target.value)}
                            className="border rounded-lg px-3 py-2"
                          />
                          <input
                            type="number"
                            placeholder="Precio proveedor (opcional)"
                            value={editProdPrecioProv}
                            onChange={(e)=>setEditProdPrecioProv(e.target.value)}
                            className="border rounded-lg px-3 py-2"
                          />
                        </div>
                      )}
                      {/* Proveedores actuales del producto + Agregar otro proveedor */}
                      {editingProduct && (
                        <div className="mt-4">
                          <label className="block text-sm font-semibold mb-2">Proveedores actuales para este producto</label>
                          <div className="space-y-2">
                            {proveedoresDeProducto(editingProduct.id).map((prov) => {
                              const pp = (prov.productos || []).find(x => x.productoId === editingProduct.id);
                              return (
                                <div key={prov.id} className="flex items-center justify-between p-2 border rounded-md bg-gray-50">
                                  <div className="flex items-center gap-3">
                                    <span className="font-medium">{prov.nombre}</span>
                                    <span className="text-sm text-gray-700">Precio prov.: ${pp?.precioProveedor ?? 0}</span>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => quitarProveedorDeProducto(prov.id, editingProduct.id)}
                                    className="px-2 py-1 bg-red-600 text-white rounded hover:bg-red-700 text-sm"
                                  >
                                    Quitar
                                  </button>
                                </div>
                              );
                            })}
                            {proveedoresDeProducto(editingProduct.id).length === 0 && (
                              <div className="text-sm text-gray-500">Este producto todavía no tiene proveedores asignados.</div>
                            )}
                          </div>

                          {/* Agregar otro proveedor */}
                          <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-3">
                            <select
                              value={String(extraProvId || '')}
                              onChange={(e)=>{
                                const v = e.target.value === '' ? '' : parseInt(e.target.value, 10);
                                setExtraProvId(v);
                              }}
                              className="border rounded-lg px-3 py-2"
                            >
                              <option value="">Agregar otro proveedor...</option>
                              {proveedoresOrdenados
                                .filter(p => !(p.productos || []).some(pp => pp.productoId === editingProduct.id))
                                .map(p => (
                                  <option key={p.id} value={String(p.id)}>{p.nombre}</option>
                                ))}
                            </select>
                            <input
                              type="number"
                              placeholder="Precio proveedor"
                              value={extraProvPrice}
                              onChange={(e)=>{
                                const v = e.target.value === '' ? '' : parseInt(e.target.value, 10);
                                setExtraProvPrice(v);
                              }}
                              className="border rounded-lg px-3 py-2"
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                if (!extraProvId) { showToast('Seleccioná un proveedor', 'error'); return; }
                                try {
                                  await asignarProductoAProveedor(
                                    editingProduct,
                                    'existing',
                                    extraProvId,
                                    '',
                                    extraProvPrice
                                  );
                                  setExtraProvId('');
                                  setExtraProvPrice('');
                                  await refreshProveedores();
                                  showToast('Proveedor agregado para comparar', 'success');
                                } catch (e) {
                                  console.error(e);
                                  showToast('No se pudo agregar el proveedor', 'error');
                                }
                              }}
                              className="px-3 py-2 bg-gray-900 text-white rounded-lg hover:bg-gray-700"
                            >
                              Agregar proveedor
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-2 mt-6">
                        <button
                          onClick={guardarEdicionProducto}
                          disabled={isSavingProductEdit}
                          className={`px-4 py-2 rounded-lg text-white ${isSavingProductEdit ? 'bg-gray-400 cursor-not-allowed' : 'bg-gray-900 hover:bg-gray-700'}`}
                        >
                          {isSavingProductEdit ? 'Guardando…' : 'Guardar Cambios'}
                        </button>
                    <button
                      onClick={() => setShowEditProduct(false)}
                      className="px-4 py-2 bg-gray-200 text-gray-800 rounded-lg hover:bg-gray-300"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              </div>
            )}

            {productoVista === 'galeria' && (
              <div className="bg-transparent rounded-lg mb-6 max-h-[600px] overflow-x-auto overflow-y-auto">
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2 sm:gap-4 md:gap-5 min-w-full md:min-w-[700px]">
                  {productosOrdenados.slice(0, galleryVisibleCount).map(producto => (
                  <div key={producto.id} className={`bg-white rounded-lg border border-gray-200 overflow-hidden transition-all hover:shadow-md hover:-translate-y-1 ${!producto.activo ? 'opacity-60' : ''}`}>
                    <div className="aspect-square overflow-hidden" data-product-id={producto.id} data-has-img={producto.imagen ? 'true' : 'false'}>
                      {producto.imagen ? (
                        <img
                          src={producto.imagen}
                          alt={producto.nombre}
                          loading="lazy"
                          onMouseEnter={() => fetchImagenForProducto(producto.id)}
                          className="w-full h-full object-cover hover:scale-105 transition-transform duration-200"
                          onError={(e) => { e.target.style.display = 'none'; }}
                        />
                      ) : (
                        <div
                          className="w-full h-full bg-gray-100 grid place-items-center text-gray-400 product-image"
                          onMouseEnter={() => fetchImagenForProducto(producto.id)}
                          data-product-id={producto.id}
                          data-has-img="false"
                        >
                          <Package size={30} />
                        </div>
                      )}
                    </div>
                    <div className="p-3 sm:p-4">
                      <h3 className="font-semibold text-sm sm:text-base md:text-lg mb-1 sm:mb-2 line-clamp-2 h-10 sm:h-12 overflow-hidden">{producto.nombre}</h3>
                      <p className="text-xs sm:text-sm text-gray-600 mb-1">{producto.categoria}</p>
                      {/* Toggle pesable directo en galería */}
                      <div className="flex items-center gap-2 text-xs text-gray-700 mb-2">
                        <label className="inline-flex items-center gap-1">
                          <input
                            type="checkbox"
                            checked={Boolean(producto.pesable)}
                            onChange={async (e) => {
                              try {
                                await updateProductoSrv(producto.id, { pesable: e.target.checked });
                                await refreshProductos();
                                showToast(`Pesable ${e.target.checked ? 'activado' : 'desactivado'} para ${producto.nombre}`, 'success');
                              } catch (err) {
                                console.error(err);
                                showToast('No se pudo actualizar "Pesable"', 'error');
                              }
                            }}
                          />
                          <span>Pesable (precio x 100g)</span>
                        </label>
                      </div>
                      <p className="text-base sm:text-lg font-bold text-gray-900 mb-2">
                        {producto.ofertaActiva && producto.precioOferta != null ? (
                          <>
                            ${Number(producto.precioOferta).toLocaleString()} <span className="text-sm text-gray-500 line-through ml-1">${Number(producto.precio || 0).toLocaleString()}</span>
                          </>
                        ) : (
                          <>${Number(producto.precio || 0).toLocaleString()}</>
                        )}
                      </p>
                      {producto.pesable && (
                        <p className="text-[11px] text-gray-600 -mt-1 mb-2">Precio indicado por 100 g</p>
                      )}
                      <div className="flex justify-between items-center text-xs sm:text-sm text-gray-600 mb-3">
                        <span>Stock: {producto.stock}</span>
                        <span>Ventas: {producto.ventas}</span>
                      </div>
                      <div className="flex gap-1 sm:gap-2">
                        {producto.activo ? (
                          <>
                            <button
                              onClick={() => agregarAlCarrito(producto)}
                              disabled={producto.stock === 0}
                              className="flex-1 bg-red-600 text-white text-xs sm:text-sm px-2 sm:px-3 py-1.5 sm:py-2 rounded-md hover:bg-red-700 active:bg-red-800 disabled:bg-gray-300 disabled:text-gray-500 transition-colors"
                            >
                              {producto.stock > 0 ? 'Agregar' : 'Sin Stock'}
                            </button>
                            <button
                              onClick={() => editarProducto(producto)}
                              className="px-2 sm:px-3 py-1.5 sm:py-2 bg-gray-200 text-gray-800 rounded-md hover:bg-gray-300 active:bg-gray-400 transition-colors"
                            >
                              <Edit size={16} />
                            </button>
                            <button
                              onClick={() => eliminarProducto(producto.id)}
                              className="px-2 sm:px-3 py-1.5 sm:py-2 bg-gray-200 text-gray-800 rounded-md hover:bg-red-500 hover:text-white active:bg-red-600 transition-colors"
                            >
                              <Trash2 size={16} />
                            </button>
                          </>
                        ) : (
                          <button
                            onClick={() => reactivarProducto(producto.id)}
                            className="flex-1 bg-gray-200 text-gray-800 text-xs sm:text-sm px-2 sm:px-3 py-1.5 sm:py-2 rounded-md hover:bg-gray-300 active:bg-gray-400 transition-colors flex items-center justify-center gap-1"
                          >
                            <RotateCcw size={14} className="inline" />
                            <span>Reactivar</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                  ))}
                </div>
                {productosOrdenados.length > galleryVisibleCount && (
                  <div className="flex flex-col items-center gap-2 mt-4 p-4 bg-gray-50 rounded-lg">
                    <p className="text-sm text-gray-600">
                      Mostrando {galleryVisibleCount} de {productosOrdenados.length} productos
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setGalleryVisibleCount(c => Math.min(productosOrdenados.length, c + 50))}
                        className="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600 text-sm"
                      >
                        Cargar 50 más
                      </button>
                      <button
                        type="button"
                        onClick={() => setGalleryVisibleCount(productosOrdenados.length)}
                        className="px-4 py-2 bg-gray-600 text-white rounded hover:bg-gray-700 text-sm"
                      >
                        Mostrar todos ({productosOrdenados.length})
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {productoVista === 'lista' && (
              <div className="bg-white rounded-lg border border-gray-200 overflow-x-auto overflow-y-auto max-h-[600px]">
                <div className="px-3 py-2 text-xs text-gray-600 border-b">Precios nocturnos (+10%)</div>
                <table className="min-w-[1000px] text-sm">
                  <thead className="bg-gray-100 text-gray-700">
                    <tr>
                      {columnsOrder.map((key) => {
                        const meta = columnsMeta[key];
                        const alignCls = meta.align === 'right' ? 'text-right' : 'text-left';
                        const sortIndicator = listSortKey===key ? (listSortDir==='asc'?'↑':'↓') : '';
                        // Columna especial: Nombre con ancho ajustable
                        if (key === 'nombre') {
                          return (
                            <th
                              key={key}
                              draggable
                              onDragStart={() => handleColDragStart(key)}
                              onDragOver={handleColDragOver}
                              onDrop={() => handleColDrop(key)}
                              onClick={() => meta.sortable && setListSort(key)}
                              className={`px-3 py-2 ${alignCls} cursor-pointer select-none whitespace-nowrap relative`}
                              title={meta.sortable ? `Ordenar por ${meta.label}` : meta.label}
                              style={{ width: nombreColWidth, minWidth: nombreColWidth }}
                            >
                              {meta.label} {meta.sortable ? sortIndicator : ''}
                              <span
                                className="absolute top-0 right-0 h-full w-2 cursor-col-resize select-none"
                                onMouseDown={(e) => { e.stopPropagation(); onNombreResizeStart(e.clientX); }}
                                onTouchStart={(e) => { e.stopPropagation(); if (e.touches && e.touches[0]) onNombreResizeStart(e.touches[0].clientX); }}
                                title="Arrastrar para ajustar ancho"
                              />
                            </th>
                          );
                        }
                        return (
                          <th
                            key={key}
                            draggable
                            onDragStart={() => handleColDragStart(key)}
                            onDragOver={handleColDragOver}
                            onDrop={() => handleColDrop(key)}
                            onClick={() => meta.sortable && setListSort(key)}
                            className={`px-3 py-2 ${alignCls} cursor-pointer select-none whitespace-nowrap`}
                            title={meta.sortable ? `Ordenar por ${meta.label}` : meta.label}
                            style={{ width: prodColWidths[key] ?? 140, minWidth: prodColWidths[key] ?? 140 }}
                          >
                            <span className="inline-flex items-center gap-1">{meta.label} {meta.sortable ? sortIndicator : ''}</span>
                            <span
                              className="absolute top-0 right-0 h-full w-2 cursor-col-resize select-none"
                              onMouseDown={(e) => { e.stopPropagation(); onColResizeStart('prod', key, e.clientX); }}
                              onTouchStart={(e) => { e.stopPropagation(); if (e.touches && e.touches[0]) onColResizeStart('prod', key, e.touches[0].clientX); }}
                              title={`Arrastrar para ajustar ancho de ${meta.label}`}
                            />
                          </th>
                        );
                      })}
                      <th key="pesable" className="px-3 py-2 text-center cursor-pointer select-none whitespace-nowrap">Pesable</th>
                    </tr>
                  </thead>
                  <tbody>
                    {productosOrdenadosLista.map((p) => {
                      const d = p.creadoEn ? new Date(p.creadoEn) : null;
                      const isEditing = editingRowId === p.id;
                      return (
                        <tr key={p.id} className="border-b hover:bg-gray-50">
                          {columnsOrder.map((key) => {
                            const meta = columnsMeta[key];
                            const alignCls = meta.align === 'right' ? 'text-right' : 'text-left';
                            switch (key) {
                              case 'pesable':
                                return (
                                  <td key={key} className={`px-3 py-2 text-center`}>
                                    {isEditing ? (
                                      <input
                                        type="checkbox"
                                        checked={Boolean(editingRowData.pesable ?? p.pesable)}
                                        onChange={(e)=>setEditingRowData({ ...editingRowData, pesable: e.target.checked })}
                                      />
                                    ) : (p.pesable ? 'Sí' : 'No')}
                                  </td>
                                );
                              case 'id':
                                return <td key={key} className={`px-3 py-2 ${alignCls}`}>{p.id}</td>;
                              case 'nombre':
                                return (
                                  <td key={key} className={`px-3 py-2 ${alignCls}`} style={{ width: nombreColWidth, minWidth: nombreColWidth }}>
                                    {isEditing ? (
                                      <input className="border rounded px-2 py-1 w-full" value={editingRowData.nombre || ''} onChange={(e)=>setEditingRowData({...editingRowData, nombre: e.target.value})} />
                                    ) : p.nombre}
                                  </td>
                                );
                              case 'categoria':
                                return (
                                  <td key={key} className={`px-3 py-2 ${alignCls}`}>
                                    {isEditing ? (
                                      <select className="border rounded px-2 py-1 w-full" value={editingRowData.categoria || ''} onChange={(e)=>setEditingRowData({...editingRowData, categoria: e.target.value})}>
                                        {categorias.map(cat => (<option key={cat} value={cat}>{cat}</option>))}
                                      </select>
                                    ) : p.categoria}
                                  </td>
                                );
                              case 'proveedor': {
                                const prov = (proveedores || []).find(pr => (pr.productos || []).some(pp => pp.productoId === p.id));
                                return (
                                  <td key={key} className={`px-3 py-2 ${alignCls}`}>
                                    {prov?.nombre || '-'}
                                  </td>
                                );
                              }
                              case 'precio': {
                                const tieneOferta = Boolean(p.ofertaActiva) && p.precioOferta != null;
                                const precioBase = Number(p.precio || 0);
                                const precioMostrar = tieneOferta ? Number(p.precioOferta) : precioBase;
                                return (
                                  <td key={key} className={`px-3 py-2 ${alignCls}`}>
                                    {isEditing ? (
                                      <input type="number" className="border rounded px-2 py-1 w-24 text-right" value={editingRowData.precio ?? p.precio} onChange={(e)=>setEditingRowData({...editingRowData, precio: e.target.value})} />
                                    ) : (
                                      <span className="font-semibold">
                                        ${precioMostrar.toLocaleString()} {tieneOferta && (
                                          <span className="text-xs text-gray-500 line-through ml-1">${precioBase.toLocaleString()}</span>
                                        )}
                                      </span>
                                    )}
                                  </td>
                                );
                              }
                              case 'precio_noche': {
                                const tieneOferta = Boolean(p.ofertaActiva) && p.precioOferta != null;
                                const base = tieneOferta ? Number(p.precioOferta) : Number(p.precio || 0);
                                const night = Math.round(base * 1.1);
                                return (
                                  <td key={key} className={`px-3 py-2 ${alignCls}`}>
                                    ${night.toLocaleString()} <span className="text-xs text-gray-500">(+10%)</span>
                                  </td>
                                );
                              }
                              case 'stock':
                                return (
                                  <td key={key} className={`px-3 py-2 ${alignCls}`}>
                                    {isEditing ? (
                                      <input type="number" className="border rounded px-2 py-1 w-20 text-right" value={editingRowData.stock ?? p.stock} onChange={(e)=>setEditingRowData({...editingRowData, stock: e.target.value})} />
                                    ) : p.stock}
                                  </td>
                                );
                              case 'ventas':
                                return <td key={key} className={`px-3 py-2 ${alignCls}`}>{p.ventas}</td>;
                              case 'codigoBarras':
                                return (
                                  <td key={key} className={`px-3 py-2 ${alignCls}`}>
                                    {isEditing ? (
                                      <input className="border rounded px-2 py-1 w-full" value={editingRowData.codigoBarras ?? (p.codigoBarras || '')} onChange={(e)=>setEditingRowData({...editingRowData, codigoBarras: e.target.value})} />
                                    ) : (p.codigoBarras || '-')}
                                  </td>
                                );
                              case 'activo':
                                return <td key={key} className={`px-3 py-2 ${alignCls}`}>{p.activo ? 'Activo' : 'Inactivo'}</td>;
                              case 'creadoEn':
                                return <td key={key} className={`px-3 py-2 ${alignCls}`}>{d ? d.toLocaleDateString('es-AR') : '-'}</td>;
                              case 'acciones':
                                return (
                                  <td key={key} className={`px-3 py-2 ${alignCls}`}>
                                    <div className="flex items-center gap-2">
                                      {!isEditing ? (
                                        <>
                                          {p.activo && (
                                            <button
                                              onClick={() => agregarAlCarrito(p)}
                                              disabled={p.stock === 0}
                                              className="px-2 py-1 bg-red-600 text-white rounded hover:bg-red-700 disabled:bg-gray-300 disabled:text-gray-500"
                                              title={p.stock > 0 ? 'Agregar al carrito' : 'Sin stock'}
                                            >
                                              <ShoppingCart size={14} />
                                            </button>
                                          )}
                                          <button
                                            onClick={() => { setEditingRowId(p.id); setEditingRowData({ nombre: p.nombre, categoria: p.categoria, precio: p.precio, stock: p.stock, codigoBarras: p.codigoBarras || '' }); }}
                                            className="px-2 py-1 bg-gray-200 rounded hover:bg-gray-300"
                                            title="Editar inline"
                                          >
                                            <Edit size={14} />
                                          </button>
                                          {p.activo ? (
                                            <button
                                              onClick={() => eliminarProducto(p.id)}
                                              className="px-2 py-1 bg-gray-200 rounded hover:bg-red-600"
                                              title="Desactivar"
                                            >
                                              <Trash2 size={14} />
                                            </button>
                                          ) : (
                                            <button
                                              onClick={() => reactivarProducto(p.id)}
                                              className="px-2 py-1 bg-gray-200 rounded hover:bg-gray-300"
                                              title="Reactivar"
                                            >
                                              <RotateCcw size={14} />
                                            </button>
                                          )}
                                        </>
                                      ) : (
                                        <>
                                          <button
                                            onClick={async () => {
                                              try {
                                                await updateProductoSrv(p.id, {
                                                  nombre: editingRowData.nombre,
                                                  categoria: editingRowData.categoria,
                                                  precio: editingRowData.precio,
                                                  stock: editingRowData.stock,
                                                  codigoBarras: editingRowData.codigoBarras,
                                                  pesable: Boolean(editingRowData.pesable ?? p.pesable),
                                                });
                                                setEditingRowId(null);
                                                setEditingRowData({});
                                                await refreshProductos();
                                                showToast('Producto actualizado', 'success');
                                              } catch (e) {
                                                console.error(e);
                                                showToast('Error al actualizar', 'error');
                                              }
                                            }}
                                            className="px-2 py-1 bg-green-600 text-white rounded hover:bg-green-700"
                                            title="Guardar"
                                          >
                                            Guardar
                                          </button>
                                          <button
                                            onClick={() => { setEditingRowId(null); setEditingRowData({}); }}
                                            className="px-2 py-1 bg-gray-200 rounded hover:bg-gray-300"
                                            title="Cancelar"
                                          >
                                            Cancelar
                                          </button>
                                        </>
                                      )}
                                    </div>
                                  </td>
                                );
                              default:
                                return <td key={key} className={`px-3 py-2 ${alignCls}`}>-</td>;
                            }
                          })}
                          {/* Columna extra: Pesable (alineada con el TH agregado) */}
                          <td className="px-3 py-2 text-center">
                            {isEditing ? (
                              <input
                                type="checkbox"
                                checked={Boolean(editingRowData.pesable ?? p.pesable)}
                                onChange={(e)=>setEditingRowData({ ...editingRowData, pesable: e.target.checked })}
                              />
                            ) : (p.pesable ? 'Sí' : 'No')}
                          </td>
                        </tr>
                      );
                    })}
                    {productosOrdenadosLista.length === 0 && (
                      <tr>
                        <td className="px-3 py-6 text-center text-gray-500" colSpan={columnsOrder.length + 1}>Sin productos</td>
                        <td className="px-3 py-6 text-center text-gray-500" colSpan={columnsOrder.length}>Sin productos</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Página del Carrito */}
        {currentPage === 'carrito' && (
          <div>
            <h2 className="text-3xl font-bold text-gray-800 mb-6">Carrito de Compras</h2>
            {carrito.length === 0 ? (
              <p className="text-center text-gray-500 text-lg">El carrito está vacío</p>
            ) : (
              <div className="bg-white rounded-lg shadow-md p-6">
                {carrito.map(item => (
                  <div key={item.id} className="flex justify-between items-center py-4 border-b gap-4">
                    {/* Imagen del producto */}
                    <div className="flex-shrink-0">
                      {item.imagen ? (
                        <img 
                          src={item.imagen} 
                          alt={item.nombre}
                          className="w-16 h-16 object-cover rounded border border-gray-200"
                          onMouseEnter={() => fetchImagenForProducto(item.id)}
                          onError={(e) => { e.target.style.display = 'none'; }}
                        />
                      ) : (
                        <div className="w-16 h-16 bg-gray-100 rounded border border-gray-200 flex items-center justify-center" onMouseEnter={() => fetchImagenForProducto(item.id)}>
                          <Package size={24} className="text-gray-400" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="font-semibold truncate">{item.nombre}</h3>
                      {!item.pesable ? (
                        <p className="text-gray-600 text-sm">Cantidad: {item.cantidad} × ${precioEfectivo100(item).toLocaleString()}</p>
                      ) : (
                        <div className="mt-1 flex items-center gap-2 text-sm">
                          <label className="text-gray-600">Gramos:</label>
                          <input
                            type="number"
                            min={1}
                            step={1}
                            value={item.gramos || 0}
                            onChange={(e)=>{
                              const g = Math.max(1, Number(e.target.value || 0));
                              setCarrito(prev => prev.map(it => it.id === item.id ? { ...it, gramos: g } : it));
                            }}
                            className="w-24 border rounded px-2 py-1 text-right"
                          />
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              className="px-2 py-1 border rounded text-xs hover:bg-gray-100"
                              onClick={()=> setCarrito(prev => prev.map(it => it.id === item.id ? { ...it, gramos: Math.max(1, Number((it.gramos||0)) - 100) } : it))}
                              title="-100g"
                            >-100g</button>
                            {[250,500,1000].map(g => (
                              <button key={g} type="button" className="px-2 py-1 border rounded text-xs hover:bg-gray-100" onClick={()=>setCarrito(prev => prev.map(it => it.id === item.id ? { ...it, gramos: g } : it))}>{g}g</button>
                            ))}
                            <button
                              type="button"
                              className="px-2 py-1 border rounded text-xs hover:bg-gray-100"
                              onClick={()=> setCarrito(prev => prev.map(it => it.id === item.id ? { ...it, gramos: Math.max(1, Number((it.gramos||0)) + 100) } : it))}
                              title="+100g"
                            >+100g</button>
                          </div>
                          <span className="text-gray-500">${precioEfectivo100(item).toLocaleString()} cada 100g</span>
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-6">
                      {!item.pesable && (
                        <div className="flex items-center gap-2">
                          <button onClick={() => setCarrito(carrito.map(i => i.id === item.id ? {...i, cantidad: Math.max(1, i.cantidad - 1)} : i))} className="px-2 py-1 bg-gray-200 rounded">-</button>
                          <span className="w-8 text-center">{item.cantidad}</span>
                          <button onClick={() => setCarrito(carrito.map(i => i.id === item.id ? {...i, cantidad: i.cantidad + 1} : i))} className="px-2 py-1 bg-gray-200 rounded">+</button>
                        </div>
                      )}
                      <p className="font-bold">${subtotalItem(item).toLocaleString()}</p>
                      <button
                        onClick={() => quitarDelCarrito(item.id)}
                        className="text-gray-500 hover:text-red-600"
                      >
                        <Trash2 size={18} />
                      </button>
                    </div>
                  </div>
                ))}
                {/* Método de pago */}
                <div className="mt-6">
                  <h3 className="text-lg font-semibold mb-3">Método de pago</h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {[
                      { id: 'efectivo', label: 'Efectivo' },
                      { id: 'debito', label: 'Tarjeta Débito' },
                      { id: 'credito', label: 'Tarjeta Crédito' },
                      { id: 'mercado_pago', label: 'Mercado Pago' },
                      { id: 'qr', label: 'QR' },
                      { id: 'transferencia', label: 'Transferencia' },
                    ].map(opt => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setMetodoPago(opt.id)}
                        className={`px-3 py-2 rounded-lg border text-sm ${
                          metodoPago === opt.id
                            ? 'bg-gray-900 text-white border-gray-900'
                            : 'bg-white text-gray-800 border-gray-300 hover:bg-gray-100'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="mt-6 pt-4 border-t">
                  <div className="flex justify-between items-center mb-4">
                    <span className="text-xl font-bold">Total</span>
                    <span className="text-xl font-bold">${carrito.reduce((sum, item) => sum + subtotalItem(item), 0).toLocaleString()}</span>
                  </div>
                  <button
                    onClick={async () => { await procesarVenta(); setShowCartPanel(false); }}
                    disabled={!metodoPago || carrito.length === 0}
                    className={`w-full py-3 rounded-lg font-semibold ${
                      metodoPago && carrito.length > 0
                        ? 'bg-gray-900 text-white hover:bg-gray-700'
                        : 'bg-gray-300 text-gray-500 cursor-not-allowed'
                    }`}
                  >
                    {metodoPago ? 'Procesar Venta' : 'Elegí un método de pago'}
                  </button>
                  {/* Botón para imprimir ticket */}
                  <button
                    onClick={printTicket}
                    disabled={carrito.length === 0}
                    className={`w-full py-3 rounded-lg font-semibold border ${carrito.length>0 ? 'bg-white text-gray-800 border-gray-300 hover:bg-gray-100' : 'bg-gray-200 text-gray-500 cursor-not-allowed'}`}
                    title="Imprimir ticket"
                  >
                    Imprimir ticket
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Página de Historial */}
        {currentPage === 'historial' && (
          <div>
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
                {loadingFullVentas ? (
                  <>
                    <button
                      type="button"
                      onClick={cancelarCargarTodasVentas}
                      className="px-3 py-2 text-sm bg-yellow-500 text-white rounded-lg hover:bg-yellow-600"
                      title="Cancelar carga de todas las ventas"
                    >
                      Cancelar carga
                    </button>
                    <div className="text-sm text-gray-600 ml-2">
                      Cargando todas las ventas: página {ventasLoadProgress?.page || 0}, recolectadas {ventasLoadProgress?.collected || 0}
                    </div>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => cargarTodasVentas({ pageSize: 1000 })}
                    className="px-3 py-2 text-sm bg-green-600 text-white rounded-lg hover:bg-green-700"
                    title="Cargar todas las ventas"
                  >
                    Cargar todas las ventas
                  </button>
                )}
                {deletingAllVentas ? (
                  <>
                    <button
                      type="button"
                      onClick={cancelarEliminarTodasVentas}
                      className="px-3 py-2 text-sm bg-yellow-500 text-white rounded-lg hover:bg-yellow-600"
                      title="Cancelar eliminación de ventas"
                    >
                      Cancelar eliminación
                    </button>
                    <div className="text-sm text-gray-600 ml-2">
                      Eliminando ventas: procesadas {deleteVentasProgress?.processed || 0}, eliminadas {deleteVentasProgress?.deleted || 0}, errores {deleteVentasProgress?.errors || 0}
                    </div>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowDeleteAllModal(true)}
                    className="px-3 py-2 text-sm bg-red-600 text-white rounded-lg hover:bg-red-700"
                    title="Eliminar todas las ventas"
                  >
                    Eliminar todas las ventas
                  </button>
                )}
              </div>
            </div>

            {/* Controles de filtros para Historial */}
            <div className="bg-white p-3 rounded-lg border mb-4">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
                  <div className="relative">
                    <label className="text-sm text-gray-700 font-medium">Producto</label>
                    <input
                      type="text"
                      placeholder="Escribir nombre de producto..."
                      value={filtroProductoNombre || ''}
                      onChange={(e) => {
                        const v = e.target.value;
                        setFiltroProductoNombre(v);
                        // debounce suggestions
                        try { if (suggestionDebounceRef.current) clearTimeout(suggestionDebounceRef.current); } catch(_){}
                        suggestionDebounceRef.current = setTimeout(() => {
                          const q = normalizeTxt(v || '');
                          if (!q) { setProductSuggestions([]); setShowSuggestions(false); return; }
                          const s = (productos || []).filter(p => normalizeTxt(p?.nombre || '').includes(q)).slice(0, 10).map(p => p.nombre);
                          setProductSuggestions(s);
                          setSuggestionIndex(-1);
                          setShowSuggestions(s.length > 0);
                        }, 160);
                      }}
                      onKeyDown={(e) => {
                        if (!showSuggestions) return;
                        if (e.key === 'ArrowDown') {
                          e.preventDefault();
                          setSuggestionIndex(i => Math.min((productSuggestions?.length || 1) - 1, Math.max(0, i + 1)));
                        } else if (e.key === 'ArrowUp') {
                          e.preventDefault();
                          setSuggestionIndex(i => Math.max(0, i - 1));
                        } else if (e.key === 'Enter') {
                          if (suggestionIndex >= 0 && productSuggestions && productSuggestions[suggestionIndex]) {
                            setFiltroProductoNombre(productSuggestions[suggestionIndex]);
                            setShowSuggestions(false);
                          }
                        } else if (e.key === 'Escape') {
                          setShowSuggestions(false);
                        }
                      }}
                      onBlur={() => { setTimeout(() => setShowSuggestions(false), 150); }}
                      onFocus={() => { if (productSuggestions && productSuggestions.length > 0) setShowSuggestions(true); }}
                      className="w-full border rounded px-2 py-1"
                    />
                    {showSuggestions && productSuggestions && productSuggestions.length > 0 && (
                      <ul className="absolute z-50 left-0 right-0 bg-white border rounded mt-1 max-h-48 overflow-auto shadow-lg">
                        {productSuggestions.map((sug, idx) => (
                          <li
                            key={sug + idx}
                            onMouseDown={(ev) => { ev.preventDefault(); setFiltroProductoNombre(sug); setShowSuggestions(false); }}
                            className={`px-3 py-2 cursor-pointer hover:bg-gray-100 ${idx === suggestionIndex ? 'bg-gray-100' : ''}`}
                          >
                            {sug}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                <div>
                  <label className="text-sm text-gray-700 font-medium">Hora desde</label>
                  <input type="number" min="0" max="23" value={horaDesde == null ? '' : horaDesde} onChange={(e) => setHoraDesde(e.target.value === '' ? null : Number(e.target.value))} className="w-full border rounded px-2 py-1" />
                </div>

                <div>
                  <label className="text-sm text-gray-700 font-medium">Hora hasta</label>
                  <input type="number" min="0" max="23" value={horaHasta == null ? '' : horaHasta} onChange={(e) => setHoraHasta(e.target.value === '' ? null : Number(e.target.value))} className="w-full border rounded px-2 py-1" />
                </div>

                <div>
                  <label className="text-sm text-gray-700 font-medium">Tipo transacción</label>
                  <select value={filtroTransaccion || 'todos'} onChange={(e) => setFiltroTransaccion(e.target.value)} className="w-full border rounded px-2 py-1">
                    <option value="todos">Todos</option>
                    <option value="venta">Venta</option>
                    <option value="anulacion">Anulación</option>
                    <option value="devolucion">Devolución</option>
                  </select>
                </div>
              </div>
              <div className="mt-3 flex items-center gap-2">
                <button type="button" onClick={() => { setVentas([]); setVentasPage(1); refreshVentas(); }} className="px-3 py-2 bg-gray-200 rounded">Aplicar filtros</button>
                <button type="button" onClick={() => { setHoraDesde(null); setHoraHasta(null); setFiltroTransaccion('todos'); setFiltroProductoNombre(''); clearGlobalVentasSearch(); refreshVentas(); }} className="px-3 py-2 bg-white border rounded">Limpiar filtros</button>
                <button type="button" onClick={() => startGlobalVentasSearch()} disabled={loadingAllVentas} className="px-3 py-2 bg-blue-600 text-white rounded hover:bg-blue-700">
                  {loadingAllVentas ? 'Buscando...' : 'Buscar en todas las ventas (mostrar 20)'}
                </button>
                <div className="text-sm text-gray-500 ml-auto">
                  {ventasFilteredAll != null ? (
                    <span>Mostrando {Math.min(ventasDisplayedCount, ventasFilteredAll.length)} de {ventasFilteredAll.length} coincidencias encontradas</span>
                  ) : (
                    <span>Mostrando {ventasFiltradas.length} de {ventas.length} ventas cargadas</span>
                  )}
                </div>
              </div>
              {ventasFilteredAll != null && ventasFilteredAll.length > ventasDisplayedCount && (
                <div className="mt-2">
                  <button type="button" onClick={() => setVentasDisplayedCount(c => c + 20)} className="px-3 py-2 bg-white border rounded">Mostrar más coincidencias</button>
                  <button type="button" onClick={() => clearGlobalVentasSearch()} className="px-3 py-2 ml-2 bg-white border rounded">Cerrar búsqueda global</button>
                </div>
              )}
            </div>

            <div className="bg-white rounded-lg border overflow-hidden">
              <div className="divide-y">
                {((ventasFilteredAll != null ? ventasFilteredAll : (ventas || [])) || []).length === 0 && (
                  <div className="p-6 text-gray-500">
                    No hay ventas registradas.
                  </div>
                )}
                {((ventasFilteredAll != null ? ventasFilteredAll : (ventas || [])) || [])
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
            {ventasHasMore && (
              <div className="mt-4 flex justify-center">
                <button
                  type="button"
                  onClick={loadMoreVentas}
                  disabled={ventasLoading}
                  className={`px-4 py-2 rounded-lg ${ventasLoading ? 'bg-gray-300 text-gray-600 cursor-not-allowed' : 'bg-white text-gray-800 border border-gray-300 hover:bg-gray-50'}`}
                >
                  {ventasLoading ? 'Cargando...' : 'Cargar más ventas'}
                </button>
              </div>
            )}
          </div>
        )}

  {/* Página de Estadísticas */}
        {currentPage === 'estadisticas' && (
          <div>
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
                    <option value="ayer">Ayer</option>
                    <option value="semana">Últimos 7 días</option>
                    <option value="mes_actual">Mes actual</option>
                    <option value="anio_actual">Año actual</option>
                    <option value="mes">Mes específico</option>
                    <option value="rango">Rango personalizado</option>
                  </select>
                </div>
                <div className="flex items-center justify-end">
                  <div className="flex items-center">
                    <button
                      type="button"
                      onClick={() => {
                        setFiltroMetodoPago('todos');
                        setFiltroFechaTipo('todos');
                        setFiltroMes(now.getMonth());
                        setFiltroAnio(now.getFullYear());
                        setRangoInicio('');
                        setRangoFin('');
                        try {
                          localStorage.removeItem('filtroMetodoPago');
                          localStorage.removeItem('filtroFechaTipo');
                          localStorage.removeItem('filtroMes');
                          localStorage.removeItem('filtroAnio');
                          localStorage.removeItem('rangoInicio');
                          localStorage.removeItem('rangoFin');
                        } catch (err) {
                          // ignore storage access errors
                          void err;
                        }
                      }}
                      className="px-4 py-2 bg-gray-200 text-gray-800 rounded-lg hover:bg-gray-300"
                      title="Restablecer todos los filtros de ventas"
                    >
                      Reiniciar filtros
                    </button>

                    <button
                      type="button"
                      onClick={generateStatsPDF}
                      className="ml-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                      title="Descargar estadísticas (PDF) con filtros aplicados"
                    >
                      Descargar estadísticas (PDF)
                    </button>
                  </div>
                </div>
                {filtroFechaTipo === 'mes' && (
                  <div className="grid grid-cols-2 gap-2">
                    <select value={filtroMes} onChange={(e)=>setFiltroMes(parseInt(e.target.value))} className="border rounded-lg px-3 py-2">
                      {Array.from({length:12}).map((_,i)=>(
                        <option key={i} value={i}>{new Date(2000,i,1).toLocaleString('es-AR',{month:'long'})}</option>
                      ))}
                    </select>
                    <input type="number" value={filtroAnio} onChange={(e)=>setFiltroAnio(parseInt(e.target.value)||now.getFullYear())} className="border rounded-lg px-3 py-2" placeholder="Año" />
                  </div>
                )}
                {filtroFechaTipo === 'rango' && (
                  <div className="grid grid-cols-2 gap-2">
                    <input type="date" value={rangoInicio} onChange={(e)=>setRangoInicio(e.target.value)} className="border rounded-lg px-3 py-2" />
                    <input type="date" value={rangoFin} onChange={(e)=>setRangoFin(e.target.value)} className="border rounded-lg px-3 py-2" />
                  </div>
                )}
              </div>
            </div>
            
            {/* Estadísticas principales */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
              <div className="bg-white p-6 rounded-lg border border-gray-200">
                <div className="flex items-center gap-4">
                  <div className="p-3 bg-gray-100 rounded-full">
                    <DollarSign className="text-gray-600" size={24} />
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Ventas Totales</p>
                    <p className="text-2xl font-bold text-gray-900">${totalVentas}</p>
                  </div>
                </div>
              </div>
              
              <div className="bg-white p-6 rounded-lg border border-gray-200">
                <div className="flex items-center gap-4">
                  <div className="p-3 bg-gray-100 rounded-full">
                    <Calendar className="text-gray-600" size={24} />
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Ventas Hoy</p>
                    <p className="text-2xl font-bold text-gray-900">${ventasHoy}</p>
                  </div>
                </div>
              </div>
              
              <div className="bg-white p-6 rounded-lg border border-gray-200">
                <div className="flex items-center gap-4">
                  <div className="p-3 bg-gray-100 rounded-full">
                    <BarChart3 className="text-gray-600" size={24} />
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Promedio Diario</p>
                    <p className="text-2xl font-bold text-gray-900">${promedioVentaDiaria.toFixed(0)}</p>
                  </div>
                </div>
              </div>

              <div className="bg-white p-6 rounded-lg border border-gray-200">
                <div className="flex items-center gap-4">
                      <button type="button" onClick={() => setCurrentPage('stock')} className="flex items-center gap-4 w-full text-left" title="Ir a Stock">
                        <div className="p-3 bg-yellow-100 rounded-full">
                          <AlertCircle className="text-yellow-600" size={24} />
                        </div>
                        <div>
                          <p className="text-sm text-gray-600">Alerta Stock (1 unidad)</p>
                          <p className="text-2xl font-bold text-yellow-600">{productosStockBajo}</p>
                        </div>
                      </button>
                </div>
              </div>
            </div>

            {/* Días con más ventas y Top 5 horas */}
            <div className="bg-white p-6 rounded-lg border border-gray-200 mb-8">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div className="p-3 bg-gray-100 rounded-full">
                    <TrendingUp className="text-gray-600" size={20} />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-gray-800">Días con más ventas y Top 5 horarios</h3>
                    <p className="text-xs text-gray-600">Ordenado por {topHoursMetric === 'importe' ? 'importe total' : 'cantidad de transacciones'}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-sm text-gray-700">Métrica:</label>
                  <div className="inline-flex rounded-md overflow-hidden border">
                    <button type="button" onClick={()=>setTopHoursMetric('importe')} className={`px-3 py-1 text-sm ${topHoursMetric==='importe' ? 'bg-gray-900 text-white' : 'bg-white text-gray-800'}`}>Importe</button>
                    <button type="button" onClick={()=>setTopHoursMetric('transacciones')} className={`px-3 py-1 text-sm ${topHoursMetric==='transacciones' ? 'bg-gray-900 text-white' : 'bg-white text-gray-800'}`}>Transacciones</button>
                  </div>
                </div>
              </div>
              {topDaysWithTopHours.length === 0 ? (
                <div className="text-sm text-gray-500">No hay datos suficientes para este período.</div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {topDaysWithTopHours.map(day => (
                    <div key={day.key} className="border rounded-lg p-4 bg-gray-50">
                      <div className="flex items-center justify-between mb-2">
                        <div className="font-semibold text-gray-800">{day.dateLabel}</div>
                        <div className="text-sm font-bold text-green-700">
                          {topHoursMetric === 'importe' ? `$${day.total.toLocaleString()}` : `${day.count} transacciones`}
                        </div>
                      </div>
                      <div className="text-xs text-gray-600 mb-2">{topHoursMetric === 'importe' ? `Transacciones: ${day.count}` : `Importe total: $${day.total.toLocaleString()}`}</div>
                      <div className="space-y-1">
                        {day.topHours.map(h => (
                          <div key={h.hour} className="flex items-center justify-between text-sm bg-white p-2 rounded border">
                            <span className="text-gray-700">{String(h.hour).padStart(2,'0')}:00–{String((h.hour+1)%24).padStart(2,'0')}:00</span>
                            <span className="font-semibold text-gray-900">
                              {topHoursMetric === 'importe' ? `$${h.total.toLocaleString()}` : `${h.count} trx`}
                              <span className="text-xs text-gray-500">{topHoursMetric === 'importe' ? ` (${h.count})` : ` ($${h.total.toLocaleString()})`}</span>
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Top 4 horarios con más ventas */}
            <div className="bg-white p-6 rounded-lg border border-gray-200 mb-8">
              <div className="flex items-center gap-4 mb-3">
                <div className="p-3 bg-gray-100 rounded-full">
                  <BarChart3 className="text-gray-600" size={24} />
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-gray-800">Top 4 horarios con más ventas</h3>
                  <p className="text-xs text-gray-600">Basado en el importe total vendido</p>
                </div>
              </div>
              {topHorasVentas.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {topHorasVentas.map((h) => (
                    <div key={h.hora} className="rounded-md border border-gray-200 p-3 bg-gray-50">
                      <div className="text-sm text-gray-600">Hora</div>
                      <div className="text-xl font-bold text-gray-900">{formatHour(h.hora)}</div>
                      <div className="mt-1 text-sm text-gray-600">Ventas</div>
                      <div className="text-lg font-semibold text-green-700">${Math.round(h.total).toLocaleString()}</div>
                      <div className="mt-1 text-xs text-gray-500">Transacciones: {h.transacciones}</div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-sm text-gray-500">No hay datos suficientes para este período.</div>
              )}
            </div>

            {/* Ventas por hora (completo) */}
            <div className="bg-white p-6 rounded-lg border border-gray-200 mb-8">
              <div className="flex items-center gap-4 mb-3">
                <div className="p-3 bg-gray-100 rounded-full">
                  <BarChart3 className="text-gray-600" size={24} />
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-gray-800">Ventas por Hora</h3>
                  <p className="text-xs text-gray-600">Importe total y transacciones por cada hora del día</p>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
                {ventasPorHora.map((h, idx) => (
                  <div key={idx} className="rounded-md border border-gray-200 p-3 bg-gray-50">
                    <div className="text-sm text-gray-600">Hora</div>
                    <div className="text-xl font-bold text-gray-900">{formatHour(idx)}</div>
                    <div className="mt-1 text-sm text-gray-600">Ventas</div>
                    <div className="text-lg font-semibold text-green-700">${Math.round(h.total).toLocaleString()}</div>
                    <div className="mt-1 text-xs text-gray-500">Transacciones: {h.transacciones}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Ventanas de alta densidad (intervalos cortos) */}
            <div className="bg-white p-6 rounded-lg border border-gray-200 mb-8">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div className="p-3 bg-gray-100 rounded-full">
                    <BarChart3 className="text-gray-600" size={20} />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-gray-800">Picos de ventas en intervalos cortos</h3>
                    <p className="text-xs text-gray-600">Mejores ventanas por cantidad (desempate por importe)</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-sm text-gray-700">Ventana:</label>
                  <select value={peakWindowMinutes} onChange={(e)=>setPeakWindowMinutes(parseInt(e.target.value)||20)} className="border rounded px-2 py-1 text-sm">
                    {[5,10,15,20,30,60].map(m => <option key={m} value={m}>{m} min</option>)}
                  </select>
                </div>
              </div>
              {peakWindows.length === 0 ? (
                <div className="text-sm text-gray-500">No hay datos suficientes para este período.</div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {peakWindows.map((w, idx) => (
                    <div key={idx} className="rounded-md border border-gray-200 p-3 bg-gray-50">
                      <div className="text-xs text-gray-600">Ventana</div>
                      <div className="text-sm font-semibold text-gray-900">
                        {w.start.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}
                        {' – '}
                        {w.end.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}
                      </div>
                      <div className="mt-1 text-xs text-gray-600">Día</div>
                      <div className="text-sm font-medium text-gray-800">
                        {w.start.toLocaleDateString('es-AR', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' })}
                      </div>
                      <div className="mt-1 text-xs text-gray-600">Transacciones</div>
                      <div className="text-lg font-bold text-gray-900">{w.count}</div>
                      <div className="mt-1 text-xs text-gray-600">Importe</div>
                      <div className="text-lg font-semibold text-green-700">${Math.round(w.total).toLocaleString()}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Estadísticas adicionales */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
              {/* Ventas por categoría */}
              <div className="bg-white rounded-lg shadow-sm sm:shadow-md p-4 sm:p-6">
                <h3 className="text-lg sm:text-xl font-semibold mb-3 sm:mb-4">Ventas por Categoría</h3>
                <div className="space-y-3">
                  {ventasPorCategoria.map(categoria => (
                    <div key={categoria.categoria} className="flex justify-between items-center p-3 bg-gray-50 rounded">
                      <div>
                        <span className="font-medium">{categoria.categoria}</span>
                        <p className="text-sm text-gray-600">{categoria.ventas} unidades vendidas</p>
                      </div>
                      <div className="text-right">
                        <span className="text-gray-900 font-semibold">${categoria.ingresos}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Alertas de inventario */}
              <div className="bg-white rounded-lg shadow-sm sm:shadow-md p-4 sm:p-6">
                <h3 className="text-lg sm:text-xl font-semibold mb-3 sm:mb-4">Alertas de Inventario</h3>
                <div className="space-y-3">
                  {/* Sin stock */}
                  <div className="bg-gray-100 rounded border-l-4 border-red-500">
                    <button onClick={() => setShowSinStock(v=>!v)} className="w-full flex items-center justify-between p-3">
                      <div className="flex items-center gap-3">
                        <AlertCircle className="text-red-600" size={20} />
                        <div className="flex flex-col items-start">
                          <p className="font-medium text-gray-800">Productos sin stock</p>
                          <p className="text-sm text-gray-600">{productosSinStock} productos</p>
                        </div>
                      </div>
                      <span className="text-sm text-gray-600">{showSinStock ? 'Ocultar' : 'Ver'}</span>
                    </button>
                    {showSinStock && (
                      <div className="px-3 pb-3">
                        <ul className="text-sm text-gray-700 list-disc pl-5 max-h-56 overflow-auto">
                          {productosActivos.filter(p=>p.stock===0).map(p=> (
                            <li key={p.id}>{p.nombre} · ${p.precio.toLocaleString()}</li>
                          ))}
                          {productosActivos.filter(p=>p.stock===0).length===0 && (
                            <li className="list-none text-gray-500">No hay productos en esta condición</li>
                          )}
                        </ul>
                      </div>
                    )}
                  </div>

                  {/* Stock bajo */}
                  <div className="bg-gray-100 rounded border-l-4 border-yellow-500">
                    <button onClick={() => setShowStockBajo(v=>!v)} className="w-full flex items-center justify-between p-3">
                      <div className="flex items-center gap-3">
                        <TrendingDown className="text-yellow-600" size={20} />
                        <div className="flex flex-col items-start">
                          <p className="font-medium text-gray-800">Alerta de stock (1 unidad con ventas)</p>
                          <p className="text-sm text-gray-600">{productosStockBajo} productos</p>
                        </div>
                      </div>
                      <span className="text-sm text-gray-600">{showStockBajo ? 'Ocultar' : 'Ver'}</span>
                    </button>
                    {showStockBajo && (
                      <div className="px-3 pb-3">
                        <ul className="text-sm text-gray-700 list-disc pl-5 max-h-56 overflow-auto">
                          {productosActivos.filter(p => p.stock === 1 && (p.ventas || 0) >= 1).map(p=> (
                            <li key={p.id}>{p.nombre} · Stock: {p.stock} · Ventas: {p.ventas || 0}</li>
                          ))}
                          {productosActivos.filter(p => p.stock === 1 && (p.ventas || 0) >= 1).length === 0 && (
                            <li className="list-none text-gray-500">No hay productos con 1 unidad en stock que hayan tenido ventas</li>
                          )}
                        </ul>
                      </div>
                    )}
                  </div>

                  {/* Activos */}
                  <div className="bg-gray-100 rounded border-l-4 border-green-500">
                    <button onClick={() => setShowActivos(v=>!v)} className="w-full flex items-center justify-between p-3">
                      <div className="flex items-center gap-3">
                        <Package className="text-green-600" size={20} />
                        <div className="flex flex-col items-start">
                          <p className="font-medium text-gray-800">Productos activos</p>
                          <p className="text-sm text-gray-600">{productosActivos.length} productos</p>
                        </div>
                      </div>
                      <span className="text-sm text-gray-600">{showActivos ? 'Ocultar' : 'Ver'}</span>
                    </button>
                    {showActivos && (
                      <div className="px-3 pb-3">
                        <ul className="text-sm text-gray-700 list-disc pl-5 max-h-56 overflow-auto">
                          {productosActivos.map(p=> (
                            <li key={p.id}>{p.nombre} · Stock: {p.stock}</li>
                          ))}
                          {productosActivos.length===0 && (
                            <li className="list-none text-gray-500">No hay productos activos</li>
                          )}
                        </ul>
                      </div>
                    )}
                  </div>

                  {/* Sólo 1 unidad */}
                  <div className="bg-gray-100 rounded border-l-4 border-violet-500">
                    <button onClick={() => setShowSoloUno(v=>!v)} className="w-full flex items-center justify-between p-3">
                      <div className="flex items-center gap-3">
                        <Filter className="text-violet-600" size={20} />
                        <div>
                          <p className="font-medium text-gray-800">Sólo 1 unidad</p>
                          <p className="text-sm text-gray-600">{productosActivos.filter(p=>p.stock===1).length} productos</p>
                        </div>
                      </div>
                      <span className="text-sm text-gray-600">{showSoloUno ? 'Ocultar' : 'Ver'}</span>
                    </button>
                    {showSoloUno && (
                      <div className="px-3 pb-3">
                        <ul className="text-sm text-gray-700 list-disc pl-5 max-h-56 overflow-auto">
                          {productosActivos.filter(p=>p.stock===1).map(p=> (
                            <li key={p.id}>{p.nombre} · Stock: {p.stock}</li>
                          ))}
                          {productosActivos.filter(p=>p.stock===1).length===0 && (
                            <li className="list-none text-gray-500">No hay productos en esta condición</li>
                          )}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Ventas últimos 7 días */}
            <div className="bg-white rounded-lg shadow-sm sm:shadow-md p-4 sm:p-6 mb-6 sm:mb-8 overflow-hidden">
              <h3 className="text-lg sm:text-xl font-semibold mb-3 sm:mb-4">Ventas Últimos 7 Días</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-gray-100">
                      <th className="text-left p-3">Fecha</th>
                      <th className="text-right p-3">Ventas ($)</th>
                      <th className="text-right p-3">Transacciones</th>
                      <th className="text-right p-3">Promedio por Venta</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ventasUltimos7Dias.map(dia => (
                      <tr key={dia.fecha} className="border-b hover:bg-gray-50">
                        <td className="p-3 font-medium">{dia.fecha}</td>
                        <td className="p-3 text-right font-semibold text-green-600">${dia.ventas}</td>
                        <td className="p-3 text-right">{dia.transacciones}</td>
                        <td className="p-3 text-right">
                          ${dia.transacciones > 0 ? (dia.ventas / dia.transacciones).toFixed(0) : '0'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Productos más vendidos */}
            <div className="bg-white rounded-lg shadow-sm sm:shadow-md p-4 sm:p-6 mb-6 sm:mb-8">
              <h3 className="text-lg sm:text-xl font-semibold mb-3 sm:mb-4">Productos Más Vendidos</h3>
              <div className="space-y-3">
                {topProductosMasVendidos.map((producto, index) => (
                    <div key={producto.id ?? `${producto.nombre}-${index}`} className="flex justify-between items-center p-2 sm:p-3 bg-gray-50 rounded">
                      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                        <span className="bg-blue-100 text-blue-800 text-xs sm:text-sm px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-full font-medium whitespace-nowrap">
                          #{index + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="font-medium text-sm sm:text-base truncate">{producto.nombre}</p>
                          <p className="text-xs sm:text-sm text-gray-600 truncate">{producto.categoria}</p>
                        </div>
                      </div>
                      <div className="text-right ml-2">
                        <span className="text-blue-600 font-semibold text-sm sm:text-base whitespace-nowrap">{producto.ventas} uds</span>
                        <p className="text-xs sm:text-sm text-gray-600 whitespace-nowrap">${(producto.ventas * producto.precio).toLocaleString()}</p>
                      </div>
                    </div>
                ))}
              </div>
            </div>

          </div>
        )}

        {/* Página de Stock - Lazy loaded para mejor rendimiento */}
        {currentPage === 'stock' && (
          <Suspense fallback={
            <div className="flex items-center justify-center p-12">
              <div className="text-center">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
                <p className="text-gray-600">Cargando análisis de stock...</p>
              </div>
            </div>
          }>
            <StockSection productos={productos} ventas={ventas} refreshProductos={refreshProductos} />
          </Suspense>
        )}

        {/* Página de Proveedores */}
        {currentPage === 'proveedores' && (
          <div>
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 mb-6">
              <h2 className="text-3xl font-bold text-gray-800">Proveedores</h2>
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <select
                  value={proveedoresCategoriaFiltro}
                  onChange={(e)=>setProveedoresCategoriaFiltro(e.target.value)}
                  className="border rounded-lg px-3 py-2"
                  title="Filtrar por categoría (global)"
                >
                  <option value="todas">Todas las categorías</option>
                  {categorias.map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
                <button
                  onClick={() => { setAddProvStep(1); setShowAddProvider(true); }}
                  className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                >
                  <Plus size={16} />
                  Agregar Proveedor
                </button>
              </div>
            </div>

            {/* Dashboard comparativo entre proveedores */}
            <ProveedorComparativo proveedores={proveedores || []} productos={productos || []} />

            {/* Wizard accesible para agregar proveedor (2 pasos) */}
            {showAddProvider && (
              <div
                className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50"
                role="dialog" aria-modal="true" aria-labelledby="add-prov-title"
                onKeyDown={(e)=>{ if(e.key==='Escape'){ setShowAddProvider(false); } }}
              >
                <div className="bg-white p-6 rounded-lg shadow-xl w-full max-w-2xl mx-4" tabIndex={-1}>
                  <div className="flex items-center justify-between mb-4">
                    <h3 id="add-prov-title" className="text-xl font-semibold">Nuevo Proveedor</h3>
                    <button
                      aria-label="Cerrar"
                      className="text-gray-500 hover:text-gray-700"
                      onClick={() => setShowAddProvider(false)}
                    >
                      <X size={22} />
                    </button>
                  </div>
                  {/* Indicador de pasos */}
                  <div className="flex items-center gap-2 mb-4" aria-label="Progreso del asistente">
                    <div className={`h-2 rounded-full flex-1 ${addProvStep>=1?'bg-blue-600':'bg-gray-200'}`} aria-hidden="true" />
                    <div className={`h-2 rounded-full flex-1 ${addProvStep>=2?'bg-blue-600':'bg-gray-200'}`} aria-hidden="true" />
                  </div>
                  {/* Paso 1: Datos básicos */}
                  {addProvStep === 1 && (
                    <div>
                      <fieldset aria-labelledby="add-prov-step1-title">
                        <legend id="add-prov-step1-title" className="sr-only">Datos básicos del proveedor</legend>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <label className="flex flex-col gap-1">
                            <span className="text-sm text-gray-700">Nombre del proveedor</span>
                            <input
                              type="text" autoFocus
                              aria-required="true"
                              value={newProvider.nombre}
                              onChange={(e) => setNewProvider({...newProvider, nombre: e.target.value})}
                              className="border rounded-lg px-3 py-2"
                            />
                          </label>
                          <label className="flex flex-col gap-1">
                            <span className="text-sm text-gray-700">Teléfono</span>
                            <input
                              type="tel"
                              value={newProvider.telefono}
                              onChange={(e) => setNewProvider({...newProvider, telefono: e.target.value})}
                              className="border rounded-lg px-3 py-2"
                            />
                          </label>
                          <label className="flex flex-col gap-1 md:col-span-2">
                            <span className="text-sm text-gray-700">Dirección completa</span>
                            <input
                              type="text"
                              value={newProvider.direccion}
                              onChange={(e) => setNewProvider({...newProvider, direccion: e.target.value})}
                              className="border rounded-lg px-3 py-2"
                            />
                          </label>
                        </div>
                      </fieldset>
                      <div className="flex justify-between gap-2 mt-6">
                        <button onClick={()=>setShowAddProvider(false)} className="px-4 py-2 bg-gray-200 text-gray-800 rounded-lg hover:bg-gray-300">Cancelar</button>
                        <div className="flex gap-2">
                          <button
                            onClick={()=>setAddProvStep(2)}
                            disabled={!newProvider.nombre || !newProvider.telefono || !newProvider.direccion}
                            className={`px-4 py-2 rounded-lg text-white ${(!newProvider.nombre || !newProvider.telefono || !newProvider.direccion) ? 'bg-blue-300 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-700'}`}
                          >
                            Siguiente
                          </button>
                          <button
                            onClick={agregarProveedor}
                            disabled={isAddingProvider || !newProvider.nombre || !newProvider.telefono || !newProvider.direccion}
                            className={`px-4 py-2 rounded-lg text-white ${isAddingProvider || !newProvider.nombre || !newProvider.telefono || !newProvider.direccion ? 'bg-green-300 cursor-not-allowed' : 'bg-green-600 hover:bg-green-700'}`}
                          >
                            {isAddingProvider ? 'Guardando…' : 'Guardar' }
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                  {/* Paso 2: Productos (opcional) */}
                  {addProvStep === 2 && (
                    <div>
                      <div className="text-sm text-gray-700 mb-3">Productos del proveedor (opcional)</div>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-3" role="group" aria-label="Filtros de productos">
                        <select
                          value={providerPickerCategoria}
                          onChange={(e)=>setProviderPickerCategoria(e.target.value)}
                          className="border rounded-lg px-3 py-2 text-sm"
                          title="Filtrar por categoría"
                        >
                          <option value="todas">Todas las categorías</option>
                          {categorias.map(cat => (
                            <option key={cat} value={cat}>{cat}</option>
                          ))}
                        </select>
                        <input
                          type="text"
                          placeholder="Buscar producto…"
                          value={providerPickerQuery}
                          onChange={(e)=>setProviderPickerQuery(e.target.value)}
                          className="border rounded-lg px-3 py-2 text-sm"
                          title="Buscar por nombre"
                        />
                        <button
                          onClick={agregarProductoProveedor}
                          className="px-3 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 text-sm"
                          aria-label="Agregar producto a la lista"
                        >
                          <Plus size={16} className="inline mr-1" /> Agregar Producto
                        </button>
                      </div>
                      <div className="space-y-3 max-h-64 overflow-auto" aria-label="Listado de productos del proveedor">
                        {editProviderProducts.length === 0 && (
                          <div className="text-sm text-gray-500">Sin productos asignados todavía.</div>
                        )}
                        {editProviderProducts.map((prodProveedor, index) => (
                          <div key={index} className="grid grid-cols-1 md:grid-cols-4 gap-3 p-3 border rounded-lg bg-gray-50">
                            <select
                              value={prodProveedor.productoId}
                              onChange={(e) => actualizarProductoProveedor(index, 'productoId', e.target.value)}
                              className="border rounded px-3 py-2"
                              aria-label={`Producto #${index+1}`}
                            >
                              <option value="">Seleccionar producto</option>
                              {(providerPickerCategoria === 'todas' ? productosActivos : productosActivos.filter(p => p.categoria === providerPickerCategoria))
                                .filter(p => !providerPickerQuery || normalizeTxt(p.nombre).includes(normalizeTxt(providerPickerQuery)))
                                .map(producto => (
                                  <option key={producto.id} value={producto.id}>
                                    {producto.nombre}
                                  </option>
                                ))}
                            </select>
                            <input
                              type="text"
                              value={prodProveedor.nombre}
                              onChange={(e) => actualizarProductoProveedor(index, 'nombre', e.target.value)}
                              className="border rounded px-3 py-2"
                              placeholder="Nombre (auto si elegís producto)"
                              aria-label={`Nombre producto #${index+1}`}
                            />
                            <input
                              type="number"
                              value={prodProveedor.precioProveedor}
                              onChange={(e) => actualizarProductoProveedor(index, 'precioProveedor', e.target.value)}
                              className="border rounded px-3 py-2"
                              placeholder="Precio proveedor"
                              aria-label={`Precio proveedor #${index+1}`}
                            />
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => eliminarProductoProveedor(index)}
                                className="px-3 py-2 bg-red-600 text-white rounded hover:bg-red-700 text-sm"
                                aria-label={`Quitar producto #${index+1}`}
                              >
                                Quitar
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                      <div className="flex justify-between gap-2 mt-6">
                        <button onClick={()=>setAddProvStep(1)} className="px-4 py-2 bg-gray-200 text-gray-800 rounded-lg hover:bg-gray-300">Anterior</button>
                        <div className="flex gap-2">
                          <button
                            onClick={agregarProveedor}
                            disabled={isAddingProvider || !newProvider.nombre || !newProvider.telefono || !newProvider.direccion}
                            className={`px-4 py-2 rounded-lg text-white ${isAddingProvider || !newProvider.nombre || !newProvider.telefono || !newProvider.direccion ? 'bg-green-300 cursor-not-allowed' : 'bg-green-600 hover:bg-green-700'}`}
                          >
                            {isAddingProvider ? 'Guardar…' : 'Guardar proveedor'}
                          </button>
                          <button onClick={()=>setShowAddProvider(false)} className="px-4 py-2 bg-gray-200 text-gray-800 rounded-lg hover:bg-gray-300">Cerrar</button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Modal para editar proveedor */}
            {showEditProvider && editingProvider && (
              <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50"
                   role="dialog" aria-modal="true" aria-labelledby="edit-prov-title"
                   onKeyDown={(e)=>{ if(e.key==='Escape'){ setShowEditProvider(false); } }}>
                <div className="bg-white p-6 rounded-lg shadow-xl max-w-4xl w-full mx-4 max-h-[90vh] overflow-y-auto" tabIndex={-1}>
                  <div className="flex justify-between items-center mb-4">
                    <h3 id="edit-prov-title" className="text-xl font-semibold">Editar Proveedor</h3>
                    <button onClick={() => setShowEditProvider(false)} className="text-gray-500 hover:text-gray-700" aria-label="Cerrar">
                      <X size={24} />
                    </button>
                  </div>
                  {/* Tabs accesibles */}
                  <div role="tablist" aria-label="Secciones de edición" className="flex gap-2 mb-4">
                    <button role="tab" aria-selected={editProvTab==='datos'} aria-controls="panel-datos" id="tab-datos"
                            onClick={()=>setEditProvTab('datos')}
                            onKeyDown={(e)=>{ if(e.key==='ArrowRight') setEditProvTab('productos'); }}
                            className={`px-3 py-2 rounded ${editProvTab==='datos'?'bg-gray-900 text-white':'bg-gray-100 text-gray-800'}`}>Datos</button>
                    <button role="tab" aria-selected={editProvTab==='productos'} aria-controls="panel-productos" id="tab-productos"
                            onClick={()=>setEditProvTab('productos')}
                            onKeyDown={(e)=>{ if(e.key==='ArrowLeft') setEditProvTab('datos'); }}
                            className={`px-3 py-2 rounded ${editProvTab==='productos'?'bg-gray-900 text-white':'bg-gray-100 text-gray-800'}`}>Productos</button>
                  </div>
                  {/* Panel Datos */}
                  {editProvTab === 'datos' && (
                    <div role="tabpanel" id="panel-datos" aria-labelledby="tab-datos" className="mb-6">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <label className="flex flex-col gap-1">
                          <span className="text-sm text-gray-700">Nombre del proveedor</span>
                          <input type="text" value={editingProvider.nombre} onChange={(e) => setEditingProvider({...editingProvider, nombre: e.target.value})} className="border rounded-lg px-3 py-2" />
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="text-sm text-gray-700">Teléfono</span>
                          <input type="tel" value={editingProvider.telefono} onChange={(e) => setEditingProvider({...editingProvider, telefono: e.target.value})} className="border rounded-lg px-3 py-2" />
                        </label>
                        <label className="flex flex-col gap-1 md:col-span-2">
                          <span className="text-sm text-gray-700">Dirección completa</span>
                          <input type="text" value={editingProvider.direccion} onChange={(e) => setEditingProvider({...editingProvider, direccion: e.target.value})} className="border rounded-lg px-3 py-2" />
                        </label>
                      </div>
                    </div>
                  )}
                  {/* Panel Productos */}
                  {editProvTab === 'productos' && (
                    <div role="tabpanel" id="panel-productos" aria-labelledby="tab-productos" className="mb-6">
                      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 mb-4">
                        <h4 className="text-lg font-semibold">Productos del Proveedor</h4>
                        <div className="flex items-center gap-2">
                          <select value={providerPickerCategoria} onChange={(e)=>setProviderPickerCategoria(e.target.value)} className="border rounded-lg px-3 py-2 text-sm" title="Filtrar por categoría">
                            <option value="todas">Todas las categorías</option>
                            {categorias.map(cat => (<option key={cat} value={cat}>{cat}</option>))}
                          </select>
                          <input type="text" placeholder="Buscar producto..." value={providerPickerQuery} onChange={(e)=>setProviderPickerQuery(e.target.value)} className="border rounded-lg px-3 py-2 text-sm w-48" title="Buscar por nombre" />
                          <button onClick={agregarProductoProveedor} className="px-3 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 text-sm">
                            <Plus size={16} className="inline mr-1" /> Agregar Producto
                          </button>
                        </div>
                      </div>
                      <div className="space-y-3">
                        {editProviderProducts.map((prodProveedor, index) => (
                          <div key={index} className="grid grid-cols-1 md:grid-cols-4 gap-3 p-3 border rounded-lg bg-gray-50">
                            <select value={prodProveedor.productoId} onChange={(e) => actualizarProductoProveedor(index, 'productoId', e.target.value)} className="border rounded px-3 py-2">
                              <option value="">Seleccionar producto</option>
                              {(providerPickerCategoria === 'todas' ? productosActivos : productosActivos.filter(p => p.categoria === providerPickerCategoria))
                                .filter(p => !providerPickerQuery || normalizeTxt(p.nombre).includes(normalizeTxt(providerPickerQuery)))
                                .map(producto => (<option key={producto.id} value={producto.id}>{producto.nombre}</option>))}
                            </select>
                            <input type="number" value={prodProveedor.precioProveedor} onChange={(e) => actualizarProductoProveedor(index, 'precioProveedor', e.target.value)} className="border rounded px-3 py-2" placeholder="Precio proveedor" />
                            {prodProveedor.productoId && (
                              <div className="flex items-center">
                                <span className="text-sm text-gray-600">
                                  Precio venta: ${productos.find(p => p.id === prodProveedor.productoId)?.precio || 0}
                                </span>
                              </div>
                            )}
                            <button onClick={() => eliminarProductoProveedor(index)} className="px-3 py-2 bg-red-600 text-white rounded hover:bg-red-700">
                              <Trash2 size={16} />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  <div className="flex justify-end gap-2">
                    <button onClick={guardarEdicionProveedor} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">Guardar Cambios</button>
                    <button onClick={() => setShowEditProvider(false)} className="px-4 py-2 bg-gray-200 text-gray-800 rounded-lg hover:bg-gray-300">Cerrar</button>
                  </div>
                </div>
              </div>
            )}

            {/* Lista de proveedores */}
            <div className="space-y-6">
              {proveedores.map(proveedor => (
                <div key={proveedor.id} className="bg-white rounded-lg shadow-md overflow-hidden">
                  <div className="p-6 border-b bg-gray-50">
                    <div className="flex justify-between items-start">
                      <div>
                        <h3 className="text-xl font-semibold text-gray-800">{proveedor.nombre}</h3>
                        <p className="text-gray-600 mt-1">{proveedor.direccion}</p>
                        <p className="text-blue-600 font-medium">{proveedor.telefono}</p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={() => editarProveedor(proveedor)}
                          className="px-3 py-2 bg-yellow-600 text-white rounded-lg hover:bg-yellow-700"
                        >
                          <Edit size={16} className="inline mr-1" />
                          Editar
                        </button>
                        <button
                          onClick={() => eliminarProveedor(proveedor)}
                          className="px-3 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700"
                          title="Eliminar proveedor"
                        >
                          <Trash2 size={16} className="inline mr-1" />
                          Eliminar
                        </button>
                        {/* Descargar PDF del proveedor */}
                      <button
                        onClick={() => {
                          const when = new Date();
                          const { fecha, hora } = fmtFechaHora(when);
                          const rows = (proveedor.productos || [])
                            .filter(pp => proveedoresCategoriaFiltro === 'todas' || (productos.find(p => p.id === pp.productoId)?.categoria || '') === proveedoresCategoriaFiltro)
                            .map(pp => {
                              const prod = productos.find(p => p.id === pp.productoId);
                              if (!prod) return null;
                              const precioProv = Number(pp.precioProveedor) || 0;
                              const gananciaUnidad = (prod.precio || 0) - precioProv;
                              const margen = precioProv > 0 ? (gananciaUnidad / precioProv) * 100 : 0;
                              const gananciaTotal = gananciaUnidad * (prod.ventas || 0);
                              return { prodNombre: prod.nombre, categoria: (prod.categoria || ''), precioProv, precioVenta: (prod.precio || 0), gananciaUnidad, margen, ventas: (prod.ventas || 0), gananciaTotal };
                            })
                            .filter(Boolean)
                            .sort((a, b) => {
                              const byCat = (a.categoria || '').localeCompare((b.categoria || ''), 'es', { sensitivity: 'base' });
                              if (byCat !== 0) return byCat;
                              return (a.prodNombre || '').localeCompare((b.prodNombre || ''), 'es', { sensitivity: 'base' });
                            });
                          const head = `<!doctype html><html><head><meta charset="utf-8"><title>Proveedor ${proveedor.nombre}</title>
                              <style>
                                body{ font-family: Arial, sans-serif; }
                                h1{ font-size:18px; margin:0 0 8px; }
                                .meta{ font-size:12px; color:#333; margin-bottom:8px; }
                                table{ width:100%; border-collapse:collapse; font-size:12px; }
                                th, td{ padding:6px 8px; border-bottom:1px solid #e5e7eb; }
                                th{ background:#f3f4f6; text-align:left; }
                                td.num{ text-align:right; }
                              </style>
                            </head><body>`;
                          const title = `<h1>Proveedor: ${proveedor.nombre}</h1>`;
                          const meta = `<div class="meta">Generado: ${fecha} ${hora} · Con filtros</div>`;
                          const headerRow = `<tr>
                            <th>Producto</th>
                            <th>Categoría</th>
                            <th class="num">Precio Prov.</th>
                            <th class="num">Precio Venta</th>
                            <th class="num">Ganancia/U</th>
                            <th class="num">Margen %</th>
                            <th class="num">Ventas</th>
                            <th class="num">Ganancia Total</th>
                          </tr>`;
                          const bodyRows = rows.map(r => `<tr>
                            <td>${r.prodNombre}</td>
                            <td>${r.categoria}</td>
                            <td class="num">$${r.precioProv.toLocaleString()}</td>
                            <td class="num">$${r.precioVenta.toLocaleString()}</td>
                            <td class="num">$${r.gananciaUnidad.toLocaleString()}</td>
                            <td class="num">${r.margen.toFixed(2)}%</td>
                            <td class="num">${r.ventas}</td>
                            <td class="num">$${r.gananciaTotal.toLocaleString()}</td>
                          </tr>`).join('');
                          const html = `${head}${title}${meta}<table>${headerRow}${bodyRows}</table></body></html>`;
                          openPrintWindow(html);
                        }}
                        className="px-3 py-2 bg-white border border-gray-300 text-gray-800 rounded-lg hover:bg-gray-100"
                        title="Descargar PDF del proveedor (con filtros)"
                      >
                        PDF (con filtros)
                      </button>
                      <button
                        onClick={() => {
                          const when = new Date();
                          const { fecha, hora } = fmtFechaHora(when);
                          const rows = (proveedor.productos || []).map(pp => {
                            const prod = productos.find(p => p.id === pp.productoId);
                            if (!prod) return null;
                            const precioProv = Number(pp.precioProveedor) || 0;
                            const gananciaUnidad = (prod.precio || 0) - precioProv;
                            const margen = precioProv > 0 ? (gananciaUnidad / precioProv) * 100 : 0;
                            const gananciaTotal = gananciaUnidad * (prod.ventas || 0);
                            return { prodNombre: prod.nombre, categoria: (prod.categoria || ''), precioProv, precioVenta: (prod.precio || 0), gananciaUnidad, margen, ventas: (prod.ventas || 0), gananciaTotal };
                          }).filter(Boolean)
                            .sort((a, b) => {
                              const byCat = (a.categoria || '').localeCompare((b.categoria || ''), 'es', { sensitivity: 'base' });
                              if (byCat !== 0) return byCat;
                              return (a.prodNombre || '').localeCompare((b.prodNombre || ''), 'es', { sensitivity: 'base' });
                            });
                          const head = `<!doctype html><html><head><meta charset="utf-8"><title>Proveedor ${proveedor.nombre}</title>
                              <style>
                                body{ font-family: Arial, sans-serif; }
                                h1{ font-size:18px; margin:0 0 8px; }
                                .meta{ font-size:12px; color:#333; margin-bottom:8px; }
                                table{ width:100%; border-collapse:collapse; font-size:12px; }
                                th, td{ padding:6px 8px; border-bottom:1px solid #e5e7eb; }
                                th{ background:#f3f4f6; text-align:left; }
                                td.num{ text-align:right; }
                              </style>
                            </head><body>`;
                          const title = `<h1>Proveedor: ${proveedor.nombre}</h1>`;
                          const meta = `<div class="meta">Generado: ${fecha} ${hora} · Sin filtros</div>`;
                          const headerRow = `<tr>
                            <th>Producto</th>
                            <th>Categoría</th>
                            <th class="num">Precio Prov.</th>
                            <th class="num">Precio Venta</th>
                            <th class="num">Ganancia/U</th>
                            <th class="num">Margen %</th>
                            <th class="num">Ventas</th>
                            <th class="num">Ganancia Total</th>
                          </tr>`;
                          const bodyRows = rows.map(r => `<tr>
                            <td>${r.prodNombre}</td>
                            <td>${r.categoria}</td>
                            <td class="num">$${r.precioProv.toLocaleString()}</td>
                            <td class="num">$${r.precioVenta.toLocaleString()}</td>
                            <td class="num">$${r.gananciaUnidad.toLocaleString()}</td>
                            <td class="num">${r.margen.toFixed(2)}%</td>
                            <td class="num">${r.ventas}</td>
                            <td class="num">$${r.gananciaTotal.toLocaleString()}</td>
                          </tr>`).join('');
                          const html = `${head}${title}${meta}<table>${headerRow}${bodyRows}</table></body></html>`;
                          openPrintWindow(html);
                        }}
                        className="px-3 py-2 bg-white border border-gray-300 text-gray-800 rounded-lg hover:bg-gray-100"
                        title="Descargar PDF del proveedor (todo)"
                      >
                        PDF (sin filtros)
                      </button>
                      </div>
                    </div>
                  </div>
                  
                  {/* Comparación de precios - con scroll, drag columnas y edición inline */}
                  {proveedor.productos.length > 0 && (
                    <div className="p-6">
                      <h4 className="text-lg font-semibold mb-4">Comparación de Precios y Ganancias</h4>
                      <div className="overflow-x-auto overflow-y-auto max-h-[380px] border rounded-md">
                        <div className="flex justify-end p-2"><button type="button" className="text-xs px-2 py-1 border rounded" onClick={()=>setProvCardColWidths({})} title="Restablecer anchos">Restablecer anchos</button></div>
                        <table className="w-full min-w-[900px] text-sm">
                          <thead>
                            <tr className="bg-gray-100">
                              {providerCardColumnsOrder.map((key) => {
                                const meta = providerCardColumnsMeta[key];
                                const alignCls = meta.align === 'right' ? 'text-right' : 'text-left';
                                const isActive = providerCardSortKey === key;
                                return (
                                  <th
                                    key={key}
                                    draggable
                                    onDragStart={() => onProvCardColDragStart(key)}
                                    onDragOver={onProvCardColDragOver}
                                    onDrop={() => onProvCardColDrop(key)}
                                    onClick={() => {
                                      if (!meta.sortable) return;
                                      if (providerCardSortKey === key) {
                                        setProviderCardSortDir(prev => prev === 'asc' ? 'desc' : 'asc');
                                      } else {
                                        setProviderCardSortKey(key);
                                        setProviderCardSortDir('asc');
                                      }
                                    }}
                                    className={`${alignCls} p-3 cursor-pointer select-none whitespace-nowrap relative`}
                                    title={meta.sortable ? `Ordenar por ${meta.label}` : meta.label}
                                    style={{ width: provCardColWidths[key] ?? 140, minWidth: provCardColWidths[key] ?? 140 }}
                                  >
                                    <span className="inline-flex items-center gap-1">
                                      {meta.label}
                                      {isActive && (
                                        <span className="text-xs text-gray-500">{providerCardSortDir === 'asc' ? '↑' : '↓'}</span>
                                      )}
                                    </span>
                                    <span
                                      className="absolute top-0 right-0 h-full w-2 cursor-col-resize select-none"
                                      onMouseDown={(e) => { e.stopPropagation(); onColResizeStart('provCard', key, e.clientX); }}
                                      onTouchStart={(e) => { e.stopPropagation(); if (e.touches && e.touches[0]) onColResizeStart('provCard', key, e.touches[0].clientX); }}
                                      title={`Arrastrar para ajustar ancho de ${meta.label}`}
                                    />
                                  </th>
                                );
                              })}
                            </tr>
                          </thead>
                          <tbody>
                            {(() => {
                              // Construir filas enriquecidas para ordenar
                              const enriched = proveedor.productos
                                .filter(pp => proveedoresCategoriaFiltro === 'todas' || (productos.find(p => p.id === pp.productoId)?.categoria || '') === proveedoresCategoriaFiltro)
                                .map((pp) => {
                                  const producto = productos.find(p => p.id === pp.productoId);
                                  if (!producto) return null;
                                  const precioProv = Number(pp.precioProveedor) || 0;
                                  const gananciaUnidad = (producto.precio || 0) - precioProv;
                                  const margen = precioProv > 0 ? (gananciaUnidad / precioProv) * 100 : 0;
                                  const gananciaTotal = gananciaUnidad * (producto.ventas || 0);
                                  return { pp, producto, precioProv, gananciaUnidad, margen, gananciaTotal };
                                })
                                .filter(Boolean);

                              // Ordenamiento
                              const dir = providerCardSortDir === 'asc' ? 1 : -1;
                              const valOf = (row, key) => {
                                switch (key) {
                                  case 'producto': return row.producto?.nombre || '';
                                  case 'precioProveedor': return row.precioProv || 0;
                                  case 'precioVenta': return row.producto?.precio || 0;
                                  case 'gananciaUnidad': return row.gananciaUnidad || 0;
                                  case 'margen': return row.margen || 0;
                                  case 'ventasTotales': return row.producto?.ventas || 0;
                                  case 'gananciaTotal': return row.gananciaTotal || 0;
                                  default: return 0;
                                }
                              };
                              enriched.sort((a,b) => {
                                const va = valOf(a, providerCardSortKey);
                                const vb = valOf(b, providerCardSortKey);
                                if (typeof va === 'string' && typeof vb === 'string') return va.localeCompare(vb) * dir;
                                return ((va || 0) - (vb || 0)) * dir;
                              });

                              // Render
                              return enriched.map(({ pp, producto, precioProv, gananciaUnidad, margen, gananciaTotal }) => {
                                const isEditing = provCardEditing && provCardEditing.providerId === proveedor.id && provCardEditing.productoId === pp.productoId;
                                const cells = {
                                  producto: (
                                    <td key="producto" className="p-3 text-left font-medium">{producto.nombre}</td>
                                  ),
                                  precioProveedor: (
                                    <td key="precioProveedor" className="p-3 text-right">
                                      {isEditing ? (
                                        <input
                                          type="number"
                                          className="border rounded px-2 py-1 w-28 text-right"
                                          value={provCardEditing.precioProveedor}
                                          onChange={(e)=>setProvCardEditing({ ...provCardEditing, precioProveedor: e.target.value })}
                                        />
                                      ) : (
                                        `$${precioProv.toLocaleString()}`
                                      )}
                                    </td>
                                  ),
                                  precioVenta: (
                                    <td key="precioVenta" className="p-3 text-right">${(producto.precio || 0).toLocaleString()}</td>
                                  ),
                                  gananciaUnidad: (
                                    <td key="gananciaUnidad" className={`p-3 text-right ${gananciaUnidad >= 0 ? 'text-green-600' : 'text-red-600'}`}>${gananciaUnidad.toLocaleString()}</td>
                                  ),
                                  margen: (
                                    <td key="margen" className="p-3 text-right">
                                      <span className={`font-semibold ${margen > 30 ? 'text-green-600' : margen > 15 ? 'text-yellow-600' : 'text-red-600'}`}>{margen.toFixed(1)}%</span>
                                    </td>
                                  ),
                                  ventasTotales: (
                                    <td key="ventasTotales" className="p-3 text-right">{(producto.ventas || 0)} unidades</td>
                                  ),
                                  gananciaTotal: (
                                    <td key="gananciaTotal" className="p-3 text-right font-bold text-green-600">${gananciaTotal.toLocaleString()}</td>
                                  ),
                                  acciones: (
                                    <td key="acciones" className="p-3 text-left">
                                      {!isEditing ? (
                                        <button
                                          type="button"
                                          className="px-2 py-1 bg-gray-200 rounded hover:bg-gray-300 text-sm"
                                          onClick={() => setProvCardEditing({ providerId: proveedor.id, productoId: pp.productoId, precioProveedor: precioProv })}
                                        >
                                          Editar
                                        </button>
                                      ) : (
                                        <div className="flex items-center gap-2">
                                          <button
                                            type="button"
                                            className="px-2 py-1 bg-green-600 text-white rounded hover:bg-green-700 text-sm"
                                            onClick={async () => {
                                              try {
                                                const prov = proveedores.find(p => p.id === proveedor.id);
                                                if (!prov) return;
                                                const lista = Array.isArray(prov.productos) ? [...prov.productos] : [];
                                                const idxItem = lista.findIndex(x => x.productoId === pp.productoId);
                                                if (idxItem >= 0) {
                                                  const precioProveedorNum = parseInt(provCardEditing.precioProveedor) || 0;
                                                  lista[idxItem] = { ...lista[idxItem], precioProveedor: precioProveedorNum };
                                                  await updateProveedorSrv(prov.id, { nombre: prov.nombre, direccion: prov.direccion, telefono: prov.telefono, productos: lista });
                                                  await refreshProveedores();
                                                  showToast('Precio de proveedor actualizado', 'success');
                                                }
                                                setProvCardEditing(null);
                                              } catch (e) {
                                                console.error(e);
                                                showToast('Error al actualizar precio', 'error');
                                              }
                                            }}
                                          >
                                            Guardar
                                          </button>
                                          <button
                                            type="button"
                                            className="px-2 py-1 bg-gray-200 rounded hover:bg-gray-300 text-sm"
                                            onClick={() => setProvCardEditing(null)}
                                          >
                                            Cancelar
                                          </button>
                                        </div>
                                      )}
                                    </td>
                                  ),
                                };

                                return (
                                  <tr key={pp.productoId} className="border-b hover:bg-gray-50">
                                    {providerCardColumnsOrder.map((key) => cells[key])}
                                  </tr>
                                );
                              });
                            })()}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Barra fija de carrito en móviles */}
        {carrito.length > 0 && (
          <div className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-gray-200 px-3 py-2" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 8px)' }}>
            <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <ShoppingCart size={18} className="text-gray-700" />
                <span className="text-sm text-gray-700">
                  {carrito.reduce((sum, i) => sum + i.cantidad, 0)} items · Total ${carrito.reduce((sum, i) => sum + i.precio * i.cantidad, 0).toLocaleString()}
                </span>
              </div>
              <button
                onClick={() => setShowCartPanel(true)}
                className="px-4 py-2 bg-gray-900 text-white rounded-lg text-sm font-semibold active:scale-[0.99]"
              >
                Abrir carrito
              </button>
            </div>
          </div>
        )}

      </main>


      {/* Footer */}
      {showDeleteAllModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black opacity-50" onClick={() => setShowDeleteAllModal(false)} />
          <div className="relative bg-white rounded-lg shadow-lg max-w-lg w-full mx-4 p-6 z-60">
            <h3 className="text-lg font-semibold text-gray-800 mb-3">Confirmar eliminación</h3>
            <p className="text-sm text-gray-700 mb-6">Está seguro que quiere eliminar todas las ventas? La acción es irreversible</p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowDeleteAllModal(false)}
                className="px-4 py-2 bg-white border rounded text-sm"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => { setShowDeleteAllModal(false); eliminarTodasVentas({ pageSize: 1000 }); }}
                className="px-4 py-2 bg-red-600 text-white rounded text-sm"
              >
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}
      <footer className="bg-gray-800 text-white p-4 mt-8">
        <div className="max-w-7xl mx-auto text-center">
          <p>&copy; 2024 Maxikiosco El Paso - Sistema P.O.S. desarrollado especialmente para su negocio</p>
        </div>
      </footer>

    </div>
  );
};

export default PosMaxikiosco;
