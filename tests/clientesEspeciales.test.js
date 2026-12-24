// Clientes especiales (js/sim/especiales.js y docs/clientes-especiales.md): quién viene, a qué local va, qué deja y cómo se cuenta.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { crearEstado, avanzar, VERSION_ESTADO } from '../js/sim/estado.js';
import { crearLocal } from '../js/sim/local.js';
import { aplicarAccion, aplicarEnLocal } from '../js/sim/acciones.js';
import { zonasDelLocal, analizarPlano } from '../js/sim/plano.js';
import { crearPrng } from '../js/sim/prng.js';
import { OBJETOS } from '../js/sim/datos/objetos.js';
import { SECCIONES } from '../js/sim/datos/comercio/productos.js';
import { IDS_EVENTOS } from '../js/sim/datos/eventos.js';
import {
  ESPECIALES, IDS_ESPECIALES, especialesDe, DURA_VISITA, MAX_VISITAS_DIA, RACHA_FIEL, RACHA_FIEL_HABITUAL,
} from '../js/sim/datos/especiales.js';
import {
  TIPOS_PRUEBA, conocido, esFiel, estrellasDePrueba, factorPromo, hayEspeciales, mediaComentada, olvidarEnEspeciales, pasarPrueba, propinaDe, visitasDelDia,
} from '../js/sim/especiales.js';
import { atender, crearAlmacenMemoria } from '../servidor/sync.js';
import { crearPartidaEnLinea } from '../js/red/enLinea.js';
import { traerEspecial, despedirEspeciales, irALocal } from '../js/dev/herramientas.js';
import { EPOCA_MS, INTERVALOS_POR_DIA, diaDeIntervalo, intervaloDesdeMs } from '../js/sim/tiempo.js';
import { textoNovedad, seccionEspeciales } from '../js/ui/paneles.js';
import { autorResena, textoResena } from '../js/ui/textosResenas.js';
import { cuentaAlbum, fichasAlbum, textoEspecialesAusencia, textoPrueba, visitasDeHoy } from '../js/ui/textosEspeciales.js';
import { PASEO, caraDe, especialesDentro, especialesEnLaCalle, estrellasAlSalir } from '../js/ui/especialesVista.js';
import { crearServicio } from '../js/ui/servicio.js';
import { crearServicioTienda } from '../js/ui/servicioTienda.js';
import { T } from '../js/textos.js';

const T0 = EPOCA_MS + 400 * 24 * 3600 * 1000 + 13 * 3600 * 1000; // medianoche de un día de juego
const copia = (x) => structuredClone(x);
const bien = (r) => { assert.equal(r.ok, true, r.error); return r.estado; };
const calle = (bots = 5, semilla = 7) => crearEstado({ semilla, nombre: 'La Ola', ahoraMs: T0, bots });
const estrenar = (e) => bien(aplicarAccion(e, { tipo: 'estrenarEspeciales' }));
const dias = (e, n) => avanzar(e, e.intervalo + n * INTERVALOS_POR_DIA);
/** La visita de `id` a tu local, de principio a fin. */
const visitar = (e, id) => avanzar(traerEspecial(e, id), e.intervalo + DURA_VISITA).estado;

// ---------- Datos ----------

test('el catálogo: diez de restaurante, cuatro de tienda y todo lo que usan existe', () => {
  assert.deepEqual([especialesDe('restaurante').length, especialesDe('comercio').length], [10, 4]);
  assert.deepEqual(especialesDe('otra'), []);
  assert.deepEqual(IDS_ESPECIALES, [
    'rosario', 'anselmo', 'numerosa', 'luna', 'toni', 'lindqvist', 'enamorados', 'nil', 'bruno', 'alcaldesa', 'paco', 'amparo', 'remedios', 'iker',
  ], 'los ids se guardan en las partidas: no se renombran');
  for (const p of Object.values(ESPECIALES)) {
    assert.equal(p.prueba.length, 3, p.id);
    assert.ok(p.horas[0] >= 0 && p.horas[0] < p.horas[1] && p.horas[1] <= 23, `${p.id} llega y se va en el mismo día`);
    for (const x of p.prueba) {
      assert.ok(TIPOS_PRUEBA.includes(x.tipo), `${p.id}: ${x.tipo}`);
      for (const id of x.objetos ?? []) assert.ok(OBJETOS[id], id);
      for (const id of x.secciones ?? []) assert.ok(SECCIONES[id], id);
      assert.ok(textoPrueba(x, p.linea).length > 5);
    }
    if (p.evento) assert.ok(IDS_EVENTOS.includes(p.evento), p.evento);
  }
});

test('cada personaje tiene su texto completo', () => {
  assert.deepEqual(Object.keys(T.especiales.personajes).sort(), [...IDS_ESPECIALES].sort());
  for (const [id, t] of Object.entries(T.especiales.personajes)) {
    for (const k of ['quien', 'pista', 'historia']) assert.ok(t[k]?.length > 3, `${id}.${k}`);
    for (const k of ['bien', 'mal']) assert.ok(t[k].length >= 2, `${id}.${k}`);
  }
  for (const tipo of TIPOS_PRUEBA) assert.ok(T.especiales.faltas[tipo], tipo);
});

// ---------- Estrenarlos ----------

test('sin estrenar no viene nadie y la partida no lleva ni un campo nuevo', () => {
  const e = calle();
  assert.equal(hayEspeciales(e), false);
  const r = dias(e, 4);
  assert.equal(Object.hasOwn(r.estado.barrio, 'especiales'), false);
  assert.equal(r.estado.locales.some((l) => Object.hasOwn(l, 'especiales')), false);
  assert.equal(Object.hasOwn(r.resumen, 'especiales'), false);
  assert.equal(r.estado.registro.some((x) => x.tipo === 'especial'), false);
  assert.equal(VERSION_ESTADO, 14, 'sin subir la versión del estado');
});

test('estrenarlos es una vez y repetirlo no hace nada', () => {
  const e = estrenar(calle());
  assert.deepEqual(e.barrio.especiales, { desde: e.intervalo, enCurso: [] });
  const luego = estrenar({ ...copia(e), intervalo: e.intervalo + 50 });
  assert.equal(luego.barrio.especiales.desde, e.intervalo);
  assert.equal(typeof aplicarEnLocal(copia(e).locales[0], { tipo: 'estrenarEspeciales' }), 'string', 'sin la calle entera no se puede');
});

// ---------- Quién viene ----------

test('quién viene depende solo de la semilla y del día, sin repetidos y con su tope', () => {
  const e = estrenar(calle());
  const vistos = new Set();
  for (let dia = 400; dia < 440; dia++) {
    const v = visitasDelDia(e, dia, 'restaurante');
    assert.deepEqual(visitasDelDia(copia(e), dia, 'restaurante'), v);
    assert.equal(v.length, 3, 'seis restaurantes: tres visitas');
    assert.equal(new Set(v.map((x) => x.id)).size, v.length);
    for (const x of v) {
      assert.equal(diaDeIntervalo(x.intervalo), dia);
      assert.equal(ESPECIALES[x.id].linea, 'restaurante');
      vistos.add(x.id);
    }
    assert.deepEqual(v.map((x) => x.intervalo), v.map((x) => x.intervalo).sort((a, b) => a - b));
  }
  assert.ok(vistos.size >= 8, 'en cuarenta días pasan casi todos');
  assert.ok(MAX_VISITAS_DIA >= 3);
  assert.deepEqual(visitasDelDia(e, 400, 'comercio'), [], 'sin tiendas, nadie de tienda');
  assert.equal(visitasDelDia(estrenar(calle(0)), 400, 'restaurante').length, 1, 'solo en la calle: una al día');
});

test('un local más añade un hueco, pero los otros no cambian', () => {
  const pocos = visitasDelDia(estrenar(calle(1)), 405, 'restaurante');
  const muchos = visitasDelDia(estrenar(calle(5)), 405, 'restaurante');
  for (const v of pocos) assert.ok(muchos.some((x) => x.id === v.id && x.intervalo === v.intervalo), v.id);
});

test('el día del «Crítico de paso», la crítica es Doña Rosario', () => {
  const e = estrenar(calle());
  const dia = diaDeIntervalo(e.intervalo);
  e.barrio.evento = { dia, id: 'critico', proximo: null };
  assert.equal(visitasDelDia(e, dia, 'restaurante').filter((v) => v.id === 'rosario').length, 1);
});

test('un habitual que ya es fiel vuelve a su local los días pares', () => {
  const e = estrenar(calle());
  e.locales[0].especiales = { conocidos: { anselmo: { veces: 2, buenas: 2, racha: RACHA_FIEL_HABITUAL, mejor: 5, primera: 1, ultima: 2, estrellas: 5 } }, propinas: 0 };
  assert.equal(esFiel(e.locales[0], ESPECIALES.anselmo), true);
  for (let dia = 400; dia < 420; dia += 2) assert.ok(visitasDelDia(e, dia, 'restaurante').some((v) => v.id === 'anselmo'), `día ${dia}`);
  e.locales[0].bot = true;
  assert.equal(visitasDelDia(e, 400, 'restaurante').some((v) => v.fijo), false, 'los vecinos automáticos no tienen fieles');
});

// ---------- La visita ----------

test('la visita dura lo que dice y deja estrellas, reseña, propina y ficha', () => {
  const e = traerEspecial(estrenar(dias(calle(), 2).estado), 'nil');
  const casi = avanzar(e, e.intervalo + DURA_VISITA - 1).estado;
  assert.equal(casi.barrio.especiales.enCurso.some((v) => v.id === 'nil'), true, 'aún está');
  const r = avanzar(casi, casi.intervalo + 1);
  const l = r.estado.locales[0];
  assert.equal(r.estado.barrio.especiales.enCurso.some((v) => v.id === 'nil'), false);
  const c = conocido(l, 'nil');
  assert.equal(c.veces, 1);
  const novedad = r.estado.registro.find((x) => x.tipo === 'especial' && x.id === 'nil');
  assert.deepEqual([novedad.local, novedad.estrellas], [0, c.estrellas]);
  const resena = l.opiniones.resenas.find((x) => x.especial === 'nil');
  assert.equal(resena.estrellas, c.estrellas);
  assert.match(textoNovedad(r.estado, novedad), /Nil/);
  assert.match(autorResena(resena), /Nil/);
  assert.ok(textoResena(resena).length > 10);
  assert.equal(r.resumen.especiales.length, 1);
  assert.match(textoEspecialesAusencia(r.resumen), /Nil/);
  assert.equal(l.especiales.propinas, novedad.propina ?? 0);
});

test('más aciertos, más estrellas; con menos de cuatro no hay propina', () => {
  const con = (n) => estrellasDePrueba([0, 1, 2].map((k) => ({ ok: k < n })));
  assert.deepEqual([0, 1, 2, 3].map(con), [1, 2, 4, 5]);
  const l = crearLocal('A');
  l.stats = { ayer: { ingresos: 1000000 } };
  assert.equal(propinaDe(l, ESPECIALES.rosario, 2), 0);
  assert.equal(propinaDe(l, ESPECIALES.rosario, 5), 30000);
  assert.equal(propinaDe(l, ESPECIALES.rosario, 4), 15000);
  assert.ok(propinaDe(l, ESPECIALES.rosario, 5) <= 1000000 * 0.04, 'extra pequeño');
});

test('lo que se enseña es lo que decide: subir los precios suspende la condición de precio', () => {
  const l = crearLocal('A');
  const precio = () => pasarPrueba(l, ESPECIALES.numerosa, 'comida').find((x) => x.tipo === 'precio').ok;
  assert.equal(precio(), true);
  for (const p of Object.values(l.platos)) p.precio = Math.round(p.precio * 1.5);
  assert.equal(precio(), false);
});

test('tres visitas buenas seguidas hacen un cliente fiel, y una mala lo estropea', () => {
  const l = { especiales: { conocidos: { nil: { racha: RACHA_FIEL - 1 } } } };
  assert.equal(esFiel(l, ESPECIALES.nil), false);
  l.especiales.conocidos.nil.racha = RACHA_FIEL;
  assert.equal(esFiel(l, ESPECIALES.nil), true);
  let e = estrenar(dias(calle(), 1).estado);
  e.locales[0].especiales = { conocidos: { nil: { veces: 3, buenas: 3, racha: 3, mejor: 5, primera: 1, ultima: 2, estrellas: 5 } }, propinas: 0 };
  for (const p of Object.values(e.locales[0].platos)) p.activo = false; // ni postres ni precio: solo puede acertar una
  e = visitar(e, 'nil');
  assert.ok(conocido(e.locales[0], 'nil').estrellas <= 2);
  assert.equal(conocido(e.locales[0], 'nil').racha, 0);
  assert.equal(conocido(e.locales[0], 'nil').mejor, 5);
});

test('la promoción y lo que se comenta tienen fecha de caducidad', () => {
  const l = { especiales: { promo: 100, comentado: { fama: 0.3, hasta: 200 } } };
  assert.ok(factorPromo(l, 99) > 1);
  assert.equal(factorPromo(l, 100), 1);
  assert.equal(factorPromo({}, 0), 1);
  assert.equal(mediaComentada(l, 199, 3), 3.3);
  assert.equal(mediaComentada(l, 200, 3), 3);
  assert.equal(mediaComentada(l, 0, 4.9), 5);
  assert.equal(mediaComentada({}, 0, 3), 3);
});

test('los vecinos automáticos no coleccionan, y el que no los atiende no pierde dinero', () => {
  const r = dias(estrenar(dias(calle(), 1).estado), 12);
  const suyas = r.estado.registro.filter((x) => x.tipo === 'especial');
  assert.ok(suyas.length > 0);
  for (const l of r.estado.locales) if (l.bot) assert.equal(Object.hasOwn(l, 'especiales'), false);
  for (const x of suyas) assert.ok((x.propina ?? 0) >= 0);
});

test('de golpe o intervalo a intervalo sale exactamente lo mismo', () => {
  const e = estrenar(dias(calle(), 1).estado);
  const n = 2 * INTERVALOS_POR_DIA + 31;
  const golpe = avanzar(e, e.intervalo + n).estado;
  let poco = e;
  for (let k = 0; k < n; k++) poco = avanzar(poco, poco.intervalo + 1).estado;
  assert.deepEqual(poco, golpe);
});

test('si el local cambia de manos, quien estaba dentro se olvida; al traspasar, el álbum se conserva', () => {
  const e = traerEspecial(estrenar(calle()), 'toni');
  olvidarEnEspeciales(e, 0);
  assert.deepEqual(e.barrio.especiales.enCurso, []);
  const f = visitar(estrenar(dias(calle(), 1).estado), 'toni');
  const otro = irALocal(f, { linea: 'comercio', categoria: 1 });
  assert.deepEqual(otro.locales[0].especiales, f.locales[0].especiales);
  assert.throws(() => traerEspecial(otro, 'toni'), new RegExp(T.especiales.desarrollador.otraLinea));
  assert.throws(() => despedirEspeciales(otro), new RegExp(T.especiales.desarrollador.nadie));
});

// ---------- Con amigos ----------

test('en una calle con amigos los estrena cualquiera, y el servidor hace la misma cuenta', async () => {
  const almacen = crearAlmacenMemoria();
  const crear = await atender(almacen, 'ana', { op: 'crear', nombreCalle: 'Calle', nombreLocal: 'Casa Ana', bots: 3 }, T0, 5);
  const t = T0 + 60000;
  const r = await atender(almacen, 'ana', { op: 'sincronizar', calle: crear.calle.id, acciones: [{ intervalo: intervaloDesdeMs(t), accion: { tipo: 'estrenarEspeciales' } }] }, t);
  assert.deepEqual(r.rechazadas, []);
  assert.equal(hayEspeciales(r.estado), true);
});

test('con un servidor sin actualizar no viene nadie y se sabe por qué', async () => {
  const e = calle();
  const guardado = new Map();
  const partida = crearPartidaEnLinea({
    calle: { id: 'c1', codigo: 'ABCDEF', indice: 0 },
    llamar: async (p) => ({ ok: true, estado: copia(e), noProcesadas: [], rechazadas: p.acciones.map((_, n) => ({ n, motivo: 'Acción desconocida.' })) }),
    almacen: { getItem: (k) => guardado.get(k) ?? null, setItem: (k, v) => guardado.set(k, String(v)) },
  });
  partida.anotar(e.intervalo, { tipo: 'estrenarEspeciales' });
  const r = await partida.sincronizar();
  assert.equal(hayEspeciales(r.estado), false);
  assert.deepEqual(partida.info().accionesDesconocidas, ['estrenarEspeciales']);
  assert.ok(seccionEspeciales(r.estado, { sinEspeciales: true }).includes(T.especiales.servidorAntiguo));
});

// ---------- Interfaz (la parte sin DOM) ----------

test('la pestaña Calle enseña quién viene hoy y el álbum esconde a los que faltan', () => {
  const e = estrenar(calle());
  const hoy = visitasDeHoy(e);
  assert.equal(hoy.length, 3);
  assert.ok(hoy.every((v) => v.situacion === 'vendra'));
  const html = seccionEspeciales(e);
  for (const v of hoy) assert.ok(html.includes(`data-especial="${v.id}"`));
  assert.ok(html.includes('data-accion="albumEspeciales"'));
  assert.deepEqual(cuentaAlbum(e.locales[0]), { n: 0, total: IDS_ESPECIALES.length });
  assert.ok(fichasAlbum(e.locales[0], 'restaurante').every((f) => !f.conocido && f.nombre === T.especiales.album.desconocido && !f.icono));
  const f = visitar(e, 'nil');
  assert.equal(cuentaAlbum(f.locales[0]).n, 1);
  assert.equal(fichasAlbum(f.locales[0], 'restaurante').find((x) => x.id === 'nil').nombre, 'Nil');
});

test('por la acera: llega, está dentro y sale con la cara que toca', () => {
  const e = traerEspecial(estrenar(dias(calle(), 1).estado), 'numerosa');
  const i = e.intervalo;
  const [v] = especialesEnLaCalle(e, i + PASEO / 2);
  assert.deepEqual([v.id, v.fase, v.local, v.grupo], ['numerosa', 'llega', 0, 4]);
  assert.ok(v.p > 0.4 && v.p < 0.6);
  assert.deepEqual(especialesEnLaCalle(e, i + PASEO + 0.1), []);
  assert.deepEqual(especialesDentro(e, 0, i + 0.1).map((x) => [x.id, x.recien]), [['numerosa', true]]);
  assert.deepEqual(especialesDentro(e, 1, i + 0.1), []);
  const s = avanzar(e, i + DURA_VISITA).estado;
  assert.deepEqual(especialesDentro(s, 0, s.intervalo + 0.1), []);
  const sale = especialesEnLaCalle(s, s.intervalo + 0.2).find((x) => x.id === 'numerosa');
  assert.equal(sale.fase, 'sale');
  assert.equal(sale.estrellas, estrellasAlSalir(s, 0, 'numerosa'));
  assert.equal(estrellasAlSalir(s, 0, 'nil'), null);
  assert.deepEqual([5, 4, 2, 1].map(caraDe), ['😍', '😊', '😕', '😡']);
});

test('en la sala se sientan juntos y no se levantan hasta que acaba la visita', () => {
  const local = crearLocal('A');
  const s = crearServicio({ aleatorio: crearPrng(1) });
  const base = { local, zonas: zonasDelLocal(local), analisis: analizarPlano(local), ocupacion: 0.5, camareros: 1, cocineros: 1 };
  const pasar = (segundos, especiales) => {
    let r;
    const eventos = [];
    for (let t = 0; t < segundos; t += 0.05) { r = s.actualizar({ ...base, especiales }, 0.05); eventos.push(...r.eventos.map((x) => x.tipo)); }
    return { suyos: r.clientes.filter((c) => c.especial === 'enamorados'), eventos };
  };
  pasar(5);
  const lista = [{ id: 'enamorados', grupo: 2, recien: true }];
  const dentro = pasar(80, lista);
  assert.ok(dentro.suyos.length >= 1);
  assert.equal(new Set(dentro.suyos.map((c) => c.mesa)).size, 1, 'todos en la misma mesa');
  assert.ok(dentro.suyos.every((c) => c.sentado));
  assert.equal(pasar(80, lista).suyos.length, dentro.suyos.length, 'siguen ahí');
  const fuera = pasar(40, undefined);
  assert.equal(fuera.suyos.length, 0);
  assert.equal(fuera.eventos.filter((t) => t === 'especial_sale').length, 1);
});

test('en la tienda da vueltas hasta que acaba la visita y se va', () => {
  const local = crearLocal('T', 1, 'comercio');
  const s = crearServicioTienda({ aleatorio: crearPrng(1) });
  const base = { local, zonas: zonasDelLocal(local), analisis: analizarPlano(local), ocupacion: 0.3, cajeros: 1, reponedores: 0 };
  const pasar = (segundos, especiales) => {
    let r;
    for (let t = 0; t < segundos; t += 0.05) r = s.actualizar({ ...base, especiales }, 0.05);
    return r.clientes.filter((c) => c.especial === 'paco');
  };
  assert.equal(pasar(60, [{ id: 'paco', grupo: 1 }]).length, 1);
  assert.equal(pasar(60, undefined).length, 0);
});

test('el juego tiene el sitio donde se enseña todo esto', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  for (const id of ['aviso-especial', 'especiales', 'especiales-titulo', 'especiales-cerrar', 'especiales-cuerpo']) assert.ok(html.includes(`id="${id}"`), id);
});
