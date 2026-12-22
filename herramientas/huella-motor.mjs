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
// versión del estado (`version`) no entra: subirla sin cambiar las cifras no debe cambiar la huella.
//
// Qué cubre: calles con y sin vecinos; un jugador que no hace nada, el razonable y el codicioso (politicas.mjs); la
// carrera entera del bar al lujo con prestigio y otra vuelta; misiones diarias, reseñas y todos los eventos de calle;
// minijuegos, aspecto y todas las acciones, también con datos que no valen (sus mensajes de error entran en el hash);
// ausencias en solitario; una calle con amigos a través del servidor; partidas v1 migradas; locales con la línea sin
// poner o desconocida, y las funciones del motor llamadas una a una sobre esos estados.
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** JSON que no pierde nada: distingue −0, NaN, ±Infinity y undefined, y respeta el orden de las claves. */
function serializar(x) {
  return JSON.stringify(x, (k, v) => {
    if (typeof v === 'number' && (!Number.isFinite(v) || Object.is(v, -0))) return `#num:${Object.is(v, -0) ? '-0' : v}`;
    if (v === undefined) return '#undefined';
    if (v instanceof Set) return ['#set', ...v];
    return v;
  });
}

/** Hash de cualquier dato del juego. De un estado de partida no cuenta su `version`. */
export function huella(x) {
  const dato = x && typeof x === 'object' && Array.isArray(x.locales) ? { ...x, version: 0 } : x;
  return createHash('sha256').update(serializar(dato) ?? '#undefined').digest('hex');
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

// La carrera entera: del bar al lujo con el jugador razonable, unos días más, prestigio y otra vuelta con el árbol.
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
    () => ({ tipo: 'prestigiar', estilo: uno(Object.keys(ESTILOS)) }),
    () => ({ tipo: 'mejorarPrestigio', id: uno(m.dPrestigio.IDS_MEJORAS_PRESTIGIO) }),
    () => ({ tipo: 'reclamarDiaria', id: uno(['d0', 'd1', 'd2', 'bonus']) }),
    () => ({ tipo: 'cobrarMinijuego', juego: uno(m.minijuegos.IDS_MINIJUEGOS), resultado: uno(['bien', 'perfecto']) }),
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

/** Huella de un escenario: { hash, observaciones }. */
export async function huellaEscenario(m, nombre, detalle = null) {
  const cadena = createHash('sha256');
  let observaciones = 0;
  await ESCENARIOS[nombre](m, (etiqueta, dato) => {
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
    const r = await huellaEscenario(m, nombre, process.env.DETALLE === '1' ? console.log : null);
    console.log(`${nombre.padEnd(20)} ${r.hash}  (${r.observaciones} observaciones)`);
  }
}
