// Estado de un restaurante y sus estadísticas derivadas (capacidad, calidad, ambiente…), calculadas a partir
// del plano (objetos colocados) y de las mejoras por niveles.
import { IDS_MEJORAS, MEJORAS } from './datos/mejoras.js';
import { PLATOS, IDS_PLATOS } from './datos/platos.js';
import { IDS_PERFILES } from './datos/perfiles.js';
import { analizarPlano, planoInicial } from './plano.js';

export const DINERO_INICIAL = 2000; // 20 monedas
export const FAMA_INICIAL = 3;
export const DURACION_COMIDA = 35; // minutos de juego que ocupa una mesa
export const MAX_CAMARAS_UTILES = 5;

/** categoria: índice en datos/categorias.js (0 = bar de barrio). */
export function crearLocal(nombre, categoria = 0) {
  const niveles = Object.fromEntries(IDS_MEJORAS.map((id) => [id, 0]));
  const platos = Object.fromEntries(IDS_PLATOS.map((id) => {
    const p = PLATOS[id];
    return [id, { desbloqueado: p.inicial, activo: p.inicial, precio: p.precioRef }];
  }));
  const plano = planoInicial();
  const poseidos = {};
  for (const o of plano.objetos) poseidos[o.tipo] = (poseidos[o.tipo] ?? 0) + 1;
  return {
    nombre,
    dinero: DINERO_INICIAL,
    restoCentimos: 0,
    niveles,
    platos,
    plano,
    almacen: {}, // tipo → unidades guardadas sin colocar
    poseidos, // tipo → unidades que tienes (colocadas + almacén); encarece la siguiente
    estilo: 'taberna',
    fama: FAMA_INICIAL,
    cola: Object.fromEntries(IDS_PERFILES.map((id) => [id, 0])),
    espera: 0,
    categoria, // índice en CATEGORIAS; sube con la acción subirCategoria
    records: { mejorDiaClientes: 0, mejorDiaIngresos: 0 }, // de este local (para las misiones)
    historial: [], // locales anteriores: { categoria, clientes, ingresos, intervalo }
  };
}

/** ¿Se cumple el requisito de una receta? */
export function cumpleRequisito(local, requiere, analisis = analizarPlano(local)) {
  if (!requiere) return true;
  if (requiere.objeto) return (analisis.colocados[requiere.objeto] ?? 0) >= requiere.cantidad;
  return local.niveles[requiere.mejora] >= requiere.nivel;
}

/** Atractivo de la fachada: crece con rendimientos decrecientes (de 0,7 hasta 1,5). */
export function visibilidad(local, franja) {
  const n = local.niveles;
  const luces = franja === 'cena' || franja === 'noche' ? n.luces * 2 : n.luces;
  const puntos = n.rotulo + n.toldo + n.escaparate + luces;
  return 0.7 + (0.8 * puntos) / (puntos + 10);
}

/** La distancia media del pase a las mesas frena a los camareros. */
export function factorDistancia(distanciaMedia) {
  return 1 / (1 + 0.05 * Math.max(0, distanciaMedia - 2));
}

function estadisticasBase(local, analisis) {
  const n = local.niveles;
  return {
    asientos: analisis.plazas,
    rotacion: (analisis.plazas * 5) / DURACION_COMIDA,
    velocidad: (1 + 0.1 * n.utensilios) * (1 + 0.1 * n.jefe),
    fogones: analisis.fogones,
    cocineros: 1 + n.cocinero, // el dueño también cocina
    sala: (1 + n.camarero) * 1.2 * factorDistancia(analisis.distanciaMedia),
    fregado: 1.5 * analisis.fregaderos + 2.5 * Math.min(n.friegaplatos, analisis.fregaderos),
  };
}

/** Clientes por intervalo que permite cada parte del local: el mínimo es el cuello de botella. */
export function limitesCapacidad(local, preparacionMedia = 8, analisis = analizarPlano(local)) {
  const e = estadisticasBase(local, analisis);
  const cocina = (Math.min(e.fogones, e.cocineros * 2) * 5 * e.velocidad) / Math.max(1, preparacionMedia);
  return { mesas: e.rotacion, cocina, sala: e.sala, fregado: e.fregado };
}

/** Capacidad de servicio por intervalo según el tiempo medio de preparación de lo que se pide. */
export function capacidad(local, preparacionMedia = 8, analisis = analizarPlano(local)) {
  const l = limitesCapacidad(local, preparacionMedia, analisis);
  return Math.min(l.mesas, l.cocina, l.sala, l.fregado);
}

export function estadisticasLocal(local, analisis = analizarPlano(local)) {
  const n = local.niveles;
  const base = estadisticasBase(local, analisis);
  let sueldoDia = 0;
  for (const id of IDS_MEJORAS) sueldoDia += MEJORAS[id].sueldo * n[id];
  return {
    ...base,
    analisis,
    mesas: analisis.mesas.filter((m) => m.usable).length,
    capacidad: capacidad(local, 8, analisis),
    calidad: (1 + 0.06 * Math.min(analisis.camaras, MAX_CAMARAS_UTILES)) * (1 + 0.1 * n.jefe) * (1 + 0.03 * n.manteles),
    ambiente: (20 + analisis.ambienteObjetos + 3 * n.manteles) * analisis.agobio,
    visibilidad: visibilidad(local, 'comida'),
    sueldoDia,
    limiteHoras: Math.min(24, 4 + 2 * n.turno_noche),
  };
}
