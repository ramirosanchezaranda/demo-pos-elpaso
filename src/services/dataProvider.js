import { db } from '../db';

// Normaliza fechas a ISO string
const iso = (d) => (d instanceof Date ? d.toISOString() : d);

// ------------------ Productos ------------------
export async function listProductos() {
  // Legacy helper: trae una lista limitada
  return listProductosPaginated(1, 50);
}

export async function listProductosPaginated(page = 1, pageSize = 50, lastId = null) {
  // Firma compatible: listProductosPaginated(page, pageSize) o listProductosPaginated(page, pageSize, lastId)
  const MAX_PAGE_SIZE = 1000;
  const size = Math.min(MAX_PAGE_SIZE, Math.max(1, Number(pageSize) || 50));

  // Paginar en memoria desde DexieDB
  const all = await db.productos.orderBy('id').reverse().toArray();
  const start = Math.max(0, (page - 1) * size);
  const pageItems = all.slice(start, start + size);
  const hasMore = start + size < all.length;
  return { items: pageItems, hasMore };
}

// Detalle de producto: trae imagen opcionalmente
export async function getProductoDetalle(id, { includeImagen = false } = {}) {
  if (!id) return null;
  return db.productos.get(Number(id));
}

// Descargar imágenes en batches para un conjunto de ids.
// En DexieDB, todas las imágenes se cargan desde la base de datos local
export async function fetchImagenesForIds(ids = [], { batchSize = 100, concurrency = 2, cacheTTL = 24 * 60 * 60 * 1000 } = {}) {
  const result = {};
  for (const id of ids) {
    const p = await db.productos.get(Number(id));
    if (p && p.imagen) result[id] = p.imagen;
  }
  return result;
}

export async function addProducto(producto) {
  const payload = {
    nombre: producto.nombre,
    categoria: producto.categoria,
    precio: Number(producto.precio) || 0,
    stock: Number(producto.stock) || 0,
    imagen: producto.imagen || null,
    activo: producto.activo ?? true,
    ventas: Number(producto.ventas) || 0,
    creadoEn: iso(producto.creadoEn || new Date()),
    codigoBarras: (producto.codigoBarras && String(producto.codigoBarras).trim()) ? String(producto.codigoBarras).trim() : null,
    ofertaActiva: Boolean(producto.ofertaActiva) || false,
    precioOferta: producto.precioOferta ? Number(producto.precioOferta) : null,
    pesable: Boolean(producto.pesable) || false,
    descripcion: producto.descripcion || '',
  };
  const id = await db.productos.add(payload);
  return { id, ...payload };
}

export async function updateProducto(id, changes) {
  const payload = { ...changes };
  if ('precio' in payload) payload.precio = Number(payload.precio) || 0;
  if ('stock' in payload) payload.stock = Number(payload.stock) || 0;
  if ('codigoBarras' in payload) {
    payload.codigoBarras = (payload.codigoBarras && String(payload.codigoBarras).trim())
      ? String(payload.codigoBarras).trim()
      : null;
  }
  if ('ofertaActiva' in payload) payload.ofertaActiva = Boolean(payload.ofertaActiva);
  if ('precioOferta' in payload) payload.precioOferta = payload.precioOferta == null || payload.precioOferta === '' ? null : Number(payload.precioOferta);
  if ('pesable' in payload) payload.pesable = Boolean(payload.pesable);
  await db.productos.update(id, payload);
}

export async function softDeleteProducto(id) {
  await db.productos.update(id, { activo: false });
}

export async function reactivateProducto(id) {
  await db.productos.update(id, { activo: true });
}

export async function findProductoByCodigo(codigo) {
  return db.productos.where('codigoBarras').equals(codigo).first();
}

// ------------------ Ventas ------------------
export async function listVentas() {
  return (await db.ventas.toArray()).sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
}

export async function countVentas() {
  const all = await db.ventas.toArray();
  return all.length;
}

export async function listVentasPaginated(page = 1, pageSize = 50) {
  const all = await db.ventas.orderBy('fecha').reverse().toArray();
  const start = Math.max(0, (page - 1) * pageSize);
  const pageItems = all.slice(start, start + pageSize);
  const hasMore = start + pageSize < all.length;
  return { items: pageItems, hasMore };
}

export async function addVenta({ carrito, metodoPago }) {
  if (!carrito || carrito.length === 0) throw new Error('Carrito vacío');
  if (!metodoPago) throw new Error('Método de pago requerido');

  const nuevaVenta = {
    fecha: iso(new Date()),
    productos: carrito.map((item) => ({
      id: item.id,
      nombre: item.nombre,
      cantidad: Number(item.cantidad) || 0,
      precio: Number(item.precio) || 0,
      ...(item.gramos != null ? { gramos: Number(item.gramos) } : {}),
    })),
    total: carrito.reduce((sum, item) => sum + (Number(item.precio) * Number(item.cantidad)), 0),
    metodoPago,
  };

  // Transacción Dexie
  await db.transaction('rw', db.productos, db.ventas, async () => {
    await db.ventas.add({ ...nuevaVenta, fecha: new Date(nuevaVenta.fecha) });
    for (const item of carrito) {
      const qty = Number(item.cantidad) || 0;
      await db.productos.where('id').equals(item.id).modify((producto) => {
        producto.stock -= qty;
        producto.ventas += qty;
      });
    }
  });
}

export async function deleteVenta(venta) {
  if (!venta) return;
  await db.transaction('rw', db.productos, db.ventas, async () => {
    await db.ventas.delete(venta.id);
    for (const pv of venta.productos) {
      await db.productos.where('id').equals(pv.id).modify((producto) => {
        producto.stock += pv.cantidad;
        producto.ventas = Math.max(0, producto.ventas - pv.cantidad);
      });
    }
  });
}

// ------------------ Proveedores ------------------
export async function listProveedores() {
  return db.proveedores.toArray();
}

export async function addProveedor(proveedor) {
  const payload = {
    nombre: proveedor.nombre,
    direccion: proveedor.direccion,
    telefono: proveedor.telefono,
    productos: proveedor.productos || [],
  };
  const id = await db.proveedores.add(payload);
  return { id, ...payload };
}

export async function updateProveedor(id, changes) {
  const payload = { ...changes };
  await db.proveedores.update(id, payload);
}

export async function deleteProveedor(id) {
  if (!id) return;
  await db.proveedores.delete(id);
}
