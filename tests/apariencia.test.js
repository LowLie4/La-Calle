// Aspecto del local: el catálogo, la acción `personalizar`, la migración v10 → v11, el traspaso y los vecinos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearEstado, avanzar, VERSION_ESTADO } from '../js/sim/estado.js';
import { aplicarAccion, aplicarEnLocal, costeAspecto, costeLogo } from '../js/sim/acciones.js';
import { migrarEstado } from '../js/sim/migraciones.js';
import { crearLocal, escalar, multiplicadorCostes } from '../js/sim/local.js';
import { ULTIMA_CATEGORIA } from '../js/sim/datos/categorias.js';
import {
  CAMPOS_APARIENCIA, CATALOGO_APARIENCIA, ICONOS_LOGO, COLORES_DE_LOGO, aparienciaInicial, opcionDe,
  COSTE_ICONO_LOGO, COSTE_COLOR_LOGO,
} from '../js/sim/datos/apariencia.js';
import { EPOCA_MS, INTERVALOS_POR_DIA, MS_POR_INTERVALO } from '../js/sim/tiempo.js';
import { atender, crearAlmacenMemoria } from '../servidor/sync.js';
import { cumplirMisiones } from './ayudas/misiones.js';

const T0 = EPOCA_MS + 400 * 24 * 3600 * 1000 + 13 * 3600 * 1000;
const nuevo = (opciones = {}) => crearEstado({ semilla: 7, nombre: 'Casa Prueba', ahoraMs: EPOCA_MS, ...opciones });
const personalizar = (e, accion) => aplicarAccion(e, { tipo: 'personalizar', ...accion });
const conDinero = (e, dinero) => { const c = structuredClone(e); c.locales[0].dinero = dinero; return c; };

test('el catálogo no repite ids, empieza por la opción básica gratis y tiene el tamaño previsto', () => {
  // (Con las exclusivas del prestigio —el toldo «oro y marfil» y el rótulo «marco dorado»— y las seis de «Colección», del árbol.)
  const tamanos = { paredes: 9, suelo: 7, toldo: 10, rotulo: 6, uniformeSala: 9, uniformeCocina: 7 };
  assert.deepEqual([...CAMPOS_APARIENCIA].sort(), Object.keys(tamanos).sort());
  for (const campo of CAMPOS_APARIENCIA) {
    const lista = CATALOGO_APARIENCIA[campo];
    assert.equal(lista.length, tamanos[campo], campo);
    assert.equal(new Set(lista.map((o) => o.id)).size, lista.length, `${campo}: ids repetidos`);
    assert.equal(lista[0].id, 'base', `${campo}: la básica va la primera`);
    assert.equal(lista[0].coste, 0, `${campo}: la básica es gratis`);
    for (const o of lista) {
      assert.ok(Number.isInteger(o.coste) && o.coste >= 0, `${campo}.${o.id}: coste entero`);
      assert.equal(typeof o.nombre, 'string');
      assert.ok(o.nombre.length > 0);
      if (o.id !== 'base') assert.ok(o.coste > 0, `${campo}.${o.id}: las demás cuestan algo`);
    }
  }
  // Logo: unos veinte iconos más «ninguno», y ocho colores.
  assert.equal(ICONOS_LOGO[0].id, 'ninguno');
  assert.equal(ICONOS_LOGO.length, 21);
  assert.equal(new Set(ICONOS_LOGO.map((o) => o.id)).size, ICONOS_LOGO.length);
  assert.equal(new Set(ICONOS_LOGO.map((o) => o.emoji)).size, ICONOS_LOGO.length);
  assert.equal(COLORES_DE_LOGO.length, 8);
  assert.equal(new Set(COLORES_DE_LOGO.map((o) => o.id)).size, COLORES_DE_LOGO.length);
  assert.equal(COLORES_DE_LOGO[0].id, 'base');
});

test('un local nuevo (y cada vecino) trae el aspecto de siempre y logo «ninguno»', () => {
  const base = { paredes: 'base', suelo: 'base', toldo: 'base', rotulo: 'base', logo: { icono: 'ninguno', color: 'base' }, uniformeSala: 'base', uniformeCocina: 'base' };
  assert.deepEqual(crearLocal('X').apariencia, base);
  assert.deepEqual(aparienciaInicial(), base);
  assert.notEqual(aparienciaInicial(), aparienciaInicial(), 'cada local tiene su propio objeto');
  assert.notEqual(aparienciaInicial().logo, aparienciaInicial().logo);
  const e = nuevo({ bots: 3 });
  for (const l of e.locales) assert.deepEqual(l.apariencia, base);
});

test('personalizar con una opción válida cobra su coste y cambia solo ese campo', () => {
  const e = nuevo();
  const antes = e.locales[0].dinero;
  const r = personalizar(e, { campo: 'paredes', valor: 'salvia' });
  assert.equal(r.ok, true, r.error);
  const l = r.estado.locales[0];
  assert.equal(l.apariencia.paredes, 'salvia');
  assert.equal(l.dinero, antes - opcionDe('paredes', 'salvia').coste);
  assert.equal(l.dinero, antes - costeAspecto('paredes', 'salvia', e.locales[0]));
  assert.deepEqual({ ...l.apariencia, paredes: 'base' }, aparienciaInicial());
  assert.equal(e.locales[0].apariencia.paredes, 'base', 'no muta el estado original');
  // Cada campo acepta cada una de sus opciones (las exclusivas del prestigio, con las vueltas que piden, y las de «Colección», con su nivel).
  for (const campo of CAMPOS_APARIENCIA) {
    for (const o of CATALOGO_APARIENCIA[campo]) {
      const c = conDinero(e, 10 ** 6);
      if (o.requiereVueltas) c.locales[0].prestigio = { estrellas: 0, total: 0, vueltas: o.requiereVueltas, mejoras: {} };
      if (o.requiereNodo) c.locales[0].prestigio = { estrellas: 0, total: 0, vueltas: 0, mejoras: { [o.requiereNodo[0]]: o.requiereNodo[1] } };
      const rr = personalizar(c, { campo, valor: o.id });
      assert.equal(rr.ok, true, `${campo}.${o.id}: ${rr.error}`);
      assert.equal(rr.estado.locales[0].apariencia[campo], o.id);
    }
  }
});

test('el coste se escala con la categoría del local', () => {
  for (const cat of [0, 1, ULTIMA_CATEGORIA]) {
    const l = crearLocal('X', cat);
    const esperado = escalar(opcionDe('suelo', 'azul').coste, multiplicadorCostes(l));
    assert.equal(costeAspecto('suelo', 'azul', l), esperado);
    assert.equal(costeAspecto('suelo', 'base', l), 0);
  }
  assert.ok(costeAspecto('suelo', 'azul', crearLocal('X', ULTIMA_CATEGORIA)) > costeAspecto('suelo', 'azul', crearLocal('X', 0)));
});

test('personalizar rechaza campos y valores que no existen, con mensajes en español, sin tocar nada', () => {
  const e = nuevo();
  const malas = [
    {}, { campo: 'puerta', valor: 'base' }, { campo: 'constructor', valor: 'base' }, { campo: '__proto__', valor: 'base' },
    { campo: 'paredes' }, { campo: 'paredes', valor: 'fucsia' }, { campo: 'paredes', valor: 'constructor' }, { campo: 'paredes', valor: 7 },
    { campo: 'paredes', valor: { id: 'crema' } }, { campo: 7, valor: 'crema' }, { campo: 'suelo', valor: 'crema' },
    { campo: 'logo', icono: 'ovni' }, { campo: 'logo', color: 'plata' }, { campo: 'logo', icono: 3, color: 'base' },
    { campo: 'logo', icono: 'constructor' },
  ];
  for (const m of malas) {
    const r = personalizar(e, m);
    assert.equal(r.ok, false, JSON.stringify(m));
    assert.match(r.error, /[a-záéíóú]/i);
  }
  assert.deepEqual(e.locales[0].apariencia, aparienciaInicial());
  // Una acción sin datos tampoco rompe (aplicarEnLocal la recibe tal cual).
  assert.equal(typeof aplicarEnLocal(structuredClone(e.locales[0]), { tipo: 'personalizar' }), 'string');
});

test('sin dinero no se compra: error claro y todo queda igual', () => {
  const e = conDinero(nuevo(), 100); // menos que cualquier opción de pago
  const r = personalizar(e, { campo: 'rotulo', valor: 'neon' });
  assert.equal(r.ok, false);
  assert.match(r.error, /dinero/i);
  assert.equal(e.locales[0].dinero, 100);
  const logo = personalizar(e, { campo: 'logo', icono: 'pizza', color: 'rojo' });
  assert.equal(logo.ok, false);
  assert.match(logo.error, /dinero/i);
  // Con el dinero justo sí.
  const coste = costeAspecto('rotulo', 'neon', e.locales[0]);
  const justo = personalizar(conDinero(e, coste), { campo: 'rotulo', valor: 'neon' });
  assert.equal(justo.ok, true);
  assert.equal(justo.estado.locales[0].dinero, 0);
});

test('lo básico es gratis aunque no tengas dinero, y repetir el valor actual no cobra ni cambia nada', () => {
  const e = conDinero(nuevo(), 10 ** 5);
  const caro = personalizar(e, { campo: 'toldo', valor: 'negro' }).estado;
  const dinero = caro.locales[0].dinero;
  // Ya es el actual: no cobra.
  const igual = personalizar(caro, { campo: 'toldo', valor: 'negro' });
  assert.equal(igual.ok, true);
  assert.equal(igual.estado.locales[0].dinero, dinero);
  assert.deepEqual(igual.estado.locales[0].apariencia, caro.locales[0].apariencia);
  // Volver a la básica es gratis, incluso sin un céntimo.
  const sinNada = conDinero(caro, 0);
  const vuelta = personalizar(sinNada, { campo: 'toldo', valor: 'base' });
  assert.equal(vuelta.ok, true);
  assert.equal(vuelta.estado.locales[0].apariencia.toldo, 'base');
  assert.equal(vuelta.estado.locales[0].dinero, 0);
  // Y cambiar a otro vuelve a cobrar.
  const otro = personalizar(caro, { campo: 'toldo', valor: 'rojo' });
  assert.equal(otro.estado.locales[0].dinero, dinero - opcionDe('toldo', 'rojo').coste);
});

test('el logo se compone de icono y color: cobra cada parte que cambia y «ninguno» no cobra nada', () => {
  const e = conDinero(nuevo(), 10 ** 6);
  const l0 = e.locales[0];
  assert.equal(costeLogo(l0.apariencia.logo, 'pizza', 'base', l0), COSTE_ICONO_LOGO);
  assert.equal(costeLogo(l0.apariencia.logo, 'pizza', 'rojo', l0), COSTE_ICONO_LOGO + COSTE_COLOR_LOGO);
  assert.equal(costeLogo(l0.apariencia.logo, 'ninguno', 'rojo', l0), 0);
  const a = personalizar(e, { campo: 'logo', icono: 'pizza', color: 'rojo' });
  assert.equal(a.ok, true, a.error);
  assert.deepEqual(a.estado.locales[0].apariencia.logo, { icono: 'pizza', color: 'rojo' });
  assert.equal(a.estado.locales[0].dinero, 10 ** 6 - COSTE_ICONO_LOGO - COSTE_COLOR_LOGO);
  // Solo el color: cobra solo el color. Lo que falta se queda como estaba.
  const b = personalizar(a.estado, { campo: 'logo', color: 'azul' });
  assert.deepEqual(b.estado.locales[0].apariencia.logo, { icono: 'pizza', color: 'azul' });
  assert.equal(b.estado.locales[0].dinero, a.estado.locales[0].dinero - COSTE_COLOR_LOGO);
  // Solo el icono: cobra solo el icono.
  const c = personalizar(b.estado, { campo: 'logo', icono: 'sushi' });
  assert.deepEqual(c.estado.locales[0].apariencia.logo, { icono: 'sushi', color: 'azul' });
  assert.equal(c.estado.locales[0].dinero, b.estado.locales[0].dinero - COSTE_ICONO_LOGO);
  // Lo mismo otra vez: gratis. El color básico, gratis.
  assert.equal(personalizar(c.estado, { campo: 'logo', icono: 'sushi', color: 'azul' }).estado.locales[0].dinero, c.estado.locales[0].dinero);
  assert.equal(personalizar(c.estado, { campo: 'logo', color: 'base' }).estado.locales[0].dinero, c.estado.locales[0].dinero);
  // Quitar el logo es gratis y conserva el color; con «ninguno» no se puede elegir color.
  const d = personalizar(c.estado, { campo: 'logo', icono: 'ninguno', color: 'azul' });
  assert.deepEqual(d.estado.locales[0].apariencia.logo, { icono: 'ninguno', color: 'azul' });
  assert.equal(d.estado.locales[0].dinero, c.estado.locales[0].dinero);
  const sinIcono = personalizar(e, { campo: 'logo', color: 'rojo' });
  assert.equal(sinIcono.ok, false);
  assert.match(sinIcono.error, /icono/i);
  // Cada icono y cada color son válidos.
  for (const i of ICONOS_LOGO) assert.equal(personalizar(e, { campo: 'logo', icono: i.id, color: 'base' }).ok, true, i.id);
  for (const k of COLORES_DE_LOGO) assert.equal(personalizar(a.estado, { campo: 'logo', color: k.id }).ok, true, k.id);
});

test('es cosmético: no cambia la economía ni el ambiente', async () => {
  const { estadisticasLocal } = await import('../js/sim/local.js');
  const e = conDinero(nuevo(), 10 ** 6);
  let r = e;
  r.locales[0].prestigio = { estrellas: 0, total: 0, vueltas: 5, mejoras: { coleccion: 3 } }; // para poder elegir también las exclusivas
  for (const campo of CAMPOS_APARIENCIA) r = personalizar(r, { campo, valor: CATALOGO_APARIENCIA[campo].at(-1).id }).estado;
  r = personalizar(r, { campo: 'logo', icono: 'corona', color: 'negro' }).estado;
  const antes = estadisticasLocal(e.locales[0]);
  const despues = estadisticasLocal(r.locales[0]);
  for (const k of ['ambiente', 'visibilidad', 'capacidad', 'calidad', 'sueldoDia', 'asientos']) assert.equal(despues[k], antes[k], k);
});

test('migración v10 → v11: todos los locales (personas y bots) reciben el aspecto de siempre y nada más cambia', () => {
  const e = nuevo({ bots: 3 });
  const v10 = structuredClone(e);
  v10.version = 10;
  for (const l of v10.locales) delete l.apariencia;
  const m = migrarEstado(10, structuredClone(v10));
  assert.equal(m.version, VERSION_ESTADO);
  assert.ok(VERSION_ESTADO >= 11);
  for (const l of m.locales) assert.deepEqual(l.apariencia, aparienciaInicial());
  assert.deepEqual(m, { ...e, version: VERSION_ESTADO });
  // Cada local tiene su propio objeto (no se comparte el mismo entre locales).
  assert.notEqual(m.locales[0].apariencia, m.locales[1].apariencia);
  // Uno que ya tenga aspecto no lo pierde; desde muy atrás también se llega.
  const conAspecto = structuredClone(v10);
  conAspecto.locales[0].apariencia = { ...aparienciaInicial(), suelo: 'gris' };
  assert.equal(migrarEstado(10, conAspecto).locales[0].apariencia.suelo, 'gris');
  assert.equal(migrarEstado(VERSION_ESTADO, structuredClone(e)).version, VERSION_ESTADO);
  assert.equal(migrarEstado(VERSION_ESTADO + 1, structuredClone(e)), null);
  // Tras migrar se puede jugar y personalizar.
  assert.equal(personalizar(conDinero(m, 10 ** 5), { campo: 'suelo', valor: 'roble' }).ok, true);
  assert.ok(avanzar(m, m.intervalo + 5).estado.locales[0].apariencia);
});

test('al traspasar el local (subirCategoria) el aspecto se conserva', () => {
  let e = conDinero(nuevo(), 10 ** 6);
  e = personalizar(e, { campo: 'paredes', valor: 'terracota' }).estado;
  e = personalizar(e, { campo: 'logo', icono: 'paella', color: 'mostaza' }).estado;
  e = personalizar(e, { campo: 'uniformeCocina', valor: 'negro' }).estado;
  const antes = structuredClone(e.locales[0].apariencia);
  cumplirMisiones(e.locales[0]);
  const r = aplicarAccion(e, { tipo: 'subirCategoria', estilo: 'japones' });
  assert.equal(r.ok, true, r.error);
  const nuevoLocal = r.estado.locales[0];
  assert.equal(nuevoLocal.categoria, 1);
  assert.equal(nuevoLocal.estilo, 'japones');
  assert.deepEqual(nuevoLocal.apariencia, antes);
  assert.deepEqual(e.locales[0].apariencia, antes, 'no muta el estado original');
});

test('los vecinos automáticos no pueden personalizar su local', () => {
  const e = nuevo({ bots: 2 });
  const k = e.locales.findIndex((l) => l.bot);
  assert.ok(k > 0);
  e.locales[k].dinero = 10 ** 6;
  const r = aplicarAccion(e, { tipo: 'personalizar', campo: 'suelo', valor: 'gris' }, k);
  assert.equal(r.ok, false);
  assert.match(r.error, /vecinos/i);
  assert.deepEqual(e.locales[k].apariencia, aparienciaInicial());
  assert.equal(typeof aplicarEnLocal(structuredClone(e.locales[k]), { tipo: 'personalizar', campo: 'logo', icono: 'pizza' }), 'string');
});

test('el aspecto no afecta a la simulación y es determinista', () => {
  const a = conDinero(nuevo({ bots: 3 }), 10 ** 6);
  const b = structuredClone(a);
  const pa = personalizar(a, { campo: 'rotulo', valor: 'dorado' }).estado;
  const pb = personalizar(b, { campo: 'rotulo', valor: 'dorado' }).estado;
  assert.deepEqual(pa, pb);
  const fin = pa.intervalo + INTERVALOS_POR_DIA;
  const x = avanzar(pa, fin).estado;
  const y = avanzar(pb, fin).estado;
  assert.deepEqual(x, y);
  // Los clientes y el dinero ganado son los mismos con y sin aspecto (solo cambia lo gastado en él).
  const sin = avanzar(a, fin).estado;
  const gasto = a.locales[0].dinero - pa.locales[0].dinero;
  assert.equal(x.locales[0].dinero + gasto, sin.locales[0].dinero);
  assert.equal(x.locales[0].stats.clientesTotales, sin.locales[0].stats.clientesTotales);
});

test('el servidor rehace «personalizar» igual que el navegador y rechaza lo inválido', async () => {
  const almacen = crearAlmacenMemoria();
  const c = await atender(almacen, 'ana', { op: 'crear', nombreCalle: 'Calle', nombreLocal: 'Casa Ana' }, T0, 4321);
  const id = c.calle.id;
  const leido = (await almacen.leerEstado(id)).estado;
  const t = leido.intervalo;
  // Con las 20 monedas con las que se abre un bar: dos compras baratas sí y las caras (o las que ya no caben) no.
  const plan = [
    { intervalo: t + 2, accion: { tipo: 'personalizar', campo: 'toldo', valor: 'rojo' }, ok: true },
    { intervalo: t + 3, accion: { tipo: 'personalizar', campo: 'paredes', valor: 'fucsia' }, ok: false },
    { intervalo: t + 4, accion: { tipo: 'personalizar', campo: 'uniformeCocina', valor: 'gris' }, ok: true },
    { intervalo: t + 5, accion: { tipo: 'personalizar', campo: 'rotulo', valor: 'neon' }, ok: false },
    { intervalo: t + 6, accion: { tipo: 'personalizar', campo: 'suelo', valor: 'base' }, ok: true },
    { intervalo: t + 7, accion: { tipo: 'personalizar', campo: 'logo', icono: 'cafe', color: 'verde' }, ok: false },
  ];
  let cliente = leido;
  for (const a of plan) {
    if (a.intervalo > cliente.intervalo) cliente = avanzar(cliente, a.intervalo).estado;
    const r = aplicarAccion(cliente, a.accion);
    assert.equal(r.ok, a.ok, JSON.stringify(a.accion));
    if (r.ok) cliente = r.estado;
  }
  const ahoraMs = T0 + 10 * MS_POR_INTERVALO;
  const ahora = Math.floor((ahoraMs - EPOCA_MS) / MS_POR_INTERVALO);
  cliente = avanzar(cliente, ahora).estado;
  const s = await atender(almacen, 'ana', { op: 'sincronizar', calle: id, acciones: plan.map(({ intervalo, accion }) => ({ intervalo, accion })) }, ahoraMs);
  assert.equal(s.rechazadas.length, plan.filter((a) => !a.ok).length);
  const l = s.estado.locales[0];
  assert.deepEqual(l.apariencia, cliente.locales[0].apariencia);
  assert.equal(l.dinero, cliente.locales[0].dinero);
  assert.equal(l.apariencia.toldo, 'rojo');
  assert.equal(l.apariencia.uniformeCocina, 'gris');
  assert.equal(l.apariencia.rotulo, 'base');
  assert.deepEqual(l.apariencia.logo, { icono: 'ninguno', color: 'base' });
});
