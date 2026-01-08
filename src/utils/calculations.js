/**
 * Utilidades de cálculo de precios
 */

// Precio efectivo (respeta oferta). Para pesables, precio es por 100 g.
export const precioEfectivo100 = (p) => {
  if (!p) return 0;
  const base = p?.precio || 0;
  const oferta = p?.precioOferta;
  const efectivo = (oferta !== null && oferta !== undefined && oferta >= 0) ? oferta : base;
  return efectivo;
};

// Calcula el subtotal de un item del carrito
export const subtotalItem = (item) => {
  if (!item) return 0;
  const cantidad = item.cantidad || 0;
  
  // Si tiene precio personalizado, usar ese
  if (item.customPrecio !== undefined && item.customPrecio !== null) {
    return item.pesable 
      ? (cantidad / 100) * item.customPrecio 
      : cantidad * item.customPrecio;
  }
  
  const precioBase = precioEfectivo100(item);
  return item.pesable ? (cantidad / 100) * precioBase : cantidad * precioBase;
};

// Calcula el total del carrito
export const calcularTotalCarrito = (carrito) => {
  return carrito.reduce((sum, item) => sum + subtotalItem(item), 0);
};
