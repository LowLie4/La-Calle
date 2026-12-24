// Textos y lecturas de los retos de calle para la interfaz (docs/retos-de-calle.md). Sin DOM: se puede probar sin navegador.
// Las reglas están en js/sim/retos.js; la tarjeta de la pestaña Calle, en js/ui/paneles.js (seccionReto).
import { T } from '../textos.js';
import { formatearMonedas, formatearNumero } from '../formato.js';
import {
  almaDe, finDeSemana, hayPersonasParaReto, premioActivo, reglaRetos, retoActual, semanaDe, totalReto,
} from '../sim/retos.js';
import { ESPERA_REGLA } from '../sim/datos/sabotajes.js';
import { RETOS, SEMANA } from '../sim/datos/retos.js';
import { anfitrionDe } from '../sim/anfitrion.js';
import { INTERVALOS_POR_HORA_REAL } from '../sim/tiempo.js';
import { duracionReal } from './textosSabotajes.js';

const tx = T.retos;

/** Nombre, icono y textos de un reto. Uno que esta web no conozca (un servidor más nuevo) también tiene los suyos. */
export const datosReto = (id) => (Object.hasOwn(tx.catalogo, id) ? tx.catalogo[id] : tx.desconocido);

/** Tiempo real con días: «3 días y 4 h», «1 día», «5 h», «12 min». */
export function plazoReal(intervalos) {
  if (intervalos <= INTERVALOS_POR_HORA_REAL) return duracionReal(intervalos);
  const horas = Math.ceil(intervalos / INTERVALOS_POR_HORA_REAL);
  const d = Math.floor(horas / 24);
  const h = horas % 24;
  if (d === 0) return `${h} h`;
  const dias = d === 1 ? '1 día' : `${d} días`;
  return h === 0 ? dias : `${dias} y ${h} h`;
}

/** Una cantidad de lo que cuenta el reto: monedas o un número entero. */
export function cantidadReto(id, n) {
  return RETOS[id]?.medida === 'ingresos' ? `🪙 ${formatearMonedas(Math.floor(n))}` : formatearNumero(Math.floor(n));
}

const nombreDe = (estado, k) => estado.locales[k]?.nombre ?? tx.alguien;
const porCiento = (parte, total) => Math.floor((100 * parte) / total);

/**
 * Lo que enseña la tarjeta de la pestaña Calle, o null si en la calle no hay bastantes personas:
 * { reto: null | { id, icono, nombre, descripcion, lleva, objetivo, pct, hecho, quedan, otros (texto o null),
 *     filas: [{ indice, nombre, tuyo, cantidad, pct (de su parte), primero }] (de quien más se acerca a su parte a quien menos) },
 *   premio (lo que le queda, o null), alma: null | { nombre, tuyo }, fallido (tanto por ciento al que se quedó el anterior, o null),
 *   activos, hechos }
 */
export function estadoReto(estado) {
  if (!hayPersonasParaReto(estado)) return null;
  const i = estado.intervalo;
  const r = estado.barrio?.retos;
  const actual = retoActual(estado, i);
  const premio = premioActivo(estado, i);
  const alma = almaDe(estado, i);
  let reto = null;
  if (actual) {
    const d = datosReto(actual.id);
    const total = totalReto(actual);
    const hecho = actual.hecho !== null;
    const filas = actual.aportes
      .map((a) => ({
        indice: a.local, nombre: nombreDe(estado, a.local), tuyo: a.local === estado.jugador,
        cantidad: cantidadReto(actual.id, a.suma), pct: porCiento(a.suma, a.parte), razon: a.suma / a.parte,
      }))
      .sort((a, b) => b.razon - a.razon || a.indice - b.indice)
      .map(({ razon, ...f }, n) => ({ ...f, primero: n === 0 && razon > 0 }));
    reto = {
      id: actual.id, icono: d.icono, nombre: d.nombre, descripcion: d.descripcion,
      lleva: cantidadReto(actual.id, total), objetivo: cantidadReto(actual.id, actual.objetivo),
      pct: hecho ? 100 : Math.min(99, porCiento(total, actual.objetivo)), hecho,
      quedan: plazoReal(finDeSemana(actual.semana) - i), otros: actual.otros > 0 ? cantidadReto(actual.id, actual.otros) : null, filas,
    };
  }
  const { ultimo } = r ?? {};
  return {
    reto,
    premio: premio ? plazoReal(premio.hasta - i) : null,
    alma: alma ? { nombre: nombreDe(estado, alma.local), tuyo: alma.local === estado.jugador } : null,
    fallido: ultimo && !ultimo.hecho && ultimo.semana === semanaDe(i) - 1 ? porCiento(ultimo.total, ultimo.objetivo) : null,
    activos: reglaRetos(estado).activos,
    hechos: r?.hechos ?? 0,
  };
}

/** Lo que enseña el interruptor de «Reglas de la calle» (como estadoRegla, de los sabotajes). */
export function estadoReglaRetos(estado) {
  const { activos, cambio } = reglaRetos(estado);
  const indice = anfitrionDe(estado);
  const esAnfitrion = indice === estado.jugador;
  const faltan = !activos && cambio !== null ? Math.max(0, cambio + ESPERA_REGLA - estado.intervalo) : 0;
  return {
    activo: activos, esAnfitrion, anfitrion: nombreDe(estado, indice), espera: faltan > 0 ? duracionReal(faltan) : null,
    puedeCambiar: esAnfitrion && faltan === 0, siguiente: !activos,
  };
}

/** Etiqueta junto al nombre de un local en la lista de la calle: { texto, titulo } o null. */
export function etiquetaAlma(estado, k) {
  const a = almaDe(estado, estado.intervalo);
  if (!a || a.local !== k) return null;
  return { texto: tx.alma.etiqueta, titulo: tx.alma.titulo(estado.locales[k].retos?.almas ?? 1) };
}

/** Texto de una novedad del registro de la calle, o null si la entrada no es de los retos. */
export function textoNovedadReto(r, nombre) {
  if (r?.tipo === 'reto') return tx.novedad(datosReto(r.id).nombre, nombre);
  if (r?.tipo === 'regla_retos') return r.id === 'si' ? tx.regla.novedadSi(nombre) : tx.regla.novedadNo(nombre);
  return null;
}

/**
 * Avisos de los retos para quien juega, con la forma de avisosDeVecinos (textosVecinos.js): empieza uno, se ha conseguido o se
 * ha acabado la semana. `vigencia`: en un navegador que aún no ha anunciado nada se cuentan los de la última semana.
 */
export function avisosDeRetos(estado) {
  if (!hayPersonasParaReto(estado)) return [];
  const r = estado.barrio?.retos;
  const lista = [];
  const u = r?.ultimo;
  if (u) {
    const { nombre } = datosReto(u.id);
    if (u.hecho) {
      const alma = r.alma?.semana === u.semana && r.alma.local !== null ? r.alma : null;
      const quien = !alma ? '' : alma.local === estado.jugador ? tx.aviso.almaTuya : tx.aviso.alma(nombreDe(estado, alma.local));
      lista.push({ clave: `reto-si:${u.semana}`, intervalo: u.intervalo, texto: `${tx.aviso.conseguido(nombre)}${quien}`, sonido: 'mision', vigencia: SEMANA });
    } else {
      lista.push({
        clave: `reto-no:${u.semana}`, intervalo: u.intervalo, texto: tx.aviso.fallido(nombre, porCiento(u.total, u.objetivo)), sonido: 'campanilla', vigencia: SEMANA,
      });
    }
  }
  const actual = retoActual(estado, estado.intervalo);
  if (actual && actual.hecho === null) {
    const { nombre, descripcion } = datosReto(actual.id);
    lista.push({
      clave: `reto-nuevo:${actual.semana}`, intervalo: actual.desde, texto: tx.aviso.nuevo(nombre, descripcion, cantidadReto(actual.id, actual.objetivo)), sonido: 'campanilla', vigencia: SEMANA,
    });
  }
  return lista;
}

/** Lo que se ve en la calle en 3D: { fiesta (guirnaldas del premio), alma: { indice, nombre } | null (la estatua) }. */
export function visualRetos(estado) {
  const alma = almaDe(estado, estado.intervalo);
  return {
    fiesta: premioActivo(estado, estado.intervalo) !== null,
    alma: alma ? { indice: alma.local, nombre: nombreDe(estado, alma.local) } : null,
  };
}
