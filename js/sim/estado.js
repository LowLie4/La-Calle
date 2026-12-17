// Estado de la partida: la calle (de momento, un solo local) y el reloj.
import { crearLocal } from './local.js';
import { simularIntervalo, statsVacias } from './intervalo.js';
import { IDS_PERFILES } from './datos/perfiles.js';
import { intervaloDesdeMs, diaDeIntervalo } from './tiempo.js';

export const VERSION_ESTADO = 2; // 2: interior montado a mano (plano, almacén, objetos)

export function crearEstado({ semilla, nombre, ahoraMs }) {
  const intervalo = intervaloDesdeMs(ahoraMs);
  const local = crearLocal(nombre);
  local.stats = { clientesTotales: 0, ingresosTotales: 0, hoy: statsVacias(diaDeIntervalo(intervalo)), ayer: null };
  return {
    version: VERSION_ESTADO,
    semilla: semilla >>> 0,
    intervalo, // siguiente intervalo por simular
    inicio: intervalo, // intervalo en que se abrió el local (para contar los días)
    jugador: 0,
    locales: [local],
    barrio: { fama: 1 },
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
