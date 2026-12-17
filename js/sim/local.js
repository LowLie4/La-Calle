// Estado de un restaurante y sus estadísticas derivadas (capacidad, calidad, ambiente…).
import { IDS_MEJORAS, MEJORAS } from './datos/mejoras.js';
import { PLATOS, IDS_PLATOS } from './datos/platos.js';
import { IDS_PERFILES } from './datos/perfiles.js';

export const DINERO_INICIAL = 2000; // 20 monedas
export const FAMA_INICIAL = 3;
export const DURACION_COMIDA = 35; // minutos de juego que ocupa una mesa

export function crearLocal(nombre) {
  const niveles = Object.fromEntries(IDS_MEJORAS.map((id) => [id, 0]));
  const platos = Object.fromEntries(IDS_PLATOS.map((id) => {
    const p = PLATOS[id];
    return [id, { desbloqueado: p.inicial, activo: p.inicial, precio: p.precioRef }];
  }));
  return {
    nombre,
    dinero: DINERO_INICIAL,
    restoCentimos: 0,
    niveles,
    platos,
    estilo: 'taberna',
    fama: FAMA_INICIAL,
    cola: Object.fromEntries(IDS_PERFILES.map((id) => [id, 0])),
    espera: 0,
  };
}

/** Atractivo de la fachada: crece con rendimientos decrecientes (de 0,7 hasta 1,5). */
export function visibilidad(local, franja) {
  const n = local.niveles;
  const luces = franja === 'cena' || franja === 'noche' ? n.luces * 2 : n.luces;
  const puntos = n.rotulo + n.toldo + n.escaparate + luces;
  return 0.7 + (0.8 * puntos) / (puntos + 10);
}

/** Clientes por intervalo que permite cada parte del local: el mínimo es el cuello de botella. */
export function limitesCapacidad(local, preparacionMedia = 8) {
  const e = estadisticasBase(local);
  const cocina = (Math.min(e.fogones, e.cocineros * 2) * 5 * e.velocidad) / Math.max(1, preparacionMedia);
  return {
    mesas: e.rotacion * e.espacio,
    cocina: cocina * e.espacio,
    sala: e.sala * e.espacio,
    fregado: e.fregado * e.espacio,
  };
}

/** Capacidad de servicio por intervalo según el tiempo medio de preparación de lo que se pide. */
export function capacidad(local, preparacionMedia = 8) {
  const l = limitesCapacidad(local, preparacionMedia);
  return Math.min(l.mesas, l.cocina, l.sala, l.fregado);
}

function estadisticasBase(local) {
  const n = local.niveles;
  const mesas = 2 + n.mesas;
  const asientos = mesas * 2 + n.barra * 2 + n.terraza * 8;
  return {
    mesas,
    asientos,
    rotacion: (asientos * 5) / DURACION_COMIDA,
    velocidad: (1 + 0.1 * n.utensilios) * (1 + 0.1 * n.jefe),
    fogones: 1 + n.fogon + 0.5 * (n.freidora + n.horno + n.paellera),
    cocineros: 1 + n.cocinero, // el dueño también cocina
    sala: (1 + n.camarero) * 1.2,
    fregado: 1.5 + 2.5 * n.friegaplatos,
    espacio: 1 + 0.5 * n.ampliacion, // multiplicador de capacidad por ampliar el local
  };
}

export function estadisticasLocal(local) {
  const n = local.niveles;
  const base = estadisticasBase(local);
  let sueldoDia = 0;
  for (const id of IDS_MEJORAS) sueldoDia += MEJORAS[id].sueldo * n[id];
  return {
    ...base,
    capacidad: capacidad(local),
    calidad: (1 + 0.06 * n.camara) * (1 + 0.1 * n.jefe) * (1 + 0.03 * n.manteles),
    ambiente: 20 + 4 * n.decoracion + 3 * n.manteles + 2 * n.terraza + n.barra,
    visibilidad: visibilidad(local, 'comida'),
    sueldoDia,
    limiteHoras: Math.min(24, 4 + 2 * n.turno_noche),
  };
}
