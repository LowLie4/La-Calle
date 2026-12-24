// Quitar a alguien de una calle con amigos, o irse uno mismo (docs/sabotaje.md, sección 18; docs/supabase.md). Aquí está lo
// que le pasa a la calle; quién puede pedirlo y el borrado del miembro son cosa del servidor (`op: 'expulsar'` en
// servidor/sync.js).
//
// El local de quien se va pasa a ser un vecino automático nuevo: no hereda nada de la persona, ni la persona deja nada
// pendiente con los demás. Así su sitio vuelve a ser de los que el servidor da a quien se une (huecoLibre).
//
// Sin campos nuevos obligatorios en el estado: solo entradas del registro { tipo: 'salida', nombre } y el nombre de quien se
// fue en las que ya había (`nombre` y `nombreCon`), porque su sitio lo ocupará otro. Todo es determinista.
import { anfitrionDe } from './anfitrion.js';
import { statsIniciales } from './estado.js';
import { crearBots, MAX_REGISTRO } from './bots.js';
import { NOMBRES_BOTS } from './datos/bots.js';
import { olvidarEnSabotajes } from './sabotajes.js';
import { olvidarEnVecindad } from './vecinos.js';
import { olvidarEnEspeciales } from './especiales.js';
import { olvidarEnRetos } from './retos.js';
import { mezclarSemilla } from './prng.js';

const SAL_EXPULSION = 0xad105; // distingue esta semilla de la de los vecinos con los que empezó la calle

/** Lo que responde el servidor a quien ya no es de la calle (403). El navegador lo reconoce por este texto. */
export const ERROR_NO_ES_DE_LA_CALLE = 'No juegas en esta calle.';

/**
 * ¿Es el local `indice` el del anfitrión de la calle? El 0 (quien la creó) mientras no se haya cedido; si se cedió, el que
 * dice `anfitrionDe` (js/sim/anfitrion.js).
 */
export function esAnfitrion(estado, indice) {
  return Boolean(estado) && Number.isInteger(indice) && indice === anfitrionDe(estado);
}

const normalizado = (nombre) => String(nombre ?? '').trim().toLowerCase();

/**
 * Un vecino automático recién abierto para el sitio `indice`: con un nombre que no lleve nadie en la calle (tampoco quien se
 * va) y, si puede ser, una estrategia que no tenga otro. Siempre un restaurante, aunque el local fuera un comercio: los
 * vecinos de una calle lo son todos, y quien se una abrirá ahí un restaurante.
 */
function vecinoNuevo(estado, indice) {
  const nombres = new Set(estado.locales.map((l) => normalizado(l.nombre)));
  const estrategias = new Set(estado.locales.map((l) => l.bot?.estrategia));
  const semilla = mezclarSemilla(mezclarSemilla((estado.semilla ^ SAL_EXPULSION) >>> 0, indice + 1), estado.intervalo >>> 0);
  const todos = crearBots(semilla, statsIniciales(estado.intervalo), NOMBRES_BOTS.length);
  const libres = todos.filter((b) => !nombres.has(normalizado(b.nombre))); // hay más nombres que sitios: nunca queda vacía
  return libres.find((b) => !estrategias.has(b.bot.estrategia)) ?? libres[0];
}

/**
 * Convierte el local de persona `indice` en un vecino automático nuevo y lo cuenta en el registro. Muta el estado. Devuelve
 * false, sin tocar nada, si no hay local o ya lo lleva un vecino automático. No mira quién lo pide.
 */
export function convertirEnBot(estado, indice) {
  const local = estado.locales[indice];
  if (!local || local.bot) return false;
  const { nombre } = local;
  olvidarEnSabotajes(estado, indice, estado.intervalo);
  olvidarEnVecindad(estado, indice);
  olvidarEnEspeciales(estado, indice);
  olvidarEnRetos(estado, indice);
  for (const r of estado.registro) {
    if (r.local === indice) r.nombre ??= nombre;
    if (r.con === indice) r.nombreCon ??= nombre;
  }
  estado.locales[indice] = vecinoNuevo(estado, indice);
  estado.registro.push({ intervalo: estado.intervalo, local: indice, tipo: 'salida', nombre });
  if (estado.registro.length > MAX_REGISTRO) estado.registro.splice(0, estado.registro.length - MAX_REGISTRO);
  return true;
}

/** ¿Está ese sitio con un vecino automático porque alguien se fue de él? (para que repetir la petición no sea un error) */
export function sitioDejado(estado, indice) {
  if (!estado.locales[indice]?.bot) return false;
  return estado.registro.filter((r) => r.local === indice && (r.tipo === 'salida' || r.tipo === 'llegada')).at(-1)?.tipo === 'salida';
}
