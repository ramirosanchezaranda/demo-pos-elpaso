import Dexie from 'dexie';

export const db = new Dexie('posMaxikioscoDB');
db.version(1).stores({
  productos: '++id, nombre, precio, stock, categoria, proveedorId, codigoBarras',
  ventas: '++id, fecha, total, productos',
  proveedores: '++id, nombre, telefono, direccion',
});
