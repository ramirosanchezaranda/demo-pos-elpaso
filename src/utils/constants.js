/**
 * Constantes de la aplicación
 */

export const CATEGORIAS = [
  'Almacén',
  'Bebidas',
  'Frescos',
  'Desayuno',
  'Limpieza',
  'Perfumería',
  'Congelados',
  'Cigarrillos',
  'Golosinas',
  'Snacks',
  'Sin categoria'
];

export const DEFAULT_CATEGORIA = 'Almacén';

export const METODOS_PAGO = [
  { value: 'efectivo', label: 'Efectivo' },
  { value: 'debito', label: 'Débito' },
  { value: 'credito', label: 'Crédito' },
  { value: 'mercado_pago', label: 'Mercado Pago' },
  { value: 'qr', label: 'QR' },
  { value: 'transferencia', label: 'Transferencia' }
];

export const PRODUCTO_INICIAL = {
  nombre: '',
  categoria: DEFAULT_CATEGORIA, // 'Almacén' con acento
  precio: '',
  stock: '',
  imagen: null,
  activo: true,
  codigoBarras: '',
  pesable: false,
};

export const PROVEEDOR_INICIAL = {
  nombre: '',
  direccion: '',
  telefono: '',
  productos: []
};

export const TIENDA_NOMBRE = 'Maxikiosco El Paso';

export const PROD_PAGE_SIZE = 600;
export const GALLERY_VISIBLE_COUNT = 50;
export const LIST_VISIBLE_COUNT = 100;
