// Líneas de negocio (js/sim/datos/negocios.js y js/sim/negocios/): el motor despacha por local.linea y, en una calle de
// restaurantes, da exactamente lo mismo que antes de existir el registro. Lo propio del comercio, en comercio.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { NEGOCIOS, negocioDe } from '../js/sim/negocios/index.js';
import { DATOS_NEGOCIOS, datosNegocio, idNegocio } from '../js/sim/datos/negocios.js';
import { CATEGORIAS, ULTIMA_CATEGORIA } from '../js/sim/datos/categorias.js';
import { MEJORAS, IDS_MEJORAS } from '../js/sim/datos/mejoras.js';
import { OBJETOS, IDS_OBJETOS, TAMANOS } from '../js/sim/datos/objetos.js';
import { PLATOS, IDS_PLATOS } from '../js/sim/datos/platos.js';
import { PERFILES, IDS_PERFILES } from '../js/sim/datos/perfiles.js';
import {
  crearLocal, limitesCapacidad, capacidad, estadisticasLocal, registrarCalculos, multiplicadorPrecios, multiplicadorLocal,
  visibilidad,
} from '../js/sim/local.js';
import { analizarPlano, autocolocar, insertarObjeto, planoInicial, registrarAnalizador } from '../js/sim/plano.js';
import { pedidoMedio, puntuacion } from '../js/sim/clientes.js';
import { CAUSAS, CAUSAS_QUEJA, motivosQueja, faltaLimpieza } from '../js/sim/resenas.js';
import { holguraFregado } from '../js/sim/eventos.js';
import { progresoMisiones } from '../js/sim/misiones.js';
import { MINIJUEGOS, IDS_MINIJUEGOS, MINIJUEGOS_PROPIOS_COMERCIO, recompensaMinijuego } from '../js/sim/minijuegos.js';
import { aplicarAccion } from '../js/sim/acciones.js';
import { simularIntervalo } from '../js/sim/intervalo.js';
import { crearEstado, avanzar, statsIniciales } from '../js/sim/estado.js';
import { EPOCA_MS, MS_POR_INTERVALO, INTERVALOS_POR_DIA } from '../js/sim/tiempo.js';
import { cargarCodigo, huella, jugarDias } from '../herramientas/huella-motor.mjs';

const { restaurante } = NEGOCIOS;
const MEDIODIA = EPOCA_MS + 13.5 * 12 * MS_POR_INTERVALO;
const nuevo = (ahoraMs = EPOCA_MS) => crearEstado({ semilla: 7, nombre: 'Prueba', ahoraMs });

let lineasDePrueba = 0;
/**
 * Registra una línea de prueba, igual que el restaurante salvo `cambios`, mientras dura `fn(negocio)`. Cada una lleva
 * un id distinto: eventos.js guarda en caché los perfiles de cada línea.
 */
function conLinea(cambios, fn) {
  const id = `prueba_${++lineasDePrueba}`;
  const negocio = { ...restaurante, ...cambios, id };
  NEGOCIOS[id] = negocio;
  DATOS_NEGOCIOS[id] = negocio;
  registrarAnalizador(id, negocio.analizar, negocio.costeSitio);
  registrarCalculos(id, negocio);
  try {
    return fn(negocio);
  } finally {
    delete NEGOCIOS[id];
    delete DATOS_NEGOCIOS[id];
  }
}

/** Locales variados: el inicial y otros con más montaje, en varias categorías. */
function localesVariados() {
  return [0, 2, 4].map((categoria) => {
    const l = crearLocal(`Local ${categoria}`, categoria);
    l.niveles.ampliacion = categoria;
    l.niveles.terraza = Math.min(3, categoria);
    l.niveles.cocinero = categoria;
    l.niveles.camarero = categoria * 2;
    for (const tipo of categoria ? ['mesa_4', 'fogon', 'horno', 'camara', 'barra', 'mesa_terraza', 'planta'] : []) {
      const p = autocolocar(l, tipo);
      if (p) insertarObjeto(l, tipo, p.zona, p.x, p.y, p.rot);
    }
    if (categoria === 4) l.plano.objetos[0].nivel = 2;
    return l;
  });
}

test('registro: el restaurante, con los catálogos de siempre, y el comercio', () => {
  assert.deepEqual(Object.keys(NEGOCIOS), ['restaurante', 'comercio']); // el orden es el de recorrido de los mercados
  assert.deepEqual(Object.keys(DATOS_NEGOCIOS), ['restaurante', 'comercio']);
  const d = DATOS_NEGOCIOS.restaurante;
  assert.equal(d.categorias, CATEGORIAS);
  assert.equal(d.ultimaCategoria, ULTIMA_CATEGORIA);
  assert.equal(d.idsMejoras, IDS_MEJORAS); // el mismo orden: los bots gastan un número del generador por cada id
  assert.equal(d.idsObjetos, IDS_OBJETOS);
  assert.equal(d.idsProductos, IDS_PLATOS);
  assert.equal(d.perfiles, PERFILES);
  assert.equal(d.tamanos, TAMANOS);
  assert.deepEqual([...d.idsMinijuegos].sort(), IDS_MINIJUEGOS.filter((id) => !MINIJUEGOS_PROPIOS_COMERCIO.includes(id)).sort()); // los cuatro del comercio no son suyos (C6b)
  assert.deepEqual(CAUSAS_QUEJA, ['precio', 'espera', 'agobio', 'calidad', 'limpieza']);
  assert.deepEqual(CAUSAS, [...CAUSAS_QUEJA, 'gracia', 'todoBien']);
  for (const [k, v] of Object.entries(d)) assert.equal(restaurante[k], v, `el negocio lleva también sus datos: ${k}`);
});

const OPCIONALES = ['estadoInicial', 'alCerrarDia', 'alEmpezarIntervalo', 'factoresExtra', 'vender', 'valorMision', 'textoMision', 'detalleResena'];

test('contrato: cada gancho es una función o null, y el restaurante no usa los opcionales', () => {
  for (const n of Object.values(NEGOCIOS)) {
    for (const k of ['analizar', 'costeSitio', 'limites', 'estadisticas', 'pedidoMedio', 'valoracion', 'motivosQueja', 'falta', 'holguraSanidad']) {
      assert.equal(typeof n[k], 'function', k);
    }
    for (const k of OPCIONALES) {
      assert.ok(n[k] === null || typeof n[k] === 'function', k);
    }
    for (const parte of n.partesCapacidad) assert.ok(n.bots.ayuda[parte] instanceof Set, parte);
  }
  for (const k of OPCIONALES) assert.equal(restaurante[k], null, k);
});

test('sin línea, o con una que no está registrada, un local es un restaurante', () => {
  for (const local of [undefined, null, {}, { linea: 'restaurante' }, { linea: 'floristeria' }, { linea: 'constructor' }, { linea: 7 }]) {
    assert.equal(idNegocio(local), 'restaurante');
    assert.equal(datosNegocio(local), DATOS_NEGOCIOS.restaurante);
    assert.equal(negocioDe(local), restaurante);
  }
  const normal = nuevo();
  const rara = nuevo();
  rara.locales[0].linea = 'floristeria';
  const a = avanzar(normal, INTERVALOS_POR_DIA).estado;
  const b = avanzar(rara, INTERVALOS_POR_DIA).estado;
  assert.equal(b.locales[0].linea, 'floristeria', 'la línea guardada no se toca');
  b.locales[0].linea = 'restaurante';
  assert.deepEqual(b, a);
});

test('una línea con datos pero sin registrar su lógica falla con un mensaje claro', () => {
  DATOS_NEGOCIOS.a_medias = { ...DATOS_NEGOCIOS.restaurante, id: 'a_medias' };
  try {
    const l = { ...crearLocal('X'), linea: 'a_medias' };
    assert.throws(() => analizarPlano(l), /«a_medias» no tiene analizador/);
    assert.throws(() => limitesCapacidad(l, 8, {}), /«a_medias» no tiene cuentas de capacidad/);
  } finally {
    delete DATOS_NEGOCIOS.a_medias;
  }
});

test('cada gancho del restaurante da lo mismo que la función de siempre', () => {
  assert.deepEqual(restaurante.planoInicial(), planoInicial());
  for (const l of localesVariados()) {
    const a = analizarPlano(l);
    const stats = estadisticasLocal(l);
    assert.deepEqual(restaurante.analizar(l), a);
    assert.equal(restaurante.costeSitio(a), a.distanciaMedia);
    assert.deepEqual(restaurante.estadisticas(l, a), stats);
    assert.equal(stats.sueldoDia, IDS_MEJORAS.reduce((s, id) => s + Math.floor((MEJORAS[id].sueldo * CATEGORIAS[l.categoria].costes) / 100) * l.niveles[id], 0));
    assert.equal(multiplicadorPrecios(l), multiplicadorLocal(l));
    for (const prep of [3, 8, 21.5]) {
      const lim = limitesCapacidad(l, prep, a);
      assert.deepEqual(Object.keys(lim), ['mesas', 'cocina', 'sala', 'fregado']);
      assert.deepEqual(restaurante.limites(l, prep, a), lim);
      assert.equal(capacidad(l, prep, a), Math.min(lim.mesas, lim.cocina, lim.sala, lim.fregado));
      assert.equal(restaurante.holguraSanidad(lim, l, a), holguraFregado(lim));
      assert.equal(restaurante.falta(l, prep, a, 1.5), faltaLimpieza(l, prep, a, 1.5));
    }
    for (const id of IDS_PERFILES) {
      const pedido = pedidoMedio(l, PERFILES[id], 'comida', stats.calidad, true);
      assert.deepEqual(restaurante.pedidoMedio(l, PERFILES[id], 'comida', stats.calidad, true, null), pedido);
      const muestra = { perfil: PERFILES[id], pedido, relacionPrecio: 1.3 };
      const ctx = { espera: 1.2, agobio: 0.8, limpieza: 0.3 };
      assert.deepEqual(restaurante.motivosQueja(muestra, ctx), motivosQueja(muestra, ctx));
      assert.deepEqual(Object.keys(motivosQueja(muestra, ctx)), CAUSAS_QUEJA);
    }
  }
  // La valoración, con la misma agrupación de sumas que antes estaba en intervalo.js.
  for (const [calidad, ambiente, espera, factor, extra] of [[1.1, 0.7, 0.3, 1, 0], [2.9, 3, 5, 1.1, 0.15], [0.1, 0.1, 9, 1.1, -0.8]]) {
    const v = 1.5 + 1.1 * Math.min(calidad, 2.5) + 0.35 * Math.min(ambiente, 2.5) - 0.35 * factor * Math.min(espera, 3) + extra;
    assert.equal(restaurante.valoracion({ calidad, ambiente }, {}, espera, factor, extra, {}), Math.min(5, Math.max(1, v)));
  }
});

test('las acciones rechazan los ids que existen en otra línea y los que no son de ningún catálogo', () => {
  const e = nuevo();
  e.locales[0].dinero = 1e7;
  e.locales[0].almacen.de_otra = 1;
  MEJORAS.de_otra = { ...MEJORAS.camarero, id: 'de_otra' };
  PLATOS.de_otra = { ...PLATOS.guiso_lentejas, id: 'de_otra' };
  OBJETOS.de_otra = { ...OBJETOS.planta, id: 'de_otra' };
  MINIJUEGOS.de_otra = { base: 500 };
  try {
    for (const id of ['de_otra', 'constructor', undefined]) {
      for (const [accion, motivo] of [
        [{ tipo: 'comprarMejora', id }, 'Esa mejora no existe.'],
        [{ tipo: 'investigarPlato', id }, 'Ese plato no existe.'],
        [{ tipo: 'fijarPrecio', plato: id, precio: 500 }, 'Ese plato no existe.'],
        [{ tipo: 'alternarPlato', plato: id, activo: true }, 'Ese plato no existe.'],
        [{ tipo: 'comprarObjeto', objeto: id }, 'Ese objeto no existe.'],
        [{ tipo: 'colocarObjeto', objeto: id, zona: 'sala', x: 1, y: 3, rot: 0 }, 'Ese objeto no existe.'],
        [{ tipo: 'venderObjeto', objeto: id }, 'Ese objeto no existe.'],
        [{ tipo: 'cobrarMinijuego', juego: id, resultado: 'bien' }, 'Ese minijuego no existe.'],
      ]) assert.deepEqual(aplicarAccion(e, accion), { ok: false, error: motivo }, `${accion.tipo} ${id}`);
    }
  } finally {
    delete MEJORAS.de_otra;
    delete PLATOS.de_otra;
    delete OBJETOS.de_otra;
    delete MINIJUEGOS.de_otra;
  }
});

test('los minijuegos se validan por línea: cada negocio cobra solo los suyos', () => {
  conLinea({ idsMinijuegos: ['suelo'] }, ({ id }) => {
    const e = nuevo();
    const cobrar = (juego) => aplicarAccion(e, { tipo: 'cobrarMinijuego', juego, resultado: 'bien' });
    assert.equal(cobrar('cocina').ok, true, 'en el restaurante, sí');
    e.locales[0].linea = id;
    assert.deepEqual(cobrar('cocina'), { ok: false, error: 'Ese minijuego no existe.' });
    assert.equal(recompensaMinijuego(e.locales[0], 'cocina', 'bien'), 0);
    const r = cobrar('suelo');
    assert.equal(r.ok, true);
    assert.equal(r.estado.locales[0].dinero - e.locales[0].dinero, MINIJUEGOS.suelo.base);
  });
});

test('desdeCategoria: un objeto que lo lleve no se vende hasta esa categoría (ninguno del restaurante lo lleva)', () => {
  assert.ok(IDS_OBJETOS.every((id) => OBJETOS[id].desdeCategoria === undefined));
  const e = nuevo();
  e.locales[0].dinero = 1e7;
  OBJETOS.planta.desdeCategoria = 1;
  try {
    const r = aplicarAccion(e, { tipo: 'comprarObjeto', objeto: 'planta' });
    assert.deepEqual(r, { ok: false, error: 'Disponible a partir de: casa de comidas.' });
    e.locales[0].categoria = 1;
    assert.equal(aplicarAccion(e, { tipo: 'comprarObjeto', objeto: 'planta' }).ok, true);
  } finally {
    delete OBJETOS.planta.desdeCategoria;
  }
});

test('cada línea es un mercado aparte: otra línea en la calle no quita ni da clientes a los restaurantes', () => {
  conLinea({}, ({ id }) => {
    const calle = (lineas) => {
      const e = nuevo();
      e.locales = lineas.map((linea, k) => {
        const l = crearLocal(`Local ${k}`, 0, linea);
        l.stats = statsIniciales(e.intervalo);
        return l;
      });
      return avanzar(e, e.intervalo + INTERVALOS_POR_DIA).estado;
    };
    // Todos los locales son iguales, así que la fama del barrio es la misma en las dos calles.
    const solos = calle(['restaurante', 'restaurante']);
    const mixta = calle(['restaurante', 'restaurante', id, id]);
    assert.equal(mixta.barrio.fama, solos.barrio.fama);
    assert.deepEqual(mixta.locales.slice(0, 2), solos.locales);
    assert.ok(mixta.locales[2].stats.clientesTotales > 0);
  });
});

test('ganchos opcionales: alEmpezarIntervalo, vender, estadoInicial, factoresExtra y valorMision', () => {
  const llamadas = [];
  conLinea({
    estadoInicial: () => ({ existencias: 5 }),
    alEmpezarIntervalo: (local, i) => { llamadas.push(i); local.existencias -= 1; },
    vender: (local, lineas) => { for (const l of lineas) l.pedido = { ...l.pedido, precio: l.pedido.precio / 2 }; },
    factoresExtra: () => ({ surtido: 2 }),
    valorMision: (local, m) => (m.tipo === 'secciones' ? 2 : 0),
    categorias: [{ ...CATEGORIAS[0], misiones: [{ id: 'x', tipo: 'secciones', valor: 3 }] }],
    perfiles: Object.fromEntries(IDS_PERFILES.map((id) => [id, { ...PERFILES[id], pesos: { ...PERFILES[id].pesos, surtido: 1 } }])),
  }, (negocio) => {
    const l = crearLocal('Prueba', 0, negocio.id);
    assert.equal(l.existencias, 5);
    assert.equal(crearLocal('Restaurante').existencias, undefined);
    assert.deepEqual(progresoMisiones(l).map((m) => [m.id, m.actual, m.objetivo, m.hecha]), [['x', 2, 3, false]]);

    // El factor extra entra en la media ponderada con su peso.
    const igual = crearLocal('Prueba');
    const { pesos } = PERFILES.familia;
    const suma = pesos.precio + pesos.calidad + pesos.rapidez + pesos.ambiente + pesos.fama;
    const escala = (0.5 + pedidoMedio(l, PERFILES.familia, 'comida').gusto / 4) * visibilidad(l, 'comida');
    const base = puntuacion(igual, PERFILES.familia, 'comida') / escala;
    const conExtra = puntuacion(l, negocio.perfiles.familia, 'comida') / escala;
    assert.ok(Math.abs(conExtra - (base * suma + 2) / (suma + 1)) < 1e-12);

    // Abierto: el gancho corre una vez por intervalo y se cobra lo que dice `vender`. Cerrado: no corre.
    const e = nuevo(MEDIODIA);
    l.stats = statsIniciales(e.intervalo);
    e.locales[0] = l;
    const [r] = simularIntervalo(e);
    assert.ok(r.clientes > 0 && r.ingresos > 0);
    assert.deepEqual(llamadas, [e.intervalo]);
    assert.equal(l.existencias, 4);
    l.abiertoHasta = 0;
    simularIntervalo(e);
    assert.equal(llamadas.length, 1);
  });
});

test('vender decide lo que se cobra: a mitad de precio, la mitad de ingresos', () => {
  conLinea({ vender: (local, lineas) => { for (const l of lineas) l.pedido = { ...l.pedido, precio: l.pedido.precio / 2 }; } }, ({ id }) => {
    const a = nuevo(MEDIODIA);
    const b = nuevo(MEDIODIA);
    b.locales[0].linea = id;
    const [ra] = simularIntervalo(a);
    const [rb] = simularIntervalo(b);
    assert.ok(ra.ingresos > 0);
    assert.equal(rb.clientes, ra.clientes);
    assert.equal(rb.ingresos, ra.ingresos / 2);
  });
});

// Huella de main 0.21.0, antes de generalizar el motor: diez días con cinco vecinos y el jugador razonable. Si cambia,
// ha cambiado algo del restaurante. herramientas/huella-motor.mjs tiene la batería completa y cómo compararla.
const HUELLAS = {
  1: '8e3af54116fd18bafba86484f882044140dc363d5815e2775a0423f07cb5ac8e',
  7: '59e52c20a876fd5341a6b44fdeab6c24f110598eb190fad0a70d65e74640cf8c',
  42: '39226f02b49a8174598d9507e8b3bbcdd4699f4b787e4140ae35bda89dc42487',
};
test('diez días con cinco vecinos dan, bit a bit, lo mismo que antes del registro de negocios', async () => {
  const m = await cargarCodigo(fileURLToPath(new URL('..', import.meta.url)));
  for (const [semilla, esperada] of Object.entries(HUELLAS)) {
    const inicio = crearEstado({ semilla: Number(semilla), nombre: 'Jugador', ahoraMs: EPOCA_MS, bots: 5 });
    assert.equal(huella(jugarDias(m, inicio, 10, m.politicas.razonable, () => {})), esperada, `semilla ${semilla}`);
  }
});
