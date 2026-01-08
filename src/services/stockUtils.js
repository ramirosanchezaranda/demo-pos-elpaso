// utilidades simples para stock: EOQ y sugerencias

// EOQ (Economic Order Quantity) básico: sqrt((2 * D * S) / H)
// D: demanda anual (unidades/año)
// S: costo por orden (fijo)
// H: costo de mantenimiento por unidad por año (holding cost)

export function calcEOQ({ demandaAnual = 365, costoOrden = 100, costoHolding = 0.2 }) {
  // proteger valores
  const D = Math.max(0, Number(demandaAnual) || 0);
  const S = Math.max(0.01, Number(costoOrden) || 0.01);
  const H = Math.max(0.0001, Number(costoHolding) || 0.0001);
  const q = Math.sqrt((2 * D * S) / H);
  return Math.max(0, Math.round(q));
}

// Calcular cantidad a pedir considerando lead time (dias) y objetivo de cobertura (dias)
// avgDaily: consumo medio por día
export function calcSuggestedOrder({ stockActual = 0, avgDaily = 0.1, leadTimeDays = 7, coverageDays = 14, eoq = null }) {
  const safetyNeeded = Math.max(0, Math.ceil((avgDaily * (leadTimeDays + coverageDays)) - stockActual));
  if (eoq && eoq > 0) {
    // si EOQ disponible, redondear recomendación al múltiplo de EOQ
    const batches = Math.ceil(Math.max(0, safetyNeeded) / eoq);
    return { suggestedQty: batches * eoq, safetyNeeded };
  }
  return { suggestedQty: Math.max(0, safetyNeeded), safetyNeeded };
}
