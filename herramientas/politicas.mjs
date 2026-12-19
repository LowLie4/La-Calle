// Formas de jugar automáticas para las herramientas de equilibrio (no forman parte del juego).
import { aplicarAccion, aplicarEnLocal, costeMejora, costeObjeto } from '../js/sim/acciones.js';
import { IDS_OBJETOS } from '../js/sim/datos/objetos.js';
import { autocolocar, analizarPlano } from '../js/sim/plano.js';
import { cumpleRequisito, costeInvestigacion, limitesCapacidad, estadisticasLocal, sueldoMejora } from '../js/sim/local.js';
import { CATEGORIAS } from '../js/sim/datos/categorias.js';
import { motivoNoSubir } from '../js/sim/misiones.js';
import { MEJORAS, IDS_MEJORAS } from '../js/sim/datos/mejoras.js';
import { PLATOS, IDS_PLATOS } from '../js/sim/datos/platos.js';

/** Compra siempre lo más barato que pueda (hasta 20 compras seguidas). Devuelve el estado nuevo. */
export function codicioso(e, indice = e.jugador) {
  for (let k = 0; k < 20; k++) {
    const l = e.locales[indice];
    const ops = [];
    for (const id of IDS_MEJORAS) if (l.niveles[id] < MEJORAS[id].max) ops.push({ c: costeMejora(id, l.niveles[id], l), a: { tipo: 'comprarMejora', id } });
    for (const id of IDS_PLATOS) {
      const p = PLATOS[id];
      if (!l.platos[id].desbloqueado && cumpleRequisito(l, p.requiere)) ops.push({ c: costeInvestigacion(id, l), a: { tipo: 'investigarPlato', id } });
    }
    for (const tipo of IDS_OBJETOS) {
      const c = costeObjeto(tipo, l.poseidos[tipo] ?? 0, l);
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

// --- Jugador razonable -----------------------------------------------------------------------------------
// Como los bots: compra lo que más le rinde (lo que alivia el cuello de botella del servicio, la fachada, la
// calidad…), da prioridad a lo que le piden las misiones y, cuando las cumple todas, sube de categoría.
// Siempre guarda para un día de sueldos.

const AYUDA = {
  mesas: new Set(['mesa_2', 'mesa_4', 'mesa_6', 'barra', 'mesa_terraza', 'ampliacion', 'terraza']),
  cocina: new Set(['fogon', 'cocinero', 'utensilios', 'paellera', 'horno', 'freidora', 'jefe']),
  sala: new Set(['camarero']),
  fregado: new Set(['fregadero', 'friegaplatos']),
};
// Lo que mejora la valoración, la fama y la visibilidad: también le interesa aunque no sea el cuello de botella.
const CALIDAD = new Set(['camara', 'jefe', 'manteles', 'planta', 'lampara', 'vitrina', 'rincon_musica', 'maceta',
  'rotulo', 'toldo', 'escaparate', 'luces', 'utensilios']);

function pendientes(l, analisis) {
  const ids = new Map();
  let recetas = false;
  for (const m of CATEGORIAS[l.categoria ?? 0].misiones) {
    if (m.tipo === 'mejora' && l.niveles[m.mejora] < m.nivel) ids.set(m.mejora, 6);
    else if (m.tipo === 'objetos' && (analisis.colocados[m.objeto] ?? 0) < m.valor) ids.set(m.objeto, 6);
    else if (m.tipo === 'recetas' && Object.values(l.platos).filter((p) => p.desbloqueado).length < m.valor) recetas = true;
    else if (m.tipo === 'plazas' && analisis.plazas < m.valor) for (const id of ['mesa_2', 'mesa_4', 'mesa_6', 'barra', 'ampliacion']) ids.set(id, 4);
    else if (m.tipo === 'mejorasMax') {
      // Las que estén más cerca del máximo.
      for (const id of IDS_MEJORAS) if (l.niveles[id] < MEJORAS[id].max && MEJORAS[id].max - l.niveles[id] <= 3) ids.set(id, Math.max(ids.get(id) ?? 1, 4));
    }
  }
  return { ids, recetas };
}

function cuello(l, analisis) {
  const lim = limitesCapacidad(l, 8, analisis);
  let c = 'mesas';
  for (const k of ['cocina', 'sala', 'fregado']) if (lim[k] < lim[c]) c = k;
  return c;
}

/** Compra lo que más rinde, con prioridad para las misiones; sube de categoría en cuanto puede. Muta el estado. */
export function razonable(e, indice = e.jugador) {
  const l = e.locales[indice];
  if (motivoNoSubir(l) === null) aplicarEnLocal(l, { tipo: 'subirCategoria' });
  for (let k = 0; k < 30; k++) {
    const analisis = analizarPlano(l);
    const reserva = estadisticasLocal(l, analisis).sueldoDia;
    const pend = pendientes(l, analisis);
    const cu = cuello(l, analisis);
    const ops = [];
    const puntuar = (id, c) => ((pend.ids.get(id) ?? 1) * (AYUDA[cu].has(id) ? 3 : 1) * (CALIDAD.has(id) ? 1.5 : 1)) / Math.max(1, c);
    for (const id of IDS_MEJORAS) {
      if (l.niveles[id] >= MEJORAS[id].max || id === 'turno_noche') continue;
      if (id === 'cocinero' && 2 * (1 + l.niveles.cocinero) > analisis.fogones) continue;
      if (id === 'friegaplatos' && l.niveles.friegaplatos >= analisis.fregaderos) continue;
      const c = costeMejora(id, l.niveles[id], l);
      ops.push({ c, s: sueldoMejora(id, l), p: puntuar(id, c), a: { tipo: 'comprarMejora', id } });
    }
    for (const id of IDS_PLATOS) {
      if (l.platos[id].desbloqueado || !cumpleRequisito(l, PLATOS[id].requiere, analisis)) continue;
      const c = costeInvestigacion(id, l);
      ops.push({ c, s: 0, p: (pend.recetas ? 6 : 1.5) / Math.max(1, c), a: { tipo: 'investigarPlato', id } });
    }
    for (const tipo of IDS_OBJETOS) {
      const posicion = autocolocar(l, tipo);
      if (!posicion) continue; // no cabe
      const c = costeObjeto(tipo, l.poseidos[tipo] ?? 0, l);
      ops.push({ c, s: 0, p: puntuar(tipo, c), a: { tipo: 'comprarObjeto', objeto: tipo, posicion } });
    }
    ops.sort((a, b) => b.p - a.p);
    let hecho = false;
    // Compra la mejor opción; si aún no se la puede permitir, ahorra para ella (no compra otra cosa), salvo que
    // esté muy lejos de su alcance (más de 3 veces lo que tiene).
    for (const o of ops) {
      if (l.dinero - o.c < reserva + o.s) {
        if (o.c < 3 * l.dinero + 20000) break; // ahorra para esta
        continue;
      }
      if (aplicarEnLocal(l, o.a) === null) { hecho = true; break; }
    }
    if (!hecho) break;
  }
  return e;
}

/** No toca nada: el local se queda como al empezar. */
export function quieto(e) {
  return e;
}

export const POLITICAS = { codicioso, quieto, razonable };
