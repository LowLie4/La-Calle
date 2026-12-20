// Cómo decide un cliente: qué pediría en un local y cuánto le atrae ese local.
// Solo operaciones exactas (+ − × ÷, sqrt): el resultado es idéntico en cualquier motor.
import { PLATOS, IDS_PLATOS, platoDisponibleEnFranja } from './datos/platos.js';
import { ESTILOS } from './datos/mejoras.js';
import { estadisticasLocal, visibilidad, multiplicadorLocal, exigenciaLocal } from './local.js';

function acotar(x, min, max) {
  return Math.min(max, Math.max(min, x));
}

/**
 * Presupuesto de un perfil en un local: los clientes esperan pagar más en un local de más categoría, así que
 * su presupuesto (y el valor que dan a cada plato) escala con multiplicadorLocal.
 */
export function presupuestoEn(local, perfil) {
  return (perfil.presupuesto * multiplicadorLocal(local)) / 100;
}

/**
 * Pedido medio de un perfil en un local y franja: media de los platos ponderada por gusto y
 * por lo asequibles que le resultan. Devuelve null si no hay nada que pedir.
 * Con `conReparto`, añade `reparto`: [[id del plato, parte del pedido (0–1)], …] (para contar raciones).
 */
export function pedidoMedio(local, perfil, franja, calidadMult = estadisticasLocal(local).calidad, conReparto = false) {
  const reparto = conReparto ? [] : null;
  let sw = 0, precio = 0, coste = 0, calidad = 0, valor = 0, gusto = 0, preparacion = 0;
  const mult = multiplicadorLocal(local) / 100; // precios y costes de referencia de esta categoría
  const presupuesto = perfil.presupuesto * mult;
  for (const id of IDS_PLATOS) {
    const estado = local.platos[id];
    if (!estado || !estado.desbloqueado || !estado.activo) continue;
    const p = PLATOS[id];
    if (!platoDisponibleEnFranja(p, franja)) continue;
    const g = perfil.gustos[p.categoria] ?? 0;
    const r = estado.precio <= presupuesto ? 1 : presupuesto / estado.precio;
    const w = (0.2 + g) * r * r;
    sw += w;
    precio += w * estado.precio;
    coste += w * p.coste * mult;
    calidad += w * p.calidad * calidadMult;
    valor += w * ((calidadMult * p.precioRef * mult) / estado.precio);
    gusto += w * g;
    preparacion += w * p.preparacion;
    if (reparto) reparto.push([id, w]);
  }
  if (sw === 0) return null;
  if (reparto) for (const r of reparto) r[1] /= sw;
  return {
    ...(reparto ? { reparto } : {}),
    precio: precio / sw,
    coste: coste / sw,
    calidad: calidad / sw,
    valor: valor / sw,
    gusto: gusto / sw,
    preparacion: preparacion / sw,
  };
}

/**
 * Factores de 0 a ~3 que el perfil pondera según sus pesos.
 * Exigencia (datos/categorias.js): en un local de más categoría los clientes esperan más calidad, más ambiente y
 * más fama, así que con el mismo montaje esos factores salen más bajos (se dividen por la exigencia). Como la
 * calidad y el ambiente también dan la valoración (y de ella sale la fama), allí cuesta más ganarse la fama.
 */
export function factores(local, perfil, franja, pedido, stats) {
  const x = pedido.precio / presupuestoEn(local, perfil);
  const exigencia = exigenciaLocal(local) / 100;
  const ratioFama = local.fama / 3;
  const afinidad = ESTILOS[local.estilo]?.afinidad[perfil.id] ?? 1;
  return {
    precio: x <= 1 ? 1.2 - 0.5 * x : 0.7 / (x * x),
    calidad: acotar((pedido.calidad / 50) * Math.sqrt(pedido.valor) / exigencia, 0.1, 3),
    rapidez: 1 / (1 + 0.6 * local.espera + pedido.preparacion / 30),
    ambiente: (stats.ambiente / 40) * afinidad / exigencia,
    fama: (ratioFama * ratioFama) / exigencia,
  };
}

/** Puntuación (≥ 0) de un local para un perfil en una franja. */
export function puntuacion(local, perfil, franja, stats = estadisticasLocal(local)) {
  const pedido = pedidoMedio(local, perfil, franja, stats.calidad);
  if (!pedido) return 0;
  const f = factores(local, perfil, franja, pedido, stats);
  const w = perfil.pesos;
  const sumaPesos = w.precio + w.calidad + w.rapidez + w.ambiente + w.fama;
  const base = (w.precio * f.precio + w.calidad * f.calidad + w.rapidez * f.rapidez
    + w.ambiente * f.ambiente + w.fama * f.fama) / sumaPesos;
  return base * (0.5 + pedido.gusto / 4) * visibilidad(local, franja);
}

/**
 * Reparto de la demanda entre locales y «comer en otra parte».
 * Cuota proporcional al cubo de la puntuación: premia ser mejor sin que el líder se lo lleve todo.
 * opcionesFuera: cuántas «otras partes» compiten (una por local de la calle).
 */
export function cuotas(puntuaciones, puntuacionFuera, opcionesFuera = 1) {
  const cubos = puntuaciones.map((s) => s * s * s);
  const total = cubos.reduce((a, b) => a + b, 0) + opcionesFuera * puntuacionFuera * puntuacionFuera * puntuacionFuera;
  return cubos.map((c) => (total > 0 ? c / total : 0));
}
