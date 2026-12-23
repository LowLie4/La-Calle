// Prestigio («Abrir un nuevo negocio»): condiciones, fórmula de las estrellas, qué se conserva y qué se pierde,
// mejoras permanentes, objetos y opciones exclusivos, migración v11 → v12, bots, determinismo y servidor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { crearEstado, avanzar, VERSION_ESTADO } from '../js/sim/estado.js';
import {
  aplicarAccion, aplicarEnLocal, costeMejora, costeObjeto, inversionCarrera, inversionBase, motivoObjetoBloqueado,
} from '../js/sim/acciones.js';
import { migrarEstado } from '../js/sim/migraciones.js';
import {
  crearLocal, dineroInicial, multiplicadorCostes, costeInvestigacion, estadisticasLocal, visibilidad, FAMA_INICIAL, escalar,
} from '../js/sim/local.js';
import { CATEGORIAS, ULTIMA_CATEGORIA } from '../js/sim/datos/categorias.js';
import { OBJETOS, IDS_OBJETOS_PRESTIGIO } from '../js/sim/datos/objetos.js';
import { CATALOGO_APARIENCIA } from '../js/sim/datos/apariencia.js';
import {
  MEJORAS_PRESTIGIO, IDS_MEJORAS_PRESTIGIO, ESTRELLAS_BASE, ESCALA_INGRESOS, TOPE_VUELTA, DIFICULTAD_POR_VUELTA, DIFICULTAD_MAX,
  LINEA_RESTAURANTE, LINEA_COMERCIO, prestigioInicial, factorCostesPrestigio,
} from '../js/sim/datos/prestigio.js';
import {
  motivoNoPrestigiar, estrellasPorPrestigio, ingresosParaSiguiente, destinoPrestigio, costeMejoraPrestigio,
} from '../js/sim/prestigio.js';
import { factorAusencia, FACTOR_AUSENCIA } from '../js/sim/ausencia.js';
import { premioDiaria } from '../js/sim/diarias.js';
import { motivoNoSubir } from '../js/sim/misiones.js';
import { decidirBot } from '../js/sim/bots.js';
import { BOTS_POR_CALLE } from '../js/sim/datos/bots.js';
import { EPOCA_MS, INTERVALOS_POR_DIA, MS_POR_INTERVALO } from '../js/sim/tiempo.js';
import { atender, crearAlmacenMemoria } from '../servidor/sync.js';
import { cumplirMisiones, colocar } from './ayudas/misiones.js';

const T0 = EPOCA_MS + 400 * 24 * 3600 * 1000 + 13 * 3600 * 1000;
const nuevo = (opciones = {}) => crearEstado({ semilla: 9, nombre: 'Casa Prueba', ahoraMs: T0, ...opciones });

/** Un estado cuyo local del jugador es un restaurante de lujo con todas las misiones cumplidas. */
function lujoListo(opciones = {}) {
  const e = nuevo(opciones);
  const l = e.locales[0];
  const lujo = crearLocal(l.nombre, ULTIMA_CATEGORIA);
  for (const k of Object.keys(lujo)) l[k] = lujo[k];
  l.prestigio = prestigioInicial();
  l.dinero = 1e9;
  cumplirMisiones(l);
  l.stats.ingresosTotales = 70000000; // 700 000 monedas en el local final
  return e;
}
/** Entrada del historial de quien ya terminó el comercio: desde entonces puede elegir línea, también otro restaurante. */
const COMERCIO_TERMINADO = { linea: LINEA_COMERCIO, categoria: 3, clientes: 10, ingresos: 20, invertido: 30, estrellas: 9 };
const prestigiar = (e, accion = {}) => aplicarAccion(e, { tipo: 'prestigiar', ...accion });
const mejorar = (e, id) => aplicarAccion(e, { tipo: 'mejorarPrestigio', id });

// ---------- Datos ----------

test('el árbol tiene ids únicos, entre 3 y 5 niveles, costes enteros crecientes y valores que suben', () => {
  assert.ok(IDS_MEJORAS_PRESTIGIO.length >= 8);
  assert.equal(new Set(IDS_MEJORAS_PRESTIGIO).size, IDS_MEJORAS_PRESTIGIO.length);
  for (const id of IDS_MEJORAS_PRESTIGIO) {
    const m = MEJORAS_PRESTIGIO[id];
    assert.ok(m.max >= 3 && m.max <= 5, id);
    assert.equal(m.valores.length, m.max + 1, `${id}: un valor por nivel más el de sin mejora`);
    assert.equal(m.valores[0], 0, `${id}: sin mejora no da nada`);
    for (let n = 0; n < m.max; n++) {
      assert.ok(Number.isInteger(m.costes[n]) && m.costes[n] > 0, `${id}: coste entero`);
      if (n > 0) assert.ok(m.costes[n] >= m.costes[n - 1], `${id}: coste no decreciente`);
      assert.ok(m.valores[n + 1] > m.valores[n], `${id}: cada nivel da más`);
    }
    assert.equal(costeMejoraPrestigio(id, m.max), Infinity);
    assert.ok(m.nombre && m.descripcion && m.icono);
  }
  // El encargado de confianza sube la ganancia sin conexión hasta un 30 %.
  assert.equal(FACTOR_AUSENCIA + MEJORAS_PRESTIGIO.sin_conexion.valores.at(-1), 30);
});

test('un estado nuevo da prestigio vacío al jugador y ninguno a los bots; todos son de la línea del restaurante', () => {
  const e = nuevo({ bots: 3 });
  assert.deepEqual(e.locales[0].prestigio, { estrellas: 0, total: 0, vueltas: 0, mejoras: {} });
  for (const b of e.locales.slice(1)) assert.equal(b.prestigio, undefined);
  for (const l of e.locales) assert.equal(l.linea, LINEA_RESTAURANTE);
  assert.notEqual(prestigioInicial(), prestigioInicial(), 'cada uno su objeto');
});

test('sin mejoras ni vueltas, el prestigio no cambia ninguna cifra de la economía', () => {
  const sin = crearLocal('A', 2);
  const con = { ...crearLocal('A', 2), prestigio: prestigioInicial() };
  assert.equal(factorCostesPrestigio(con), 100);
  assert.equal(multiplicadorCostes(con), multiplicadorCostes(sin));
  assert.equal(costeMejora('camarero', 3, con), costeMejora('camarero', 3, sin));
  assert.equal(costeObjeto('mesa_4', 2, con), costeObjeto('mesa_4', 2, sin));
  assert.equal(costeInvestigacion('gazpacho', con), costeInvestigacion('gazpacho', sin));
  assert.equal(visibilidad(con, 'cena'), visibilidad(sin, 'cena'));
  assert.equal(estadisticasLocal(con).propina, estadisticasLocal(sin).propina);
  assert.equal(factorAusencia(con), FACTOR_AUSENCIA);
});

// ---------- Cuándo se puede ----------

test('solo se prestigia desde la última categoría, con todas sus misiones y siendo una persona', () => {
  const e = nuevo();
  assert.match(motivoNoPrestigiar(e.locales[0]), /misiones del restaurante de lujo/);
  assert.equal(prestigiar(e).ok, false);
  // Bar con sus misiones: puede subir, pero no prestigiar.
  cumplirMisiones(e.locales[0]);
  assert.equal(motivoNoSubir(e.locales[0]), null);
  assert.equal(prestigiar(e).ok, false);
  // Lujo con misiones pendientes.
  const pendiente = nuevo();
  const l = crearLocal('X', ULTIMA_CATEGORIA);
  Object.assign(pendiente.locales[0], l);
  assert.equal(motivoNoPrestigiar(pendiente.locales[0]), 'Te faltan misiones por cumplir.');
  assert.equal(prestigiar(pendiente).error, 'Te faltan misiones por cumplir.');
  // En el lujo no se sube de categoría (mensaje de siempre), pero sí se prestigia.
  const listo = lujoListo();
  assert.match(motivoNoSubir(listo.locales[0]), /más categoría/);
  assert.equal(motivoNoPrestigiar(listo.locales[0]), null);
  assert.equal(prestigiar(listo).ok, true);
  // Un bot nunca.
  const bot = structuredClone(listo.locales[0]);
  bot.bot = { estrategia: 'familiar' };
  assert.match(motivoNoPrestigiar(bot), /vecinos automáticos/);
  assert.notEqual(aplicarEnLocal(bot, { tipo: 'prestigiar' }), null);
  // Un estilo que no existe se rechaza.
  for (const estilo of ['marciano', 'constructor', '__proto__', 7]) assert.equal(prestigiar(listo, { estilo }).ok, false, String(estilo));
});

test('el destino del prestigio es la tienda de barrio; con el comercio ya terminado, se puede volver al bar (puerta.test.js)', () => {
  const l = lujoListo().locales[0];
  assert.deepEqual(destinoPrestigio(l), { linea: LINEA_COMERCIO, categoria: 0 });
  l.historial = [COMERCIO_TERMINADO];
  assert.deepEqual(destinoPrestigio(l, LINEA_RESTAURANTE), { linea: LINEA_RESTAURANTE, categoria: 0 });
});

// ---------- Fórmula ----------

test('estrellas: base + raíz de los ingresos del local final, monótona, con rendimientos decrecientes y tope', () => {
  const l = lujoListo().locales[0];
  l.records.mejorFama = 3.5; // sin extra de fama
  l.opiniones = undefined; // sin extra de reseñas
  const con = (ingresos) => { l.stats.ingresosTotales = ingresos; return estrellasPorPrestigio(l); };
  assert.equal(con(0).total, ESTRELLAS_BASE);
  assert.equal(con(ESCALA_INGRESOS * 4).total, ESTRELLAS_BASE + 2);
  let anterior = -1;
  for (let i = 0; i <= 400; i += 5) {
    const t = con(i * ESCALA_INGRESOS).total;
    assert.ok(t >= anterior, 'nunca baja al ingresar más');
    anterior = t;
  }
  // Doble de ingresos: la parte de la raíz sube ≈ ×1,41 (menos que el doble).
  const a = con(ESCALA_INGRESOS * 20).raiz;
  const b = con(ESCALA_INGRESOS * 40).raiz;
  assert.ok(Math.abs(b / a - Math.SQRT2) < 1e-9);
  assert.ok(con(ESCALA_INGRESOS * 40).total < 2 * con(ESCALA_INGRESOS * 20).total);
  // Tope por vuelta.
  const enorme = con(ESCALA_INGRESOS * 10000);
  assert.equal(enorme.total, TOPE_VUELTA);
  assert.equal(enorme.tope, true);
  assert.equal(ingresosParaSiguiente(l), null);
});

test('estrellas: extra por el récord de fama (hasta 3) y por buenas reseñas (con al menos 100)', () => {
  const l = lujoListo().locales[0];
  l.stats.ingresosTotales = 0;
  l.opiniones = undefined;
  l.records.mejorFama = 4;
  assert.equal(estrellasPorPrestigio(l).fama, 0);
  l.records.mejorFama = 4.25;
  assert.equal(estrellasPorPrestigio(l).fama, 1);
  l.records.mejorFama = 4.1; // una décima justa (sin perderla por el redondeo de 4,1 − 4)
  assert.equal(estrellasPorPrestigio(l).fama, 0.5);
  l.records.mejorFama = 5;
  assert.equal(estrellasPorPrestigio(l).fama, 3);
  l.records.mejorFama = 3;
  l.opiniones = { resenas: [], causas: {}, total: 99, sumaEstrellas: 99 * 5 };
  assert.equal(estrellasPorPrestigio(l).resenas, 0, 'pocas reseñas no cuentan');
  l.opiniones = { resenas: [], causas: {}, total: 200, sumaEstrellas: 200 * 4 };
  assert.equal(estrellasPorPrestigio(l).resenas, 2);
  l.opiniones.sumaEstrellas = 200 * 3.6;
  assert.equal(estrellasPorPrestigio(l).resenas, 1);
  l.opiniones.sumaEstrellas = 200 * 3;
  assert.equal(estrellasPorPrestigio(l).resenas, 0);
});

test('ingresosParaSiguiente: con esos ingresos más, se gana justo una estrella más', () => {
  const l = lujoListo().locales[0];
  for (const ingresos of [0, 12345678, 70000000, 150000000]) {
    l.stats.ingresosTotales = ingresos;
    const antes = estrellasPorPrestigio(l).total;
    const falta = ingresosParaSiguiente(l);
    assert.ok(falta > 0);
    l.stats.ingresosTotales = ingresos + falta;
    assert.equal(estrellasPorPrestigio(l).total, antes + 1, `desde ${ingresos}`);
    l.stats.ingresosTotales = ingresos + Math.max(0, falta - 2);
    assert.equal(estrellasPorPrestigio(l).total, antes, `un poco menos no llega (desde ${ingresos})`);
  }
});

// ---------- Qué se conserva y qué se pierde ----------

test('al prestigiar se pierde todo lo del local y se conserva lo de la persona y su prestigio', () => {
  const e = lujoListo();
  const l = e.locales[0];
  l.nombre = 'Casa Lola';
  l.estilo = 'moderno';
  l.historial = [COMERCIO_TERMINADO]; // para poder abrir otro restaurante (el paso a la tienda, en puerta.test.js)
  l.apariencia.paredes = 'salvia';
  l.diaria = { dia: 7, misiones: [], cuenta: { clientes: 1, ingresos: 2, sumaValoraciones: 3, platos: {} }, bonus: false };
  l.racha = { dias: 4, ultimoDia: 6 };
  l.minijuegos = { dia: 7, hechos: 2, ultimo: 123 };
  l.presenteHasta = 999;
  l.abiertoHasta = 1999;
  l.netoAusente = 55;
  l.prestigio = { estrellas: 2, total: 5, vueltas: 1, mejoras: { propinas: 1 } };
  const ganadas = estrellasPorPrestigio(l).total;
  const invertido = inversionBase(l);
  const r = prestigiar(e, { estilo: 'japones', linea: LINEA_RESTAURANTE });
  assert.equal(r.ok, true, r.error);
  const s = r.estado.locales[0];
  // Lo del local: como un bar recién abierto.
  assert.equal(s.categoria, 0);
  assert.equal(s.linea, LINEA_RESTAURANTE);
  assert.equal(s.dinero, dineroInicial(0));
  assert.deepEqual(s.plano, crearLocal('x').plano);
  assert.deepEqual(s.almacen, {});
  assert.ok(Object.values(s.niveles).every((n) => n === 0));
  assert.deepEqual(s.platos, crearLocal('x').platos, 'las recetas de un bar nuevo');
  assert.deepEqual(s.records, { mejorDiaClientes: 0, mejorDiaIngresos: 0, mejorFama: 0 });
  assert.equal(s.fama, FAMA_INICIAL);
  assert.equal(s.stats.clientesTotales, 0);
  assert.equal(s.stats.ingresosTotales, 0);
  // Lo de la persona.
  assert.equal(s.nombre, 'Casa Lola');
  assert.equal(s.estilo, 'japones');
  assert.equal(s.apariencia.paredes, 'salvia');
  assert.deepEqual(s.diaria, l.diaria);
  assert.deepEqual(s.racha, l.racha);
  assert.deepEqual(s.minijuegos, l.minijuegos);
  assert.equal(s.presenteHasta, 999);
  assert.equal(s.abiertoHasta, 1999);
  assert.equal(s.netoAusente, 55);
  // El prestigio, con las estrellas ganadas.
  assert.deepEqual(s.prestigio, { estrellas: 2 + ganadas, total: 5 + ganadas, vueltas: 2, mejoras: { propinas: 1 } });
  // El historial añade el local final, con las estrellas.
  assert.equal(s.historial.length, 2);
  assert.deepEqual(s.historial[1], { categoria: ULTIMA_CATEGORIA, clientes: Math.floor(l.stats.clientesTotales), ingresos: 70000000, invertido, estrellas: ganadas });
  // Sin estilo, se queda el de ahora. Y no muta el estado de entrada.
  assert.equal(prestigiar(e).estado.locales[0].estilo, 'moderno');
  assert.equal(e.locales[0].categoria, ULTIMA_CATEGORIA);
  // El juego sigue: el bar nuevo atiende clientes (sin la presencia inventada de arriba, que lo dejaría cerrado).
  const sigue = structuredClone(r.estado);
  for (const k of ['abiertoHasta', 'presenteHasta', 'netoAusente']) delete sigue.locales[0][k];
  const despues = avanzar(sigue, sigue.intervalo + INTERVALOS_POR_DIA).estado;
  assert.ok(despues.locales[0].stats.clientesTotales > 0);
});

test('tras prestigiar, la inversión que mira el techo de los bots vuelve a contar desde el local nuevo', () => {
  const r = prestigiar(lujoListo());
  const s = r.estado.locales[0];
  assert.equal(inversionCarrera(s), inversionBase(s));
  s.historial.push({ categoria: 0, clientes: 1, ingresos: 2, invertido: 300 });
  assert.equal(inversionCarrera(s), inversionBase(s) + 300);
});

test('traspasar conserva el prestigio y aplica sus ventajas de apertura', () => {
  const e = nuevo();
  const l = e.locales[0];
  l.prestigio = { estrellas: 1, total: 9, vueltas: 1, mejoras: { ahorros: 2, fama_inicial: 1, recetario: 1 } };
  cumplirMisiones(l);
  const s = aplicarAccion(e, { tipo: 'subirCategoria' }).estado.locales[0];
  assert.deepEqual(s.prestigio, l.prestigio);
  assert.equal(s.dinero, dineroInicial(1) + escalar(MEJORAS_PRESTIGIO.ahorros.valores[2], CATEGORIAS[1].costes));
  assert.equal(s.fama, FAMA_INICIAL + MEJORAS_PRESTIGIO.fama_inicial.valores[1] / 100);
  assert.equal(s.platos.guiso_lentejas.desbloqueado, true);
  assert.equal(s.platos.guiso_lentejas.activo, true);
});

// ---------- Mejoras permanentes ----------

test('mejorarPrestigio: cobra estrellas, sube un nivel, no pasa del máximo y sin estrellas no se puede', () => {
  const e = nuevo();
  const sin = mejorar(e, 'propinas');
  assert.equal(sin.ok, false);
  assert.match(sin.error, /estrellas/);
  e.locales[0].prestigio.estrellas = 100;
  e.locales[0].prestigio.total = 100;
  let r = mejorar(e, 'propinas');
  assert.equal(r.ok, true, r.error);
  assert.equal(r.estado.locales[0].prestigio.mejoras.propinas, 1);
  assert.equal(r.estado.locales[0].prestigio.estrellas, 100 - MEJORAS_PRESTIGIO.propinas.costes[0]);
  assert.equal(r.estado.locales[0].prestigio.total, 100, 'gastar no baja el total');
  let x = e;
  let gastado = 0;
  for (let n = 0; n < MEJORAS_PRESTIGIO.propinas.max; n++) {
    gastado += MEJORAS_PRESTIGIO.propinas.costes[n];
    x = mejorar(x, 'propinas').estado;
  }
  assert.equal(x.locales[0].prestigio.estrellas, 100 - gastado);
  r = mejorar(x, 'propinas');
  assert.equal(r.ok, false);
  assert.match(r.error, /máximo/);
  for (const id of ['nada', 'constructor', '__proto__', 7, undefined]) assert.equal(mejorar(e, id).ok, false, String(id));
  // Los bots no tienen prestigio.
  const bot = { ...crearLocal('B'), bot: { estrategia: 'familiar' }, prestigio: { estrellas: 50, total: 50, vueltas: 0, mejoras: {} } };
  assert.notEqual(aplicarEnLocal(bot, { tipo: 'mejorarPrestigio', id: 'propinas' }), null);
});

test('cada mejora permanente hace lo que dice', () => {
  const base = { ...crearLocal('A', 2), prestigio: prestigioInicial() };
  const con = (id, nivel) => ({ ...base, prestigio: { ...prestigioInicial(), mejoras: { [id]: nivel } } });
  // Propinas: lo que paga cada cliente.
  assert.ok(Math.abs(estadisticasLocal(con('propinas', 2)).propina - estadisticasLocal(base).propina * (1 + MEJORAS_PRESTIGIO.propinas.valores[2] / 100)) < 1e-12);
  // Proveedores: costes más bajos.
  assert.ok(costeMejora('camarero', 2, con('proveedores', 3)) < costeMejora('camarero', 2, base));
  assert.equal(multiplicadorCostes(con('proveedores', 1)), escalar(CATEGORIAS[2].costes, 100 - MEJORAS_PRESTIGIO.proveedores.valores[1]));
  // Recetario: investigar cuesta menos.
  assert.ok(costeInvestigacion('gazpacho', con('recetario', 1)) < costeInvestigacion('gazpacho', base));
  // Nombre conocido: más atractivo.
  assert.ok(visibilidad(con('nombre_conocido', 1), 'comida') > visibilidad(base, 'comida'));
  // Encargado de confianza: más ganancia sin conexión, hasta el 30 %.
  assert.equal(factorAusencia(con('sin_conexion', 4)), 30);
  // Clientela fiel: más premio diario.
  const e = nuevo();
  const l = e.locales[0];
  const antes = premioDiaria(l, 'media');
  l.prestigio.mejoras.diarias = 1;
  assert.equal(premioDiaria(l, 'media'), escalar(antes, 100 + MEJORAS_PRESTIGIO.diarias.valores[1]), 'sin racha: +20 % sobre el premio');
  assert.ok(premioDiaria(l, 'media') > antes);
});

test('cada vuelta encarece los costes (con tope) y los proveedores lo compensan', () => {
  const l = { ...crearLocal('A', 1), prestigio: prestigioInicial() };
  for (const v of [0, 1, 2, 10]) {
    l.prestigio.vueltas = v;
    assert.equal(factorCostesPrestigio(l), 100 + Math.min(DIFICULTAD_MAX, DIFICULTAD_POR_VUELTA * v));
  }
  l.prestigio.mejoras.proveedores = 2;
  assert.equal(factorCostesPrestigio(l), 100 + DIFICULTAD_MAX - MEJORAS_PRESTIGIO.proveedores.valores[2]);
  // Un objeto suelto (sin prestigio), como en dineroInicial, sigue con los costes de la categoría.
  assert.equal(multiplicadorCostes({ categoria: 1 }), CATEGORIAS[1].costes);
});

// ---------- Exclusivos ----------

test('los objetos exclusivos solo se compran con las estrellas ganadas que piden', () => {
  assert.ok(IDS_OBJETOS_PRESTIGIO.length >= 4 && IDS_OBJETOS_PRESTIGIO.length <= 6);
  for (const tipo of IDS_OBJETOS_PRESTIGIO) {
    const o = OBJETOS[tipo];
    assert.ok(o.requierePrestigio > 0 && o.efectos.ambiente > 0, tipo);
    const e = nuevo();
    e.locales[0].dinero = 1e9;
    e.locales[0].prestigio.total = o.requierePrestigio - 1;
    const no = aplicarAccion(e, { tipo: 'comprarObjeto', objeto: tipo });
    assert.equal(no.ok, false, tipo);
    assert.match(no.error, /estrellas de prestigio/);
    e.locales[0].prestigio.total = o.requierePrestigio;
    e.locales[0].prestigio.estrellas = 0; // cuenta el total ganado, no lo que queda por gastar
    const si = aplicarAccion(e, { tipo: 'comprarObjeto', objeto: tipo });
    assert.equal(si.ok, true, `${tipo}: ${si.error}`);
    assert.equal(si.estado.locales[0].almacen[tipo], 1);
  }
  const bot = { ...crearLocal('B'), bot: { estrategia: 'familiar' } };
  assert.ok(motivoObjetoBloqueado(bot, 'estatua'));
  assert.equal(motivoObjetoBloqueado(bot, 'planta'), null);
});

test('las opciones exclusivas del aspecto se desbloquean con las vueltas', () => {
  const exclusivas = Object.entries(CATALOGO_APARIENCIA).flatMap(([campo, l]) => l.filter((o) => o.requiereVueltas).map((o) => ({ campo, o })));
  assert.ok(exclusivas.length >= 1);
  assert.ok(exclusivas.some(({ campo, o }) => campo === 'rotulo' && o.id === 'marco_oro' && o.requiereVueltas === 1));
  for (const { campo, o } of exclusivas) {
    const e = nuevo();
    e.locales[0].dinero = 1e9;
    e.locales[0].prestigio.vueltas = o.requiereVueltas - 1;
    const no = aplicarAccion(e, { tipo: 'personalizar', campo, valor: o.id });
    assert.equal(no.ok, false);
    assert.match(no.error, /negocio/);
    e.locales[0].prestigio.vueltas = o.requiereVueltas;
    assert.equal(aplicarAccion(e, { tipo: 'personalizar', campo, valor: o.id }).ok, true, `${campo}.${o.id}`);
  }
});

// ---------- Bots ----------

test('los bots no prestigian ni compran exclusivos, aunque cumplan las misiones del lujo', () => {
  const e = nuevo({ bots: 1 });
  const b = e.locales[1];
  const lujo = crearLocal(b.nombre, ULTIMA_CATEGORIA);
  for (const k of Object.keys(lujo)) b[k] = lujo[k];
  b.bot = { estrategia: 'familiar' };
  b.dinero = 1e12;
  cumplirMisiones(b);
  decidirBot(e, 1, Infinity);
  assert.equal(b.categoria, ULTIMA_CATEGORIA);
  assert.equal(b.prestigio, undefined);
  for (const tipo of IDS_OBJETOS_PRESTIGIO) assert.equal(b.poseidos[tipo] ?? 0, 0, tipo);
  // Y en una calle entera, al cabo de unos días, ningún bot lleva prestigio.
  const calle = avanzar(nuevo({ bots: BOTS_POR_CALLE }), nuevo().intervalo + INTERVALOS_POR_DIA).estado;
  for (const l of calle.locales.slice(1)) assert.equal(l.prestigio, undefined);
});

// ---------- Migración ----------

test('migración v11 → v12: prestigio vacío para las personas, línea del restaurante para todos y nada más cambia', () => {
  const e = nuevo({ bots: 3 });
  const v11 = structuredClone(e);
  v11.version = 11;
  for (const l of v11.locales) { delete l.prestigio; delete l.linea; }
  const m = migrarEstado(11, structuredClone(v11));
  assert.ok(VERSION_ESTADO >= 12); // las migraciones siguientes (v13: sabotajes) no tocan el prestigio
  assert.equal(m.version, VERSION_ESTADO);
  assert.deepEqual(m.locales[0].prestigio, prestigioInicial());
  for (const b of m.locales.slice(1)) assert.equal(b.prestigio, undefined);
  for (const l of m.locales) assert.equal(l.linea, LINEA_RESTAURANTE);
  assert.deepEqual(m, { ...e, version: VERSION_ESTADO });
  // Uno que ya traiga prestigio no lo pierde; desde muy atrás también se llega; una versión futura no.
  const con = structuredClone(v11);
  con.locales[0].prestigio = { estrellas: 3, total: 8, vueltas: 2, mejoras: { propinas: 2 } };
  assert.deepEqual(migrarEstado(11, con).locales[0].prestigio, { estrellas: 3, total: 8, vueltas: 2, mejoras: { propinas: 2 } });
  assert.equal(migrarEstado(VERSION_ESTADO, structuredClone(e)).version, VERSION_ESTADO);
  assert.equal(migrarEstado(VERSION_ESTADO + 1, structuredClone(e)), null);
  // Se sigue jugando.
  assert.ok(avanzar(m, m.intervalo + INTERVALOS_POR_DIA).estado.locales[0].stats.clientesTotales > 0);
});

// ---------- Determinismo ----------

test('determinismo: el núcleo del prestigio no usa nada aleatorio y dos partidas iguales dan lo mismo', () => {
  for (const f of ['js/sim/prestigio.js', 'js/sim/datos/prestigio.js']) {
    const codigo = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    assert.ok(!/Math\.(random|exp|pow|log)|\*\*|Date\.now/.test(codigo), f);
  }
  const jugar = () => {
    let e = prestigiar(lujoListo({ bots: 2 })).estado;
    e.locales[0].prestigio.estrellas = 20;
    for (const id of ['propinas', 'proveedores', 'nombre_conocido', 'propinas']) e = mejorar(e, id).estado;
    return avanzar(e, e.intervalo + INTERVALOS_POR_DIA);
  };
  assert.deepEqual(jugar(), jugar());
});

// ---------- Servidor ----------

test('el servidor rehace «prestigiar» y «mejorarPrestigio» igual que el navegador', async () => {
  const almacen = crearAlmacenMemoria();
  const c = await atender(almacen, 'ana', { op: 'crear', nombreCalle: 'Calle', nombreLocal: 'Casa Ana', bots: 2 }, T0, 4321);
  const id = c.calle.id;
  // Se deja el local de Ana como un lujo con las misiones cumplidas (a mano, en el almacén).
  const calle = almacen.calles.get(id);
  const l = calle.estado.locales[0];
  const lujo = crearLocal(l.nombre, ULTIMA_CATEGORIA);
  for (const k of ['niveles', 'platos', 'plano', 'almacen', 'poseidos', 'categoria', 'records', 'dinero']) l[k] = lujo[k];
  cumplirMisiones(l);
  l.stats.ingresosTotales = 90000000;
  const leido = (await almacen.leerEstado(id)).estado;
  const t = leido.intervalo;
  const plan = [
    { intervalo: t + 3, accion: { tipo: 'mejorarPrestigio', id: 'propinas' }, ok: false }, // aún sin estrellas
    { intervalo: t + 4, accion: { tipo: 'prestigiar', estilo: 'rustico' }, ok: true },
    { intervalo: t + 5, accion: { tipo: 'prestigiar' }, ok: false }, // ya es una tienda
    { intervalo: t + 6, accion: { tipo: 'mejorarPrestigio', id: 'propinas' }, ok: true },
    { intervalo: t + 6, accion: { tipo: 'mejorarPrestigio', id: 'proveedores' }, ok: true },
    { intervalo: t + 7, accion: { tipo: 'mejorarPrestigio', id: 'inventada' }, ok: false },
  ];
  // Navegador: avanza hasta cada acción y la aplica si es válida.
  let cliente = leido;
  for (const a of plan) {
    if (a.intervalo > cliente.intervalo) cliente = avanzar(cliente, a.intervalo).estado;
    const r = aplicarAccion(cliente, a.accion);
    assert.equal(r.ok, a.ok, `${a.accion.tipo} en +${a.intervalo - t}: ${r.error}`);
    if (r.ok) cliente = r.estado;
  }
  const ahoraMs = T0 + (t - leido.intervalo + 20) * MS_POR_INTERVALO;
  const s = await atender(almacen, 'ana', { op: 'sincronizar', calle: id, acciones: plan.map(({ intervalo, accion }) => ({ intervalo, accion })) }, ahoraMs);
  assert.equal(s.rechazadas.length, plan.filter((a) => !a.ok).length);
  const sl = s.estado.locales[0];
  assert.equal(sl.categoria, 0);
  assert.equal(sl.estilo, 'rustico');
  assert.deepEqual(sl.prestigio, cliente.locales[0].prestigio);
  assert.equal(sl.prestigio.vueltas, 1);
  assert.deepEqual(sl.prestigio.mejoras, { propinas: 1, proveedores: 1 });
  assert.deepEqual(sl.historial, cliente.locales[0].historial);
  // El registro de la calle cuenta el negocio nuevo (los amigos lo ven en Novedades).
  assert.ok(s.estado.registro.some((r) => r.tipo === 'prestigio' && r.local === 0 && r.nivel === 1));
  // Un amigo que se une después abre con prestigio vacío.
  const almacen2 = crearAlmacenMemoria();
  const c2 = await atender(almacen2, 'ana', { op: 'crear', nombreCalle: 'Otra', nombreLocal: 'Casa Ana', bots: 0 }, T0, 99);
  const u = await atender(almacen2, 'luis', { op: 'unirse', codigo: c2.calle.codigo, nombreLocal: 'Casa Luis' }, T0 + 60000);
  assert.deepEqual(u.estado.locales[u.calle.indice].prestigio, prestigioInicial());
});

test('un objeto exclusivo comprado en el lujo se pierde al prestigiar, pero se puede volver a comprar', () => {
  const e = lujoListo();
  e.locales[0].prestigio.total = 50;
  colocar(e.locales[0], 'planta');
  const conEstatua = aplicarAccion(e, { tipo: 'comprarObjeto', objeto: 'estatua' }).estado;
  assert.equal(conEstatua.locales[0].poseidos.estatua, 1);
  const s = prestigiar(conEstatua).estado;
  assert.equal(s.locales[0].poseidos.estatua ?? 0, 0);
  s.locales[0].dinero = 1e9;
  assert.equal(aplicarAccion(s, { tipo: 'comprarObjeto', objeto: 'estatua' }).ok, true);
});
