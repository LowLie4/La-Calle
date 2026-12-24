// Progreso sin conexión: el restaurante sigue abierto mientras no juegas, pero rinde menos.
//
// - Abierto sin ti: hasta `limiteHoras` (4 h, +2 por nivel de encargado de noche y hasta +4 con «Turno largo» del árbol, máximo 24) desde que te fuiste;
//   luego cierra (ni clientes ni sueldos) hasta que vuelves.
// - Sin ti el servicio rinde menos (ausencia.js): la primera GRACIA_INTERVALOS (1 hora real) cuenta como si
//   estuvieras; después, de lo que gana el local solo te quedas el FACTOR_AUSENCIA % (20 %). Las pérdidas no se
//   recortan. Los bots no se penalizan.
//
// Las mismas reglas valen en solitario (ponerseAlDia) y en una calle con amigos, donde el servidor (servidor/sync.js)
// apunta en cada local hasta cuándo abre (abiertoHasta) y hasta cuándo cuenta su dueño como presente
// (presenteHasta) con marcarPresencia, y la calle avanza con avanzarCalle. El navegador de una calle con amigos
// usa las mismas funciones sobre su copia del estado, así que predice lo mismo que calculará el servidor.
import { avanzar } from './estado.js';
import { estadisticasLocal } from './local.js';
import { IDS_PERFILES } from './datos/perfiles.js';
import { intervaloDesdeMs, msDesdeIntervalo, INTERVALOS_POR_HORA_REAL } from './tiempo.js';
import { GRACIA_INTERVALOS } from './ausencia.js';

export { FACTOR_AUSENCIA, GRACIA_INTERVALOS, gananciaAusente, presente, netoConAusencia, factorAusencia } from './ausencia.js';

export function limiteIntervalos(local) {
  return estadisticasLocal(local).limiteHoras * INTERVALOS_POR_HORA_REAL;
}

/**
 * El dueño del local está aquí en el intervalo i (ha hecho algo o tiene el juego a la vista): su local abre al
 * menos hasta i + su límite sin conexión y él cuenta como presente hasta i + la gracia. Nunca acorta. Muta el local.
 */
export function marcarPresencia(local, i) {
  local.abiertoHasta = Math.max(local.abiertoHasta ?? 0, i + limiteIntervalos(local));
  local.presenteHasta = Math.max(local.presenteHasta ?? 0, i + GRACIA_INTERVALOS);
}

/** Deja la calle dormida hasta `hasta`: nadie está abierto, así que no pasa nada (ni bots ni colas). Muta el estado. */
function dormir(estado, hasta) {
  for (const l of estado.locales) {
    for (const id of IDS_PERFILES) l.cola[id] = 0;
    l.espera = 0;
  }
  estado.intervalo = hasta;
}

/**
 * Avanza la calle hasta `hasta` gastando como mucho presupuesto.restante intervalos simulados (sin presupuesto,
 * todos). Si todos los locales de personas están cerrados (pasaron su abiertoHasta), la calle duerme: salta sin
 * simular. Puede mutar `estado`. Devuelve { estado, llegado, resumen (del último tramo simulado, o null),
 * dormidos (intervalos saltados) }.
 */
export function avanzarCalle(estado, hasta, presupuesto = { restante: Infinity }) {
  let e = estado;
  let resumen = null;
  let dormidos = 0;
  while (e.intervalo < hasta) {
    let finActividad = -Infinity;
    for (const l of e.locales) if (!l.bot) finActividad = Math.max(finActividad, l.abiertoHasta ?? Infinity);
    if (e.intervalo >= finActividad) {
      dormidos += hasta - e.intervalo;
      dormir(e, hasta);
      break;
    }
    const paso = Math.min(hasta, finActividad, e.intervalo + presupuesto.restante);
    if (paso <= e.intervalo) return { estado: e, llegado: false, resumen, dormidos };
    presupuesto.restante -= paso - e.intervalo;
    ({ estado: e, resumen } = avanzar(e, paso));
  }
  return { estado: e, llegado: true, resumen, dormidos };
}

/**
 * Simula la ausencia hasta el momento actual. Si el reloj va hacia atrás, no hace nada.
 * En solitario, el local abre hasta su límite y la gracia cuenta desde el último intervalo simulado (cuando te
 * fuiste). En una calle con amigos, valen el abiertoHasta y el presenteHasta que fijó el servidor.
 * Devuelve { estado, resumen, ausenciaMs }; en el resumen, `recorte` es lo que no se ha ganado por no estar.
 */
export function ponerseAlDia(estado, ahoraMs) {
  const objetivo = intervaloDesdeMs(ahoraMs);
  const ausenciaMs = Math.max(0, ahoraMs - msDesdeIntervalo(estado.intervalo));
  if (objetivo <= estado.intervalo) return { ...avanzar(estado, objetivo), ausenciaMs };
  const copia = structuredClone(estado);
  const propio = copia.locales[copia.jugador];
  const solitario = propio.abiertoHasta === undefined || propio.abiertoHasta === null;
  if (solitario) marcarPresencia(propio, copia.intervalo);
  const r = avanzarCalle(copia, objetivo);
  const resumen = r.resumen ?? avanzar(r.estado, r.estado.intervalo).resumen;
  resumen.cerrados += r.dormidos;
  if (solitario) { // en solitario estos campos solo sirven durante la ausencia: al volver, juegas tú
    const l = r.estado.locales[r.estado.jugador];
    delete l.abiertoHasta;
    delete l.presenteHasta;
    delete l.netoAusente;
  }
  return { estado: r.estado, resumen, ausenciaMs };
}
