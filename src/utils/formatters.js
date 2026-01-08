/**
 * Utilidades de formateo
 */

export const normalizeTxt = (s) => (s ?? '')
  .toString()
  .toLowerCase()
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .trim();

export const tokenize = (s) => normalizeTxt(s).split(/\s+/).filter(Boolean);

export const productHaystack = (p) => 
  normalizeTxt(`${p?.nombre ?? ''} ${p?.codigoBarras ?? ''} ${p?.categoria ?? ''}`);

export const matchesQuery = (p, q) => {
  const tokens = tokenize(q);
  if (tokens.length === 0) return true;
  const hay = productHaystack(p);
  return tokens.every(t => hay.includes(t));
};

export const fmtFechaHora = (d) => {
  if (!d) return '';
  const date = typeof d === 'string' ? new Date(d) : d;
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${day}/${month}/${year} ${hours}:${minutes}`;
};

export const formatError = (e) => {
  if (!e) return 'Error desconocido';
  const msg = e.message || e.msg || e.error || '';
  const details = e.details || e.detail || '';
  const hint = e.hint || '';
  if (msg || details || hint) {
    return [msg, details, hint].filter(Boolean).join(' | ');
  }
  try { return JSON.stringify(e); } catch { return String(e); }
};

export const metodoPagoLabel = (mp) => {
  const labels = {
    efectivo: 'Efectivo',
    debito: 'Débito',
    credito: 'Crédito',
    mercado_pago: 'Mercado Pago',
    qr: 'QR',
    transferencia: 'Transferencia'
  };
  return labels[mp] || mp;
};

export const formatHour = (h) => `${String(Math.floor(h)).padStart(2, '0')}:00`;
