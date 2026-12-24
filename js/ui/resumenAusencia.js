// Momentos destacados de «Mientras no estabas»: se calculan comparando el estado de antes de la ausencia con
// el de después y con el resumen de la simulación sin conexión (sinConexion.js → avanzar). Sin DOM: devuelve
// textos, y app.js los pinta en el diálogo #ausencia.
import { datosNegocio } from '../sim/datos/negocios.js';
import { PLATOS } from '../sim/datos/platos.js';
import { progresoMisiones } from '../sim/misiones.js';
import { rachaVigente, diariaPorReclamar } from '../sim/diarias.js';
import { diaDeIntervalo } from '../sim/tiempo.js';
import { formatearMonedas, formatearNumero, formatearEstrellas } from '../formato.js';
import { textoResena, autorResena, estrellasTexto } from './textosResenas.js';
import { eventosAusencia } from './textosEventos.js';
import { idLinea } from './negocio.js';
import { textoEspecialesAusencia } from './textosEspeciales.js';

const plural = (n, uno, varios) => (n === 1 ? uno : varios);

/** Lo mejor y lo peor de la ausencia, en frases cortas (en orden de importancia). */
export function momentosDestacados(antes, despues, resumen) {
  const textos = [];
  const la = antes.locales[antes.jugador];
  const ld = despues.locales[despues.jugador];
  const linea = idLinea(ld);

  // Mejor hora del día (ingresos sumados de todos los días que pasaron) y plato más pedido.
  const porHora = resumen.porHora ?? [];
  let mejor = -1;
  for (let h = 0; h < porHora.length; h++) if (porHora[h] > 0 && (mejor < 0 || porHora[h] > porHora[mejor])) mejor = h;
  if (mejor >= 0) textos.push(`⏰ Tu mejor hora fue la de las ${String(mejor).padStart(2, '0')}:00 (🪙 ${formatearMonedas(porHora[mejor])}).`);
  const platos = Object.entries(resumen.platos ?? {}).filter(([, n]) => n >= 1).sort((a, b) => b[1] - a[1]);
  if (platos.length) {
    const [id, n] = platos[0];
    const unidad = linea === 'comercio' ? plural(Math.floor(n), 'unidad', 'unidades') : plural(Math.floor(n), 'ración', 'raciones');
    textos.push(`${linea === 'comercio' ? '🛒 Lo más vendido' : '🍽️ Lo más pedido'}: ${PLATOS[id]?.nombre ?? id} (${formatearNumero(Math.floor(n))} ${unidad}).`);
  }

  // Récords de este local (si es el mismo local: tras un traspaso no se comparan).
  if ((la.categoria ?? 0) === (ld.categoria ?? 0) && la.records && ld.records) {
    const r0 = la.records;
    const r1 = ld.records;
    if (r1.mejorDiaClientes > r0.mejorDiaClientes && Math.floor(r1.mejorDiaClientes) > Math.floor(r0.mejorDiaClientes)) {
      textos.push(`🏆 ¡Récord de clientes en un día: ${formatearNumero(Math.floor(r1.mejorDiaClientes))}!`);
    }
    if (r1.mejorDiaIngresos > r0.mejorDiaIngresos && Math.floor(r1.mejorDiaIngresos / 100) > Math.floor(r0.mejorDiaIngresos / 100)) {
      textos.push(`🏆 ¡Récord de caja en un día: 🪙 ${formatearMonedas(r1.mejorDiaIngresos)}!`);
    }
    if ((r1.mejorFama ?? 0) >= (r0.mejorFama ?? 0) + 0.05) textos.push(`🏆 ¡Tu mejor fama: ${formatearEstrellas(r1.mejorFama)} ⭐!`);

    // Misiones de la categoría cumplidas mientras tanto (y si ya se puede subir).
    const hechasAntes = new Set(progresoMisiones(la).filter((m) => m.hecha).map((m) => m.id));
    const ahora = progresoMisiones(ld);
    const nuevas = ahora.filter((m) => m.hecha && !hechasAntes.has(m.id));
    if (nuevas.length) {
      const todas = ahora.every((m) => m.hecha);
      const siguiente = datosNegocio(ld).categorias[(ld.categoria ?? 0) + 1];
      textos.push(`🎯 ${plural(nuevas.length, 'Misión cumplida', `${nuevas.length} misiones cumplidas`)}: ${nuevas.map((m) => m.texto.toLowerCase()).join('; ')}.`
        + (todas && siguiente ? ` ¡Ya puedes pasar a ${siguiente.nombre.toLowerCase()} ${siguiente.icono}!` : ''));
    }
  }

  // Misiones diarias: los días que terminaron por el camino y el de hoy.
  const dias = resumen.diarias ?? [];
  if (dias.length) {
    const hechas = dias.reduce((a, d) => a + d.hechas, 0);
    const total = dias.reduce((a, d) => a + d.total, 0);
    const perdidas = dias.reduce((a, d) => a + d.sinReclamar, 0);
    textos.push(`📅 Misiones diarias: tu local cumplió ${hechas} de ${total} en ${dias.length} ${plural(dias.length, 'día', 'días')}`
      + (perdidas > 0 ? `; ${perdidas} ${plural(perdidas, 'premio se ha perdido', 'premios se han perdido')} por no reclamarlos a tiempo.` : '.'));
  }
  const d = ld.diaria;
  if (d) {
    const hoy = d.misiones.filter((m) => m.hecha).length;
    const porReclamar = diariaPorReclamar(ld);
    textos.push(`📋 Hoy llevas ${hoy} de ${d.misiones.length} misiones diarias${porReclamar ? ': ¡reclama los premios en Misiones antes de que acabe el día!' : '.'}`);
  }
  // Racha: si se ha mantenido o se ha perdido.
  const diaAntes = diaDeIntervalo(antes.intervalo - 1);
  const diaAhora = diaDeIntervalo(despues.intervalo - 1);
  const rachaAntes = rachaVigente(la, diaAntes);
  const rachaAhora = rachaVigente(ld, diaAhora);
  if (rachaAntes > 0 && rachaAhora < rachaAntes) { // si siguiera, no podría ser menor
    textos.push(`💔 Has perdido tu racha de ${rachaAntes} ${plural(rachaAntes, 'día', 'días')}: un día sin cumplir ninguna misión diaria.`);
  } else if (rachaAhora > 1) textos.push(`🔥 Racha de ${rachaAhora} días seguidos cumpliendo misiones diarias.`);

  // Eventos de calle de los días que pasaron y cómo le fue al local cada uno.
  textos.push(...eventosAusencia(resumen, despues));

  // Clientes especiales que vinieron (js/sim/especiales.js).
  const especiales = textoEspecialesAusencia(resumen);
  if (especiales) textos.push(especiales);

  // Reseñas que dejaron los clientes mientras tanto: cuántas, la mejor y la peor.
  const rs = resumen.resenas;
  if (rs && rs.total > 0) {
    const cita = (r) => `${estrellasTexto(r.estrellas)} «${textoResena(r, linea)}» — ${autorResena(r)}`;
    textos.push(`💬 ${formatearNumero(rs.total)} ${plural(rs.total, 'reseña nueva', 'reseñas nuevas')} (${formatearEstrellas(rs.sumaEstrellas / rs.total)} ★ de media). Míralas en Opiniones.`);
    if (rs.mejor) textos.push(`👍 La mejor: ${cita(rs.mejor)}`);
    if (rs.peor && rs.peor !== rs.mejor && rs.peor.estrellas < rs.mejor.estrellas) textos.push(`👎 La peor: ${cita(rs.peor)}`);
  }
  return textos;
}

/** Orden de la clasificación de carrera (como la pestaña Calle): categoría y, a igualdad, lo ingresado. */
function ordenCarrera(estado) {
  const total = (l) => (l.historial ?? []).reduce((a, h) => a + (h.ingresos ?? 0), 0) + (l.stats?.ingresosTotales ?? 0);
  return estado.locales.map((l, k) => ({ k, cat: l.categoria ?? 0, total: total(l) }))
    .sort((a, b) => b.cat - a.cat || b.total - a.total || a.k - b.k)
    .map((f) => f.k);
}

/**
 * Vecinos que te han adelantado y a los que has adelantado en la clasificación de carrera de la calle.
 * Solo compara los locales que siguen siendo los mismos (por índice y nombre). Devuelve textos.
 */
export function cambiosClasificacion(antes, despues) {
  const yo = despues.jugador;
  if (antes.jugador !== yo || !antes.locales[yo] || !despues.locales[yo]) return [];
  const pa = ordenCarrera(antes);
  const pd = ordenCarrera(despues);
  const delante = (orden, k) => orden.indexOf(k) < orden.indexOf(yo);
  const adelantados = [];
  const adelantan = [];
  for (let k = 0; k < despues.locales.length; k++) {
    if (k === yo || !antes.locales[k] || antes.locales[k].nombre !== despues.locales[k].nombre) continue;
    if (delante(pa, k) && !delante(pd, k)) adelantados.push(despues.locales[k].nombre);
    if (!delante(pa, k) && delante(pd, k)) adelantan.push(despues.locales[k].nombre);
  }
  const textos = [];
  if (adelantados.length) textos.push(`📈 Has adelantado a ${adelantados.join(', ')} en la clasificación de la calle.`);
  if (adelantan.length) textos.push(`📉 ${adelantan.join(', ')} te ${adelantan.length === 1 ? 'ha' : 'han'} adelantado en la clasificación de la calle.`);
  return textos;
}
