// Huella del motor: juega una batería fija de partidas con la simulación y resume cada una en un hash. Sirve para
// demostrar que un cambio del motor (js/sim) no altera NADA del restaurante: con el mismo hash, los estados son
// iguales bit a bit (también el último decimal, los −0 y el orden de las claves del estado).
//
// Uso: node herramientas/huella-motor.mjs [carpeta del código=la de este repositorio] [escenario,escenario…]
// Para comparar con main (la herramienta es la misma; lo que cambia es de dónde se carga el código):
//   mkdir -p /tmp/base && git archive origin/main js servidor herramientas package.json | tar -x -C /tmp/base
//   node herramientas/huella-motor.mjs /tmp/base > /tmp/antes.txt
//   node herramientas/huella-motor.mjs > /tmp/despues.txt
//   diff /tmp/antes.txt /tmp/despues.txt      # sin salida: idénticos
// Tarda unos minutos. DETALLE=1 escribe también el hash de cada observación, para ver dónde empieza una diferencia.
// Cada escenario encadena los hashes de todo lo que observa, así que basta comparar una línea por escenario. La
// versión del estado (`version`) no entra: subirla sin cambiar las cifras no debe cambiar la huella. Por lo mismo tampoco
// entran los campos de los sabotajes (v13) mientras estén sin estrenar (sinEstrenar); en cuanto hay algo en ellos, sí.
//
// Qué cubre: calles con y sin vecinos; un jugador que no hace nada, el razonable y el codicioso (politicas.mjs); la
// carrera entera del bar al lujo con prestigio y 20 días del negocio siguiente (desde la 0.35.0, una tienda); misiones diarias, reseñas y todos los eventos de calle;
// minijuegos, aspecto y todas las acciones, también con datos que no valen (sus mensajes de error entran en el hash);
// ausencias en solitario; una calle con amigos a través del servidor; partidas v1 migradas; locales con la línea sin
// poner o desconocida, y las funciones del motor llamadas una a una sobre esos estados. Los escenarios `sabotajes-*` solo
// existen si el código que se mide tiene js/sim/sabotajes.js; los `vecinos-*`, si tiene js/sim/vecinos.js; los `anfitrion-*`, si tiene
// js/sim/anfitrion.js; los `expulsion-*`, si tiene js/sim/expulsion.js; los `comercio-*` (tiendas solas, una calle mixta y otra a través
// del servidor), si tiene js/sim/negocios/comercio.js; y los `puerta-*` (el paso de una línea a otra), si deja elegirla al prestigiar:
// con uno anterior, salen como «no aplicable». `minijuegos-comercio` (los cuatro minijuegos propios del comercio, 0.37.0), solo con
// código que los tenga. `bots-comercio-*` (los vecinos que se pasan al comercio), igual.
// `arbol-*` (los nodos nuevos del prestigio, 0.40.0), si el código los tiene (IDS_ARBOL).
// Los `especiales-*` (clientes especiales, 0.40.9), si tiene js/sim/especiales.js: son los únicos que los estrenan.
// `calle-ocho-*` (calles de más de 6 locales, 0.39.3), si tiene js/sim/datos/calle.js. `bots-comercio-servidor` y los
// `expulsion-servidor-*` cambiaron en la 0.39.3 sin que cambie el motor: en ellos se une gente a una calle de 6, que ahora crece a 8 (docs/supabase.md, «Calles de 8 locales»).
// `reto-*` (los retos de calle, 0.40.8), si tiene js/sim/retos.js. En los demás escenarios con varias personas (CON_PERSONAS) los retos
// se apagan desde el principio, para seguir midiendo lo mismo que antes de que existieran; en los de una sola persona se dejan como
// vienen, encendidos: ahí la huella tiene que ser la de siempre.
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** JSON que no pierde nada: distingue −0, NaN, ±Infinity y undefined, y respeta el orden de las claves. */
function serializar(x) {
  return JSON.stringify(x, (k, valor) => {
    const v = sinEstrenar(valor);
    if (typeof v === 'number' && (!Number.isFinite(v) || Object.is(v, -0))) return `#num:${Object.is(v, -0) ? '-0' : v}`;
    if (v === undefined) return '#undefined';
    if (v instanceof Set) return ['#set', ...v];
    return v;
  });
}

/**
 * De un estado de partida (también dentro de otra cosa, como una respuesta del servidor), lo que cuenta para la huella: sin
 * su `version` y sin los campos de los sabotajes que estén sin estrenar. La protección de quien llega o traspasa
 * (protegidoHasta) no cuenta por sí sola: no cambia nada si nadie sabotea. Tampoco cuenta el `arbol` de las respuestas del
 * servidor (0.40.0): solo dice qué reglas conoce, como la versión.
 */
function sinEstrenar(v) {
  if (v?.ok === true && 'arbol' in v && 'horaServidor' in v) { const { arbol, ...respuesta } = v; return respuesta; }
  if (!v || typeof v !== 'object' || !Array.isArray(v.locales)) return v;
  const e = { ...v, version: 0 };
  if (e.barrio?.sabotaje && !e.barrio.sabotaje.activo && e.barrio.sabotaje.cambio === null) {
    const { sabotaje, ...barrio } = e.barrio;
    e.barrio = barrio;
  }
  // La regla de los retos de calle puesta a mano por `sinRetos`, sin nada más.
  const retos = e.barrio?.retos;
  if (retos && !retos.activos && retos.cambio === null && !retos.actual && !retos.ultimo && !retos.premio && !retos.alma) {
    const { retos: _, ...barrio } = e.barrio;
    e.barrio = barrio;
  }
  e.locales = v.locales.map((l) => {
    if (!l || typeof l !== 'object') return l;
    const local = { ...l };
    const s = l.sabotajes;
    if (s && s.siguiente === 1 && !s.activos.length && !s.recibidos.length && !s.enviados.length && !s.revanchas.length && !s.malaFama.valor) {
      delete local.sabotajes;
    }
    if (l.defensas && Object.keys(l.defensas).length === 0) delete local.defensas;
    return local;
  });
  return e;
}

/** Hash de cualquier dato del juego. De un estado de partida no cuentan su `version` ni los sabotajes sin estrenar. */
export function huella(x) {
  return createHash('sha256').update(serializar(x) ?? '#undefined').digest('hex');
}

/** Carga el código del juego que hay en la carpeta `raiz`. */
export async function cargarCodigo(raiz) {
  const m = {};
  const modulos = {
    estado: 'js/sim/estado.js', acciones: 'js/sim/acciones.js', local: 'js/sim/local.js', plano: 'js/sim/plano.js',
    clientes: 'js/sim/clientes.js', intervalo: 'js/sim/intervalo.js', misiones: 'js/sim/misiones.js', bots: 'js/sim/bots.js',
    diarias: 'js/sim/diarias.js', resenas: 'js/sim/resenas.js', eventos: 'js/sim/eventos.js', minijuegos: 'js/sim/minijuegos.js',
    prestigio: 'js/sim/prestigio.js', sinConexion: 'js/sim/sinConexion.js', migraciones: 'js/sim/migraciones.js',
    tiempo: 'js/sim/tiempo.js', dMejoras: 'js/sim/datos/mejoras.js', dPlatos: 'js/sim/datos/platos.js',
    dObjetos: 'js/sim/datos/objetos.js', dPerfiles: 'js/sim/datos/perfiles.js', dEventos: 'js/sim/datos/eventos.js',
    dBots: 'js/sim/datos/bots.js', dPrestigio: 'js/sim/datos/prestigio.js', servidor: 'servidor/sync.js',
    politicas: 'herramientas/politicas.mjs',
  };
  if (existsSync(join(raiz, 'js/sim/sabotajes.js'))) { // desde la 0.27.0
    Object.assign(modulos, { sabotajes: 'js/sim/sabotajes.js', dSabotajes: 'js/sim/datos/sabotajes.js', dDefensas: 'js/sim/datos/defensas.js' });
  }
  if (existsSync(join(raiz, 'js/sim/vecinos.js'))) Object.assign(modulos, { vecinos: 'js/sim/vecinos.js', dVecinos: 'js/sim/datos/vecinos.js' }); // desde la 0.32.0
  if (existsSync(join(raiz, 'js/sim/anfitrion.js'))) modulos.anfitrion = 'js/sim/anfitrion.js'; // desde la 0.32.1
  if (existsSync(join(raiz, 'js/sim/expulsion.js'))) modulos.expulsion = 'js/sim/expulsion.js'; // desde la 0.32.3
  if (existsSync(join(raiz, 'js/sim/negocios/comercio.js'))) { // desde la 0.30.0
    Object.assign(modulos, { comercio: 'js/sim/negocios/comercio.js', dNegocios: 'js/sim/datos/negocios.js' });
  }
  if (existsSync(join(raiz, 'js/sim/datos/calle.js'))) modulos.dCalle = 'js/sim/datos/calle.js'; // desde la 0.39.3
  if (existsSync(join(raiz, 'js/sim/especiales.js'))) Object.assign(modulos, { especiales: 'js/sim/especiales.js', dEspeciales: 'js/sim/datos/especiales.js' }); // desde la 0.40.9
  if (existsSync(join(raiz, 'js/sim/retos.js'))) Object.assign(modulos, { retos: 'js/sim/retos.js', dRetos: 'js/sim/datos/retos.js' }); // desde la 0.40.8
  for (const [clave, ruta] of Object.entries(modulos)) m[clave] = await import(pathToFileURL(join(raiz, ruta)).href);
  return m;
}

// Azar propio de la herramienta (para elegir acciones): no toca el de la simulación.
function azarDe(semilla) {
  let s = semilla >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Escenarios: nombre → (código, observar) → void. `observar(etiqueta, dato)` añade un dato a la huella. */
export const ESCENARIOS = {};

/** Los minijuegos que había antes de los del comercio (0.37.0): las acciones de azar eligen siempre entre estos seis, para que la huella no cambie al añadir más. */
const MINIJUEGOS_BASE = ['lavaplatos', 'cocina', 'camarero', 'cliente', 'suelo', 'sarten'];

const HORA = 12;
const DIA = 288;

function nueva(m, semilla, bots, dias = 0) {
  return m.estado.crearEstado({ semilla, nombre: 'Jugador', ahoraMs: m.tiempo.EPOCA_MS + dias * DIA * m.tiempo.MS_POR_INTERVALO, bots });
}

/** Juega `dias` días entrando cada hora de juego con la política `jugar`; observa el estado y el resumen de cada hora. */
export function jugarDias(m, e, dias, jugar, observar) {
  for (let h = 0; h < dias * 24; h++) {
    const r = m.estado.avanzar(e, e.intervalo + HORA);
    observar(`hora ${h} resumen`, r.resumen);
    e = jugar(r.estado);
    observar(`hora ${h}`, e);
  }
  return e;
}

for (const semilla of [1, 7, 42]) {
  for (const bots of [0, 5]) {
    ESCENARIOS[`quieto-s${semilla}-b${bots}`] = (m, observar) => {
      jugarDias(m, nueva(m, semilla, bots), 10, m.politicas.quieto, observar);
    };
    ESCENARIOS[`razonable-s${semilla}-b${bots}`] = (m, observar) => {
      jugarDias(m, nueva(m, semilla, bots), 10, m.politicas.razonable, observar);
    };
  }
}

ESCENARIOS['codicioso-s3-b5'] = (m, observar) => { jugarDias(m, nueva(m, 3, 5), 15, m.politicas.codicioso, observar); };

// La carrera entera: del bar al lujo con el jugador razonable, unos días más, prestigio y otro negocio con el árbol.
for (const semilla of [1, 2, 3]) {
  ESCENARIOS[`carrera-s${semilla}`] = (m, observar) => {
    let e = nueva(m, semilla, 5);
    const aplicar = (accion) => {
      const r = m.acciones.aplicarAccion(e, accion);
      observar(accion.tipo, r.ok ? 'bien' : r.error);
      if (r.ok) e = r.estado;
      return r.ok;
    };
    const eventos = new Set();
    let espera = 0;
    let vueltas = 0;
    for (let h = 0; h < 130 * 24; h++) {
      e = jugarDias(m, e, 1 / 24, m.politicas.razonable, observar);
      if (e.barrio.evento.id) eventos.add(e.barrio.evento.id);
      const l = e.locales[0];
      if (h % 5 === 0) aplicar({ tipo: 'cobrarMinijuego', juego: ['lavaplatos', 'cocina', 'camarero', 'cliente', 'suelo', 'sarten'][h % 6], resultado: h % 2 ? 'bien' : 'perfecto' });
      if (h % 50 === 0) aplicar({ tipo: 'personalizar', campo: 'logo', icono: 'ninguno' });
      if (m.prestigio.motivoNoPrestigiar(l) === null) {
        observar('estrellas', [m.prestigio.estrellasPorPrestigio(l), m.prestigio.ingresosParaSiguiente(l)]);
        if (++espera > 48) {
          aplicar({ tipo: 'prestigiar', estilo: 'moderno' });
          for (const id of ['propinas', 'recetario', 'ahorros', 'proveedores', 'nombre_conocido', 'fama_inicial', 'diarias', 'sin_conexion']) {
            aplicar({ tipo: 'mejorarPrestigio', id });
          }
          observar('vuelta', ++vueltas);
          h = Math.max(h, 130 * 24 - 20 * 24); // y 20 días más de la vuelta siguiente
        }
      }
    }
    observar('final', { categoria: e.locales[0].categoria, vueltas, eventos: [...eventos].sort() });
    observarFunciones(m, e, observar);
  };
}

// Todas las acciones, con datos buenos y malos, sobre una partida con dinero de sobra.
ESCENARIOS.acciones = (m, observar) => {
  const azar = azarDe(20261222);
  const elegir = (lista) => lista[Math.floor(azar() * lista.length)];
  const raros = [undefined, null, 'no_existe', 7, '', {}];
  const uno = (lista) => (azar() < 0.06 ? elegir(raros) : elegir(lista));
  const { IDS_MEJORAS, ESTILOS } = m.dMejoras;
  const { IDS_PLATOS } = m.dPlatos;
  const { IDS_OBJETOS, ZONAS } = m.dObjetos;
  let e = nueva(m, 99, 3);
  e.locales[0].dinero = 1e8;
  // Con el comercio ya terminado puede elegir restaurante al prestigiar (un código anterior al 0.35.0 no mira `linea` y va
  // siempre al bar): así todo el escenario es de restaurante y se puede comparar.
  e.locales[0].historial.push({ linea: 'comercio', categoria: 3, clientes: 40000, ingresos: 155000000, invertido: 1000, estrellas: 9 });
  const uidAlAzar = (l) => uno(l.plano.objetos.map((o) => o.uid));
  const fabricas = [
    () => ({ tipo: 'comprarMejora', id: uno(IDS_MEJORAS) }),
    () => ({ tipo: 'investigarPlato', id: uno(IDS_PLATOS) }),
    () => { const plato = elegir(IDS_PLATOS); return { tipo: 'fijarPrecio', plato, precio: Math.floor(m.local.precioReferencia(plato, e.locales[0]) * (0.5 + 4 * azar())) }; },
    () => ({ tipo: 'fijarPrecio', plato: uno(IDS_PLATOS), precio: elegir([1, 10, 250.5, 'x', 1e9, 600]) }),
    () => ({ tipo: 'alternarPlato', plato: uno(IDS_PLATOS), activo: azar() < 0.8 }),
    () => ({ tipo: 'comprarObjeto', objeto: uno(IDS_OBJETOS) }),
    () => { const objeto = elegir(IDS_OBJETOS); const p = m.plano.autocolocar(e.locales[0], objeto); return { tipo: 'comprarObjeto', objeto, ...(p ? { posicion: p } : {}) }; },
    () => ({ tipo: 'comprarObjeto', objeto: uno(IDS_OBJETOS), posicion: { zona: elegir(ZONAS), x: Math.floor(azar() * 10), y: Math.floor(azar() * 6), rot: elegir([0, 1, 2]) } }),
    () => { const objeto = elegir(Object.keys(e.locales[0].almacen).concat('planta')); const p = m.plano.autocolocar(e.locales[0], objeto); return { tipo: 'colocarObjeto', objeto, ...p }; },
    () => ({ tipo: 'colocarObjeto', objeto: uno(IDS_OBJETOS), zona: elegir(ZONAS), x: Math.floor(azar() * 9), y: Math.floor(azar() * 5), rot: 0 }),
    () => ({ tipo: 'moverObjeto', uid: uidAlAzar(e.locales[0]), x: Math.floor(azar() * 9), y: Math.floor(azar() * 5), rot: elegir([0, 1]) }),
    () => ({ tipo: 'guardarObjeto', uid: uidAlAzar(e.locales[0]) }),
    () => ({ tipo: 'mejorarObjeto', uid: uidAlAzar(e.locales[0]) }),
    () => ({ tipo: 'venderObjeto', objeto: uno(IDS_OBJETOS) }),
    () => ({ tipo: 'subirCategoria', estilo: uno(Object.keys(ESTILOS)) }),
    () => ({ tipo: 'prestigiar', estilo: uno(Object.keys(ESTILOS)), linea: 'restaurante' }),
    () => ({ tipo: 'mejorarPrestigio', id: uno(m.dPrestigio.IDS_MEJORAS_PRESTIGIO) }),
    () => ({ tipo: 'reclamarDiaria', id: uno(['d0', 'd1', 'd2', 'bonus']) }),
    () => ({ tipo: 'cobrarMinijuego', juego: uno(MINIJUEGOS_BASE), resultado: uno(['bien', 'perfecto']) }),
    () => ({ tipo: 'personalizar', campo: uno(['paredes', 'suelo', 'toldo', 'rotulo', 'uniformeSala', 'uniformeCocina']), valor: uno(['base', 'azul', 'verde', 'neon', 'dorado']) }),
    () => ({ tipo: 'personalizar', campo: 'logo', icono: uno(['ninguno', 'pez', 'estrella', 'chile']), color: uno(['base', 'azul', 'rojo']) }),
    () => ({ tipo: 'renombrar', nombre: uno(['Casa Uno', ' El Dos ', 'x'.repeat(40)]) }),
    () => ({ tipo: elegir(['cambiarEstilo', 'inventada', 'constructor']) }),
  ];
  for (let k = 0; k < 6000; k++) {
    const accion = elegir(fabricas)();
    // Con la categoría y el prestigio puestos a mano se recorren también las acciones que los piden.
    if (k % 1000 === 999) {
      const l = e.locales[0];
      l.categoria = Math.min(4, l.categoria + 1);
      l.prestigio = { estrellas: 9, total: 9 * (k + 1) / 1000, vueltas: Math.floor(k / 1000), mejoras: { ...l.prestigio.mejoras } };
      l.dinero = 1e8;
      if (k > 4000) { // en el lujo, con las cifras cumplidas: a veces prestigia
        for (const id of IDS_MEJORAS) l.niveles[id] = m.dMejoras.MEJORAS[id].max;
        for (const id of IDS_PLATOS) l.platos[id].desbloqueado = true;
        l.records = { mejorDiaClientes: 9999, mejorDiaIngresos: 9e6, mejorFama: 4.6 };
        l.stats.clientesTotales = 99999;
      }
    }
    const r = m.acciones.aplicarAccion(e, accion);
    observar(`${k} ${accion.tipo}`, r.ok ? 'bien' : r.error);
    if (r.ok) { e = r.estado; observar(`${k} estado`, e); }
    if (k % 20 === 19) { e = m.estado.avanzar(e, e.intervalo + 7).estado; observar(`${k} avanza`, e); }
  }
  observarFunciones(m, e, observar);
};

// Ausencias en solitario: el mismo local tras huecos cada vez más largos.
for (const semilla of [5, 12]) {
  ESCENARIOS[`ausencia-s${semilla}`] = (m, observar) => {
    let e = nueva(m, semilla, 5);
    for (let k = 0; k < 14; k++) {
      e = jugarDias(m, e, 1, m.politicas.razonable, observar);
      const horas = [0.5, 1.5, 3, 6, 12, 30, 60][k % 7];
      const ahora = m.tiempo.msDesdeIntervalo(e.intervalo) + horas * 3600000;
      const r = m.sinConexion.ponerseAlDia(e, ahora);
      observar(`ausencia ${horas} h`, r);
      e = r.estado;
    }
  };
}

// Una calle con amigos a través del servidor: tres personas que entran y salen, con acciones buenas y malas.
ESCENARIOS.servidor = async (m, observar) => {
  const almacen = m.servidor.crearAlmacenMemoria();
  const azar = azarDe(77);
  let t = m.tiempo.EPOCA_MS + 400 * 24 * 3600000;
  const sinCodigo = (r) => { const { codigo, ...calle } = r.calle; return { ...r, calle }; };
  const crear = await m.servidor.atender(almacen, 'ana', { op: 'crear', nombreCalle: 'Calle', nombreLocal: 'Casa Ana', bots: 3 }, t, 4321);
  observar('crear', sinCodigo(crear));
  const quienes = ['ana'];
  const estados = { ana: crear.estado };
  for (let k = 0; k < 240; k++) {
    t += [300000, 900000, 3600000, 200000, 7 * 3600000][Math.floor(azar() * 5)];
    if (k === 20 || k === 60) {
      const u = k === 20 ? 'beto' : 'cris';
      const r = await m.servidor.atender(almacen, u, { op: 'unirse', codigo: crear.calle.codigo, nombreLocal: `Bar ${u}` }, t);
      observar(`unirse ${u}`, sinCodigo(r));
      quienes.push(u);
      estados[u] = r.estado;
      continue;
    }
    const u = quienes[Math.floor(azar() * quienes.length)];
    // Lo que compraría el jugador razonable con lo que ve, mandado al servidor como acciones.
    const vista = structuredClone(estados[u]);
    const indice = vista.jugador;
    const l = vista.locales[indice];
    const ahora = m.tiempo.intervaloDesdeMs(t);
    const acciones = [];
    const { IDS_MEJORAS } = m.dMejoras;
    for (let n = 0; n < 8; n++) {
      const id = IDS_MEJORAS[Math.floor(azar() * IDS_MEJORAS.length)];
      const objeto = m.dObjetos.IDS_OBJETOS[Math.floor(azar() * 16)];
      const posicion = m.plano.autocolocar(l, objeto);
      acciones.push({ tipo: 'comprarMejora', id });
      if (posicion) acciones.push({ tipo: 'comprarObjeto', objeto, posicion });
      acciones.push({ tipo: 'investigarPlato', id: m.dPlatos.IDS_PLATOS[Math.floor(azar() * m.dPlatos.IDS_PLATOS.length)] });
    }
    for (const id of ['d0', 'd1', 'd2', 'bonus']) acciones.push({ tipo: 'reclamarDiaria', id });
    acciones.push({ tipo: 'cobrarMinijuego', juego: 'cocina', resultado: 'bien' }, { tipo: 'subirCategoria' });
    const r = await m.servidor.atender(almacen, u, {
      op: 'sincronizar', calle: crear.calle.id, presente: azar() < 0.7,
      acciones: acciones.map((accion, n) => ({ intervalo: ahora - 40 + n, accion })),
    }, t);
    observar(`sincronizar ${k}`, r);
    estados[u] = r.estado;
  }
};

// Partidas antiguas (v1) y sus migraciones, y locales con la línea sin poner o desconocida (cuentan como restaurante).
ESCENARIOS.migracion = (m, observar) => {
  const e = nueva(m, 11, 0);
  const l = e.locales[0];
  const v1 = {
    version: 1, semilla: 11, intervalo: 5000, jugador: 0, barrio: { fama: 1 },
    locales: [{
      nombre: 'Viejo', dinero: 123456, restoCentimos: 0.25, estilo: 'rustico', fama: 3.4, cola: l.cola, espera: 0.5, platos: l.platos,
      niveles: { mesas: 6, fogon: 3, barra: 2, decoracion: 4, freidora: 1, horno: 1, camara: 2, paellera: 1, terraza: 2, ampliacion: 3, cocinero: 2, camarero: 3, rotulo: 4 },
      stats: { clientesTotales: 900, ingresosTotales: 500000, hoy: m.intervalo.statsVacias(m.tiempo.diaDeIntervalo(5000)), ayer: null },
    }],
  };
  let nuevo = m.migraciones.migrarEstado(1, v1);
  observar('migrado', nuevo);
  nuevo = jugarDias(m, nuevo, 5, m.politicas.razonable, observar);
  observarFunciones(m, nuevo, observar);
};
ESCENARIOS['lineas-raras'] = (m, observar) => {
  const e = nueva(m, 21, 4);
  delete e.locales[0].linea;
  e.locales[1].linea = 'floristeria';
  e.locales[2].linea = 'constructor';
  delete e.locales[3].linea;
  jugarDias(m, e, 6, m.politicas.razonable, observar);
};

// Sabotajes: cada uno puesto a mano en una calle con vecinos, sin arreglar, mientras el jugador sigue comprando.
ESCENARIOS['sabotajes-motor'] = (m, observar) => {
  let e = nueva(m, 13, 3);
  e.barrio.sabotaje.activo = true;
  e = jugarDias(m, e, 8, m.politicas.razonable, observar);
  e.locales[0].sabotajes.malaFama = { valor: 60, desde: e.intervalo };
  for (const id of m.dSabotajes.IDS_SABOTAJES) {
    m.sabotajes.ponerSabotaje(e, 0, id, e.intervalo, 1);
    observar(`pone ${id}`, e);
    e = jugarDias(m, e, 0.75, m.politicas.razonable, observar);
  }
};

// Sabotajes entre amigos a través del servidor: con y sin defensas, buenos y malos, y ausencias que los congelan.
ESCENARIOS['sabotajes-servidor'] = async (m, observar) => {
  const almacen = m.servidor.crearAlmacenMemoria();
  const azar = azarDe(4242);
  const elegir = (lista) => lista[Math.floor(azar() * lista.length)];
  let t = m.tiempo.EPOCA_MS + 300 * 24 * 3600000;
  const crear = await m.servidor.atender(almacen, 'ana', { op: 'crear', nombreCalle: 'Calle', nombreLocal: 'Casa Ana', bots: 1, sabotajes: true }, t, 99);
  const calle = crear.calle.id;
  const quienes = ['ana', 'beto', 'cris'];
  for (const u of ['beto', 'cris']) await m.servidor.atender(almacen, u, { op: 'unirse', codigo: crear.calle.codigo, nombreLocal: `Bar ${u}` }, t);
  for (const l of almacen.calles.get(calle).estado.locales) if (!l.bot) l.dinero = 5e6;
  t += 3700000;
  for (let k = 0; k < 700; k++) {
    t += k % 100 === 99 ? 7200000 : [20000, 60000, 120000][Math.floor(azar() * 3)];
    const ahora = m.tiempo.intervaloDesdeMs(t);
    for (const u of quienes) {
      if (azar() < 0.15) continue;
      const indice = (await almacen.miembro(calle, u)).indice;
      const uid = almacen.calles.get(calle).estado.locales[indice].sabotajes.activos[0]?.uid ?? 1;
      const accion = azar() < 0.01 ? { tipo: 'configurarCalle', sabotajes: azar() < 0.5 } : elegir([
        { tipo: 'sabotear', objetivo: elegir([0, 1, 2, 3, 9, '0']), sabotaje: elegir([...m.dSabotajes.IDS_SABOTAJES, 'no_existe']) },
        { tipo: 'sabotear', objetivo: elegir([0, 2, 3]), sabotaje: elegir(m.dSabotajes.IDS_SABOTAJES) },
        { tipo: 'arreglarSabotaje', uid, modo: 'minijuego', resultado: elegir(['bien', 'perfecto', 'fatal']) },
        { tipo: 'arreglarSabotaje', uid, modo: 'pagar' },
        azar() < 0.1 ? { tipo: 'comprarDefensa', id: elegir([...m.dDefensas.IDS_DEFENSAS, 'foso']) } : { tipo: 'comprarMejora', id: 'rotulo' },
      ]);
      const { codigo, ...r } = await m.servidor.atender(almacen, u, {
        op: 'sincronizar', calle, presente: azar() < 0.9, acciones: [{ intervalo: ahora - elegir([0, 0, 1, 30]), accion }],
      }, t);
      observar(`${k} ${u} ${accion.tipo}`, r);
    }
  }
  observar('final', almacen.calles.get(calle).estado);
};

// Buen vecino sin servidor: el jugador con un segundo local de persona, recomendaciones y una alianza que se rompe.
ESCENARIOS['vecinos-motor'] = (m, observar) => {
  let e = nueva(m, 17, 2);
  const otro = structuredClone(e.locales[0]);
  otro.nombre = 'Otra persona';
  e.locales.push(otro);
  const hacer = (accion, indice) => {
    const r = m.acciones.aplicarAccion(e, accion, indice);
    observar(`${indice} ${accion.tipo} ${accion.paso ?? ''}`, r.ok ? 'bien' : r.error);
    if (r.ok) e = r.estado;
  };
  e = jugarDias(m, e, 4, m.politicas.razonable, observar);
  for (let dia = 0; dia < 6; dia++) {
    hacer({ tipo: 'recomendar', objetivo: 3 }, 0);
    hacer({ tipo: 'recomendar', objetivo: 0 }, 3);
    if (dia === 1) hacer({ tipo: 'alianza', paso: 'proponer', objetivo: 3 }, 0);
    if (dia === 1) hacer({ tipo: 'alianza', paso: 'aceptar', objetivo: 0 }, 3);
    if (dia === 3) hacer({ tipo: 'alianza', paso: 'romper', objetivo: 0 }, 3);
    e = jugarDias(m, e, 1, m.politicas.razonable, observar);
  }
};

// Buen vecino a través del servidor: cuatro personas que se gastan bromas, se ayudan, se recomiendan y se alían, con datos
// buenos y malos y con ausencias.
ESCENARIOS['vecinos-servidor'] = async (m, observar) => {
  const almacen = m.servidor.crearAlmacenMemoria();
  const azar = azarDe(515);
  const elegir = (lista) => lista[Math.floor(azar() * lista.length)];
  let t = m.tiempo.EPOCA_MS + 350 * 24 * 3600000;
  const crear = await m.servidor.atender(almacen, 'ana', { op: 'crear', nombreCalle: 'Calle', nombreLocal: 'Casa Ana', bots: 1, sabotajes: true }, t, 71);
  const calle = crear.calle.id;
  const quienes = ['ana', 'beto', 'cris', 'dani'];
  for (const u of quienes.slice(1)) await m.servidor.atender(almacen, u, { op: 'unirse', codigo: crear.calle.codigo, nombreLocal: `Bar ${u}` }, t);
  for (const l of almacen.calles.get(calle).estado.locales) if (!l.bot) l.dinero = 5e6;
  t += 3700000;
  const cuenta = {};
  for (let k = 0; k < 700; k++) {
    t += k % 100 === 99 ? 7200000 : [20000, 60000, 180000][Math.floor(azar() * 3)];
    const ahora = m.tiempo.intervaloDesdeMs(t);
    for (const u of quienes) {
      if (azar() < 0.15) continue;
      const objetivo = elegir([0, 1, 2, 3, 4, 4, 3, 2, 9, '2']);
      const uid = almacen.calles.get(calle).estado.locales[objetivo]?.sabotajes?.activos[0]?.uid ?? 1;
      // Al azar casi nada encaja: a veces se contesta a lo que hay pendiente (una broma que limpiar, una propuesta).
      const { locales } = almacen.calles.get(calle).estado;
      const indice = (await almacen.miembro(calle, u)).indice;
      const pendientes = locales.flatMap((l, n) => (n === indice ? [] : [
        ...(l.sabotajes?.activos[0] ? [{ tipo: 'echarMano', objetivo: n, uid: l.sabotajes.activos[0].uid, resultado: elegir(['bien', 'perfecto']) }] : []),
        ...(l.vecindad?.propuesta?.a === indice ? [{ tipo: 'alianza', paso: elegir(['aceptar', 'rechazar']), objetivo: n }] : []),
        ...(locales[indice].vecindad?.propuesta?.a === n ? [{ tipo: 'alianza', paso: 'retirar', objetivo: n }] : []),
      ]));
      const accion = pendientes.length && azar() < 0.3 ? elegir(pendientes) : elegir([
        { tipo: 'sabotear', objetivo, sabotaje: elegir(m.dSabotajes.IDS_SABOTAJES) },
        { tipo: 'echarMano', objetivo, uid, resultado: elegir(['bien', 'perfecto', 'fatal']) },
        { tipo: 'recomendar', objetivo },
        { tipo: 'alianza', paso: elegir([...m.dVecinos.PASOS_ALIANZA, 'proponer', 'aceptar', 'casarse']), objetivo },
        { tipo: 'alianza', paso: elegir(['proponer', 'aceptar']), objetivo },
      ]);
      const { codigo, ...r } = await m.servidor.atender(almacen, u, {
        op: 'sincronizar', calle, presente: azar() < 0.9, acciones: [{ intervalo: ahora - elegir([0, 0, 1, 30]), accion }],
      }, t);
      const clave = `${accion.tipo} ${accion.paso ?? ''} ${r.rechazadas.length ? 'no' : 'sí'}`;
      cuenta[clave] = (cuenta[clave] ?? 0) + 1;
      observar(`${k} ${u} ${accion.tipo}`, r);
    }
  }
  observar('final', cuenta);
  observar('estado final', almacen.calles.get(calle).estado);
};

// Ceder el anfitrión sin servidor: el puesto va y vuelve entre dos personas, con intentos que no valen, mientras se juega.
ESCENARIOS['anfitrion-motor'] = (m, observar) => {
  let e = nueva(m, 19, 2);
  const otro = structuredClone(e.locales[0]);
  otro.nombre = 'Otra persona';
  e.locales.push(otro);
  const hacer = (accion, indice) => {
    const r = m.acciones.aplicarAccion(e, accion, indice);
    observar(`${indice} ${accion.tipo} ${accion.objetivo ?? accion.sabotajes}`, r.ok ? 'bien' : r.error);
    if (r.ok) e = r.estado;
  };
  for (let dia = 0; dia < 6; dia++) {
    for (const objetivo of [1, 0, -1, 9, '3', null, undefined]) hacer({ tipo: 'cederAnfitrion', objetivo }, 0);
    hacer({ tipo: 'cederAnfitrion', objetivo: 3 }, 0);
    hacer({ tipo: 'cederAnfitrion', objetivo: 0 }, 3); // el mismo día, la espera; al siguiente, puede
    for (const indice of [0, 3]) hacer({ tipo: 'configurarCalle', sabotajes: dia % 2 === 0 }, indice);
    e = jugarDias(m, e, 0.5, m.politicas.razonable, observar);
    hacer({ tipo: 'cederAnfitrion', objetivo: 0 }, dia % 3 === 0 ? 3 : 0);
    e = jugarDias(m, e, 0.5, m.politicas.razonable, observar);
  }
};

// Ceder el anfitrión a través del servidor: tres personas que se pasan el puesto y cambian la regla, con datos buenos y malos.
ESCENARIOS['anfitrion-servidor'] = async (m, observar) => {
  const almacen = m.servidor.crearAlmacenMemoria();
  const azar = azarDe(616);
  const elegir = (lista) => lista[Math.floor(azar() * lista.length)];
  let t = m.tiempo.EPOCA_MS + 380 * 24 * 3600000;
  const crear = await m.servidor.atender(almacen, 'ana', { op: 'crear', nombreCalle: 'Calle', nombreLocal: 'Casa Ana', bots: 1, sabotajes: true }, t, 83);
  const calle = crear.calle.id;
  const quienes = ['ana', 'beto', 'cris'];
  for (const u of quienes.slice(1)) await m.servidor.atender(almacen, u, { op: 'unirse', codigo: crear.calle.codigo, nombreLocal: `Bar ${u}` }, t);
  for (const l of almacen.calles.get(calle).estado.locales) if (!l.bot) l.dinero = 5e6;
  t += 3700000;
  const cuenta = {};
  for (let k = 0; k < 300; k++) {
    t += k % 100 === 99 ? 7200000 : [20000, 60000, 180000][Math.floor(azar() * 3)];
    const ahora = m.tiempo.intervaloDesdeMs(t);
    for (const u of quienes) {
      if (azar() < 0.15) continue;
      const accion = elegir([
        { tipo: 'cederAnfitrion', objetivo: elegir([0, 1, 2, 3, 3, 2, 0, 9, '2', null]) },
        { tipo: 'configurarCalle', sabotajes: azar() < 0.6 },
        { tipo: 'sabotear', objetivo: elegir([0, 2, 3]), sabotaje: elegir(m.dSabotajes.IDS_SABOTAJES) },
        { tipo: 'comprarMejora', id: 'rotulo' },
      ]);
      const { codigo, ...r } = await m.servidor.atender(almacen, u, {
        op: 'sincronizar', calle, presente: azar() < 0.9, acciones: [{ intervalo: ahora - elegir([0, 0, 1, 30]), accion }],
      }, t);
      const clave = `${accion.tipo} ${r.rechazadas.length ? 'no' : 'sí'}`;
      cuenta[clave] = (cuenta[clave] ?? 0) + 1;
      observar(`${k} ${u} ${accion.tipo}`, r);
    }
  }
  observar('final', cuenta);
  observar('estado final', almacen.calles.get(calle).estado);
};

// Quitar gente de la calle a través del servidor: seis personas que juegan, se gastan bromas y se alían; el anfitrión quita a
// alguien, otros se van solos y otros llegan a su sitio, con peticiones que valen y que no.
for (const semilla of [81, 82]) {
  ESCENARIOS[`expulsion-servidor-s${semilla}`] = async (m, observar) => {
    const almacen = m.servidor.crearAlmacenMemoria();
    const azar = azarDe(semilla);
    const elegir = (lista) => lista[Math.floor(azar() * lista.length)];
    let t = m.tiempo.EPOCA_MS + 360 * 24 * 3600000;
    const crear = await m.servidor.atender(almacen, 'u0', { op: 'crear', nombreCalle: 'Calle', nombreLocal: 'Casa u0', bots: semilla % 3, sabotajes: true }, t, semilla);
    const calle = crear.calle.id;
    const pedir = async (usuario, peticion) => {
      try {
        const { calle: c, ...r } = await m.servidor.atender(almacen, usuario, peticion, t);
        return { ...r, indice: c.indice }; // sin el código de la calle, que es al azar
      } catch (e) {
        if (!e.estadoHttp) throw e;
        return { error: e.message, estadoHttp: e.estadoHttp };
      }
    };
    const cuenta = {};
    for (let k = 0; k < 500; k++) {
      t += elegir([20000, 180000, 900000, 3700000]);
      const miembros = await almacen.miembros(calle);
      const { usuario: u, indice } = elegir(miembros);
      const ahora = m.tiempo.intervaloDesdeMs(t);
      const objetivo = elegir([0, 1, 2, 3, 4, 5]);
      const estado = almacen.calles.get(calle).estado;
      let peticion = { op: 'sincronizar', calle, presente: azar() < 0.9, acciones: [
        { tipo: 'comprarMejora', id: elegir(m.dMejoras.IDS_MEJORAS) },
        elegir([
          { tipo: 'sabotear', objetivo, sabotaje: elegir(m.dSabotajes.IDS_SABOTAJES) }, { tipo: 'recomendar', objetivo },
          { tipo: 'alianza', paso: 'proponer', objetivo }, { tipo: 'alianza', paso: 'aceptar', objetivo },
        ]),
      ].map((accion) => ({ intervalo: ahora, accion })) };
      let quien = u;
      const que = azar();
      if (que < 0.12) { quien = `u${elegir([1, 2, 3, 4, 5, 6, 7, 8, 9])}`; peticion = { op: 'unirse', codigo: crear.calle.codigo, nombreLocal: `Bar ${quien}` }; }
      else if (que < 0.18) { quien = 'u0'; peticion = { op: 'expulsar', calle, objetivo, nombre: elegir([undefined, estado.locales[objetivo]?.nombre, 'Otro']) }; }
      else if (que < 0.2) peticion = { op: 'expulsar', calle, objetivo: indice };
      else if (que < 0.22) peticion = { op: 'expulsar', calle, objetivo: elegir([objetivo, -1, 9, '2', null]) };
      const r = await pedir(quien, peticion);
      const clave = `${peticion.op} ${r.error ?? (r.salida ? 'salida' : r.yaEstaba ? 'ya estaba' : 'bien')}`;
      cuenta[clave] = (cuenta[clave] ?? 0) + 1;
      observar(`${k} ${quien} ${peticion.op}`, r);
    }
    observar('final', cuenta);
    observar('estado final', almacen.calles.get(calle).estado);
  };
}

// Comercio (docs/comercio.md): tiendas solas, todas las acciones, una calle mixta y otra a través del servidor.
function nuevaTienda(m, semilla, bots) {
  return m.estado.crearEstado({ semilla, nombre: 'Tienda', ahoraMs: m.tiempo.EPOCA_MS, bots, linea: 'comercio' });
}
/** Reconvierte el local `indice` en un comercio recién abierto de esa categoría. */
function ponerTienda(m, e, indice, categoria = 0) {
  const viejo = e.locales[indice];
  const l = m.local.crearLocal(viejo.nombre, categoria, 'comercio');
  for (const k of ['bot', 'prestigio', 'racha', 'historial', 'sabotajes', 'defensas', 'presenteHasta']) if (viejo[k] !== undefined) l[k] = viejo[k];
  l.stats = m.estado.statsIniciales(e.intervalo);
  e.locales[indice] = l;
}
for (const [semilla, bots] of [[1, 0], [7, 5]]) {
  ESCENARIOS[`comercio-razonable-s${semilla}-b${bots}`] = (m, observar) => {
    const e = jugarDias(m, nuevaTienda(m, semilla, bots), 45, m.politicas.razonable, observar);
    observar('funciones', [m.plano.analizarPlano(e.locales[0]), m.local.estadisticasLocal(e.locales[0]), m.comercio.cuelloComercio(e.locales[0])]);
    observar('final', e);
  };
}
ESCENARIOS['comercio-quieto-s3-b5'] = (m, observar) => { jugarDias(m, nuevaTienda(m, 3, 5), 10, m.politicas.quieto, observar); };
ESCENARIOS['comercio-codicioso-s3-b5'] = (m, observar) => { jugarDias(m, nuevaTienda(m, 3, 5), 15, m.politicas.codicioso, observar); };
ESCENARIOS['comercio-ausencia-s5'] = (m, observar) => {
  let e = nuevaTienda(m, 5, 5);
  for (let k = 0; k < 10; k++) {
    e = jugarDias(m, e, 1, m.politicas.razonable, observar);
    const r = m.sinConexion.ponerseAlDia(e, m.tiempo.msDesdeIntervalo(e.intervalo) + [0.5, 3, 12, 30, 60][k % 5] * 3600000);
    observar(`ausencia ${k}`, r);
    e = r.estado;
  }
};
// Una calle mixta: tres restaurantes y tres comercios de distinta categoría, cada uno con su política.
ESCENARIOS['comercio-mixta-s4'] = (m, observar) => {
  let e = nueva(m, 4, 0);
  for (let k = 1; k < 6; k++) e.locales.push({ ...m.local.crearLocal(`Local ${k}`, 0), sabotajes: structuredClone(e.locales[0].sabotajes), defensas: {}, stats: m.estado.statsIniciales(e.intervalo) });
  for (const [indice, categoria] of [[1, 0], [3, 1], [5, 3]]) ponerTienda(m, e, indice, categoria);
  e = jugarDias(m, e, 25, (x) => { for (let k = 0; k < 6; k++) x = m.politicas.razonable(x, k); return x; }, observar);
  observar('final', e);
};
// Las acciones de siempre sobre una tienda, con ids de las dos líneas y datos que no valen.
ESCENARIOS['comercio-acciones'] = (m, observar) => {
  const azar = azarDe(30);
  const elegir = (lista) => lista[Math.floor(azar() * lista.length)];
  const n = m.dNegocios.DATOS_NEGOCIOS.comercio;
  const mejoras = Object.keys(m.dMejoras.MEJORAS), productos = Object.keys(m.dPlatos.PLATOS), objetos = Object.keys(m.dObjetos.OBJETOS);
  let e = nuevaTienda(m, 30, 2);
  const uid = () => elegir(e.locales[0].plano.objetos.map((o) => o.uid).concat(999));
  const casilla = () => ({ x: Math.floor(azar() * 10), y: Math.floor(azar() * 6), rot: elegir([0, 1]) });
  const fabricas = [
    () => ({ tipo: 'comprarMejora', id: elegir(azar() < 0.8 ? n.idsMejoras : mejoras) }),
    () => ({ tipo: 'investigarPlato', id: elegir(azar() < 0.8 ? n.idsProductos : productos) }),
    () => ({ tipo: 'fijarPrecio', plato: elegir(azar() < 0.8 ? n.idsProductos : productos), precio: elegir([100, 250, 600, 5000, 0.5, 'x']) }),
    () => ({ tipo: 'alternarPlato', plato: elegir(azar() < 0.8 ? n.idsProductos : productos), activo: azar() < 0.8 }),
    () => { const objeto = elegir(azar() < 0.8 ? n.idsObjetos : objetos); const p = m.plano.autocolocar(e.locales[0], objeto); return { tipo: 'comprarObjeto', objeto, ...(p ? { posicion: p } : {}) }; },
    () => ({ tipo: 'comprarObjeto', objeto: elegir(objetos), posicion: { zona: elegir(m.dObjetos.ZONAS), ...casilla() } }),
    () => ({ tipo: 'moverObjeto', uid: uid(), ...casilla() }),
    () => ({ tipo: 'guardarObjeto', uid: uid() }),
    () => ({ tipo: 'mejorarObjeto', uid: uid() }),
    () => ({ tipo: 'venderObjeto', objeto: elegir(objetos) }),
    () => ({ tipo: 'cobrarMinijuego', juego: elegir(MINIJUEGOS_BASE), resultado: 'bien' }),
    () => ({ tipo: 'reclamarDiaria', id: elegir(['d0', 'd1', 'd2', 'bonus']) }),
    () => ({ tipo: elegir(['subirCategoria', 'prestigiar']) }),
    () => ({ tipo: 'comprarDefensa', id: elegir(m.dDefensas.IDS_DEFENSAS) }),
    () => ({ tipo: 'sabotear', objetivo: elegir([0, 1]), sabotaje: elegir(m.dSabotajes.IDS_SABOTAJES) }),
  ];
  for (let k = 0; k < 4000; k++) {
    if (k % 1000 === 0) {
      ponerTienda(m, e, 0, k / 1000);
      e.locales[0].dinero = 1e8;
      e.barrio.sabotaje.activo = k >= 2000;
    }
    const accion = elegir(fabricas)();
    const r = m.acciones.aplicarAccion(e, accion);
    observar(`${k} ${accion.tipo}`, r.ok ? 'bien' : r.error);
    if (r.ok) { e = r.estado; observar(`${k} estado`, e); }
    if (k % 20 === 19) { e = m.estado.avanzar(e, e.intervalo + 7).estado; observar(`${k} avanza`, e); }
  }
};
// Con amigos: uno tiene un restaurante y los otros dos, un comercio (puesto a mano: la puerta de entrada llega en C5).
ESCENARIOS['comercio-servidor'] = async (m, observar) => {
  const almacen = m.servidor.crearAlmacenMemoria();
  const azar = azarDe(555);
  const elegir = (lista) => lista[Math.floor(azar() * lista.length)];
  let t = m.tiempo.EPOCA_MS + 350 * 24 * 3600000;
  const crear = await m.servidor.atender(almacen, 'ana', { op: 'crear', nombreCalle: 'Calle', nombreLocal: 'Casa Ana', bots: 2, sabotajes: true }, t, 2026);
  const calle = crear.calle.id;
  const quienes = ['ana', 'beto', 'cris'];
  for (const u of ['beto', 'cris']) await m.servidor.atender(almacen, u, { op: 'unirse', codigo: crear.calle.codigo, nombreLocal: `Tienda ${u}` }, t);
  for (const u of ['beto', 'cris']) ponerTienda(m, almacen.calles.get(calle).estado, (await almacen.miembro(calle, u)).indice, u === 'beto' ? 0 : 2);
  for (let k = 0; k < 400; k++) {
    t += [300000, 900000, 1800000, 200000, 5 * 3600000][Math.floor(azar() * 5)];
    const u = elegir(quienes);
    const indice = (await almacen.miembro(calle, u)).indice;
    const estado = almacen.calles.get(calle).estado;
    const l = estado.locales[indice];
    const datos = m.dNegocios.datosNegocio(azar() < 0.9 ? l : estado.locales[(indice + 1) % estado.locales.length]);
    const ahora = m.tiempo.intervaloDesdeMs(t);
    const acciones = [];
    for (let n = 0; n < 5; n++) {
      const objeto = elegir(datos.idsObjetos);
      const posicion = m.plano.autocolocar(l, objeto);
      acciones.push({ tipo: 'comprarMejora', id: elegir(datos.idsMejoras) }, { tipo: 'investigarPlato', id: elegir(datos.idsProductos) });
      if (posicion) acciones.push({ tipo: 'comprarObjeto', objeto, posicion });
    }
    acciones.push({ tipo: 'fijarPrecio', plato: elegir(datos.idsProductos), precio: 300 }, { tipo: 'cobrarMinijuego', juego: elegir(['suelo', 'cocina']), resultado: 'bien' }, { tipo: 'subirCategoria' });
    if (k % 7 === 0) acciones.push({ tipo: 'sabotear', objetivo: elegir([0, 1, 2, 3, 4]), sabotaje: elegir(m.dSabotajes.IDS_SABOTAJES) });
    const { codigo, ...r } = await m.servidor.atender(almacen, u, {
      op: 'sincronizar', calle, presente: azar() < 0.7, acciones: acciones.map((accion, n) => ({ intervalo: ahora - 40 + n, accion })),
    }, t);
    observar(`sincronizar ${k} ${u}`, r);
  }
  observar('final', almacen.calles.get(calle).estado);
};

// La puerta de entrada al comercio (docs/comercio.md, 7 y 14). `otra-vuelta` vale para cualquier código: quien ya terminó el
// comercio y elige restaurante tiene que jugar exactamente lo mismo que cuando el prestigio llevaba siempre al bar (un código
// anterior no mira `linea`). Los `puerta-*` solo existen si hay elección de línea.
const PASOS_PRESTIGIO = ['propinas', 'recetario', 'ahorros', 'proveedores', 'nombre_conocido', 'fama_inicial', 'diarias', 'sin_conexion'];

ESCENARIOS['otra-vuelta-s1'] = (m, observar) => {
  let e = nueva(m, 1, 5);
  e.locales[0].historial.push({ linea: 'comercio', categoria: 3, clientes: 40000, ingresos: 280000000, invertido: 1000, estrellas: 9 });
  let quedan = 130 * 24;
  for (let h = 0; h < quedan; h++) {
    e = jugarDias(m, e, 1 / 24, m.politicas.razonable, observar);
    if (m.prestigio.motivoNoPrestigiar(e.locales[0]) !== null) continue;
    const r = m.acciones.aplicarAccion(e, { tipo: 'prestigiar', estilo: 'moderno', linea: 'restaurante' });
    observar('prestigiar', r);
    e = r.estado;
    for (const id of PASOS_PRESTIGIO) {
      const mejora = m.acciones.aplicarAccion(e, { tipo: 'mejorarPrestigio', id });
      if (mejora.ok) e = mejora.estado;
    }
    quedan = h + 20 * 24;
  }
  observar('final', { categoria: e.locales[0].categoria, vueltas: e.locales[0].prestigio.vueltas });
};

// La carrera entera restaurante → comercio → restaurante, jugada; en cada puerta se prueban antes las elecciones que no valen.
ESCENARIOS['puerta-motor'] = (m, observar) => {
  let e = nueva(m, 1, 5);
  const aplicar = (accion) => {
    const r = m.acciones.aplicarAccion(e, accion);
    observar(`${accion.tipo} ${JSON.stringify(accion.linea ?? null)}`, r.ok ? r.estado : r.error);
    return r.ok ? r.estado : null;
  };
  const destinos = [undefined, 'restaurante'];
  let quedan = 170 * 24;
  for (let h = 0; h < quedan; h++) {
    e = jugarDias(m, e, 1 / 24, m.politicas.razonable, observar);
    if (h % 400 === 0) aplicar({ tipo: 'prestigiar', linea: 'comercio' });
    const l = e.locales[0];
    if (!destinos.length || m.prestigio.motivoNoPrestigiar(l) !== null) continue;
    observar('puerta', [m.prestigio.estrellasPorPrestigio(l), m.prestigio.puedeElegirLinea(l), m.prestigio.destinoPrestigio(l), m.prestigio.destinoPrestigio(l, 'restaurante')]);
    for (const linea of ['floristeria', 'constructor', '', null, 7, {}, 'restaurante', 'comercio']) aplicar({ tipo: 'prestigiar', linea });
    aplicar({ tipo: 'prestigiar', estilo: 'marciano' });
    e = aplicar({ tipo: 'prestigiar', estilo: 'moderno', linea: destinos.shift() });
    m.bots.anotar(e, 0, { tipo: 'prestigiar' }, e.locales[0]);
    for (const id of PASOS_PRESTIGIO) e = aplicar({ tipo: 'mejorarPrestigio', id }) ?? e;
    if (!destinos.length) quedan = h + 15 * 24;
  }
  observar('final', { linea: e.locales[0].linea, categoria: e.locales[0].categoria, historial: e.locales[0].historial });
};

/** Deja un local en la última categoría de su línea con las misiones cumplidas (a mano). */
function terminarLocal(m, local) {
  const { linea } = local;
  const datos = m.dNegocios.datosNegocio(local);
  const fin = m.local.crearLocal(local.nombre, datos.ultimaCategoria, linea);
  for (const k of ['niveles', 'platos', 'plano', 'almacen', 'poseidos', 'categoria', 'records', 'dinero', 'existencias', 'reservas', 'reparto']) if (fin[k] !== undefined) local[k] = fin[k];
  for (const id of datos.idsMejoras) local.niveles[id] = m.local.maxMejora(id, local);
  for (const id of datos.idsProductos) Object.assign(local.platos[id], { desbloqueado: true, activo: true });
  Object.assign(local.records, { mejorDiaClientes: 9999, mejorDiaIngresos: 9e7, mejorFama: 4.6 });
  if (linea === 'comercio') local.records.mejorSurtido = 100;
  local.stats.clientesTotales = 99999;
  for (let k = 0; k < 60; k++) {
    const analisis = m.plano.analizarPlano(local);
    const falta = m.misiones.progresoMisiones(local, analisis).find((x) => !x.hecha);
    if (!falta) break;
    const mision = datos.categorias[local.categoria].misiones.find((x) => x.id === falta.id);
    const muebles = { objetos: [mision.objeto], plazas: ['mesa_6', 'mesa_4', 'mesa_2'], secciones: datos.idsObjetos.filter((t) => m.dObjetos.OBJETOS[t].efectos.seccion && !analisis.colocados[t]) }[mision.tipo] ?? [];
    for (const tipo of muebles) {
      const p = m.plano.autocolocar(local, tipo);
      if (!p) continue;
      m.plano.insertarObjeto(local, tipo, p.zona, p.x, p.y, p.rot);
      local.poseidos[tipo] = (local.poseidos[tipo] ?? 0) + 1;
      break;
    }
  }
  local.stats.ingresosTotales = 120000000;
}

// Con amigos: tres personas y un vecino. Todas pasan por la puerta varias veces, con bromas, alianzas y ausencias por medio.
ESCENARIOS['puerta-servidor'] = async (m, observar) => {
  const almacen = m.servidor.crearAlmacenMemoria();
  const azar = azarDe(35);
  const elegir = (lista) => lista[Math.floor(azar() * lista.length)];
  let t = m.tiempo.EPOCA_MS + 360 * 24 * 3600000;
  const crear = await m.servidor.atender(almacen, 'ana', { op: 'crear', nombreCalle: 'Calle', nombreLocal: 'Casa Ana', bots: 1, sabotajes: true }, t, 3535);
  const calle = crear.calle.id;
  const quienes = ['ana', 'beto', 'cris'];
  for (const u of ['beto', 'cris']) await m.servidor.atender(almacen, u, { op: 'unirse', codigo: crear.calle.codigo, nombreLocal: `Bar ${u}` }, t);
  const cuenta = {};
  for (let k = 0; k < 500; k++) {
    t += k % 80 === 79 ? 5 * 3600000 : [30000, 120000, 300000, 900000][Math.floor(azar() * 4)];
    const u = elegir(quienes);
    const { indice } = await almacen.miembro(calle, u);
    const { estado } = almacen.calles.get(calle);
    const l = estado.locales[indice];
    if (k % 25 === 10) terminarLocal(m, l);
    const datos = m.dNegocios.datosNegocio(l);
    const ahora = m.tiempo.intervaloDesdeMs(t);
    const objetivo = elegir([0, 1, 2, 3]);
    const propuesta = estado.locales.findIndex((x) => x.vecindad?.propuesta?.a === indice);
    const acciones = [
      { tipo: 'prestigiar', linea: elegir([undefined, 'restaurante', 'comercio', 'floristeria', null]), estilo: elegir([undefined, 'rustico']) },
      { tipo: 'prestigiar' },
      { tipo: 'mejorarPrestigio', id: elegir(PASOS_PRESTIGIO) },
      { tipo: 'comprarMejora', id: elegir(datos.idsMejoras) },
      { tipo: 'investigarPlato', id: elegir(datos.idsProductos) },
      propuesta >= 0 ? { tipo: 'alianza', paso: 'aceptar', objetivo: propuesta } : { tipo: 'alianza', paso: elegir(['proponer', 'proponer', 'romper', 'retirar']), objetivo },
      { tipo: 'recomendar', objetivo },
      { tipo: 'sabotear', objetivo, sabotaje: elegir(m.dSabotajes.IDS_SABOTAJES) },
      { tipo: 'cobrarMinijuego', juego: elegir(['suelo', 'cocina']), resultado: 'bien' },
      ...['d0', 'd1', 'd2'].map((id) => ({ tipo: 'reclamarDiaria', id })),
    ].slice(azar() < 0.5 ? 2 : 0);
    const { codigo, ...r } = await m.servidor.atender(almacen, u, {
      op: 'sincronizar', calle, presente: azar() < 0.8, acciones: acciones.map((accion, n) => ({ intervalo: ahora - 12 + n, accion })),
    }, t);
    acciones.forEach((a, n) => {
      if (a.tipo !== 'prestigiar' && a.tipo !== 'alianza') return;
      const clave = `${a.tipo} ${a.linea ?? a.paso ?? '-'} desde ${datos.id}: ${r.rechazadas.find((x) => x.n === n)?.motivo ?? 'sí'}`;
      cuenta[clave] = (cuenta[clave] ?? 0) + 1;
    });
    observar(`sincronizar ${k} ${u}`, r);
  }
  observar('final', cuenta);
  observar('estado final', almacen.calles.get(calle).estado);
};

// Vecinos comerciantes (js/sim/bots.js y botsComercio.js): abren cuando una persona pasa al comercio. Las dos semillas dan las
// tres estrategias; en la primera, la persona tiene unos días un restaurante y cambia después.
ESCENARIOS['bots-comercio-motor'] = (m, observar) => {
  let e = jugarDias(m, nueva(m, 1, 5), 6, m.politicas.razonable, observar);
  ponerTienda(m, e, 0);
  e = jugarDias(m, e, 30, m.politicas.razonable, observar);
  observar('final', [e, m.bots.techoBots(e), m.bots.techoBots(e, 'comercio')]);
  e = jugarDias(m, nuevaTienda(m, 2, 5), 30, m.politicas.razonable, observar);
  observar('final', e);
};
// Lo mismo a través del servidor: uno abre una tienda, dos vecinos le siguen y después llegan amigos a ocupar sus huecos.
ESCENARIOS['bots-comercio-servidor'] = async (m, observar) => {
  const almacen = m.servidor.crearAlmacenMemoria();
  const azar = azarDe(606);
  const elegir = (lista) => lista[Math.floor(azar() * lista.length)];
  let t = m.tiempo.EPOCA_MS + 370 * 24 * 3600000;
  const crear = await m.servidor.atender(almacen, 'ana', { op: 'crear', nombreCalle: 'Calle', nombreLocal: 'Casa Ana', bots: 5 }, t, 606);
  const calle = crear.calle.id;
  const quienes = ['ana'];
  for (let k = 0; k < 400; k++) {
    t += [300000, 900000, 1800000, 200000, 3 * 3600000][Math.floor(azar() * 5)];
    if (k === 40) ponerTienda(m, almacen.calles.get(calle).estado, 0);
    if (k === 150 || k === 250) {
      const u = k === 150 ? 'beto' : 'cris';
      const { calle: suya, ...r } = await m.servidor.atender(almacen, u, { op: 'unirse', codigo: crear.calle.codigo, nombreLocal: `Local ${u}` }, t);
      observar(`unirse ${u}`, [suya.indice, r]);
      quienes.push(u);
      continue;
    }
    const u = elegir(quienes);
    const { indice } = await almacen.miembro(calle, u);
    const l = almacen.calles.get(calle).estado.locales[indice];
    const datos = m.dNegocios.datosNegocio(l);
    const ahora = m.tiempo.intervaloDesdeMs(t);
    const acciones = [];
    for (let n = 0; n < 5; n++) {
      const objeto = elegir(datos.idsObjetos);
      const posicion = m.plano.autocolocar(l, objeto);
      acciones.push({ tipo: 'comprarMejora', id: elegir(datos.idsMejoras) }, { tipo: 'investigarPlato', id: elegir(datos.idsProductos) });
      if (posicion) acciones.push({ tipo: 'comprarObjeto', objeto, posicion });
    }
    const r = await m.servidor.atender(almacen, u, {
      op: 'sincronizar', calle, presente: azar() < 0.8, acciones: acciones.map((accion, n) => ({ intervalo: ahora - 30 + n, accion })),
    }, t);
    observar(`sincronizar ${k} ${u}`, r);
  }
  observar('final', almacen.calles.get(calle).estado);
};

/** Llama una a una a las funciones del motor sobre los locales de un estado (también a las que solo usa la interfaz). */
function observarFunciones(m, e, observar) {
  const { IDS_PERFILES, PERFILES } = m.dPerfiles;
  const franjas = ['noche', 'desayuno', 'entrehoras', 'comida', 'merienda', 'cena'];
  observar('barrio', m.intervalo.factorBarrio(e.locales));
  observar('techo', m.bots.techoBots(e));
  for (let min = 0; min < 1440; min += 35) observar(`curva ${min}`, m.intervalo.curvaEnMinuto(min));
  for (const id of [null, 'no_existe', ...m.dEventos.IDS_EVENTOS]) observar(`evento ${id}`, m.eventos.efectosDelDia(id));
  for (const grupo of ['obras', 'equipo', 'personal', 'fachada']) observar(grupo, m.misiones.mejorasDelGrupo(grupo));
  for (const local of e.locales) {
    const analisis = m.plano.analizarPlano(local);
    const stats = m.local.estadisticasLocal(local);
    observar('analisis', analisis);
    observar('zonas', m.plano.zonasDelLocal(local));
    observar('estadisticas', stats);
    observar('local', [
      m.local.multiplicadorLocal(local), m.local.multiplicadorCostes(local), m.local.exigenciaLocal(local), m.local.maxNivelObjeto(local),
      m.local.dineroInicial(local.categoria), m.acciones.inversionBase(local), m.acciones.inversionCarrera(local), m.bots.valorInvertido(local),
      m.acciones.costeEstilo(local), m.misiones.progresoMisiones(local), m.misiones.motivoNoSubir(local), m.prestigio.motivoNoPrestigiar(local),
      m.prestigio.estrellasPorPrestigio(local), m.resenas.diagnostico(local.opiniones), m.resenas.notaMedia(local.opiniones),
    ]);
    for (const id of m.dMejoras.IDS_MEJORAS) {
      observar(id, [m.local.maxMejora(id, local), m.local.mejoraAlMaximo(id, local), m.local.sueldoMejora(id, local), m.acciones.costeMejora(id, local.niveles[id], local)]);
    }
    for (const id of m.dPlatos.IDS_PLATOS) {
      observar(id, [m.local.precioReferencia(id, local), m.local.costePlato(id, local), m.local.costeInvestigacion(id, local),
        m.acciones.precioMaximo(id, local), m.local.cumpleRequisito(local, m.dPlatos.PLATOS[id].requiere)]);
    }
    for (const tipo of m.dObjetos.IDS_OBJETOS) {
      observar(tipo, [m.plano.autocolocar(local, tipo), m.acciones.costeObjeto(tipo, local.poseidos[tipo] ?? 0, local), m.acciones.motivoObjetoBloqueado(local, tipo)]);
      for (const zona of ['cocina', 'sala', 'terraza', 'azotea']) {
        for (const [x, y, rot] of [[0, 0, 0], [3, 1, 1], [4, 3, 0], [20, 20, 0], [1.5, 0, 0]]) {
          observar(`${tipo} ${zona} ${x},${y}`, m.plano.comprobarColocacion(local, tipo, zona, x, y, rot));
        }
      }
    }
    for (const prep of [3, 8, 21.5]) {
      const limites = m.local.limitesCapacidad(local, prep);
      observar(`limites ${prep}`, [limites, m.local.capacidad(local, prep), m.eventos.holguraFregado(limites), m.resenas.faltaLimpieza(local, prep, analisis, 1.7)]);
    }
    for (const id of IDS_PERFILES) {
      for (const franja of franjas) {
        const perfil = PERFILES[id];
        const pedido = m.clientes.pedidoMedio(local, perfil, franja, stats.calidad, true);
        observar(`pedido ${id} ${franja}`, [pedido, m.clientes.pedidoMedio(local, perfil, franja), m.clientes.puntuacion(local, perfil, franja), m.clientes.presupuestoEn(local, perfil)]);
        if (!pedido) continue;
        observar(`factores ${id} ${franja}`, m.clientes.factores(local, perfil, franja, pedido, stats));
        const muestra = { perfil, s: 40, pedido, valoracion: 2.6, relacionPrecio: pedido.precio / m.clientes.presupuestoEn(local, perfil) };
        const ctx = { semilla: 5, indice: 1, intervalo: 777, espera: 1.4, agobio: 0.7, limpieza: 0.4, evento: 'lluvia' };
        const motivos = m.resenas.motivosQueja(muestra, ctx);
        observar(`resenas ${id} ${franja}`, [motivos, m.resenas.estrellasBase(2.6, motivos), m.resenas.elegirCausa(2, motivos, 0.6), m.resenas.generarResenas([muestra], ctx)]);
      }
    }
  }
}

// Minijuegos propios del comercio (C6b): todos los ids, buenos y malos, cobrados en un restaurante y en una tienda de la misma calle
// (cada línea acepta los suyos y rechaza los de la otra; el cupo diario y la espera son comunes). Solo existe en código con `reponer`.
ESCENARIOS['minijuegos-comercio'] = (m, observar) => {
  let e = nueva(m, 8, 0);
  e.locales.push({ ...m.local.crearLocal('Local 1', 0), sabotajes: structuredClone(e.locales[0].sabotajes), defensas: {}, stats: m.estado.statsIniciales(e.intervalo) });
  ponerTienda(m, e, 1, 0);
  const ids = [...m.minijuegos.IDS_MINIJUEGOS, 'inventado'];
  for (let dia = 0; dia < 8; dia++) {
    for (let k = 0; k < ids.length; k++) {
      e = m.estado.avanzar(e, e.intervalo + 20).estado;
      for (const indice of [0, 1]) {
        const accion = { tipo: 'cobrarMinijuego', juego: ids[(dia * 3 + k + indice) % ids.length], resultado: ['bien', 'perfecto', 'fallo'][(k + dia) % 3] };
        const r = m.acciones.aplicarAccion(e, accion, indice);
        observar(`dia ${dia} ${k} local ${indice}`, r.ok ? r.estado.locales[indice] : r);
        if (r.ok) e = r.estado;
      }
    }
    e = m.estado.avanzar(e, e.intervalo + 288).estado;
  }
  observar('final', e);
};

// Calles de más de 6 locales: 7 y 8, con y sin vecinos automáticos, jugando y con una llegada a media partida.
ESCENARIOS['calle-ocho-motor'] = (m, observar) => {
  const persona = (e, k) => ({ ...m.local.crearLocal(`Local ${k}`, 0), sabotajes: structuredClone(e.locales[0].sabotajes), defensas: {}, stats: m.estado.statsIniciales(e.intervalo) });
  for (const [semilla, personas, bots] of [[21, 8, 0], [22, 2, 5], [23, 3, 5]]) {
    let e = nueva(m, semilla, bots);
    while (e.locales.length < personas + bots - 1) e.locales.push(persona(e, e.locales.length));
    for (let dia = 0; dia < 12; dia++) {
      if (dia === 5) e.locales.push(persona(e, e.locales.length)); // llega el último
      const r = m.estado.avanzar(e, e.intervalo + DIA);
      observar(`${semilla} dia ${dia} resumen`, r.resumen);
      e = r.estado;
      for (let k = 0; k < e.locales.length; k++) {
        if (e.locales[k].bot) continue;
        e.jugador = k;
        e = m.politicas.razonable(e);
      }
      e.jugador = 0;
      observar(`${semilla} dia ${dia}`, e);
    }
    observar('final', [e, m.bots.techoBots(e), m.intervalo.factorBarrio(e.locales)]);
  }
};
// Y a través del servidor: una calle de 6 personas que crece, la novena que se queda fuera, una puesta al día larga, y una con
// vecinos automáticos en la que solo se ocupa el local de uno cuando ya hay 8.
ESCENARIOS['calle-ocho-servidor'] = async (m, observar) => {
  for (const bots of [0, 5]) {
    const almacen = m.servidor.crearAlmacenMemoria();
    const azar = azarDe(808 + bots);
    let t = m.tiempo.EPOCA_MS + 380 * DIA * 300000;
    const crear = await m.servidor.atender(almacen, 'u0', { op: 'crear', nombreCalle: 'Calle', nombreLocal: 'Local 0', bots }, t, 808);
    const { id, codigo } = crear.calle;
    const quienes = ['u0'];
    for (let k = 1; k < 9; k++) {
      t += 900000;
      let r;
      try {
        r = await m.servidor.atender(almacen, `u${k}`, { op: 'unirse', codigo, nombreLocal: `Local ${k}` }, t);
        quienes.push(`u${k}`);
      } catch (e) { r = [e.estadoHttp, e.message]; }
      const { id: suId, codigo: suCodigo, ...calle } = r.calle ?? {}; // el id y el código son al azar
      observar(`unirse ${k}`, Array.isArray(r) ? r : { ...r, calle });
    }
    for (let k = 0; k < 120; k++) {
      t += k === 60 ? 40 * 24 * 3600000 : [300000, 900000, 3 * 3600000][Math.floor(azar() * 3)];
      if (k === 60) for (const l of almacen.calles.get(id).estado.locales) if (!l.bot) l.abiertoHasta += 8000; // calle abierta mucho tiempo
      const u = quienes[k % quienes.length];
      const ahora = m.tiempo.intervaloDesdeMs(t);
      const acciones = [0, 1, 2].map((n) => ({ intervalo: ahora - 3 + n, accion: { tipo: 'comprarMejora', id: m.dMejoras.IDS_MEJORAS[Math.floor(azar() * m.dMejoras.IDS_MEJORAS.length)] } }));
      const { calle, ...r } = await m.servidor.atender(almacen, u, { op: 'sincronizar', calle: id, acciones }, t);
      observar(`sincronizar ${k} ${u}`, [calle.indice, r]);
    }
    observar('final', almacen.calles.get(id).estado);
  }
};

// Árbol del prestigio (docs/arbol-prestigio.md): los nodos nuevos comprados uno a uno, con sus rechazos, en las dos líneas, y el árbol
// repartido de nuevo. Quien no compra ninguno está en los demás escenarios, que no cambian.
ESCENARIOS['arbol-motor'] = (m, observar) => {
  const { IDS_ARBOL } = m.dPrestigio;
  for (const [semilla, linea] of [[41, 'restaurante'], [42, 'comercio']]) {
    const azar = azarDe(semilla);
    let e = linea === 'comercio' ? nuevaTienda(m, semilla, 3) : nueva(m, semilla, 3);
    e.locales[0].prestigio = { estrellas: 30, total: 60, vueltas: 2, mejoras: { propinas: 1, de_otra_version: 2 } };
    for (let dia = 0; dia < 14; dia++) {
      for (let k = 0; k < 8; k++) {
        const id = azar() < 0.05 ? 'no_existe' : IDS_ARBOL[Math.floor(azar() * IDS_ARBOL.length)];
        const r = m.acciones.aplicarAccion(e, { tipo: 'mejorarPrestigio', id });
        observar(`${linea} ${dia} ${id}`, r.ok ? 'bien' : r.error);
        if (r.ok) e = r.estado;
      }
      if (dia % 5 === 4) {
        const r = m.acciones.aplicarAccion(e, { tipo: 'reiniciarArbol' });
        observar(`${linea} ${dia} reiniciar`, r.ok ? r.estado : r.error);
        if (r.ok) e = r.estado;
      }
      e.locales[0].prestigio.estrellas += 6;
      e = jugarDias(m, e, 1, m.politicas.razonable, observar);
      observar(`${linea} ${dia} cifras`, [
        m.local.estadisticasLocal(e.locales[0]), m.local.limitesCapacidad(e.locales[0], 11), m.acciones.costeAspecto('suelo', 'azul', e.locales[0]),
        m.sabotajes.costeDefensa('alarma', e.locales[0]), m.sabotajes.duracionSabotaje(e.locales[0], 'mancha'),
        ...m.dObjetos.IDS_OBJETOS_PRESTIGIO.map((t) => m.acciones.costeObjeto(t, 0, e.locales[0])),
        ...m.minijuegos.IDS_MINIJUEGOS.map((j) => m.minijuegos.recompensaMinijuego(e.locales[0], j, 'perfecto')),
      ]);
      if (dia === 9) { // se va media jornada: el turno largo y el encargado
        const r = m.sinConexion.ponerseAlDia(e, m.tiempo.msDesdeIntervalo(e.intervalo) + 9 * 3600000);
        observar(`${linea} ausencia`, r);
        e = r.estado;
      }
    }
    observar('final', e);
  }
};
// Y a través del servidor: una con el árbol y otra sin él, en la misma calle, con bromas y defensas de por medio.
ESCENARIOS['arbol-servidor'] = async (m, observar) => {
  const almacen = m.servidor.crearAlmacenMemoria();
  const azar = azarDe(4040);
  const elegir = (lista) => lista[Math.floor(azar() * lista.length)];
  let t = m.tiempo.EPOCA_MS + 390 * 24 * 3600000;
  const crear = await m.servidor.atender(almacen, 'ana', { op: 'crear', nombreCalle: 'Calle', nombreLocal: 'Casa Ana', bots: 1, sabotajes: true }, t, 4040);
  const calle = crear.calle.id;
  await m.servidor.atender(almacen, 'beto', { op: 'unirse', codigo: crear.calle.codigo, nombreLocal: 'Bar Beto' }, t);
  for (let k = 0; k < 300; k++) {
    t += [30000, 300000, 900000, 5 * 3600000][Math.floor(azar() * 4)];
    const u = elegir(['ana', 'beto']);
    const { indice } = await almacen.miembro(calle, u);
    const l = almacen.calles.get(calle).estado.locales[indice];
    if (u === 'ana' && k % 6 === 0) { l.prestigio.estrellas += 3; l.prestigio.total += 3; }
    l.dinero += 20000;
    const datos = m.dNegocios.datosNegocio(l);
    const ahora = m.tiempo.intervaloDesdeMs(t);
    const objeto = elegir(datos.idsObjetos);
    const acciones = [
      { tipo: 'mejorarPrestigio', id: elegir(m.dPrestigio.IDS_ARBOL) }, { tipo: 'mejorarPrestigio', id: elegir(m.dPrestigio.IDS_ARBOL) },
      { tipo: 'comprarMejora', id: elegir(datos.idsMejoras) }, { tipo: 'comprarObjeto', objeto, posicion: m.plano.autocolocar(l, objeto) ?? undefined },
      { tipo: 'sabotear', objetivo: u === 'ana' ? 1 : 0, sabotaje: elegir(m.dSabotajes.IDS_SABOTAJES) }, { tipo: 'comprarDefensa', id: elegir(m.dDefensas.IDS_DEFENSAS) },
      { tipo: 'cobrarMinijuego', juego: 'suelo', resultado: 'perfecto' }, ...(k % 40 === 39 ? [{ tipo: 'reiniciarArbol' }] : []),
    ];
    const r = await m.servidor.atender(almacen, u, {
      op: 'sincronizar', calle, presente: azar() < 0.8, acciones: acciones.map((accion, n) => ({ intervalo: ahora - 8 + n, accion })),
    }, t);
    observar(`sincronizar ${k} ${u}`, r);
  }
  observar('final', almacen.calles.get(calle).estado);
};

// Clientes especiales (docs/clientes-especiales.md): los estrena la acción y pasan por un restaurante y por una tienda, con ausencias largas.
for (const [nombre, semilla, tienda] of [['especiales-motor-s1', 1, null], ['especiales-motor-s7', 7, null], ['especiales-comercio-s3', 3, 1]]) {
  ESCENARIOS[nombre] = (m, observar) => {
    let e = nueva(m, semilla, 5);
    if (tienda !== null) ponerTienda(m, e, 0, tienda);
    e = jugarDias(m, e, 2, m.politicas.razonable, observar);
    for (let n = 0; n < 2; n++) { // la segunda vez no hace nada
      const r = m.acciones.aplicarAccion(e, { tipo: 'estrenarEspeciales' });
      observar('estrenar', r);
      e = r.estado;
    }
    for (let tanda = 0; tanda < 4; tanda++) {
      e = jugarDias(m, e, 5, m.politicas.razonable, observar);
      const r = m.estado.avanzar(e, e.intervalo + DIA * 2 + 17);
      observar(`ausencia ${tanda}`, r);
      e = r.estado;
      for (const linea of ['restaurante', 'comercio']) observar(`mañana ${linea}`, m.especiales.visitasDelDia(e, m.tiempo.diaDeIntervalo(e.intervalo) + 1, linea));
      for (const p of Object.values(m.dEspeciales.ESPECIALES)) {
        if (p.linea === (tienda === null ? 'restaurante' : 'comercio')) observar(`prueba ${p.id}`, m.especiales.pasarPrueba(e.locales[0], p, 'comida'));
      }
    }
  };
}

// Y a través del servidor: dos personas (una con tienda) que entran a ratos, estrenan los especiales y juegan.
ESCENARIOS['especiales-servidor'] = async (m, observar) => {
  const almacen = m.servidor.crearAlmacenMemoria();
  const azar = azarDe(402);
  const elegir = (lista) => lista[Math.floor(azar() * lista.length)];
  let t = m.tiempo.EPOCA_MS + 390 * 24 * 3600000;
  const crear = await m.servidor.atender(almacen, 'ana', { op: 'crear', nombreCalle: 'Calle', nombreLocal: 'Casa Ana', bots: 3 }, t, 402);
  const calle = crear.calle.id;
  await m.servidor.atender(almacen, 'beto', { op: 'unirse', codigo: crear.calle.codigo, nombreLocal: 'Tienda Beto' }, t);
  ponerTienda(m, almacen.calles.get(calle).estado, (await almacen.miembro(calle, 'beto')).indice, 1);
  for (let k = 0; k < 400; k++) {
    t += elegir([20000, 60000, 300000, 900000, 7200000]);
    const u = elegir(['ana', 'beto']);
    const { indice } = await almacen.miembro(calle, u);
    const datos = m.dNegocios.datosNegocio(almacen.calles.get(calle).estado.locales[indice]);
    const ahora = m.tiempo.intervaloDesdeMs(t);
    const { codigo, ...r } = await m.servidor.atender(almacen, u, {
      op: 'sincronizar', calle, presente: azar() < 0.8, acciones: [
        ...(k % 50 === 5 ? [{ tipo: 'estrenarEspeciales' }] : []),
        { tipo: 'comprarMejora', id: elegir(datos.idsMejoras) }, { tipo: 'investigarPlato', id: elegir(datos.idsProductos) },
      ].map((accion) => ({ intervalo: ahora - elegir([0, 1, 30]), accion })),
    }, t);
    observar(`sincronizar ${k} ${u}`, r);
  }
  observar('final', almacen.calles.get(calle).estado);
};

// ---------- Retos de calle (0.40.8) ----------

/** Escenarios de antes de los retos en los que hay dos personas o más: se miden con los retos apagados. */
const CON_PERSONAS = /^(sabotajes|vecinos|anfitrion|expulsion|puerta|calle-ocho|bots-comercio)-|servidor|^(minijuegos-comercio|comercio-mixta-s4)$/;

/** El mismo código, pero con los retos apagados en las calles que se crean. */
function sinRetos(m) {
  const apagar = (e) => {
    e.barrio.retos = { activos: false, cambio: null, actual: null, ultimo: null, premio: null, alma: null, hechos: 0 };
    return e;
  };
  return {
    ...m,
    estado: { ...m.estado, crearEstado: (opciones) => apagar(m.estado.crearEstado(opciones)) },
    servidor: {
      ...m.servidor,
      async atender(almacen, usuario, peticion, ...resto) {
        const r = await m.servidor.atender(almacen, usuario, peticion, ...resto);
        if (peticion.op === 'crear') { apagar(almacen.calles.get(r.calle.id).estado); apagar(r.estado); }
        return r;
      },
    },
  };
}

/** Un lunes a las 00:00 UTC, `semanas` después del primero. */
const lunes = (m, semanas) => m.tiempo.msDesdeIntervalo(m.dRetos.PRIMER_LUNES + semanas * m.dRetos.SEMANA);

/** Calle con dos restaurantes y una tienda de personas, más `bots` vecinos, que empieza en `ahoraMs`. */
function calleDeReto(m, semilla, bots, ahoraMs) {
  const e = m.estado.crearEstado({ semilla, nombre: 'Ana', ahoraMs, bots });
  for (const [nombre, linea] of [['Beto', 'restaurante'], ['Cris', 'comercio']]) {
    const l = m.local.crearLocal(nombre, 0, linea);
    l.prestigio = m.dPrestigio.prestigioInicial();
    l.stats = m.estado.statsIniciales(e.intervalo);
    m.sabotajes.estrenarSabotajes(l, e.intervalo);
    e.locales.push(l);
  }
  return e;
}

// Cada reto del catálogo: diez días de juego sumando y el premio. El objetivo se baja para llegar a conseguirlo.
ESCENARIOS['reto-motor'] = (m, observar) => {
  for (let semana = 0; semana < m.dRetos.IDS_RETOS.length; semana++) {
    let e = calleDeReto(m, 5, semana % 3, lunes(m, semana));
    const personas = e.locales.map((_, k) => k).filter((k) => !e.locales[k].bot);
    for (let h = 0; h < 10 * 24; h++) {
      e = m.estado.avanzar(e, e.intervalo + HORA).estado;
      if (h === 0) { observar(`${semana} empieza`, e.barrio.retos); e.barrio.retos.actual.objetivo = Math.max(1, Math.floor(e.barrio.retos.actual.objetivo / 12)); }
      if (h % 4 === 0) {
        for (const k of personas) {
          e = m.politicas.razonable(e, k);
          const r = m.acciones.aplicarAccion(e, { tipo: 'cobrarMinijuego', juego: 'suelo', resultado: 'bien' }, k);
          if (r.ok) e = r.estado;
        }
      }
      if (h % 24 === 23) observar(`${semana} dia ${(h + 1) / 24}`, e);
    }
    e = m.estado.avanzar(e, e.barrio.retos.premio ? e.barrio.retos.premio.hasta + 1 : e.intervalo + DIA).estado; // se acaba el premio
    observar('final', e);
  }
};
// Los bordes: no llega a tiempo, falta gente, poco plazo, la regla, quien llega tarde y quien se va.
ESCENARIOS['reto-bordes'] = (m, observar) => {
  const dia = m.dRetos.DIA_REAL;
  let e = calleDeReto(m, 9, 1, lunes(m, 3) - dia * m.tiempo.MS_POR_INTERVALO); // un domingo a las 00:00: el último momento
  e = m.estado.avanzar(e, e.intervalo + 1).estado;
  observar('domingo', e);
  e.intervalo += dia - 40;
  e = m.estado.avanzar(e, e.intervalo + 200).estado;
  observar('lunes', e);
  const accion = (a, k) => {
    const r = m.acciones.aplicarAccion(e, a, k);
    observar(`${JSON.stringify(a)} ${k}`, r.ok ? r.estado : r);
    if (r.ok) { e = r.estado; m.bots.anotar(e, k, a, e.locales[k]); }
  };
  const otra = e.locales.findIndex((l, k) => k > 0 && !l.bot);
  accion({ tipo: 'configurarRetos', activos: false }, otra);
  for (const activos of [undefined, 'si', true, false, false, true]) accion({ tipo: 'configurarRetos', activos }, 0);
  e = m.estado.avanzar(e, e.intervalo + 300).estado;
  accion({ tipo: 'configurarRetos', activos: true }, 0);
  e = m.estado.avanzar(e, e.intervalo + 300).estado;
  observar('otra vez', e);
  for (let k = e.locales.length - 1; k > 0; k--) {
    m.expulsion.convertirEnBot(e, k);
    e = m.estado.avanzar(e, e.intervalo + 50).estado;
    observar(`sin ${k}`, e);
  }
  observar('final', [e, [-1, 0, 55295, 55296, 1e6].map((i) => m.retos.semanaDe(i)), Array.from({ length: 60 }, (_, s) => m.retos.retoDeSemana(77, s - 5))]);
};
// Y a través del servidor, tres semanas: tres amigos que entran a ratos, juegan y cobran minijuegos.
ESCENARIOS['reto-servidor'] = async (m, observar) => {
  const almacen = m.servidor.crearAlmacenMemoria();
  const azar = azarDe(4001);
  const elegir = (lista) => lista[Math.floor(azar() * lista.length)];
  let t = lunes(m, 20) - 3600000;
  const crear = await m.servidor.atender(almacen, 'ana', { op: 'crear', nombreCalle: 'Calle', nombreLocal: 'Ana', bots: 2 }, t, 4001);
  const { id, codigo } = crear.calle;
  for (const u of ['beto', 'cris']) await m.servidor.atender(almacen, u, { op: 'unirse', codigo, nombreLocal: u }, t);
  for (let k = 0; k < 260; k++) {
    t += [60000, 600000, 3600000, 5 * 3600000][Math.floor(azar() * 4)];
    const u = elegir(['ana', 'beto', 'cris']);
    const ahora = m.tiempo.intervaloDesdeMs(t);
    const acciones = [
      { tipo: 'comprarMejora', id: elegir(m.dMejoras.IDS_MEJORAS) }, { tipo: 'comprarMejora', id: elegir(m.dMejoras.IDS_MEJORAS) },
      { tipo: 'cobrarMinijuego', juego: elegir(MINIJUEGOS_BASE), resultado: 'perfecto' },
      ...(k === 90 || k === 100 ? [{ tipo: 'configurarRetos', activos: k === 100 }] : []),
    ].map((accion, n) => ({ intervalo: ahora - 6 + n, accion }));
    const { calle, ...r } = await m.servidor.atender(almacen, u, { op: 'sincronizar', calle: id, acciones, presente: azar() < 0.8 }, t);
    observar(`sincronizar ${k} ${u}`, [calle.indice, r]);
  }
  observar('final', almacen.calles.get(id).estado);
};

/** Huella de un escenario: { hash, observaciones }. */
export async function huellaEscenario(m, nombre, detalle = null) {
  const cadena = createHash('sha256');
  let observaciones = 0;
  const codigo = m.retos && CON_PERSONAS.test(nombre) && !nombre.startsWith('reto-') ? sinRetos(m) : m;
  await ESCENARIOS[nombre](codigo, (etiqueta, dato) => {
    const h = huella(dato);
    cadena.update(etiqueta).update(h);
    observaciones += 1;
    detalle?.(`    ${etiqueta}: ${h.slice(0, 16)}`);
    if (detalle && (etiqueta === 'final' || etiqueta === 'vuelta')) detalle(`      ${serializar(dato)}`);
  });
  return { hash: cadena.digest('hex'), observaciones };
}

const esta = fileURLToPath(import.meta.url);
if (process.argv[1] && resolve(process.argv[1]) === esta) {
  const raiz = resolve(process.argv[2] || join(dirname(esta), '..'));
  if (!existsSync(join(raiz, 'js/sim/estado.js'))) throw new Error(`No encuentro js/sim/estado.js en ${raiz}`);
  const pedidos = process.argv[3] ? process.argv[3].split(',') : Object.keys(ESCENARIOS);
  const m = await cargarCodigo(raiz);
  for (const nombre of pedidos) {
    if (!ESCENARIOS[nombre]) throw new Error(`Escenario desconocido: ${nombre} (hay ${Object.keys(ESCENARIOS).join(', ')})`);
    if (nombre.startsWith('sabotajes-') && !m.sabotajes) { console.log(`${nombre.padEnd(20)} no aplicable (este código no tiene sabotajes)`); continue; }
    if (nombre.startsWith('vecinos-') && !m.vecinos) { console.log(`${nombre.padEnd(20)} no aplicable (este código no tiene buen vecino)`); continue; }
    if (nombre === 'minijuegos-comercio' && !m.minijuegos.MINIJUEGOS?.reponer) { console.log(`${nombre.padEnd(20)} no aplicable (este código no tiene los minijuegos del comercio)`); continue; }
    if (nombre.startsWith('calle-ocho-') && !m.dCalle) { console.log(`${nombre.padEnd(20)} no aplicable (este código no tiene calles de 8 locales)`); continue; }
    if (nombre.startsWith('arbol-') && !m.dPrestigio.IDS_ARBOL) { console.log(`${nombre.padEnd(20)} no aplicable (este código no tiene los nodos nuevos del árbol)`); continue; }
    if (nombre.startsWith('reto-') && !m.retos) { console.log(`${nombre.padEnd(20)} no aplicable (este código no tiene retos de calle)`); continue; }
    if (nombre.startsWith('anfitrion-') && !m.anfitrion) { console.log(`${nombre.padEnd(20)} no aplicable (este código no sabe ceder el anfitrión)`); continue; }
    if (nombre.startsWith('expulsion-') && !m.expulsion) { console.log(`${nombre.padEnd(20)} no aplicable (este código no sabe quitar gente de la calle)`); continue; }
    if (nombre.startsWith('especiales-') && !m.especiales) { console.log(`${nombre.padEnd(20)} no aplicable (este código no tiene clientes especiales)`); continue; }
    if (nombre.startsWith('comercio-') && !m.comercio) { console.log(`${nombre.padEnd(20)} no aplicable (este código no tiene comercios)`); continue; }
    if (nombre.startsWith('puerta-') && !m.prestigio.puedeElegirLinea) { console.log(`${nombre.padEnd(20)} no aplicable (este código no deja elegir línea al prestigiar)`); continue; }
    if (nombre.startsWith('bots-comercio-') && !m.bots.pasarAlComercio) { console.log(`${nombre.padEnd(20)} no aplicable (los vecinos de este código no abren comercios)`); continue; }
    const r = await huellaEscenario(m, nombre, process.env.DETALLE === '1' ? console.log : null);
    console.log(`${nombre.padEnd(20)} ${r.hash}  (${r.observaciones} observaciones)`);
  }
}
