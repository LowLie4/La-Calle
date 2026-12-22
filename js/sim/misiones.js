// Misiones de la categoría del local y subida a la siguiente.
import { MEJORAS } from './datos/mejoras.js';
import { OBJETOS } from './datos/objetos.js';
import { datosNegocio } from './datos/negocios.js';
import { negocioDe } from './negocios/index.js';
import { analizarPlano } from './plano.js';
import { maxMejora, mejoraAlMaximo } from './local.js';

/** Nombre de los grupos de mejoras de las misiones `grupoMax` (el campo `categoria` de datos/mejoras.js). */
const NOMBRES_GRUPO = { fachada: 'Fachada', personal: 'Personal' };

/**
 * Mejoras de un grupo (por ejemplo, 'fachada': rótulo, toldo, escaparate y luces) en la línea de negocio del local
 * (sin local, las de un restaurante).
 */
export function mejorasDelGrupo(grupo, local) {
  return datosNegocio(local).idsMejoras.filter((id) => MEJORAS[id].categoria === grupo);
}

/** Texto corto de una misión (para la interfaz). Con el local, el de su línea de negocio si lo tiene propio. */
export function textoMision(m, local) {
  const propio = local ? negocioDe(local).textoMision?.(m) : null;
  if (propio) return propio;
  switch (m.tipo) {
    case 'clientesDia': return `Atiende a ${m.valor} clientes en un día`;
    case 'ingresosDia': return `Cobra ${Math.round(m.valor / 100)} monedas en un día`;
    case 'clientesTotales': return `Atiende a ${m.valor} clientes en este local`;
    case 'fama': return `Llega a ${String(m.valor).replace('.', ',')} estrellas de fama`;
    case 'mejora': return `${MEJORAS[m.mejora].nombre}: nivel ${m.nivel}`;
    case 'mejorasMax': return `Lleva ${m.valor} mejoras al máximo de la categoría`;
    case 'grupoMax': return `${NOMBRES_GRUPO[m.grupo] ?? m.grupo} al máximo de la categoría`;
    case 'objetos': return `Coloca ${m.valor} × ${OBJETOS[m.objeto].nombre.toLowerCase()}`;
    case 'plazas': return `Ten ${m.valor} plazas en uso`;
    case 'recetas': return `Conoce ${m.valor} recetas`;
    default: return m.id;
  }
}

/** Valor actual de lo que mide una misión. */
function valorActual(local, m, analisis) {
  const r = local.records ?? { mejorDiaClientes: 0, mejorDiaIngresos: 0, mejorFama: 0 };
  switch (m.tipo) {
    case 'clientesDia': return Math.max(r.mejorDiaClientes, local.stats?.hoy?.clientes ?? 0);
    case 'ingresosDia': return Math.max(r.mejorDiaIngresos, local.stats?.hoy?.ingresos ?? 0);
    case 'clientesTotales': return local.stats?.clientesTotales ?? 0;
    case 'fama': return Math.max(r.mejorFama ?? 0, local.fama); // basta con llegar una vez
    case 'mejora': return local.niveles[m.mejora];
    // Al máximo de la categoría; las que la categoría no deja comprar (límite 0) no cuentan.
    case 'mejorasMax': return datosNegocio(local).idsMejoras.filter((id) => maxMejora(id, local) > 0 && mejoraAlMaximo(id, local)).length;
    // Cuántas mejoras del grupo están al máximo de la categoría (con límite 0, ya lo están).
    case 'grupoMax': return mejorasDelGrupo(m.grupo, local).filter((id) => mejoraAlMaximo(id, local)).length;
    case 'objetos': return analisis.colocados[m.objeto] ?? 0;
    case 'plazas': return analisis.plazas;
    case 'recetas': return Object.values(local.platos).filter((p) => p.desbloqueado).length;
    default: { // tipos de misión propios de su línea de negocio
      const { valorMision } = negocioDe(local);
      return valorMision ? valorMision(local, m, analisis) : 0;
    }
  }
}

function objetivo(m, local) {
  if (m.tipo === 'mejora') return m.nivel;
  if (m.tipo === 'grupoMax') return mejorasDelGrupo(m.grupo, local).length;
  return m.valor;
}

/** Progreso de las misiones de la categoría actual: [{ id, tipo, texto, actual, objetivo, hecha }]. */
export function progresoMisiones(local, analisis = analizarPlano(local)) {
  const cat = datosNegocio(local).categorias[local.categoria ?? 0];
  return cat.misiones.map((m) => {
    const actual = valorActual(local, m, analisis);
    return { id: m.id, tipo: m.tipo, texto: textoMision(m, local), actual, objetivo: objetivo(m, local), hecha: actual >= objetivo(m, local) };
  });
}

/** ¿Puede el local subir a la categoría siguiente? null si sí; si no, el motivo. */
export function motivoNoSubir(local, analisis = analizarPlano(local)) {
  if ((local.categoria ?? 0) >= datosNegocio(local).ultimaCategoria) return 'Ya tienes el local de más categoría.';
  if (!progresoMisiones(local, analisis).every((m) => m.hecha)) return 'Te faltan misiones por cumplir.';
  return null;
}

/** Actualiza los récords (del día y de fama) con lo que lleva hoy (lo llama la simulación en cada intervalo). */
export function anotarRecords(local) {
  if (!local.records) local.records = { mejorDiaClientes: 0, mejorDiaIngresos: 0, mejorFama: 0 };
  if (!(local.fama <= (local.records.mejorFama ?? 0))) local.records.mejorFama = local.fama;
  const hoy = local.stats?.hoy;
  if (!hoy) return;
  if (hoy.clientes > local.records.mejorDiaClientes) local.records.mejorDiaClientes = hoy.clientes;
  if (hoy.ingresos > local.records.mejorDiaIngresos) local.records.mejorDiaIngresos = hoy.ingresos;
}
