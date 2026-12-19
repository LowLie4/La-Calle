// Ayudas para los tests de categorías: montar a mano un local que cumpla sus misiones.
import assert from 'node:assert/strict';
import { autocolocar, insertarObjeto, analizarPlano } from '../../js/sim/plano.js';
import { CATEGORIAS } from '../../js/sim/datos/categorias.js';
import { maxMejora } from '../../js/sim/local.js';
import { mejorasDelGrupo } from '../../js/sim/misiones.js';
import { IDS_PLATOS } from '../../js/sim/datos/platos.js';

export function colocar(local, tipo) {
  const p = autocolocar(local, tipo);
  assert.ok(p, `no cabe ${tipo}`);
  insertarObjeto(local, tipo, p.zona, p.x, p.y, p.rot);
  local.poseidos[tipo] = (local.poseidos[tipo] ?? 0) + 1;
}

/** Deja el local con todas las misiones de su categoría cumplidas (a mano, sin jugar). */
export function cumplirMisiones(local) {
  for (const m of CATEGORIAS[local.categoria].misiones) {
    switch (m.tipo) {
      case 'clientesDia': local.records.mejorDiaClientes = m.valor; break;
      case 'ingresosDia': local.records.mejorDiaIngresos = m.valor; break;
      case 'clientesTotales': local.stats.clientesTotales = m.valor; break;
      case 'fama': local.records.mejorFama = m.valor; break;
      case 'mejora': local.niveles[m.mejora] = Math.max(local.niveles[m.mejora], m.nivel); break;
      case 'mejorasMax':
        for (const id of ['rotulo', 'toldo', 'escaparate', 'luces', 'manteles', 'utensilios', 'turno_noche', 'terraza', 'ampliacion', 'jefe'].slice(0, m.valor)) {
          local.niveles[id] = Math.max(local.niveles[id], maxMejora(id, local));
        }
        break;
      case 'grupoMax':
        for (const id of mejorasDelGrupo(m.grupo)) local.niveles[id] = Math.max(local.niveles[id], maxMejora(id, local));
        break;
      case 'recetas':
        for (const id of IDS_PLATOS.slice(0, m.valor)) local.platos[id].desbloqueado = true;
        break;
      default: break;
    }
  }
  // Lo que se coloca en el plano, después de las obras (que dan sitio).
  // (Las obras pueden quedar por encima del límite de la categoría: solo es un montaje de prueba.)
  if (local.niveles.ampliacion < 3) local.niveles.ampliacion = 3;
  for (const m of CATEGORIAS[local.categoria].misiones) {
    if (m.tipo === 'objetos') while ((analizarPlano(local).colocados[m.objeto] ?? 0) < m.valor) colocar(local, m.objeto);
  }
  for (const m of CATEGORIAS[local.categoria].misiones) {
    if (m.tipo === 'plazas') while (analizarPlano(local).plazas < m.valor) colocar(local, 'mesa_4');
  }
}
