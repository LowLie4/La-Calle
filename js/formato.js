// Formato de números para la interfaz (estilo español: punto de miles, coma decimal).
// No forma parte de la simulación, así que puede usar cualquier función de Math.

const SUFIJOS = [
  { valor: 1e15, texto: 'mil B' },
  { valor: 1e12, texto: 'B' },
  { valor: 1e9, texto: 'mil M' },
  { valor: 1e6, texto: 'M' },
];

/** Agrupa los miles con punto: 18300 → "18.300". */
function agrupar(entero) {
  return String(entero).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** Redondea a 3 cifras significativas y quita los ceros sobrantes: 1.240 → "1,24". */
function tresCifras(x) {
  const decimales = x >= 100 ? 0 : x >= 10 ? 1 : 2;
  return x.toFixed(decimales).replace(/\.?0+$/, '').replace('.', ',');
}

export function formatearNumero(n) {
  if (!Number.isFinite(n)) return '—';
  const signo = n < 0 ? '-' : '';
  const a = Math.abs(n);
  for (const s of SUFIJOS) {
    if (a >= s.valor) return `${signo}${tresCifras(a / s.valor)} ${s.texto}`;
  }
  return signo + agrupar(Math.floor(a));
}

/** Los importes se guardan en céntimos; se muestran como monedas. */
export function formatearMonedas(centimos) {
  const signo = centimos < 0 ? '-' : '';
  const a = Math.abs(centimos);
  if (a < 100000) {
    const enteros = Math.floor(a / 100);
    const cent = String(Math.floor(a % 100)).padStart(2, '0');
    return `${signo}${agrupar(enteros)},${cent}`;
  }
  return signo + formatearNumero(Math.floor(a / 100));
}

export function formatearEstrellas(fama) {
  return fama.toFixed(1).replace('.', ',');
}
