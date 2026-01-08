import { db } from '../db';

// Datos de prueba para desarrollo
export async function inicializarDatosPrueba() {
  try {
    // Verificar si ya hay datos
    const productosCount = await db.productos.count();
    const ventasCount = await db.ventas.count();

    if (productosCount > 0 || ventasCount > 0) {
      console.log('Datos de prueba ya existen');
      return;
    }

    console.log('Inicializando datos de prueba...');

    // Productos de prueba
    const productosPrueba = [
      {
        nombre: 'Coca Cola 500ml',
        categoria: 'Bebidas',
        precio: 850,
        stock: 50,
        activo: true,
        ventas: 0,
        codigoBarras: '123456789',
        ofertaActiva: false,
        precioOferta: null,
        pesable: false,
        creadoEn: new Date().toISOString()
      },
      {
        nombre: 'Pan Lactal',
        categoria: 'Panadería',
        precio: 1200,
        stock: 20,
        activo: true,
        ventas: 0,
        codigoBarras: '987654321',
        ofertaActiva: false,
        precioOferta: null,
        pesable: false,
        creadoEn: new Date().toISOString()
      },
      {
        nombre: 'Leche Entera 1L',
        categoria: 'Lácteos',
        precio: 950,
        stock: 30,
        activo: true,
        ventas: 0,
        codigoBarras: '456789123',
        ofertaActiva: false,
        precioOferta: null,
        pesable: false,
        creadoEn: new Date().toISOString()
      }
    ];

    // Ventas de prueba
    const ventasPrueba = [
      {
        fecha: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(), // Ayer
        productos: [
          {
            id: 1,
            nombre: 'Coca Cola 500ml',
            cantidad: 2,
            precio: 850
          }
        ],
        total: 1700,
        metodoPago: 'efectivo'
      },
      {
        fecha: new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString(), // Hace 12 horas
        productos: [
          {
            id: 2,
            nombre: 'Pan Lactal',
            cantidad: 1,
            precio: 1200
          },
          {
            id: 3,
            nombre: 'Leche Entera 1L',
            cantidad: 1,
            precio: 950
          }
        ],
        total: 2150,
        metodoPago: 'debito'
      }
    ];

    // Insertar productos y actualizar ventas acumuladas
    for (const producto of productosPrueba) {
      const id = await db.productos.add(producto);
      console.log(`Producto agregado: ${producto.nombre} (ID: ${id})`);
    }

    // Insertar ventas
    for (const venta of ventasPrueba) {
      await db.ventas.add(venta);
      console.log(`Venta agregada: $${venta.total} - ${venta.metodoPago}`);
    }

    // Actualizar ventas acumuladas en productos
    await db.productos.where('id').equals(1).modify(p => { p.ventas += 2; p.stock -= 2; });
    await db.productos.where('id').equals(2).modify(p => { p.ventas += 1; p.stock -= 1; });
    await db.productos.where('id').equals(3).modify(p => { p.ventas += 1; p.stock -= 1; });

    console.log('Datos de prueba inicializados correctamente');

  } catch (error) {
    console.error('Error inicializando datos de prueba:', error);
  }
}
