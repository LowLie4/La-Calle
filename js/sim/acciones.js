// Acciones del jugador como funciones puras: (estado, acción) → { ok, estado } o { ok: false, error }.
// El servidor podrá reaplicarlas para validar la partida.
import { MEJORAS, ESTILOS } from './datos/mejoras.js';
import { PLATOS } from './datos/platos.js';

export function costeMejora(id, nivel) {
  const m = MEJORAS[id];
  let c = m.costeBase;
  for (let k = 0; k < nivel; k++) c = Math.floor((c * m.crecimiento) / 100);
  return c;
}

export function costeEstilo(local) {
  return 5000 + 2000 * local.niveles.decoracion;
}

export const PRECIO_MINIMO = 10;
export function precioMaximo(idPlato) {
  return PLATOS[idPlato].precioRef * 4;
}

function error(texto) {
  return { ok: false, error: texto };
}

const MANEJADORES = {
  comprarMejora(local, { id }) {
    const m = MEJORAS[id];
    if (!m) return 'Esa mejora no existe.';
    const nivel = local.niveles[id];
    if (nivel >= m.max) return 'Ya está al máximo.';
    const coste = costeMejora(id, nivel);
    if (local.dinero < coste) return 'No tienes dinero suficiente.';
    local.dinero -= coste;
    local.niveles[id] = nivel + 1;
    return null;
  },
  investigarPlato(local, { id }) {
    const p = PLATOS[id];
    if (!p) return 'Ese plato no existe.';
    if (local.platos[id].desbloqueado) return 'Ya conoces esa receta.';
    if (p.requiere && local.niveles[p.requiere.mejora] < p.requiere.nivel) return 'Te falta equipo para esta receta.';
    if (local.dinero < p.investigacion) return 'No tienes dinero suficiente.';
    local.dinero -= p.investigacion;
    local.platos[id].desbloqueado = true;
    local.platos[id].activo = true;
    return null;
  },
  fijarPrecio(local, { plato, precio }) {
    if (!PLATOS[plato]) return 'Ese plato no existe.';
    if (typeof precio !== 'number' || !Number.isInteger(precio)) return 'El precio no es válido.';
    if (precio < PRECIO_MINIMO || precio > precioMaximo(plato)) return 'Ese precio está fuera de lo razonable.';
    local.platos[plato].precio = precio;
    return null;
  },
  alternarPlato(local, { plato, activo }) {
    if (!PLATOS[plato]) return 'Ese plato no existe.';
    if (!local.platos[plato].desbloqueado) return 'Todavía no conoces esa receta.';
    local.platos[plato].activo = Boolean(activo);
    return null;
  },
  cambiarEstilo(local, { estilo }) {
    if (!ESTILOS[estilo]) return 'Ese estilo no existe.';
    if (local.estilo === estilo) return 'Ya tienes ese estilo.';
    const coste = costeEstilo(local);
    if (local.dinero < coste) return 'No tienes dinero suficiente.';
    local.dinero -= coste;
    local.estilo = estilo;
    return null;
  },
  renombrar(local, { nombre }) {
    const limpio = typeof nombre === 'string' ? nombre.trim() : '';
    if (limpio.length < 1 || limpio.length > 32) return 'El nombre debe tener entre 1 y 32 caracteres.';
    local.nombre = limpio;
    return null;
  },
};

export function aplicarAccion(estado, accion, indiceLocal = estado.jugador) {
  const manejador = accion && Object.hasOwn(MANEJADORES, accion.tipo) ? MANEJADORES[accion.tipo] : null;
  if (!manejador) return error('Acción desconocida.');
  const nuevo = structuredClone(estado);
  const fallo = manejador(nuevo.locales[indiceLocal], accion);
  return fallo ? error(fallo) : { ok: true, estado: nuevo };
}
