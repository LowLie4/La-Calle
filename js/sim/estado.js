// Estado de la partida: la calle (el local del jugador y los de los vecinos) y el reloj.
import { crearLocal } from './local.js';
import { crearBots, turnoBots } from './bots.js';
import { simularIntervalo, statsVacias } from './intervalo.js';
import { IDS_PERFILES } from './datos/perfiles.js';
import { intervaloDesdeMs, diaDeIntervalo, minutoDelDia } from './tiempo.js';
import { asegurarDiaria, resumenDiaria } from './diarias.js';
import { asegurarOpiniones } from './resenas.js';
import { estadoEvento } from './eventos.js';
import { prestigioInicial, LINEA_RESTAURANTE } from './datos/prestigio.js';
import { estrenarSabotajes, reglaSabotajes } from './sabotajes.js';

// 2: interior montado a mano (plano, almacén, objetos). 3: calle con bots y registro. 4: categorías y misiones.
// 5: misiones diarias y racha. 6: reseñas de los clientes (local.opiniones). 7: niveles de los muebles
// (campo `nivel` de cada objeto del plano, 1 si no está; local.almacenNiveles para los guardados mejorados).
// 8: eventos de calle (estado.barrio.evento = { dia, id, proximo }, eventos.js).
// 9: minijuegos de ayuda (local.minijuegos = { dia, hechos, ultimo }, minijuegos.js).
// 10: sin ti el servicio rinde menos (local.presenteHasta y local.netoAusente, ausencia.js; solo en calles con amigos).
// 11: aspecto del local (local.apariencia = { paredes, suelo, toldo, rotulo, logo, uniformeSala, uniformeCocina }, datos/apariencia.js).
// 12: prestigio (local.prestigio = { estrellas, total, vueltas, mejoras } en los locales de personas, y local.linea,
//     la línea de negocio, en todos; datos/prestigio.js y prestigio.js).
// 13: sabotajes entre jugadores (estado.barrio.sabotaje = { activo, cambio }; local.sabotajes y local.defensas en los de
//     personas; sabotajes.js). Las acciones de buen vecino (vecinos.js) añaden estado.barrio.alianzas y local.vecindad sin subir
//     la versión: son opcionales y, si faltan, nadie ha hecho nada (docs/sabotaje.md, sección 15). Lo mismo el
//     anfitrión cedido (anfitrion.js): estado.barrio.anfitrion y .cesion; si faltan, el anfitrión es el local 0. Y los clientes
//     especiales (especiales.js): estado.barrio.especiales y local.especiales; si faltan, no viene ninguno.
//     Y los retos de calle (retos.js): estado.barrio.retos y local.retos, solo en calles con dos personas o más.
// 14: línea de comercio (solo en sus locales: local.existencias, local.reservas, local.reparto, stats.hoy.pedidas y
//     .vendidas y records.mejorSurtido; negocios/comercio.js). Un restaurante no cambia.
export const VERSION_ESTADO = 14;

export function statsIniciales(intervalo) {
  return { clientesTotales: 0, ingresosTotales: 0, hoy: statsVacias(diaDeIntervalo(intervalo)), ayer: null };
}

/**
 * bots: cuántos vecinos lleva la máquina (el juego usa BOTS_POR_CALLE; los tests, a menudo, ninguno). sabotajes: ¿se
 * permiten en la calle? (solo tiene sentido con amigos; lo pide quien la crea). linea: la del local (el juego abre siempre
 * un restaurante; las herramientas y los tests, también un comercio).
 */
export function crearEstado({ semilla, nombre, ahoraMs, bots = 0, sabotajes = false, linea = LINEA_RESTAURANTE }) {
  const intervalo = intervaloDesdeMs(ahoraMs);
  const local = crearLocal(nombre, 0, linea);
  local.prestigio = prestigioInicial(); // el prestigio es de la persona (los bots no llevan)
  local.stats = statsIniciales(intervalo);
  asegurarDiaria(local, semilla >>> 0, 0, diaDeIntervalo(intervalo));
  asegurarOpiniones(local);
  estrenarSabotajes(local, intervalo);
  return {
    version: VERSION_ESTADO,
    semilla: semilla >>> 0,
    intervalo, // siguiente intervalo por simular
    inicio: intervalo, // intervalo en que se abrió el local (para contar los días)
    jugador: 0,
    locales: [local, ...crearBots(semilla >>> 0, statsIniciales(intervalo), bots)],
    barrio: { fama: 1, evento: estadoEvento(semilla >>> 0, diaDeIntervalo(intervalo)), sabotaje: reglaSabotajes(sabotajes) },
    registro: [], // novedades de la calle: { intervalo, local, tipo, id, nivel? }
  };
}

// Además de las cifras, el resumen guarda lo que hace falta para los momentos destacados de «Mientras no
// estabas»: ingresos por hora del día (porHora[0..23]), raciones de cada plato y cómo acabaron las misiones
// diarias de cada día que terminó por el camino (diarias: resumenDiaria de diarias.js) y las reseñas que dejaron
// los clientes (resenas: cuántas, y la mejor y la peor; con empate, la más reciente). eventos: un elemento por cada
// día de juego que tocó el tramo simulado, con su evento de calle y cómo le fue ese día al local del jugador
// ({ dia, id (null: día normal), clientes, neto } con lo que llevaba el local ese día al acabar el tramo o el día).
// cerrados: intervalos con el local del jugador cerrado (por pasar su límite sin conexión). recorte: lo que el
// local del jugador ha dejado de ganar por no estar (ausencia.js); ingresos − gastos − recorte es lo que ha ganado.
// especiales (solo si ha venido alguno): [{ id, estrellas, propina }] de sus clientes especiales; la propina va aparte.
function resumenVacio() {
  return {
    eventos: [],
    intervalos: 0, cerrados: 0, clientes: 0, ingresos: 0, gastos: 0, perdidos: 0, sumaValoraciones: 0, valoracionMedia: 0, recorte: 0,
    porHora: new Array(24).fill(0), platos: {}, diarias: [], resenas: { total: 0, sumaEstrellas: 0, mejor: null, peor: null },
  };
}

/** Apunta (o actualiza) en el resumen el día en curso: su evento de calle y lo que lleva hoy el local del jugador. */
function anotarDiaEvento(eventos, estado) {
  const ev = estado.barrio.evento;
  const hoy = estado.locales[estado.jugador].stats.hoy;
  const fila = { dia: ev.dia, id: ev.id, clientes: hoy.clientes, neto: hoy.ingresos - hoy.gastos };
  const ultima = eventos[eventos.length - 1];
  if (ultima && ultima.dia === fila.dia) eventos[eventos.length - 1] = fila;
  else eventos.push(fila);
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
  let diaria = estado.locales[estado.jugador].diaria;
  while (estado.intervalo < hastaIntervalo) {
    turnoBots(estado);
    const hora = Math.floor(minutoDelDia(estado.intervalo) / 60);
    const r = simularIntervalo(estado)[estado.jugador];
    const nueva = estado.locales[estado.jugador].diaria;
    anotarDiaEvento(resumen.eventos, estado);
    if (diaria && nueva !== diaria) resumen.diarias.push(resumenDiaria(diaria));
    diaria = nueva;
    resumen.porHora[hora] += r.ingresos;
    if (r.platos) for (const p of Object.keys(r.platos)) resumen.platos[p] = (resumen.platos[p] ?? 0) + r.platos[p];
    if (r.resenas) {
      const rs = resumen.resenas;
      for (const x of r.resenas) {
        rs.total += 1;
        rs.sumaEstrellas += x.estrellas;
        if (!rs.mejor || x.estrellas >= rs.mejor.estrellas) rs.mejor = x;
        if (!rs.peor || x.estrellas <= rs.peor.estrellas) rs.peor = x;
      }
    }
    estado.intervalo += 1;
    resumen.intervalos += 1;
    resumen.clientes += r.clientes;
    resumen.ingresos += r.ingresos;
    resumen.gastos += r.gastos;
    resumen.perdidos += r.perdidos;
    resumen.sumaValoraciones += r.sumaValoraciones;
    if (r.cerrado) resumen.cerrados += 1;
    if (r.recorte) resumen.recorte += r.recorte;
    if (r.especiales) (resumen.especiales ??= []).push(...r.especiales); // clientes especiales: { id, estrellas, propina }
  }
  resumen.valoracionMedia = resumen.clientes > 0 ? resumen.sumaValoraciones / resumen.clientes : 0;
  return { estado, resumen };
}
