// Formas de jugar automáticas para las herramientas de equilibrio (no forman parte del juego).
import { aplicarAccion, costeMejora, costeObjeto } from '../js/sim/acciones.js';
import { IDS_OBJETOS } from '../js/sim/datos/objetos.js';
import { autocolocar } from '../js/sim/plano.js';
import { cumpleRequisito } from '../js/sim/local.js';
import { MEJORAS, IDS_MEJORAS } from '../js/sim/datos/mejoras.js';
import { PLATOS, IDS_PLATOS } from '../js/sim/datos/platos.js';

/** Compra siempre lo más barato que pueda (hasta 20 compras seguidas). Devuelve el estado nuevo. */
export function codicioso(e, indice = e.jugador) {
  for (let k = 0; k < 20; k++) {
    const l = e.locales[indice];
    const ops = [];
    for (const id of IDS_MEJORAS) if (l.niveles[id] < MEJORAS[id].max) ops.push({ c: costeMejora(id, l.niveles[id]), a: { tipo: 'comprarMejora', id } });
    for (const id of IDS_PLATOS) {
      const p = PLATOS[id];
      if (!l.platos[id].desbloqueado && cumpleRequisito(l, p.requiere)) ops.push({ c: p.investigacion, a: { tipo: 'investigarPlato', id } });
    }
    for (const tipo of IDS_OBJETOS) {
      const c = costeObjeto(tipo, l.poseidos[tipo] ?? 0);
      if (c > l.dinero) continue;
      const posicion = autocolocar(l, tipo);
      if (posicion) ops.push({ c, a: { tipo: 'comprarObjeto', objeto: tipo, posicion } });
    }
    ops.sort((a, b) => a.c - b.c);
    if (!ops.length || ops[0].c > l.dinero) break;
    e = aplicarAccion(e, ops[0].a, indice).estado;
  }
  return e;
}

/** No toca nada: el local se queda como al empezar. */
export function quieto(e) {
  return e;
}

export const POLITICAS = { codicioso, quieto };
