/**
 * Datos principales de la base de datos
 * Contiene TODOS los productos, ventas y proveedores extraídos de SQL
 * Total de registros: 1,977
 * - Productos: 657 (importados de productosData.js)
 * - Ventas: 1,304 (importados de ventasData.js)
 * - Proveedores: 16 (importados de proveedoresData.js)
 */

import { productosData } from './productosData.js';
import { ventasData } from './ventasData.js';
import { proveedoresData } from './proveedoresData.js';

// Transformar productos del SQL al formato esperado por la app
const transformarProductos = (productos) => {
  return productos.map(p => ({
    id: parseInt(p.id) || p.id,
    nombre: p.nombre,
    categoria: p.categoria,
    precio: parseFloat(p.precio) || 0,
    stock: parseInt(p.stock) || 0,
    activo: p.activo === true || p.activo === 'true',
    ventas: parseInt(p.ventas) || 0,
    creadoEn: p.creadoEn,
    codigoBarras: p.codigoBarras || '',
    ofertaActiva: p.ofertaActiva === true || p.ofertaActiva === 'true',
    precioOferta: p.precioOferta ? parseFloat(p.precioOferta) : null,
    pesable: p.pesable === true || p.pesable === 'true',
    descripcion: p.descripcion || '',
    imagen: p.imagen || null
  }));
};

// Transformar ventas del SQL al formato esperado por la app
const transformarVentas = (ventas) => {
  return ventas.map(v => ({
    id: parseInt(v.id) || v.id,
    fecha: v.fecha ? new Date(v.fecha) : new Date(),
    productos: typeof v.productos === 'string' ? JSON.parse(v.productos || '[]') : (v.productos || []),
    total: parseFloat(v.total) || 0,
    metodoPago: v.metodoPago || v.metodopago || v.payment_method || 'efectivo',
    items: parseInt(v.items) || 0,
    customer_nombre: v.customer_nombre || null,
    customer_email: v.customer_email || null,
    customer_telefono: v.customer_telefono || null,
    customer_direccion: v.customer_direccion || null,
    customer_ciudad: v.customer_ciudad || null,
    customer_tipo_vivienda: v.customer_tipo_vivienda || null,
    customer_notes: v.customer_notes || null,
    estado: v.estado || 'completado',
    is_ecommerce: v.is_ecommerce === true || v.is_ecommerce === 'true',
    creadoEn: v.creadoEn,
    actualizadoEn: v.actualizadoEn
  }));
};

// Transformar proveedores del SQL al formato esperado por la app
const transformarProveedores = (proveedores) => {
  return proveedores.map(p => ({
    id: parseInt(p.id) || p.id,
    nombre: p.nombre,
    direccion: p.direccion || '',
    telefono: p.telefono || '',
    productos: typeof p.productos === 'string' ? JSON.parse(p.productos || '[]') : (p.productos || []),
    actualizadoEn: p.actualizadoEn
  }));
};

export const initialData = {
  productos: transformarProductos(productosData),
  ventas: transformarVentas(ventasData),
  proveedores: transformarProveedores(proveedoresData)
};
