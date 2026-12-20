// Misiones diarias, racha y momentos destacados de «Mientras no estabas».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearEstado, avanzar, VERSION_ESTADO } from '../js/sim/estado.js';
import { aplicarAccion, aplicarEnLocal } from '../js/sim/acciones.js';
import { migrarEstado } from '../js/sim/migraciones.js';
import {
  generarDiaria, asegurarDiaria, anotarDiaria, reclamarDiaria, premioDiaria, rachaVigente, extraRacha, diariaPorReclamar,
  PREMIOS_DIARIA, RACHA_TOPE, NIVELES_DIARIA,
} from '../js/sim/diarias.js';
import { escalar, multiplicadorLocal } from '../js/sim/local.js';
import { EPOCA_MS, INTERVALOS_POR_DIA, MS_POR_INTERVALO, diaDeIntervalo } from '../js/sim/tiempo.js';
import { atender, crearAlmacenMemoria } from '../servidor/sync.js';
import { momentosDestacados, cambiosClasificacion } from '../js/ui/resumenAusencia.js';
import { cumplirMisiones } from './ayudas/misiones.js';

const nuevo = (semilla = 7, bots = 0) => crearEstado({ semilla, nombre: 'Prueba', ahoraMs: EPOCA_MS + 3 * 3600 * 1000, bots });
const vacio = { clientes: 0, ingresos: 0, sumaValoraciones: 0, platos: {} };

test('las misiones diarias son deterministas: misma semilla, local y día → mismas misiones', () => {
  const e = nuevo();
  const l = e.locales[0];
  const a = generarDiaria(l, 99, 0, 40);
  const b = generarDiaria(structuredClone(l), 99, 0, 40);
  assert.deepEqual(a, b);
  assert.equal(a.misiones.length, 3);
  assert.deepEqual(a.misiones.map((m) => m.nivel), NIVELES_DIARIA);
  assert.deepEqual(a.misiones.map((m) => m.id), ['d0', 'd1', 'd2']);
  for (const m of a.misiones) {
    assert.ok(m.objetivo > 0, `${m.tipo} con objetivo`);
    assert.equal(m.hecha, false);
    assert.equal(m.reclamada, false);
  }
  // Ningún tipo se repite en el mismo día, y otros días (u otro local) salen otras.
  assert.equal(new Set(a.misiones.map((m) => m.tipo)).size, 3);
  const otras = [];
  for (let dia = 41; dia < 61; dia++) otras.push(JSON.stringify(generarDiaria(l, 99, 0, dia).misiones));
  assert.ok(new Set(otras).size > 5, 'cambian de un día a otro');
  const firma = (k, dia) => JSON.stringify(generarDiaria(l, 99, k, dia).misiones.map((m) => [m.tipo, m.plato]));
  let distintas = 0;
  for (let dia = 40; dia < 60; dia++) if (firma(0, dia) !== firma(1, dia)) distintas++;
  assert.ok(distintas > 5, 'cada local de la calle tiene las suyas');
});

test('las cifras se escalan con lo que hizo el local ayer', () => {
  const l = nuevo().locales[0];
  const flojo = generarDiaria(l, 5, 0, 10);
  l.stats.ayer = { dia: 9, clientes: 1000, ingresos: 900000, gastos: 0, perdidos: 0, sumaValoraciones: 4000, platos: {} };
  const fuerte = generarDiaria(l, 5, 0, 10);
  for (let k = 0; k < 3; k++) {
    if (fuerte.misiones[k].tipo !== 'valoracionDia') assert.ok(fuerte.misiones[k].objetivo > flojo.misiones[k].objetivo);
  }
});

test('crearEstado da las misiones del día al jugador y no a los bots', () => {
  const e = nuevo(3, 5);
  assert.equal(e.locales[0].diaria.dia, diaDeIntervalo(e.intervalo));
  assert.deepEqual(e.locales[0].racha, { dias: 0, ultimoDia: null });
  assert.ok(e.locales.slice(1).every((b) => b.diaria === undefined && b.racha === undefined));
  // Y siguen sin llevar tras simular (los bots no las usan).
  const { estado } = avanzar(e, e.intervalo + 30);
  assert.ok(estado.locales.slice(1).every((b) => b.diaria === undefined));
});

test('migración v4 → v5: racha a cero y las misiones del día en curso solo para personas', () => {
  const e = nuevo(11, 5);
  const v4 = structuredClone(e);
  v4.version = 4;
  for (const l of v4.locales) { delete l.diaria; delete l.racha; }
  const m = migrarEstado(4, structuredClone(v4));
  assert.equal(m.version, VERSION_ESTADO);
  assert.equal(VERSION_ESTADO, 5);
  assert.deepEqual(m.locales[0].racha, { dias: 0, ultimoDia: null });
  assert.deepEqual(m.locales[0].diaria, e.locales[0].diaria, 'las mismas que generaría la simulación');
  assert.ok(m.locales.slice(1).every((b) => b.diaria === undefined && b.racha === undefined));
  // Nada más cambia.
  const sinDiarias = structuredClone(m);
  for (const l of sinDiarias.locales) { delete l.diaria; delete l.racha; }
  assert.deepEqual({ ...sinDiarias, version: 4 }, v4);
  // Y se sigue jugando: avanzar un día entero no falla y cambia las misiones.
  const { estado } = avanzar(m, m.intervalo + INTERVALOS_POR_DIA);
  assert.equal(estado.locales[0].diaria.dia, diaDeIntervalo(estado.intervalo - 1));
});

test('reclamar: solo cumplidas, solo una vez, y el extra con las tres', () => {
  const e = nuevo();
  const l = e.locales[0];
  const [m0, m1, m2] = l.diaria.misiones;
  assert.equal(reclamarDiaria(l, 'd0'), 'Todavía no has cumplido esa misión.');
  assert.equal(reclamarDiaria(l, 'd9'), 'Esa misión diaria no existe.');
  assert.equal(diariaPorReclamar(l), false);
  m0.hecha = true;
  assert.equal(diariaPorReclamar(l), true);
  const antes = l.dinero;
  const r = aplicarAccion(e, { tipo: 'reclamarDiaria', id: 'd0' });
  assert.equal(r.ok, true);
  const despues = r.estado.locales[0];
  assert.equal(despues.dinero, antes + escalar(PREMIOS_DIARIA.facil, multiplicadorLocal(l)));
  assert.equal(despues.diaria.misiones[0].reclamada, true);
  assert.equal(aplicarAccion(r.estado, { tipo: 'reclamarDiaria', id: 'd0' }).error, 'Ya has reclamado esa misión.');
  assert.equal(aplicarAccion(r.estado, { tipo: 'reclamarDiaria', id: 'bonus' }).error, 'Cumple las tres misiones de hoy para el premio extra.');
  assert.equal(aplicarAccion(r.estado, { tipo: 'reclamarDiaria', id: 7 }).ok, false);
  m1.hecha = true; m2.hecha = true;
  const l2 = structuredClone(despues);
  l2.diaria.misiones[1].hecha = true; l2.diaria.misiones[2].hecha = true;
  const d0 = l2.dinero;
  assert.equal(aplicarEnLocal(l2, { tipo: 'reclamarDiaria', id: 'bonus' }), null);
  assert.equal(l2.dinero, d0 + premioDiaria(l2, 'bonus'));
  assert.equal(aplicarEnLocal(l2, { tipo: 'reclamarDiaria', id: 'bonus' }), 'Ya has reclamado el premio extra de hoy.');
  // Sin misiones diarias (un bot), no hay nada que reclamar.
  assert.equal(aplicarEnLocal({ dinero: 0 }, { tipo: 'reclamarDiaria', id: 'd0' }), 'No tienes misiones diarias.');
});

test('el premio se escala con la categoría del local', () => {
  const l = nuevo().locales[0];
  const bar = premioDiaria(l, 'dificil');
  l.categoria = 4;
  assert.equal(premioDiaria(l, 'dificil'), bar * 8);
});

test('racha: sube con cada día con alguna misión cumplida, tiene tope y se rompe al saltarse un día', () => {
  const l = nuevo().locales[0];
  const cumplirHoy = () => {
    const m = l.diaria.misiones.find((x) => x.tipo === 'clientesDia' || x.tipo === 'ingresosDia') ?? l.diaria.misiones[0];
    l.diaria.misiones.forEach((x) => { if (x !== m) x.objetivo = 1e12; });
    anotarDiaria(l, { ...vacio, clientes: 1e9, ingresos: 1e9, sumaValoraciones: 5e9 });
  };
  for (let dia = 100; dia < 108; dia++) {
    asegurarDiaria(l, 1, 0, dia);
    cumplirHoy();
    assert.equal(l.racha.dias, dia - 99);
    assert.equal(rachaVigente(l, dia), dia - 99);
  }
  assert.equal(extraRacha(1), 0);
  assert.equal(extraRacha(2), 10);
  assert.equal(extraRacha(8), RACHA_TOPE);
  assert.equal(premioDiaria(l, 'facil'), escalar(PREMIOS_DIARIA.facil, 100 + RACHA_TOPE));
  // El día 108 no se cumple ninguna: el 109 la racha ya no vale y, al darle las misiones, se pone a cero.
  asegurarDiaria(l, 1, 0, 108);
  assert.equal(rachaVigente(l, 108), 8, 'hoy todavía se puede salvar');
  assert.equal(rachaVigente(l, 109), 0);
  asegurarDiaria(l, 1, 0, 109);
  assert.equal(l.racha.dias, 0);
  cumplirHoy();
  assert.equal(l.racha.dias, 1);
  // Cumplir más de una el mismo día no suma dos.
  anotarDiaria(l, { ...vacio, clientes: 1e13, ingresos: 1e13 });
  assert.equal(l.racha.dias, 1);
});

test('en la simulación las misiones se cumplen solas, y la racha se pierde si el local cierra un día entero', () => {
  let e = nuevo(21);
  e = avanzar(e, e.intervalo + 3 * INTERVALOS_POR_DIA).estado;
  const l = e.locales[0];
  assert.ok(l.racha.dias >= 2, `racha ${l.racha.dias}`);
  assert.ok(l.stats.ayer.platos && Object.keys(l.stats.ayer.platos).length > 0, 'cuenta las raciones de cada plato');
  // Ausencia larga: el local cierra al pasar su límite (4 h reales = 8 días de juego) y pasan días sin abrir.
  const { estado, resumen } = avanzar(e, e.intervalo + 12 * INTERVALOS_POR_DIA, { limiteIntervalos: INTERVALOS_POR_DIA });
  assert.ok(resumen.cerrados > 0);
  // Los días cerrados rompen la racha: como mucho vuelve a empezar con el día que abrió.
  assert.ok(rachaVigente(estado.locales[0], diaDeIntervalo(estado.intervalo - 1)) <= 1);
  assert.ok(l.racha.dias >= 2);
});

test('el servidor rehace «reclamarDiaria» igual que el navegador', async () => {
  const T0 = EPOCA_MS + 400 * 24 * 3600 * 1000 + 13 * 3600 * 1000;
  const almacen = crearAlmacenMemoria();
  const c = await atender(almacen, 'ana', { op: 'crear', nombreCalle: 'Calle', nombreLocal: 'Casa Ana' }, T0, 4321);
  const id = c.calle.id;
  // En el servidor, la primera misión ya está cumplida (como si el local la hubiera completado).
  almacen.calles.get(id).estado.locales[0].diaria.misiones[0].hecha = true;
  const leido = (await almacen.leerEstado(id)).estado;
  const cuando = leido.intervalo + 5;
  // Navegador: avanza hasta el intervalo de la acción, reclama y sigue hasta «ahora».
  let cliente = avanzar(leido, cuando).estado;
  const r = aplicarAccion(cliente, { tipo: 'reclamarDiaria', id: 'd0' });
  assert.equal(r.ok, true);
  const ahoraMs = T0 + 20 * MS_POR_INTERVALO;
  cliente = avanzar(r.estado, Math.floor((ahoraMs - EPOCA_MS) / MS_POR_INTERVALO)).estado;
  // Servidor: recibe la acción con su intervalo y la reproduce con aplicarEnLocal.
  const s = await atender(almacen, 'ana', { op: 'sincronizar', calle: id, acciones: [
    { intervalo: cuando, accion: { tipo: 'reclamarDiaria', id: 'd0' } },
    { intervalo: cuando + 1, accion: { tipo: 'reclamarDiaria', id: 'd0' } }, // repetida: se rechaza
  ] }, ahoraMs);
  assert.deepEqual(s.rechazadas.map((x) => x.motivo), ['Ya has reclamado esa misión.']);
  assert.equal(s.estado.locales[0].dinero, cliente.locales[0].dinero);
  assert.deepEqual(s.estado.locales[0].diaria, cliente.locales[0].diaria);
  assert.equal(s.estado.locales[0].diaria.misiones[0].reclamada, true);
  // Y no se puede reclamar lo que no está cumplido.
  const s2 = await atender(almacen, 'ana', { op: 'sincronizar', calle: id, acciones: [
    { intervalo: s.estado.intervalo, accion: { tipo: 'reclamarDiaria', id: s.estado.locales[0].diaria.misiones[2].hecha ? 'nada' : 'd2' } },
  ] }, ahoraMs + MS_POR_INTERVALO);
  assert.equal(s2.rechazadas.length, 1);
});

test('subir de categoría conserva las misiones diarias y la racha', () => {
  const e = nuevo();
  const l = e.locales[0];
  l.racha = { dias: 4, ultimoDia: l.diaria.dia };
  l.diaria.misiones[0].hecha = true;
  cumplirMisiones(l);
  const r = aplicarAccion(e, { tipo: 'subirCategoria' });
  assert.equal(r.ok, true);
  const n = r.estado.locales[0];
  assert.equal(n.categoria, 1);
  assert.deepEqual(n.racha, l.racha);
  assert.deepEqual(n.diaria, l.diaria);
});

test('momentos destacados al volver y cambios en la clasificación de la calle', () => {
  const antes = nuevo(8, 5);
  const { estado, resumen } = avanzar(antes, antes.intervalo + 2 * INTERVALOS_POR_DIA + 10);
  const textos = momentosDestacados(antes, estado, resumen);
  assert.ok(textos.some((t) => t.startsWith('⏰ Tu mejor hora')), textos.join('\n'));
  assert.ok(textos.some((t) => t.startsWith('🍽️ Lo más pedido')));
  assert.ok(textos.some((t) => t.startsWith('📅 Misiones diarias')));
  assert.ok(textos.some((t) => t.startsWith('📋 Hoy llevas')));
  assert.equal(resumen.diarias.length, 2);
  // Clasificación: un vecino que pasa de categoría te adelanta.
  estado.locales[0].categoria = 1; // tú, por delante de todos
  const despues = structuredClone(estado);
  despues.locales[2].categoria = 3;
  const cambios = cambiosClasificacion(estado, despues);
  assert.deepEqual(cambios, [`📉 ${despues.locales[2].nombre} te ha adelantado en la clasificación de la calle.`]);
  const yo = structuredClone(despues);
  yo.locales[0].categoria = 4;
  assert.deepEqual(cambiosClasificacion(despues, yo), [`📈 Has adelantado a ${despues.locales[2].nombre} en la clasificación de la calle.`]);
});
