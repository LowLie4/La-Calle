// Textos y lecturas del anfitrión de la calle para la interfaz (docs/sabotaje.md, sección 17). Sin DOM: se puede probar sin
// navegador. Las reglas están en js/sim/anfitrion.js.
import { T } from '../textos.js';
import { anfitrionDe, candidatosAnfitrion, cesionDe, esperaCesion } from '../sim/anfitrion.js';
import { INTERVALOS_POR_HORA_REAL } from '../sim/tiempo.js';
import { duracionReal } from './textosSabotajes.js';

const tx = T.anfitrion;
const nombreDe = (estado, k) => estado.locales[k]?.nombre ?? tx.alguien;
const VIGENCIA_AVISO = 7 * 24 * INTERVALOS_POR_HORA_REAL; // una semana real

/**
 * Lo que enseña «Reglas de la calle»: { indice, nombre, eres (¿lo es el jugador?), candidatos (índices a los que puede ceder el
 * puesto; vacío si no lo es), espera (texto con lo que falta para poder cederlo, o null) }.
 */
export function estadoAnfitrion(estado) {
  const indice = anfitrionDe(estado);
  const eres = indice === estado.jugador;
  const faltan = eres ? esperaCesion(estado, estado.intervalo) : 0;
  return { indice, nombre: nombreDe(estado, indice), eres, candidatos: eres ? candidatosAnfitrion(estado) : [], espera: faltan > 0 ? duracionReal(faltan) : null };
}

/** Texto de la novedad de una cesión, o null si la entrada no es de ese tipo. `nombre` es el local de quien cedió el puesto. */
export function textoNovedadAnfitrion(estado, r, nombre) {
  return r?.tipo === 'anfitrion' ? tx.novedad(nombre, nombreDe(estado, r.con)) : null;
}

/**
 * Aviso para el nuevo anfitrión, con la forma de avisosDeVecinos (textosVecinos.js). `vigencia`: hasta cuándo se cuenta en un
 * navegador que aún no había anunciado nada; es larga, porque hay que enterarse aunque se vuelva al día siguiente.
 */
export function avisosDeAnfitrion(estado) {
  const c = cesionDe(estado);
  if (!c || c.a !== estado.jugador || anfitrionDe(estado) !== estado.jugador) return [];
  return [{
    clave: `anfitrion:${c.de}:${c.intervalo}`, intervalo: c.intervalo, texto: tx.aviso(nombreDe(estado, c.de)), sonido: 'mision', vigencia: VIGENCIA_AVISO,
  }];
}
