// Categorías del local, misiones y economía por categoría.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearEstado, avanzar, VERSION_ESTADO } from '../js/sim/estado.js';
import {
  aplicarAccion, costeMejora, costeObjeto, costeEstilo, precioMaximo, inversionBase, inversionCarrera,
} from '../js/sim/acciones.js';
import {
  crearLocal, multiplicadorLocal, multiplicadorCostes, precioReferencia, costeInvestigacion, sueldoMejora,
  dineroInicial, estadisticasLocal, DINERO_INICIAL,
} from '../js/sim/local.js';
import { progresoMisiones, motivoNoSubir } from '../js/sim/misiones.js';
import { techoBots, valorInvertido } from '../js/sim/bots.js';
import { migrarEstado } from '../js/sim/migraciones.js';
import { CATEGORIAS, ULTIMA_CATEGORIA } from '../js/sim/datos/categorias.js';
import { MEJORAS, IDS_MEJORAS } from '../js/sim/datos/mejoras.js';
import { PLATOS, IDS_PLATOS } from '../js/sim/datos/platos.js';
import { BOTS_POR_CALLE } from '../js/sim/datos/bots.js';
import { EPOCA_MS, INTERVALOS_POR_DIA } from '../js/sim/tiempo.js';
import { colocar, cumplirMisiones } from './ayudas/misiones.js';

const nuevo = (opciones = {}) => crearEstado({ semilla: 7, nombre: 'Casa Prueba', ahoraMs: EPOCA_MS, ...opciones });

test('cada categoría da más que la anterior y sus costes crecen menos que sus ingresos', () => {
  for (let k = 1; k < CATEGORIAS.length; k++) {
    const a = CATEGORIAS[k - 1], b = CATEGORIAS[k];
    assert.ok(b.multiplicador > a.multiplicador, b.id);
    assert.ok(b.costes > a.costes, b.id);
    assert.ok(b.costes < b.multiplicador, b.id);
    assert.ok(b.multiplicador * a.costes > a.multiplicador * b.costes, `${b.id}: progresa más deprisa que ${a.id}`);
  }
  assert.equal(CATEGORIAS[0].multiplicador, 100);
  assert.equal(CATEGORIAS[0].costes, 100);
  const ids = CATEGORIAS.flatMap((c) => c.misiones.map((m) => m.id));
  assert.equal(new Set(ids).size, ids.length, 'ids de misiones únicos');
});

test('precios y costes escalan con la categoría del local; sin local valen los del bar', () => {
  const bar = crearLocal('Bar', 0);
  const lujo = crearLocal('Lujo', ULTIMA_CATEGORIA);
  assert.equal(multiplicadorLocal(bar), 100);
  assert.equal(multiplicadorLocal(lujo), CATEGORIAS[ULTIMA_CATEGORIA].multiplicador);
  assert.equal(multiplicadorCostes(lujo), CATEGORIAS[ULTIMA_CATEGORIA].costes);
  assert.equal(multiplicadorLocal(undefined), 100);
  for (const id of IDS_PLATOS) {
    assert.equal(bar.platos[id].precio, PLATOS[id].precioRef);
    assert.equal(lujo.platos[id].precio, precioReferencia(id, lujo));
    assert.equal(precioMaximo(id), PLATOS[id].precioRef * 4);
    assert.equal(precioMaximo(id, lujo), precioReferencia(id, lujo) * 4);
    assert.equal(costeInvestigacion(id, bar), PLATOS[id].investigacion);
    assert.ok(Number.isInteger(lujo.platos[id].precio));
  }
  const m = multiplicadorCostes(lujo);
  assert.equal(costeMejora('camarero', 1), 6200);
  assert.equal(costeMejora('camarero', 1, lujo), Math.floor((6200 * m) / 100));
  assert.equal(costeObjeto('mesa_2', 0, lujo), Math.floor((1500 * m) / 100));
  assert.equal(sueldoMejora('camarero', lujo), Math.floor((MEJORAS.camarero.sueldo * m) / 100));
  assert.ok(costeEstilo(lujo) > costeEstilo(bar));
  assert.equal(bar.dinero, DINERO_INICIAL);
  assert.equal(lujo.dinero, dineroInicial(ULTIMA_CATEGORIA));
  assert.ok(lujo.dinero > bar.dinero);
});

test('en un local de lujo se puede cobrar el precio de lujo, pero no más de 4 veces su referencia', () => {
  const e = nuevo();
  e.locales[0] = { ...crearLocal('Lujo', ULTIMA_CATEGORIA), stats: e.locales[0].stats };
  const max = precioMaximo('bocadillo_tortilla', e.locales[0]);
  assert.ok(max > precioMaximo('bocadillo_tortilla'));
  assert.equal(aplicarAccion(e, { tipo: 'fijarPrecio', plato: 'bocadillo_tortilla', precio: max }).ok, true);
  assert.equal(aplicarAccion(e, { tipo: 'fijarPrecio', plato: 'bocadillo_tortilla', precio: max + 1 }).ok, false);
});

test('progreso de las misiones: valor actual, objetivo y si está hecha', () => {
  const e = nuevo();
  const l = e.locales[0];
  const p = progresoMisiones(l);
  assert.deepEqual(p.map((m) => m.id), CATEGORIAS[0].misiones.map((m) => m.id));
  for (const m of p) {
    assert.equal(typeof m.texto, 'string');
    assert.ok(m.texto.length > 0);
    assert.equal(m.hecha, m.actual >= m.objetivo);
  }
  assert.ok(!p.every((m) => m.hecha), 'un local nuevo no cumple las misiones');
  const recetas = p.find((m) => m.tipo === 'recetas');
  assert.equal(recetas.actual, IDS_PLATOS.filter((id) => PLATOS[id].inicial).length);
  // El récord del día cuenta aunque el día ya haya pasado.
  const clientes = progresoMisiones(l).find((m) => m.tipo === 'clientesDia');
  l.records.mejorDiaClientes = clientes.objetivo;
  assert.equal(progresoMisiones(l).find((m) => m.tipo === 'clientesDia').hecha, true);
  // La fama basta con alcanzarla una vez.
  const fama = progresoMisiones(l).find((m) => m.tipo === 'fama');
  l.records.mejorFama = fama.objetivo;
  l.fama = 1;
  assert.equal(progresoMisiones(l).find((m) => m.tipo === 'fama').hecha, true);
});

test('la simulación apunta los récords del día y de fama', () => {
  const e = avanzar(nuevo(), nuevo().intervalo + INTERVALOS_POR_DIA + 10).estado;
  const l = e.locales[0];
  assert.ok(l.records.mejorDiaClientes >= l.stats.ayer.clientes - 1e-9);
  assert.ok(l.records.mejorDiaClientes > 0);
  assert.ok(l.records.mejorDiaIngresos >= l.stats.ayer.ingresos - 1e-9);
  assert.ok(l.records.mejorFama >= l.fama);
});

test('subir de categoría: rechazado sin las misiones y aceptado con ellas', () => {
  const e = avanzar(nuevo(), nuevo().intervalo + 100).estado;
  const r0 = aplicarAccion(e, { tipo: 'subirCategoria' });
  assert.equal(r0.ok, false);
  assert.match(r0.error, /misiones/);

  const l = e.locales[0];
  l.nombre = 'Casa Lola';
  l.historial = [{ categoria: 0, clientes: 1, ingresos: 2, invertido: 3 }];
  l.dinero = 999999;
  l.niveles.camarero = 4;
  cumplirMisiones(l);
  assert.equal(motivoNoSubir(l), null);
  const invertido = inversionBase(l);
  const r = aplicarAccion(e, { tipo: 'subirCategoria' });
  assert.equal(r.ok, true, r.error);
  const s = r.estado.locales[0];
  assert.equal(s.categoria, 1);
  assert.equal(s.nombre, 'Casa Lola');
  assert.equal(s.historial.length, 2);
  assert.deepEqual(s.historial[0], { categoria: 0, clientes: 1, ingresos: 2, invertido: 3 });
  assert.equal(s.historial[1].categoria, 0);
  assert.equal(s.historial[1].invertido, invertido);
  assert.equal(s.dinero, dineroInicial(1));
  assert.ok(IDS_MEJORAS.every((id) => s.niveles[id] === 0), 'mejoras a cero');
  assert.deepEqual(s.plano, crearLocal('x', 1).plano, 'plano inicial');
  assert.deepEqual(s.almacen, {});
  assert.deepEqual(s.records, { mejorDiaClientes: 0, mejorDiaIngresos: 0, mejorFama: 0 });
  assert.equal(s.stats.clientesTotales, 0);
  assert.equal(s.stats.hoy.dia, l.stats.hoy.dia, 'sigue el mismo día');
  assert.equal(inversionCarrera(s), 3 + invertido + inversionBase(s));
  assert.equal(e.locales[0].categoria, 0, 'no muta el estado original');
  // Y el juego sigue: el local nuevo atiende clientes.
  const despues = avanzar(r.estado, r.estado.intervalo + INTERVALOS_POR_DIA).estado;
  assert.ok(despues.locales[0].stats.clientesTotales > 0);
});

test('no se puede pasar de la última categoría', () => {
  const e = nuevo();
  e.locales[0] = { ...crearLocal('Lujo', ULTIMA_CATEGORIA), stats: e.locales[0].stats };
  cumplirMisiones(e.locales[0]);
  assert.ok(progresoMisiones(e.locales[0]).every((m) => m.hecha));
  const r = aplicarAccion(e, { tipo: 'subirCategoria' });
  assert.equal(r.ok, false);
  assert.match(r.error, /más categoría/);
});

test('con el mismo montaje, un local de más categoría atrae a los mismos clientes y gana más al día', () => {
  const base = nuevo();
  const l = base.locales[0];
  l.niveles.camarero = 2; l.niveles.cocinero = 1; l.niveles.rotulo = 2;
  colocar(l, 'mesa_2'); colocar(l, 'fogon');
  const ganancias = [];
  let anterior = null;
  for (let k = 0; k < CATEGORIAS.length; k++) {
    const e = structuredClone(base);
    const local = e.locales[0];
    local.categoria = k;
    for (const id of IDS_PLATOS) local.platos[id].precio = precioReferencia(id, local);
    local.dinero = 1e9;
    const fin = avanzar(e, e.intervalo + INTERVALOS_POR_DIA).estado.locales[0];
    const r = { clientes: fin.stats.clientesTotales, ganancia: fin.dinero - local.dinero };
    if (anterior) {
      assert.ok(r.clientes >= anterior.clientes * 0.99, `${CATEGORIAS[k].id}: ${r.clientes} clientes frente a ${anterior.clientes}`);
      assert.ok(r.ganancia > anterior.ganancia, `${CATEGORIAS[k].id}: gana ${r.ganancia} frente a ${anterior.ganancia}`);
    }
    ganancias.push(r.ganancia);
    anterior = r;
  }
  assert.ok(ganancias[0] > 0);
  // Con los mismos sueldos relativos, el lujo gana bastante más que el bar.
  assert.ok(ganancias[ULTIMA_CATEGORIA] > 3 * ganancias[0]);
  assert.ok(estadisticasLocal({ ...l, categoria: ULTIMA_CATEGORIA }).sueldoDia > estadisticasLocal(l).sueldoDia);
});

test('un local de lujo nuevo no pierde a los clientes frente a un bar nuevo de al lado', () => {
  const e = nuevo();
  const lujo = crearLocal('Lujo', ULTIMA_CATEGORIA);
  lujo.stats = structuredClone(e.locales[0].stats);
  e.locales.push(lujo);
  const fin = avanzar(e, e.intervalo + INTERVALOS_POR_DIA).estado;
  const [bar, lux] = fin.locales;
  assert.ok(lux.stats.clientesTotales >= 0.99 * bar.stats.clientesTotales, `${lux.stats.clientesTotales} frente a ${bar.stats.clientesTotales}`);
  assert.ok(lux.stats.ingresosTotales > 4 * bar.stats.ingresosTotales);
});

test('migración v3 → v4: categoría 0, récords de hoy y ayer, historial vacío', () => {
  const v3 = nuevo({ bots: BOTS_POR_CALLE });
  v3.version = 3;
  for (const l of v3.locales) {
    delete l.categoria; delete l.records; delete l.historial;
    l.stats.hoy.clientes = 40; l.stats.hoy.ingresos = 5000;
    l.stats.ayer = { dia: 0, clientes: 90, ingresos: 3000, gastos: 0, perdidos: 0, sumaValoraciones: 0 };
    l.fama = 3.4;
  }
  const e = migrarEstado(3, structuredClone(v3));
  assert.equal(e.version, VERSION_ESTADO);
  for (const l of e.locales) {
    assert.equal(l.categoria, 0);
    assert.deepEqual(l.records, { mejorDiaClientes: 90, mejorDiaIngresos: 5000, mejorFama: 3.4 });
    assert.deepEqual(l.historial, []);
  }
  assert.equal(e.locales[0].nombre, v3.locales[0].nombre);
  assert.equal(e.locales[0].dinero, v3.locales[0].dinero);
  // Y la partida migrada sigue jugándose.
  const s = avanzar(e, e.intervalo + 50).estado;
  assert.equal(s.locales.length, 6);
});

test('tras subir de categoría, los vecinos no se quedan parados ni se disparan', () => {
  let e = nuevo({ bots: BOTS_POR_CALLE });
  e = avanzar(e, e.intervalo + 12).estado;
  const l = e.locales[0];
  l.niveles.camarero = 5; l.niveles.rotulo = 4; l.niveles.ampliacion = 2;
  const techoAntes = techoBots(e);
  cumplirMisiones(l);
  const techoMontado = techoBots(e);
  assert.ok(techoMontado > techoAntes);
  const r = aplicarAccion(e, { tipo: 'subirCategoria' });
  assert.equal(r.ok, true, r.error);
  assert.ok(techoBots(r.estado) >= techoMontado, 'el techo cuenta lo que invertiste en el local anterior');
  const fin = avanzar(r.estado, r.estado.intervalo + 3 * INTERVALOS_POR_DIA).estado;
  const techo = techoBots(fin);
  for (const b of fin.locales.filter((x) => x.bot)) {
    assert.ok(inversionBase(b) <= techo, `${b.nombre}: ${inversionBase(b)} > ${techo}`);
    assert.ok(b.dinero >= 0);
  }
  assert.ok(fin.locales.some((b) => b.bot && valorInvertido(b) > 0), 'los bots siguen comprando');
});

test('determinismo: misma calle y mismo tiempo, mismo resultado (con categorías y subidas)', () => {
  const jugar = () => {
    let e = nuevo({ bots: BOTS_POR_CALLE });
    cumplirMisiones(e.locales[0]);
    e = aplicarAccion(e, { tipo: 'subirCategoria' }).estado;
    return avanzar(e, e.intervalo + 2 * INTERVALOS_POR_DIA).estado;
  };
  assert.deepEqual(jugar(), jugar());
});
