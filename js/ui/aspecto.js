// Aspecto visible de un local (solo interfaz). El estado guarda el aspecto elegido por cada persona
// (local.apariencia, datos/apariencia.js); los vecinos automáticos no pueden personalizar, así que, para que la
// calle no sea monótona, la vista les da una variedad determinista sacada de su nombre (sin tocar el estado).
import { aparienciaInicial, CATALOGO_APARIENCIA, CAMPOS_APARIENCIA, ICONOS_LOGO, COLORES_DE_LOGO } from '../sim/datos/apariencia.js';

/** Hash de texto (FNV-1a de 32 bits): el mismo texto da siempre el mismo número. */
export function hashTexto(texto) {
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return h >>> 0;
}

/** Elige un elemento de la lista según el hash y una sal (cada elemento del aspecto usa la suya). */
function elegir(lista, hash, sal) {
  return lista[hashTexto(`${hash}|${sal}`) % lista.length];
}

/** Variedad visual de un vecino automático: aproximadamente la mitad de las veces se queda con lo básico. */
function aparienciaDeVecino(local) {
  const clave = `${local.nombre ?? ''}|${local.bot?.estrategia ?? ''}`;
  const h = hashTexto(clave);
  const ap = aparienciaInicial();
  for (const campo of CAMPOS_APARIENCIA) {
    if (hashTexto(`${h}|usa|${campo}`) % 100 < 45) continue; // sin cambio
    // Sin las exclusivas del prestigio ni las del árbol (van al final): la lista es la de siempre y cada vecino se ve como antes.
    ap[campo] = elegir(CATALOGO_APARIENCIA[campo].filter((o) => !o.requiereVueltas && !o.requiereNodo), h, campo).id;
  }
  if (hashTexto(`${h}|usa|logo`) % 100 < 65) {
    ap.logo = { icono: elegir(ICONOS_LOGO.slice(1), h, 'icono').id, color: elegir(COLORES_DE_LOGO, h, 'color').id };
  }
  return ap;
}

/**
 * El aspecto con el que se dibuja un local: el guardado (de una persona) o, en un vecino automático, uno
 * derivado de su nombre. Siempre devuelve todos los campos, también con una partida a medio migrar.
 */
export function aparienciaVisible(local) {
  if (!local) return aparienciaInicial();
  if (local.bot) return aparienciaDeVecino(local);
  const base = aparienciaInicial();
  const guardada = local.apariencia ?? {};
  return { ...base, ...guardada, logo: { ...base.logo, ...(guardada.logo ?? {}) } };
}
