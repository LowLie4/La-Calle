// Estado de la partida: la calle (el local del jugador y los de los vecinos) y el reloj.
import { crearLocal } from './local.js';
import { crearBots, turnoBots } from './bots.js';
import { simularIntervalo, statsVacias } from './intervalo.js';
import { IDS_PERFILES } from './datos/perfiles.js';
import { intervaloDesdeMs, diaDeIntervalo } from './tiempo.js';

export const VERSION_ESTADO = 4; // 2: interior montado a mano (plano, almacén, objetos). 3: calle con bots y registro. 4: categorías y misiones

export function statsIniciales(intervalo) {
  return { clientesTotales: 0, ingresosTotales: 0, hoy: statsVacias(diaDeIntervalo(intervalo)), ayer: null };
}

/** bots: cuántos vecinos lleva la máquina (el juego usa BOTS_POR_CALLE; los tests, a menudo, ninguno). */
export function crearEstado({ semilla, nombre, ahoraMs, bots = 0 }) {
  const intervalo = intervaloDesdeMs(ahoraMs);
  const local = crearLocal(nombre);
  local.stats = statsIniciales(intervalo);
  return {
    version: VERSION_ESTADO,
    semilla: semilla >>> 0,
    intervalo, // siguiente intervalo por simular
    inicio: intervalo, // intervalo en que se abrió el local (para contar los días)
    jugador: 0,
    locales: [local, ...crearBots(semilla >>> 0, statsIniciales(intervalo), bots)],
    barrio: { fama: 1 },
    registro: [], // novedades de la calle: { intervalo, local, tipo, id, nivel? }
  };
}

function resumenVacio() {
  return { intervalos: 0, cerrados: 0, clientes: 0, ingresos: 0, gastos: 0, perdidos: 0, sumaValoraciones: 0, valoracionMedia: 0 };
}

/**
 * Avanza la simulación hasta `hastaIntervalo` (sin incluirlo). No muta la entrada.
 * Si faltan más intervalos que `limiteIntervalos`, el tiempo sobrante cuenta como local cerrado.
 */
export function avanzar(estadoEntrada, hastaIntervalo, { limiteIntervalos = Infinity } = {}) {
  const estado = structuredClone(estadoEntrada);
  const resumen = resumenVacio();
  if (hastaIntervalo <= estado.intervalo) return { estado, resumen };

  const faltan = hastaIntervalo - estado.intervalo;
  if (faltan > limiteIntervalos) {
    resumen.cerrados = faltan - limiteIntervalos;
    estado.intervalo = hastaIntervalo - limiteIntervalos;
    for (const l of estado.locales) {
      for (const id of IDS_PERFILES) l.cola[id] = 0;
      l.espera = 0;
    }
  }
  while (estado.intervalo < hastaIntervalo) {
    turnoBots(estado);
    const r = simularIntervalo(estado)[estado.jugador];
    estado.intervalo += 1;
    resumen.intervalos += 1;
    resumen.clientes += r.clientes;
    resumen.ingresos += r.ingresos;
    resumen.gastos += r.gastos;
    resumen.perdidos += r.perdidos;
    resumen.sumaValoraciones += r.sumaValoraciones;
  }
  resumen.valoracionMedia = resumen.clientes > 0 ? resumen.sumaValoraciones / resumen.clientes : 0;
  return { estado, resumen };
}
