// Reseñas de los clientes (js/sim/resenas.js) y sus textos (js/ui/textosResenas.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearEstado, avanzar, VERSION_ESTADO } from '../js/sim/estado.js';
import { migrarEstado } from '../js/sim/migraciones.js';
import {
  CAUSAS, CAUSAS_QUEJA, MAX_RESENAS, MAX_POR_INTERVALO, VARIANTES, generarResenas, motivosQueja, elegirCausa,
  anotarResenas, opinionesVacias, diagnostico, notaMedia, faltaLimpieza,
} from '../js/sim/resenas.js';
import { PERFILES } from '../js/sim/datos/perfiles.js';
import { analizarPlano } from '../js/sim/plano.js';
import { EPOCA_MS, INTERVALOS_POR_DIA } from '../js/sim/tiempo.js';
import {
  FRASES, FRASES_NORMAL, CORTAS, NOMBRES, CONSEJOS, textoResena, autorResena, textoCorto, resenaBreve,
} from '../js/ui/textosResenas.js';
import { momentosDestacados } from '../js/ui/resumenAusencia.js';

const T0 = EPOCA_MS + 8 * 3600 * 1000; // empieza a las 8 de la mañana
const nuevo = (semilla = 7, bots = 0) => crearEstado({ semilla, nombre: 'Prueba', ahoraMs: T0, bots });

/** Muestra «a mano» de un perfil servido (como las que arma simularIntervalo). */
function muestra(perfil, { s = 50, valoracion = 3, relacionPrecio = 0.8, calidad = 60, valor = 1, preparacion = 8 } = {}) {
  return { perfil: PERFILES[perfil], s, valoracion, relacionPrecio, pedido: { calidad, valor, preparacion, precio: 500 } };
}
const ctxBase = { semilla: 1, indice: 0, intervalo: 1000, espera: 0, agobio: 1, limpieza: 0 };

/** Causas de muchas reseñas con la misma situación (cambia el intervalo para que salgan distintas). */
function causas(muestras, ctx, n = 200) {
  const cuenta = Object.fromEntries(CAUSAS.map((c) => [c, 0]));
  for (let i = 0; i < n; i++) for (const r of generarResenas(muestras, { ...ctx, intervalo: ctx.intervalo + i })) cuenta[r.causa]++;
  return cuenta;
}

test('las reseñas son deterministas y acotadas por intervalo', () => {
  const m = [muestra('familia', { s: 400 })];
  const a = generarResenas(m, ctxBase);
  assert.deepEqual(a, generarResenas(structuredClone(m), { ...ctxBase }));
  assert.ok(a.length >= 1 && a.length <= MAX_POR_INTERVALO, 'con mucha gente salen reseñas, pero como mucho 3');
  for (const r of a) {
    assert.deepEqual(Object.keys(r).sort(), ['autor', 'causa', 'estrellas', 'frase', 'intervalo']);
    assert.ok(Number.isInteger(r.estrellas) && r.estrellas >= 1 && r.estrellas <= 5);
    assert.ok(CAUSAS.includes(r.causa));
    assert.ok(Number.isInteger(r.frase) && r.frase >= 0 && r.frase < VARIANTES);
    assert.ok(Number.isInteger(r.autor) && r.autor >= 0 && r.autor < VARIANTES);
    assert.equal(r.intervalo, ctxBase.intervalo);
  }
  assert.deepEqual(generarResenas([], ctxBase), []);
  assert.deepEqual(generarResenas([muestra('familia', { s: 0 })], ctxBase), []);
  // Otro local (u otra partida) en el mismo intervalo saca otras.
  const firma = (ctx) => JSON.stringify(Array.from({ length: 30 }, (_, i) => generarResenas(m, { ...ctx, intervalo: 2000 + i })));
  assert.notEqual(firma(ctxBase), firma({ ...ctxBase, indice: 1 }));
  assert.notEqual(firma(ctxBase), firma({ ...ctxBase, semilla: 2 }));
});

test('la causa sale de la situación: precios altos → precio; mucha espera → espera; agobio, limpieza y calidad', () => {
  const caro = causas([muestra('estudiante', { relacionPrecio: 2.5, valor: 0.4 })], ctxBase);
  const quejasCaro = CAUSAS_QUEJA.reduce((a, c) => a + caro[c], 0);
  assert.ok(caro.precio > 0.9 * quejasCaro, `con precios altos casi todas las quejas son del precio: ${JSON.stringify(caro)}`);

  const lento = causas([muestra('oficinista')], { ...ctxBase, espera: 3 });
  const quejasLento = CAUSAS_QUEJA.reduce((a, c) => a + lento[c], 0);
  assert.ok(lento.espera > 0.9 * quejasLento, `con mucha espera, la espera: ${JSON.stringify(lento)}`);

  const apretado = causas([muestra('turista')], { ...ctxBase, agobio: 0.5 });
  assert.ok(apretado.agobio > 0.9 * CAUSAS_QUEJA.reduce((a, c) => a + apretado[c], 0), JSON.stringify(apretado));

  const sucio = causas([muestra('familia')], { ...ctxBase, limpieza: 0.8 });
  assert.ok(sucio.limpieza > 0.9 * CAUSAS_QUEJA.reduce((a, c) => a + sucio[c], 0), JSON.stringify(sucio));

  const flojo = causas([muestra('gourmet', { calidad: 30, valoracion: 2 })], ctxBase);
  assert.ok(flojo.calidad > 0.9 * CAUSAS_QUEJA.reduce((a, c) => a + flojo[c], 0), JSON.stringify(flojo));

  // Un buen local: casi todo contentos (y alguna graciosa).
  const bien = causas([muestra('familia', { valoracion: 4.8, calidad: 80 })], ctxBase);
  const total = Object.values(bien).reduce((a, b) => a + b, 0);
  assert.ok(bien.todoBien > 0.8 * total, JSON.stringify(bien));
  assert.ok(bien.gracia > 0, 'de vez en cuando, una graciosa');
  assert.equal(CAUSAS_QUEJA.reduce((a, c) => a + bien[c], 0), 0);
});

test('elegirCausa: 4–5 estrellas son «todo bien»; sin motivo claro, «normal» o calidad', () => {
  const sin = { precio: 0, espera: 0, agobio: 0, calidad: 0, limpieza: 0 };
  assert.equal(elegirCausa(5, { ...sin, precio: 3 }, 0.5), 'todoBien');
  assert.equal(elegirCausa(3, sin, 0.5), 'todoBien');
  assert.equal(elegirCausa(1, sin, 0.5), 'calidad');
  assert.equal(elegirCausa(2, { ...sin, espera: 1 }, 0.99), 'espera');
  // Proporcional: con dos motivos iguales, cada uno sale con la mitad del azar.
  assert.equal(elegirCausa(2, { ...sin, precio: 1, espera: 1 }, 0.25), 'precio');
  assert.equal(elegirCausa(2, { ...sin, precio: 1, espera: 1 }, 0.75), 'espera');
  const mq = motivosQueja(muestra('estudiante', { relacionPrecio: 2 }), ctxBase);
  assert.ok(mq.precio > mq.espera && mq.espera === 0);
});

test('la falta de platos limpios solo cuenta si el fregado es el cuello de botella y hay gente', () => {
  const l = nuevo().locales[0];
  const a = analizarPlano(l);
  // Con muchos camareros y cocineros, el fregadero solo no da abasto.
  l.niveles.camarero = 6; l.niveles.cocinero = 3;
  const conGente = faltaLimpieza(l, 8, a, 2);
  assert.ok(conGente >= 0 && conGente <= 1);
  assert.equal(faltaLimpieza(l, 8, a, 0), 0, 'sin gente no se nota');
  l.niveles.friegaplatos = 1;
  const otro = { ...a, fregaderos: 6 };
  assert.equal(faltaLimpieza(l, 8, otro, 2), 0, 'con fregaderos de sobra no hay queja');
});

test('el local del jugador acumula reseñas; los bots no llevan; el historial está acotado', () => {
  const e = nuevo(3, 5);
  assert.deepEqual(e.locales[0].opiniones, opinionesVacias());
  assert.ok(e.locales.slice(1).every((b) => b.opiniones === undefined));
  const { estado, resumen } = avanzar(e, e.intervalo + 6 * INTERVALOS_POR_DIA);
  const o = estado.locales[0].opiniones;
  assert.ok(o.total > MAX_RESENAS, `en seis días hay reseñas de sobra (${o.total})`);
  assert.equal(o.resenas.length, MAX_RESENAS);
  assert.equal(Object.values(o.causas).reduce((a, b) => a + b, 0), o.total);
  assert.ok(o.sumaEstrellas >= o.total && o.sumaEstrellas <= 5 * o.total);
  for (let k = 1; k < o.resenas.length; k++) assert.ok(o.resenas[k].intervalo >= o.resenas[k - 1].intervalo, 'en orden');
  assert.ok(estado.locales.slice(1).every((b) => b.opiniones === undefined), 'los bots siguen sin reseñas');
  // El resumen de la ausencia las cuenta todas.
  assert.equal(resumen.resenas.total, o.total);
  assert.equal(resumen.resenas.sumaEstrellas, o.sumaEstrellas);
  assert.ok(resumen.resenas.mejor.estrellas >= resumen.resenas.peor.estrellas);
  const media = notaMedia(o);
  assert.ok(media >= 1 && media <= 5);
});

test('las reseñas no cambian la economía: quitarlas a cada paso da la misma partida', () => {
  const e = nuevo(5, 5);
  const uno = avanzar(e, e.intervalo + INTERVALOS_POR_DIA).estado;
  let otro = e;
  while (otro.intervalo < uno.intervalo) {
    otro = avanzar(otro, otro.intervalo + 1).estado;
    delete otro.locales[0].opiniones;
  }
  const sin = structuredClone(uno);
  delete sin.locales[0].opiniones;
  assert.deepEqual(otro, sin);
});

test('precios muy altos en una partida de verdad: las quejas son del precio', () => {
  const e = nuevo(9, 0);
  for (const p of Object.values(e.locales[0].platos)) p.precio *= 3;
  const o = avanzar(e, e.intervalo + 4 * INTERVALOS_POR_DIA).estado.locales[0].opiniones;
  assert.ok(o.total > 0);
  const quejas = CAUSAS_QUEJA.reduce((a, c) => a + o.causas[c], 0);
  assert.ok(o.causas.precio >= 0.8 * quejas, JSON.stringify(o.causas));
  assert.equal(diagnostico(o).dominante, 'precio');
});

test('diagnóstico: porcentajes de las recientes y la queja dominante (o ninguna)', () => {
  const o = opinionesVacias();
  const r = (causa, estrellas = 2) => ({ intervalo: 1, estrellas, causa, frase: 0, autor: 0 });
  const l = { opiniones: o };
  anotarResenas(l, [r('espera'), r('espera'), r('precio'), r('todoBien', 5), r('todoBien', 4)]);
  const d = diagnostico(l.opiniones);
  assert.equal(d.recientes, 5);
  assert.equal(d.porcentaje.espera, 40);
  assert.equal(d.dominante, 'espera');
  assert.equal(l.opiniones.total, 5);
  assert.equal(l.opiniones.causas.espera, 2);
  const contentos = { opiniones: opinionesVacias() };
  anotarResenas(contentos, [r('todoBien', 5), r('todoBien', 4), r('gracia', 4), r('precio', 3)]);
  assert.equal(diagnostico(contentos.opiniones).dominante, null, 'una queja suelta no es un problema');
  // Historial acotado.
  const mucho = { opiniones: opinionesVacias() };
  for (let i = 0; i < 50; i++) anotarResenas(mucho, [{ ...r('calidad'), intervalo: i }]);
  assert.equal(mucho.opiniones.resenas.length, MAX_RESENAS);
  assert.equal(mucho.opiniones.resenas[0].intervalo, 50 - MAX_RESENAS);
  assert.equal(mucho.opiniones.total, 50);
});

test('migración v5 → v6: opiniones vacías solo para personas, nada más cambia', () => {
  const e = nuevo(11, 5);
  const v5 = structuredClone(e);
  v5.version = 5;
  for (const l of v5.locales) delete l.opiniones;
  const m = migrarEstado(5, structuredClone(v5));
  assert.ok(VERSION_ESTADO >= 6); // las migraciones siguientes (v7: niveles de muebles) no tocan las opiniones
  assert.equal(m.version, VERSION_ESTADO);
  assert.deepEqual(m.locales[0].opiniones, opinionesVacias());
  assert.ok(m.locales.slice(1).every((b) => b.opiniones === undefined));
  const sinOpiniones = structuredClone(m);
  delete sinOpiniones.locales[0].opiniones;
  assert.deepEqual({ ...sinOpiniones, version: 5 }, v5);
  // Si ya traía opiniones, se conservan; y se sigue jugando.
  const conOpiniones = structuredClone(v5);
  conOpiniones.locales[0].opiniones = { ...opinionesVacias(), total: 3, sumaEstrellas: 9 };
  assert.equal(migrarEstado(5, conOpiniones).locales[0].opiniones.total, 3);
  const { estado } = avanzar(m, m.intervalo + INTERVALOS_POR_DIA);
  assert.ok(estado.locales[0].opiniones.total > 0);
});

test('textos: bancos de al menos 6 frases por causa y cualquier id resuelve', () => {
  for (const c of CAUSAS) {
    assert.ok(FRASES[c]?.length >= 6, `${c}: al menos 6 frases`);
    assert.equal(new Set(FRASES[c]).size, FRASES[c].length, `${c}: sin repetidas`);
    assert.ok(CORTAS[c]?.length >= 2, `${c}: versión corta`);
  }
  assert.ok(FRASES_NORMAL.length >= 6);
  assert.ok(NOMBRES.length >= 20);
  for (const c of CAUSAS_QUEJA) assert.equal(typeof CONSEJOS[c](40), 'string');
  for (const c of CAUSAS) {
    for (let id = 0; id < VARIANTES; id++) {
      for (const estrellas of [1, 3, 5]) {
        const r = { intervalo: 0, estrellas, causa: c, frase: id, autor: id };
        assert.ok(textoResena(r).length > 5);
        assert.ok(autorResena(r).length > 1);
        assert.ok(textoCorto(r).length > 1);
      }
    }
  }
  assert.equal(resenaBreve({ estrellas: 2, causa: 'espera', frase: 0, autor: 0 }), '⭐⭐ Tardaron mucho');
  // Sin marcas reales ni dobles espacios.
  for (const t of [...Object.values(FRASES).flat(), ...FRASES_NORMAL, ...NOMBRES]) assert.ok(!/ {2}/.test(t), t);
});

test('«Mientras no estabas» cuenta las reseñas, la mejor y la peor', () => {
  const antes = nuevo(4, 0);
  const { estado, resumen } = avanzar(antes, antes.intervalo + 2 * INTERVALOS_POR_DIA);
  assert.ok(resumen.resenas.total > 0);
  const textos = momentosDestacados(antes, estado, resumen);
  assert.ok(textos.some((t) => t.startsWith('💬') && t.includes('reseña')), textos.join('\n'));
  assert.ok(textos.some((t) => t.startsWith('👍 La mejor')));
});
