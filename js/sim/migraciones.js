// Migraciones del estado guardado entre versiones. Nunca se renombran claves: se convierten.
import { crearLocal } from './local.js';
import { autocolocar, insertarObjeto } from './plano.js';
import { IDS_MEJORAS } from './datos/mejoras.js';
import { BOTS_POR_CALLE } from './datos/bots.js';
import { crearBots } from './bots.js';
import { negocioDe } from './negocios/index.js';
import { statsVacias } from './intervalo.js';
import { diaDeIntervalo } from './tiempo.js';
import { asegurarDiaria } from './diarias.js';
import { opinionesVacias } from './resenas.js';
import { NIVEL_MAX_OBJETO } from './datos/objetos.js';
import { estadoEvento } from './eventos.js';
import { limiteIntervalos } from './sinConexion.js';
import { GRACIA_INTERVALOS } from './ausencia.js';
import { aparienciaInicial } from './datos/apariencia.js';
import { prestigioInicial, LINEA_RESTAURANTE } from './datos/prestigio.js';
import { asegurarSabotajes, reglaSabotajes } from './sabotajes.js';

/** v1 → v2: las mejoras por niveles de mesas y cocina pasan a ser objetos colocados en el plano. */
function migrarLocalV1(viejo) {
  const n = viejo.niveles ?? {};
  const nuevo = crearLocal(viejo.nombre);
  for (const id of IDS_MEJORAS) {
    if (Number.isInteger(n[id])) nuevo.niveles[id] = n[id];
  }
  nuevo.niveles.terraza = Math.min(3, n.terraza ?? 0);
  nuevo.niveles.ampliacion = Math.min(8, n.ampliacion ?? 0);
  // Objetos que tenía como niveles (además de lo que trae el local inicial).
  const objetos = [
    ['fogon', n.fogon ?? 0], ['mesa_2', n.mesas ?? 0], ['barra', n.barra ?? 0], ['planta', n.decoracion ?? 0],
    ['freidora', n.freidora ?? 0], ['horno', n.horno ?? 0], ['camara', n.camara ?? 0], ['paellera', n.paellera ?? 0],
    ['mesa_terraza', n.terraza ?? 0],
  ];
  for (const [tipo, cantidad] of objetos) {
    for (let k = 0; k < cantidad; k++) {
      nuevo.poseidos[tipo] = (nuevo.poseidos[tipo] ?? 0) + 1;
      const p = autocolocar(nuevo, tipo);
      if (p) insertarObjeto(nuevo, tipo, p.zona, p.x, p.y, p.rot);
      else nuevo.almacen[tipo] = (nuevo.almacen[tipo] ?? 0) + 1;
    }
  }
  for (const clave of ['dinero', 'restoCentimos', 'platos', 'estilo', 'fama', 'cola', 'espera', 'stats']) {
    if (viejo[clave] !== undefined) nuevo[clave] = viejo[clave];
  }
  return nuevo;
}

export function migrarEstado(version, estado) {
  let e = estado;
  let v = version;
  if (v === 1) {
    e = { ...e, version: 2, locales: e.locales.map(migrarLocalV1) };
    if (e.inicio === undefined) e.inicio = e.intervalo;
    v = 2;
  }
  if (v === 2) {
    // v2 → v3: la calle se llena con los vecinos que lleva la máquina. El local del jugador no cambia.
    const stats = { clientesTotales: 0, ingresosTotales: 0, hoy: statsVacias(diaDeIntervalo(e.intervalo)), ayer: null };
    const yaHayBots = e.locales.some((l) => l.bot);
    e = {
      ...e,
      version: 3,
      locales: yaHayBots ? e.locales : [...e.locales, ...crearBots(e.semilla >>> 0, stats, BOTS_POR_CALLE)],
      registro: e.registro ?? [],
    };
    v = 3;
  }
  if (v === 3) {
    // v3 → v4: categorías del local y misiones. Todos empiezan como bar de barrio, con el récord del día
    // sacado de lo que llevan hoy y ayer, y el de fama, de la que tienen ahora.
    e = {
      ...e,
      version: 4,
      locales: e.locales.map((l) => ({
        ...l,
        categoria: l.categoria ?? 0,
        records: l.records ?? {
          mejorDiaClientes: Math.max(l.stats?.hoy?.clientes ?? 0, l.stats?.ayer?.clientes ?? 0),
          mejorDiaIngresos: Math.max(l.stats?.hoy?.ingresos ?? 0, l.stats?.ayer?.ingresos ?? 0),
          mejorFama: l.fama ?? 0,
        },
        historial: l.historial ?? [],
      })),
    };
    v = 4;
  }
  if (v === 4) {
    // v4 → v5: misiones diarias y racha. Cada local de una persona empieza sin racha y con las misiones del
    // día en curso (generadas con la misma semilla que usaría la simulación); los bots no llevan.
    const dia = diaDeIntervalo(e.intervalo);
    e = {
      ...e,
      version: 5,
      locales: e.locales.map((l, k) => {
        if (l.bot) return l;
        const nuevo = { ...l, racha: l.racha ?? { dias: 0, ultimoDia: null } };
        asegurarDiaria(nuevo, e.semilla >>> 0, k, dia);
        return nuevo;
      }),
    };
    v = 5;
  }
  if (v === 5) {
    // v5 → v6: reseñas de los clientes. Cada local de una persona empieza sin reseñas; los bots no llevan.
    e = {
      ...e,
      version: 6,
      locales: e.locales.map((l) => (l.bot ? l : { ...l, opiniones: l.opiniones ?? opinionesVacias() })),
    };
    v = 6;
  }
  if (v === 6) {
    // v6 → v7: niveles de los muebles. Todos los muebles que ya había quedan en el nivel 1 (sin campo `nivel`;
    // un valor que no sea un nivel válido de una partida manipulada se quita) y el almacén no guarda mejorados.
    e = {
      ...e,
      version: 7,
      locales: e.locales.map((l) => ({
        ...l,
        plano: {
          ...l.plano,
          objetos: l.plano.objetos.map((o) => {
            if (o.nivel === undefined) return o;
            const { nivel, ...resto } = o;
            return Number.isInteger(nivel) && nivel > 1 && nivel <= NIVEL_MAX_OBJETO ? { ...resto, nivel } : resto;
          }),
        },
      })),
    };
    v = 7;
  }
  if (v === 7) {
    // v7 → v8: eventos de calle. El evento del día en curso (y el anunciado para mañana) se saca de la semilla de la
    // calle y del día, como lo haría la simulación; el resto del barrio no cambia.
    e = {
      ...e,
      version: 8,
      barrio: { ...(e.barrio ?? { fama: 1 }), evento: estadoEvento(e.semilla >>> 0, diaDeIntervalo(e.intervalo)) },
    };
    v = 8;
  }
  if (v === 8) {
    // v8 → v9: minijuegos de ayuda. Cada local empieza sin ningún cobro hecho (los que ya lo traigan no cambian).
    e = {
      ...e,
      version: 9,
      locales: e.locales.map((l) => ({ ...l, minijuegos: l.minijuegos ?? { dia: -1, hechos: 0, ultimo: null } })),
    };
    v = 9;
  }
  if (v === 9) {
    // v9 → v10: sin ti el servicio rinde menos (ausencia.js). En una calle con amigos (locales de personas con
    // abiertoHasta), el dueño cuenta como presente hasta su última conexión (abiertoHasta − su límite) más la
    // gracia, la misma cuenta en el servidor y en el navegador. En solitario y en los bots no cambia nada.
    e = {
      ...e,
      version: 10,
      locales: e.locales.map((l) => {
        if (l.bot || !Number.isFinite(l.abiertoHasta) || l.presenteHasta !== undefined) return l;
        return { ...l, presenteHasta: l.abiertoHasta - limiteIntervalos(l) + GRACIA_INTERVALOS };
      }),
    };
    v = 10;
  }
  if (v === 10) {
    // v10 → v11: aspecto del local (datos/apariencia.js). Todos los locales, de personas y bots, empiezan con el
    // aspecto de siempre; el que ya lo traiga no cambia.
    e = {
      ...e,
      version: 11,
      locales: e.locales.map((l) => ({ ...l, apariencia: l.apariencia ?? aparienciaInicial() })),
    };
    v = 11;
  }
  if (v === 11) {
    // v11 → v12: prestigio (datos/prestigio.js). Todos los locales son de la línea del restaurante; los de personas
    // empiezan sin estrellas, sin vueltas y sin mejoras permanentes (los bots no llevan prestigio). El que ya lo
    // traiga no cambia.
    e = {
      ...e,
      version: 12,
      locales: e.locales.map((l) => {
        const nuevo = { ...l, linea: l.linea ?? LINEA_RESTAURANTE };
        if (!l.bot && l.prestigio === undefined) nuevo.prestigio = prestigioInicial();
        return nuevo;
      }),
    };
    v = 12;
  }
  if (v === 12) {
    // v12 → v13: sabotajes entre jugadores (sabotajes.js). Apagados en las calles que ya existían, y cada persona, sin
    // ninguno hecho ni recibido y sin defensas; los bots no llevan nada. No cambia ninguna cifra. Repetirla no cambia nada:
    // una web antigua puede guardar como v12 un estado que ya era v13, y no se pierde lo que traiga.
    e = {
      ...e,
      version: 13,
      barrio: { ...(e.barrio ?? { fama: 1 }), sabotaje: e.barrio?.sabotaje ?? reglaSabotajes() },
      locales: e.locales.map((l) => {
        if (l.bot) return l;
        const nuevo = { ...l };
        asegurarSabotajes(nuevo);
        return nuevo;
      }),
    };
    v = 13;
  }
  if (v === 13) {
    // v13 → v14: línea de comercio. Ninguna partida tiene todavía un local así: los restaurantes quedan como estaban. Si
    // alguno trae la línea sin sus campos (una web antigua que lo haya guardado a medias), se le ponen los de un local
    // recién abierto. No cambia ninguna cifra, y repetirla no hace nada.
    e = {
      ...e,
      version: 14,
      locales: e.locales.map((l) => {
        const { estadoInicial } = negocioDe(l);
        if (!estadoInicial) return l.linea === undefined ? { ...l, linea: LINEA_RESTAURANTE } : l;
        const inicial = estadoInicial(l);
        return { ...inicial, ...l, records: { ...inicial.records, ...l.records } };
      }),
    };
    v = 14;
  }
  return v === 14 ? e : null;
}
