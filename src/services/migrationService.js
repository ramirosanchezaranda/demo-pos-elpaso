import { db } from '../db';
import { initialData } from './datosPrincipales';

/**
 * Servicio de inicialización: carga datos principales en DexieDB
 * Los datos se cargan solo una vez al iniciar la aplicación
 */

// v2: Actualizado para cargar los 1,977 registros extraídos de SQL
const DATA_INIT_FLAG = 'pos_data_initialized_v2';

/**
 * Verifica si los datos ya fueron inicializados
 */
export function isDataInitialized() {
  return localStorage.getItem(DATA_INIT_FLAG) === 'true';
}

/**
 * Marca los datos como inicializados
 */
function markDataInitialized() {
  localStorage.setItem(DATA_INIT_FLAG, 'true');
}

/**
 * Inicializa la base de datos con los datos principales
 */
export async function initializeDatabase() {
  // Verificar si ya fue hecha
  if (isDataInitialized()) {
    console.log('[Init] ✓ Base de datos ya fue inicializada');
    return { completed: true, message: 'Base de datos ya inicializada' };
  }

  try {
    console.log('[Init] 🚀 Inicializando base de datos con datos principales...');
    
    // Limpiar datos antiguos primero
    console.log('[Init] 🧹 Limpiando datos anteriores...');
    await db.productos.clear();
    await db.ventas.clear();
    await db.proveedores.clear();

    // Cargar productos
    if (initialData.productos && initialData.productos.length > 0) {
      console.log(`[Init] 📦 Cargando ${initialData.productos.length} productos...`);
      await db.productos.bulkPut(initialData.productos);
      console.log(`[Init] ✅ ${initialData.productos.length} productos cargados`);
    }

    // Cargar ventas
    if (initialData.ventas && initialData.ventas.length > 0) {
      console.log(`[Init] 💰 Cargando ${initialData.ventas.length} ventas...`);
      await db.ventas.bulkPut(initialData.ventas);
      console.log(`[Init] ✅ ${initialData.ventas.length} ventas cargadas`);
    }

    // Cargar proveedores
    if (initialData.proveedores && initialData.proveedores.length > 0) {
      console.log(`[Init] 🏭 Cargando ${initialData.proveedores.length} proveedores...`);
      await db.proveedores.bulkPut(initialData.proveedores);
      console.log(`[Init] ✅ ${initialData.proveedores.length} proveedores cargados`);
    }

    // Marcar como inicializado
    markDataInitialized();

    const summary = `✅ Base de datos inicializada: ${initialData.productos.length} productos, ${initialData.ventas.length} ventas, ${initialData.proveedores.length} proveedores`;
    console.log(`[Init] ${summary}`);

    return {
      completed: true,
      productCount: initialData.productos.length,
      ventasCount: initialData.ventas.length,
      proveedoresCount: initialData.proveedores.length,
      message: summary,
    };
  } catch (err) {
    console.error('[Init] Error fatal inicializando base de datos:', err);
    markDataInitialized(); // Evitar reintentos
    return { completed: false, error: err.message };
  }
}

/**
 * Reinicia la base de datos (solo para desarrollo)
 */
export async function resetDatabase() {
  try {
    console.log('[Init] 🔄 Limpiando base de datos...');
    await db.productos.clear();
    await db.ventas.clear();
    await db.proveedores.clear();
    localStorage.removeItem(DATA_INIT_FLAG);
    console.log('[Init] ✅ Base de datos limpiada');
  } catch (err) {
    console.error('[Init] Error limpiando base de datos:', err);
  }
}

