// Ayuda de teclado para los minijuegos de arreglo hechos con botones (desmentir, cables): las flechas mueven el foco entre los
// botones que se pueden pulsar. Es solo interfaz (usa el DOM al llamarla).

/**
 * Mueve el foco entre `botones` (los deshabilitados se saltan) según la tecla: flecha abajo o derecha, al siguiente; arriba o
 * izquierda, al anterior. Devuelve true si la tecla era una flecha y había algo a lo que mover el foco.
 */
export function moverFoco(botones, tecla, enfocado = typeof document !== 'undefined' ? document.activeElement : null) {
  if (typeof tecla !== 'string' || !tecla.startsWith('Arrow')) return false;
  const libres = botones.filter((b) => !b.disabled);
  if (!libres.length) return false;
  const actual = libres.indexOf(enfocado);
  const paso = tecla === 'ArrowDown' || tecla === 'ArrowRight' ? 1 : -1;
  const destino = actual < 0 ? (paso > 0 ? 0 : libres.length - 1) : (actual + paso + libres.length) % libres.length;
  libres[destino].focus({ preventScroll: true });
  return true;
}
