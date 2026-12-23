// Interfaz de los sabotajes, fase S2 (js/ui/textosSabotajes.js, textosResenas.js, paneles.js, panelAmigos.js; docs/sabotaje.md).
// Solo la parte sin DOM: los diálogos y avisos de js/ui/panelSabotajes.js se comprueban a mano.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { crearEstado, statsIniciales } from '../js/sim/estado.js';
import { crearLocal } from '../js/sim/local.js';
import { prestigioInicial } from '../js/sim/datos/prestigio.js';
import { EPOCA_MS } from '../js/sim/tiempo.js';
import { IDS_SABOTAJES, SABOTAJES, ESPERA_REGLA, MALA_FAMA_SUMA, RAZON_MAXIMA } from '../js/sim/datos/sabotajes.js';
import { IDS_DEFENSAS } from '../js/sim/datos/defensas.js';
import { sabotajesVacios, ponerSabotaje, vistaParaVecino } from '../js/sim/sabotajes.js';
import { FRASES_FALSAS, AUTORES_FALSOS, resenaFalsa } from '../js/ui/textosResenas.js';
import {
  CATALOGO_UI, IDS_SABOTAJES_LISTOS, datosUi, duracionReal, cuentaAtras, explicarMotivo, MOTIVOS_UI, TIPOS_DE_MOTIVO, estadoRegla,
  textoFinal, TEXTOS_FINAL, textoResultado, textoNovedadSabotaje, esNovedadSabotaje,
} from '../js/ui/textosSabotajes.js';
import { textoNovedad, seccionRegla, seccionSeguridad, seccionResenaDudosa } from '../js/ui/paneles.js';
import { renderAmigos, peticionCrearCalle } from '../js/red/panelAmigos.js';
import { vecinoDePrueba } from '../js/dev/herramientas.js';
import { aplicarAccion } from '../js/sim/acciones.js';
import { motivoNoSabotear } from '../js/sim/sabotajes.js';
import { T } from '../js/textos.js';

const T0 = EPOCA_MS + 400 * 24 * 3600 * 1000 + 13 * 3600 * 1000;

/** Calle con tres jugadores (el anfitrión primero), con sabotajes permitidos o no. */
function calle({ sabotajes = true, jugador = 0 } = {}) {
  const e = crearEstado({ semilla: 7, nombre: 'Casa Ana', ahoraMs: T0, bots: 0, sabotajes });
  for (const nombre of ['Bar Beto', 'Mesón Cris']) {
    const l = crearLocal(nombre);
    l.prestigio = prestigioInicial();
    l.stats = statsIniciales(e.intervalo);
    e.locales.push(l);
  }
  for (const l of e.locales) {
    l.sabotajes = sabotajesVacios();
    l.defensas = {};
    l.dinero = 1000000;
    delete l.presenteHasta;
  }
  e.jugador = jugador;
  e.intervalo += 13 * 12;
  return e;
}

// ---------- Reseña falsa: frase determinista a partir de la semilla ----------

test('resenaFalsa: la misma semilla da siempre la misma reseña', () => {
  for (const semilla of [0, 1, 7, 123456789, 4294967295]) {
    assert.deepEqual(resenaFalsa(semilla), resenaFalsa(semilla));
  }
});

test('resenaFalsa: una estrella, texto y autor de los bancos (o un «Revisor_NNNN»)', () => {
  for (let semilla = 0; semilla < 500; semilla++) {
    const r = resenaFalsa(semilla * 2654435761);
    assert.equal(r.estrellas, 1);
    assert.ok(FRASES_FALSAS.includes(r.texto), r.texto);
    assert.ok(AUTORES_FALSOS.includes(r.autor) || /^Revisor_\d{4}$/.test(r.autor), r.autor);
  }
});

test('resenaFalsa: semillas distintas dan variedad y las raras no rompen nada', () => {
  const frases = new Set();
  for (let semilla = 1; semilla <= 400; semilla++) frases.add(resenaFalsa(semilla).texto);
  assert.ok(frases.size >= Math.floor(FRASES_FALSAS.length / 2), `solo ${frases.size} frases distintas`);
  for (const rara of [NaN, undefined, null, -5, 1.5, Infinity, '12']) {
    const r = resenaFalsa(rara);
    assert.equal(r.estrellas, 1);
    assert.ok(FRASES_FALSAS.includes(r.texto));
  }
  assert.deepEqual(resenaFalsa(NaN), resenaFalsa(0));
});

test('los bancos de la reseña falsa no repiten frases ni dejan huecos', () => {
  assert.ok(FRASES_FALSAS.length >= 30);
  assert.equal(new Set(FRASES_FALSAS).size, FRASES_FALSAS.length);
  assert.equal(new Set(AUTORES_FALSOS).size, AUTORES_FALSOS.length);
  for (const f of [...FRASES_FALSAS, ...AUTORES_FALSOS]) assert.ok(f.trim().length > 3 && !/[<>]/.test(f), f);
});

test('textosResenas.js no usa Math.random: la frase sale solo de la semilla', () => {
  const fuente = readFileSync(new URL('../js/ui/textosResenas.js', import.meta.url), 'utf8');
  const parte = fuente.slice(fuente.indexOf('export const FRASES_FALSAS'));
  assert.ok(!/Math\.random/.test(parte));
});

test('la reseña falsa sale del sabotaje activo y se ve igual desde cualquier jugador', () => {
  const e = calle();
  ponerSabotaje(e, 1, 'resena_falsa', e.intervalo);
  const semilla = e.locales[1].sabotajes.activos[0].semilla;
  const vista = vistaParaVecino(e.locales[1], e.intervalo);
  assert.equal(vista.sabotajes.activos[0].semilla, semilla);
  assert.deepEqual(resenaFalsa(vista.sabotajes.activos[0].semilla), resenaFalsa(semilla));
});

test('la sección de reseña dudosa solo sale con una reseña falsa activa y una calle con sabotajes', () => {
  const e = calle({ jugador: 1 });
  assert.equal(seccionResenaDudosa(e, e.locales[1]), '');
  ponerSabotaje(e, 1, 'mancha', e.intervalo);
  assert.equal(seccionResenaDudosa(e, e.locales[1]), '', 'una mancha no es una reseña');
  e.locales[1].sabotajes.activos = [];
  ponerSabotaje(e, 1, 'resena_falsa', e.intervalo);
  const html = seccionResenaDudosa(e, e.locales[1]);
  const r = resenaFalsa(e.locales[1].sabotajes.activos[0].semilla);
  assert.match(html, /Dudosa/);
  assert.ok(html.includes(r.texto.replace(/&/g, '&amp;').replace(/</g, '&lt;')) || html.includes(r.texto.replace(/'/g, '&#39;')) || html.includes(r.texto));
  assert.match(html, /data-accion="arreglarSabotaje"/);
  assert.match(html, new RegExp(`data-uid="${e.locales[1].sabotajes.activos[0].uid}"`));
  e.barrio.sabotaje.activo = false;
  assert.equal(seccionResenaDudosa(e, e.locales[1]), '');
});

// ---------- Novedades ----------

test('textoNovedad: los sabotajes dicen qué ha pasado sin decir quién', () => {
  const e = calle();
  for (const id of IDS_SABOTAJES) {
    const t = textoNovedad(e, { intervalo: 1, local: 1, tipo: 'sabotaje', id });
    assert.ok(t.includes('Bar Beto'), `${id}: ${t}`);
    assert.ok(!/ha hecho cambios/.test(t), id);
    assert.ok(!t.includes('Casa Ana') && !t.includes('Mesón Cris'), `${id} revela a alguien: ${t}`);
  }
  assert.match(textoNovedad(e, { intervalo: 1, local: 1, tipo: 'sabotaje_frustrado', id: 'mancha' }), /alarma de Bar Beto/);
  assert.match(textoNovedad(e, { intervalo: 1, local: 0, tipo: 'regla_sabotajes', id: 'si' }), /Casa Ana.*permite/);
  assert.match(textoNovedad(e, { intervalo: 1, local: 0, tipo: 'regla_sabotajes', id: 'no' }), /Casa Ana.*acabado/);
});

test('textoNovedad: lo de siempre sigue igual y un sabotaje desconocido no rompe nada', () => {
  const e = calle();
  assert.equal(textoNovedad(e, { intervalo: 1, local: 1, tipo: 'cosa_rara' }), 'Bar Beto ha hecho cambios.');
  assert.match(textoNovedad(e, { intervalo: 1, local: 1, tipo: 'sabotaje', id: 'no_existe' }), /Bar Beto/);
});

test('textoNovedadSabotaje: null si no es de sabotajes; esNovedadSabotaje lo reconoce', () => {
  assert.equal(textoNovedadSabotaje({ tipo: 'mejora' }, 'X'), null);
  assert.equal(textoNovedadSabotaje(undefined, 'X'), null);
  assert.ok(esNovedadSabotaje({ tipo: 'sabotaje' }));
  assert.ok(esNovedadSabotaje({ tipo: 'sabotaje_frustrado' }));
  assert.ok(esNovedadSabotaje({ tipo: 'regla_sabotajes' }));
  assert.ok(!esNovedadSabotaje({ tipo: 'mejora' }));
});

// ---------- Catálogo de la interfaz ----------

test('el catálogo de la interfaz cubre todos los sabotajes y desde S4 están listos los diez', () => {
  assert.deepEqual(Object.keys(CATALOGO_UI).sort(), [...IDS_SABOTAJES].sort());
  assert.deepEqual(IDS_SABOTAJES_LISTOS, IDS_SABOTAJES.filter((id) => CATALOGO_UI[id].listo === true));
  assert.equal(IDS_SABOTAJES_LISTOS.length, IDS_SABOTAJES.length, 'S4 activa todos los sabotajes');
  for (const id of IDS_SABOTAJES) {
    const d = datosUi(id);
    assert.equal(d.nombre, SABOTAJES[id].nombre);
    assert.equal(typeof d.victima, 'string');
    assert.equal(typeof d.novedad('X'), 'string');
    assert.ok(d.novedad('Bar Beto').includes('Bar Beto'));
    assert.ok(d.arreglo.length > 5);
  }
  assert.equal(datosUi('no_existe'), null);
  assert.equal(datosUi('__proto__'), null);
});

test('el texto de la víctima es anónimo: no promete ni nombra a nadie', () => {
  for (const id of IDS_SABOTAJES) assert.match(datosUi(id).victima, /^Alguien /);
});

// ---------- Motivos de rechazo ----------

test('explicarMotivo: cada texto que puede devolver motivoNoSabotear tiene su explicación', () => {
  const fuente = readFileSync(new URL('../js/sim/sabotajes.js', import.meta.url), 'utf8');
  const cuerpo = fuente.slice(fuente.indexOf('export function motivoNoSabotear'), fuente.indexOf('// ---------- Acciones'));
  const textos = [...cuerpo.matchAll(/return '([^']+)'/g)].map((m) => m[1]);
  textos.push('Tienes que esperar 12 min.'); // el único con plantilla
  assert.ok(textos.length >= 12, `solo ${textos.length} motivos en el fuente`);
  for (const texto of textos) {
    const m = explicarMotivo(texto, { sabotaje: 'mancha' });
    assert.notEqual(m.tipo, 'otro', `sin explicación: «${texto}»`);
    assert.equal(m.texto, texto);
    assert.ok(m.icono.length > 0 && m.ayuda.length > 5, texto);
  }
});

test('explicarMotivo: motivos de la interfaz, el de «no tendría gracia» por sabotaje y los desconocidos', () => {
  assert.equal(explicarMotivo(MOTIVOS_UI.sinRed).tipo, 'sin_red');
  assert.equal(explicarMotivo(MOTIVOS_UI.servidorAntiguo).tipo, 'servidor_antiguo');
  assert.equal(explicarMotivo('Aquí no tendría gracia.', { sabotaje: 'palomas' }).ayuda, CATALOGO_UI.palomas.sinGracia);
  assert.equal(explicarMotivo('Aquí no tendría gracia.', { sabotaje: 'apagon' }).ayuda, CATALOGO_UI.apagon.sinGracia);
  assert.equal(explicarMotivo('Aquí no tendría gracia.', { sabotaje: 'mancha' }).tipo, 'sin_gracia');
  assert.deepEqual(explicarMotivo('Algo nuevo del servidor.'), { tipo: 'otro', icono: '🔒', texto: 'Algo nuevo del servidor.', ayuda: '' });
  assert.equal(explicarMotivo(null).texto, '');
  assert.equal(new Set(TIPOS_DE_MOTIVO).size, TIPOS_DE_MOTIVO.length);
});

test('los motivos salen de motivoNoSabotear de verdad: regla apagada, uno mismo y un bot', () => {
  const e = calle({ sabotajes: false });
  assert.equal(explicarMotivo(motivoNoSabotear(e, 0, 1, 'mancha', e.intervalo)).tipo, 'regla');
  e.barrio.sabotaje.activo = true;
  assert.equal(explicarMotivo(motivoNoSabotear(e, 0, 0, 'mancha', e.intervalo)).tipo, 'solo_jugadores');
  assert.equal(motivoNoSabotear(e, 0, 1, 'mancha', e.intervalo), null);
});

test('la ayuda del límite de tamaño dice lo mismo que el motor', () => {
  assert.ok(explicarMotivo('Es un local mucho más pequeño que el tuyo.').ayuda.includes(`1/${RAZON_MAXIMA}`));
});

// ---------- Regla de la calle ----------

test('estadoRegla: el anfitrión es el local 0 y apagar tiene espera', () => {
  const e = calle({ jugador: 0 });
  let r = estadoRegla(e);
  assert.deepEqual([r.activo, r.esAnfitrion, r.puedeCambiar, r.faltan, r.siguiente], [true, true, true, 0, false]);
  assert.equal(r.anfitrion, 'Casa Ana');
  e.barrio.sabotaje = { activo: false, cambio: e.intervalo - 100 };
  r = estadoRegla(e);
  assert.equal(r.faltan, ESPERA_REGLA - 100);
  assert.equal(r.puedeCambiar, false);
  assert.ok(r.espera);
  e.barrio.sabotaje = { activo: false, cambio: e.intervalo - ESPERA_REGLA };
  r = estadoRegla(e);
  assert.deepEqual([r.faltan, r.puedeCambiar, r.siguiente], [0, true, true]);
  const otro = calle({ jugador: 1 });
  r = estadoRegla(otro);
  assert.deepEqual([r.esAnfitrion, r.puedeCambiar], [false, false]);
});

test('seccionRegla: solo en calles con amigos; el interruptor solo es del anfitrión', () => {
  const e = calle({ jugador: 0 });
  assert.equal(seccionRegla(e, { enLinea: false }), '');
  const anfitrion = seccionRegla(e, { enLinea: true });
  assert.match(anfitrion, /activados/);
  assert.match(anfitrion, /role="switch" aria-checked="true"/);
  assert.match(anfitrion, /data-accion="reglaSabotajes" data-valor="no"/);
  assert.match(anfitrion, /novedades/);
  const otro = calle({ jugador: 2 });
  const invitado = seccionRegla(otro, { enLinea: true });
  assert.match(invitado, /activados/);
  assert.ok(!/role="switch"/.test(invitado));
  assert.match(invitado, /Solo el anfitrión \(Casa Ana\)/);
  assert.match(seccionRegla(e, { enLinea: true, servidorAntiguo: true }), /servidor aún no se ha actualizado/);
});

test('seccionRegla: apagada y con espera, el interruptor del anfitrión sale deshabilitado', () => {
  const e = calle({ jugador: 0 });
  e.barrio.sabotaje = { activo: false, cambio: e.intervalo - 10 };
  const html = seccionRegla(e, { enLinea: true });
  assert.match(html, /desactivados/);
  assert.match(html, /aria-checked="false"[\s\S]*disabled/);
  assert.match(html, /data-valor="si"/);
});

test('el texto de confirmar «apagar» menciona la espera', () => {
  assert.match(T.sabotaje.regla.confirmarApagar(duracionReal(ESPERA_REGLA)), /30 min/);
});

// ---------- Casilla al crear la calle ----------

test('peticionCrearCalle: la casilla marcada manda sabotajes: true y sin marcar, false', () => {
  const base = { nombreCalle: 'Calle del Olmo', nombreLocal: 'Casa Ana', bots: '3' };
  assert.deepEqual(peticionCrearCalle({ ...base, sabotajes: 'si' }), { op: 'crear', nombreCalle: 'Calle del Olmo', nombreLocal: 'Casa Ana', bots: 3, sabotajes: true });
  assert.equal(peticionCrearCalle(base).sabotajes, false);
  assert.equal(peticionCrearCalle({ ...base, sabotajes: 'no' }).sabotajes, false);
  assert.equal(typeof peticionCrearCalle(base).bots, 'number');
});

test('el formulario de crear calle trae la casilla «Permitir sabotajes» marcada por defecto', () => {
  const html = renderAmigos({ sesion: { nombre: 'Ana' }, calles: [], actual: null, estadoRed: null, nombreLocal: 'Casa Ana' });
  const casilla = html.match(/<input type="checkbox" name="sabotajes"[^>]*>/);
  assert.ok(casilla, 'falta la casilla');
  assert.match(casilla[0], /value="si"/);
  assert.match(casilla[0], /checked/);
  assert.ok(html.includes('Permitir sabotajes'));
});

// ---------- Seguridad ----------

test('seccionSeguridad: las cuatro defensas, solo en calles con amigos o con sabotajes', () => {
  const e = calle({ jugador: 1 });
  const html = seccionSeguridad(e, e.locales[1], { enLinea: true });
  for (const id of IDS_DEFENSAS) assert.match(html, new RegExp(`data-defensa="${id}"`));
  assert.equal((html.match(/data-accion="comprarDefensa"/g) ?? []).length, 4);
  e.barrio.sabotaje.activo = false;
  const apagado = seccionSeguridad(e, e.locales[1], { enLinea: true });
  assert.equal((apagado.match(/data-accion="comprarDefensa"/g) ?? []).length, 0);
  assert.match(apagado, /Sin sabotajes/);
  assert.equal(seccionSeguridad(e, e.locales[1], { enLinea: false }), '');
});

test('seccionSeguridad: una defensa comprada sale como puesta y las revanchas dan el botón de devolver', () => {
  const e = calle({ jugador: 1 });
  const yo = e.locales[1];
  yo.defensas = { videocamara: true };
  yo.sabotajes.revanchas = [{ contra: 2, hasta: e.intervalo + 100 }];
  const html = seccionSeguridad(e, yo, { enLinea: true });
  assert.match(html, /Puesta/);
  assert.match(html, /data-broma="2"/);
  assert.ok(!/data-broma/.test(seccionSeguridad(e, yo, { enLinea: true, servidorAntiguo: true })));
});

test('la mala fama propia se avisa en Seguridad', () => {
  const e = calle({ jugador: 1 });
  e.locales[1].sabotajes.malaFama = { valor: MALA_FAMA_SUMA, desde: e.intervalo };
  assert.match(seccionSeguridad(e, e.locales[1], { enLinea: true }), /Tu mala fama: 20/);
});

// ---------- Resultados y tiempos ----------

test('textoResultado: hecho, frustrado y pillado (y sin dato)', () => {
  assert.equal(textoResultado({ resultado: 'hecho', coste: 1200 }, 'Bar Beto').tipo, 'hecho');
  assert.equal(textoResultado({ resultado: 'frustrado', coste: 1200 }, 'Bar Beto').tipo, 'frustrado');
  assert.equal(textoResultado({ resultado: 'hecho', coste: 1200, pillado: true }, 'Bar Beto').tipo, 'pillado');
  assert.equal(textoResultado({ resultado: 'frustrado', coste: 1200, pillado: true }, 'Bar Beto').tipo, 'frustrado_pillado');
  assert.equal(textoResultado(undefined, 'X').tipo, 'nada');
  assert.match(textoResultado({ resultado: 'hecho', coste: 1200 }, 'Bar Beto').titulo, /Bar Beto/);
  assert.match(textoResultado({ resultado: 'hecho', coste: 1200 }, 'Bar Beto').detalle, /No sabrá que has sido tú/);
});

test('textoFinal cubre todos los finales y no rompe con uno desconocido', () => {
  for (const como of Object.keys(TEXTOS_FINAL)) assert.ok(textoFinal(como).length > 3, como);
  assert.equal(typeof textoFinal('no_existe'), 'string');
});

test('duracionReal y cuentaAtras', () => {
  assert.equal(duracionReal(0), '0 s');
  assert.equal(duracionReal(6), '38 s');
  assert.equal(duracionReal(48), '5 min');
  assert.equal(duracionReal(24), '2,5 min');
  assert.equal(duracionReal(288), '30 min');
  assert.equal(duracionReal(576), '1 h');
  assert.equal(cuentaAtras(0), '0:00');
  assert.equal(cuentaAtras(-5000), '0:00');
  assert.equal(cuentaAtras(65000), '1:05');
  assert.equal(cuentaAtras(61000), '1:01');
  assert.equal(cuentaAtras(61), '0:01');
});

// ---------- Vecino de prueba del modo desarrollador ----------

test('vecinoDePrueba: una copia con un vecino humano ficticio; la partida real no cambia', () => {
  const e = calle({ sabotajes: false });
  const antes = JSON.stringify(e);
  const { estado, indice } = vecinoDePrueba(e, { conCamara: true, conAlarma: true });
  assert.equal(JSON.stringify(e), antes, 'ha tocado la partida real');
  assert.equal(indice, estado.locales.length - 1);
  const v = estado.locales[indice];
  assert.equal(v.nombre, 'Vecina de prueba');
  assert.ok(!v.bot);
  assert.equal(estado.barrio.sabotaje.activo, true);
  assert.equal(v.defensas.videocamara, true);
  assert.ok(v.defensas.alarma);
  assert.equal(vecinoDePrueba(e).estado.locales.at(-1).defensas.videocamara, undefined);
});

test('vecinoDePrueba: se le puede gastar una broma a la copia, con cámara queda grabada, y la partida real sigue igual', () => {
  const e = calle({ jugador: 1 });
  const { estado, indice } = vecinoDePrueba(e, { conCamara: true });
  assert.equal(motivoNoSabotear(estado, 1, indice, 'mancha', estado.intervalo), null);
  const r = aplicarAccion(estado, { tipo: 'sabotear', objetivo: indice, sabotaje: 'mancha' });
  assert.ok(r.ok, r.error);
  assert.equal(r.estado.locales[1].sabotajes.enviados.at(-1).pillado, true);
  assert.equal(e.locales[1].sabotajes.enviados.length, 0);
  assert.equal(e.locales.length, 3);
});

// ---------- Textos ----------

test('los textos de sabotajes no dicen «ataque», «enemigo» ni «daño»', () => {
  const todo = JSON.stringify(T.sabotaje, (k, v) => (typeof v === 'function' ? v('a', 'b', 'c', 'd') : v)) + JSON.stringify(CATALOGO_UI, (k, v) => (typeof v === 'function' ? v('x') : v));
  assert.ok(!/ataque|enemig|daño/i.test(todo));
});

test('el catálogo de la interfaz y las defensas tienen texto en la sección de Seguridad', () => {
  for (const id of IDS_DEFENSAS) assert.ok(T.sabotaje.seguridad.detalle[id].length > 10, id);
});
