// La pantalla de paso conectada al prestigio (docs/comercio.md, 7 y 14.6): qué se ofrece según toque elegir línea o no, qué
// `linea` se manda en la acción, textos sin huecos para las cuatro transiciones entre restaurante y comercio, mejoras de
// prestigio por línea, franjas del reloj y novedades con icono. Todo es lógica pura o HTML en cadena: no hace falta navegador.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearEstado } from '../js/sim/estado.js';
import { aplicarAccion } from '../js/sim/acciones.js';
import { destinoPrestigio, puedeElegirLinea } from '../js/sim/prestigio.js';
import { textosMejoraPrestigio, IDS_MEJORAS_PRESTIGIO } from '../js/sim/datos/prestigio.js';
import { datosNegocio } from '../js/sim/datos/negocios.js';
import { franjaDeMinuto, EPOCA_MS } from '../js/sim/tiempo.js';
import { terminarLinea, irALocal } from '../js/dev/herramientas.js';
import { T } from '../js/textos.js';
import {
  modeloPasoALinea, htmlPasoALinea, opcionesDeLinea, lineaAMandar, accionPrestigio, anuncioPrestigio, datosEstilos, htmlEstilos,
  esperaEstrellas, DIAS_DE_ESPERA,
} from '../js/ui/pasoALinea.js';
import { nombreFranja, categoriaConArticulo } from '../js/ui/negocio.js';
import { htmlMapa } from '../js/ui/arbol.js';
import { modeloArbol } from '../js/ui/modeloArbol.js';
import { renderPestana, textoValorPrestigio, iconoNovedad, textoNovedad } from '../js/ui/paneles.js';

const T0 = EPOCA_MS + 400 * 24 * 3600 * 1000 + 13 * 3600 * 1000;
const nuevo = () => crearEstado({ semilla: 9, nombre: 'Marta', ahoraMs: T0 });
const mio = (e) => e.locales[e.jugador];
const texto = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

// Las tres situaciones de partida: el primer lujo (no se elige), otro lujo con el comercio hecho y un supermercado terminado.
const primerLujo = () => terminarLinea(nuevo());
const otroLujo = () => terminarLinea(nuevo(), { yaComercio: true });
const supermercado = () => terminarLinea(nuevo(), { linea: 'comercio' });
/** Ingresos de ayer, para que la pantalla tenga qué comparar. */
function conVentas(e) {
  mio(e).stats.ayer = { ingresos: 2000000, clientes: 100, perdidos: 0, gastos: 0, sumaValoraciones: 400 };
  return e;
}

// ---------- Qué se ofrece y qué se manda ----------

test('la primera vez no se ofrece elegir línea y la acción no manda `linea`', () => {
  const l = mio(primerLujo());
  assert.equal(puedeElegirLinea(l), false);
  assert.equal(opcionesDeLinea(l), null);
  const m = modeloPasoALinea({ origen: l, destino: destinoPrestigio(l), conEleccion: true, conEstilo: true });
  assert.equal(m.eleccion, null);
  assert.equal(m.destino.linea, 'comercio');
  assert.doesNotMatch(htmlPasoALinea(m), /paso-linea/);
  for (const elegida of [undefined, 'restaurante', 'comercio', 'x']) assert.equal(lineaAMandar(l, elegida), undefined, String(elegida));
  const a = accionPrestigio(l, { estilo: 'moderno', linea: 'comercio' }); // aunque la pantalla mandara una, no se envía
  assert.deepEqual(a, { tipo: 'prestigiar', estilo: 'moderno' });
  assert.equal(Object.hasOwn(a, 'linea'), false);
  assert.deepEqual(accionPrestigio(l), { tipo: 'prestigiar', estilo: undefined });
});

test('terminado el comercio se ofrece elegir, con la otra línea marcada, y la acción manda `linea`', () => {
  for (const [e, otra, actual] of [[otroLujo(), 'comercio', 'restaurante'], [supermercado(), 'restaurante', 'comercio']]) {
    const l = mio(e);
    assert.equal(puedeElegirLinea(l), true);
    const o = opcionesDeLinea(l);
    assert.deepEqual(o.opciones.map((x) => x.linea).sort(), ['comercio', 'restaurante']);
    assert.equal(o.porDefecto, otra);
    assert.deepEqual(o.opciones.filter((x) => x.marcada).map((x) => x.linea), [otra]); // solo una, la otra
    for (const x of o.opciones) {
      assert.ok(x.nombre && x.detalle && x.icono, x.linea);
      assert.doesNotMatch(`${x.nombre} ${x.detalle}`, /undefined|NaN|\[object/);
    }
    // El nombre de cada opción: «volver» a la otra línea, «otra vuelta» a la de ahora.
    assert.equal(o.opciones.find((x) => x.linea === otra).nombre, T.paso.eleccion.volver[otra]);
    assert.equal(o.opciones.find((x) => x.linea === actual).nombre, T.paso.eleccion.otra[actual]);
    // La acción manda la elegida, y la simulación la acepta.
    for (const linea of ['restaurante', 'comercio']) {
      assert.equal(lineaAMandar(l, linea), linea);
      const accion = accionPrestigio(l, { estilo: 'rustico', linea });
      assert.deepEqual(accion, { tipo: 'prestigiar', estilo: 'rustico', linea });
      const r = aplicarAccion(e, accion);
      assert.equal(r.ok, true, r.error);
      assert.equal(mio(r.estado).linea, linea);
    }
    assert.equal(lineaAMandar(l, 'x'), undefined);
    assert.equal(lineaAMandar(l, undefined), undefined);
  }
});

test('las acciones de la pantalla las acepta siempre la simulación (con y sin elegir)', () => {
  const sin = primerLujo();
  const r = aplicarAccion(sin, accionPrestigio(mio(sin), { estilo: 'taberna', linea: 'restaurante' })); // la pantalla no manda esa línea
  assert.equal(r.ok, true, r.error);
  assert.equal(mio(r.estado).linea, 'comercio');
});

test('el modelo con elección sale con la opción marcada y se rehace con la otra', () => {
  const l = mio(supermercado());
  const m = modeloPasoALinea({ origen: l, destino: destinoPrestigio(l), conEleccion: true });
  assert.equal(m.eleccion.porDefecto, 'restaurante');
  assert.equal(m.destino.linea, 'restaurante');
  const otra = modeloPasoALinea({ origen: l, destino: { linea: 'comercio', categoria: 0 }, conEleccion: true });
  assert.equal(otra.eleccion.porDefecto, 'comercio'); // lo que se acaba de marcar
  assert.equal(otra.cambiaDeLinea, false);
  assert.equal(otra.mismaLinea, T.paso.mismaLinea);
  assert.equal(m.mismaLinea, null);
  const html = htmlPasoALinea(m);
  assert.equal((html.match(/name="paso-linea"/g) ?? []).length, 2);
  assert.equal((html.match(/name="paso-linea"[^>]* checked/g) ?? []).length, 1);
  assert.match(html, /value="restaurante" checked/);
  assert.match(html, /Volver a la hostelería/);
  assert.match(html, /Otra vuelta al comercio/);
});

// ---------- Estilo ----------

test('el estilo del local nuevo: mismas opciones y valor por defecto de siempre', () => {
  const l = mio(otroLujo());
  const marcados = datosEstilos(l, 'restaurante').filter((x) => x.marcado);
  assert.deepEqual(marcados.map((x) => x.id), [l.estilo]); // el de ahora, marcado
  assert.deepEqual(datosEstilos(l, 'restaurante').map((x) => x.id), ['taberna', 'moderno', 'rustico', 'japones']);
  assert.deepEqual(datosEstilos(l, 'restaurante').map((x) => x.nombre), ['Taberna', 'Moderno', 'Rústico', 'Japonés']); // los de siempre
  assert.deepEqual(datosEstilos(l, 'comercio').map((x) => x.nombre), ['De toda la vida', 'Moderno', 'Granja', 'Minimalista']); // los de tienda
  const html = htmlEstilos(datosEstilos(l, 'restaurante'));
  assert.match(html, /name="estilo"/); // el traspaso lee el mismo nombre de siempre
  assert.match(html, /gusta más a: estudiante y familia/); // lo que decía el diálogo antiguo
  assert.doesNotMatch(html, /undefined|NaN/);
  const m = modeloPasoALinea({ origen: l, destino: destinoPrestigio(l), conEstilo: true });
  assert.match(htmlPasoALinea(m), /name="paso-estilo" value="[a-z]+" checked/);
  assert.equal(modeloPasoALinea({ origen: l, destino: destinoPrestigio(l) }).estilos, null); // el modo desarrollador no lo ofrece
  assert.doesNotMatch(htmlPasoALinea(modeloPasoALinea({ origen: l, destino: destinoPrestigio(l) })), /paso-estilo/);
  // Elegir otro estilo en la pantalla y rehacerla con otra línea no lo pierde.
  const otro = modeloPasoALinea({ origen: l, destino: { linea: 'comercio', categoria: 0 }, conEstilo: true, estiloMarcado: 'japones' });
  assert.deepEqual(otro.estilos.filter((x) => x.marcado).map((x) => x.id), ['japones']);
});

// ---------- Las cuatro transiciones ----------

test('textos sin huecos en las cuatro transiciones entre restaurante y comercio, con y sin elegir', () => {
  const origenes = { restaurante: mio(otroLujo()), comercio: mio(supermercado()) };
  for (const [de, l] of Object.entries(origenes)) {
    conVentas({ locales: [l], jugador: 0 });
    for (const a of ['restaurante', 'comercio']) {
      for (const conEleccion of [false, true]) {
        const m = modeloPasoALinea({ origen: l, destino: { linea: a, categoria: 0 }, conEleccion, conEstilo: true });
        const html = htmlPasoALinea(m);
        const claro = texto(html);
        assert.doesNotMatch(html, /undefined|NaN|\[object|null/, `${de} → ${a}`);
        assert.equal(m.cambiaDeLinea, de !== a, `${de} → ${a}`);
        assert.ok(m.titulo.startsWith('Cerrar ') && m.titulo.includes(' y abrir '), m.titulo);
        assert.ok(claro.includes('Próxima apertura') && claro.includes('Te llevas') && claro.includes('Dejas atrás'));
        assert.ok(m.estrellas.espera.length === DIAS_DE_ESPERA.length, `${de} → ${a}`);
        assert.equal(htmlPasoALinea(m).includes(m.confirmar), true);
      }
    }
  }
  // Los títulos de las cuatro.
  const titulo = (de, a) => modeloPasoALinea({ origen: origenes[de], destino: { linea: a, categoria: 0 } }).titulo;
  assert.equal(titulo('restaurante', 'comercio'), 'Cerrar el restaurante y abrir una tienda');
  assert.equal(titulo('comercio', 'restaurante'), 'Cerrar la tienda y abrir un restaurante');
  assert.equal(titulo('restaurante', 'restaurante'), 'Cerrar el restaurante y abrir un restaurante');
  assert.equal(titulo('comercio', 'comercio'), 'Cerrar la tienda y abrir una tienda');
});

test('anuncio del prestigio en Misiones: adónde lleva o que se elige', () => {
  const primero = anuncioPrestigio(mio(primerLujo()));
  assert.equal(primero.elige, false);
  assert.equal(primero.cambiaDeLinea, true);
  assert.equal(primero.boton, 'Cerrar el restaurante y abrir una tienda');
  assert.equal(primero.plan, 'cerrar el restaurante y abrir una tienda');
  assert.match(primero.nota, /una tienda de barrio 🏪/);
  for (const e of [otroLujo(), supermercado()]) {
    const a = anuncioPrestigio(mio(e));
    assert.equal(a.elige, true);
    assert.equal(a.boton, 'Abrir un nuevo negocio');
    assert.match(a.plan, /volver a la hostelería/);
    assert.match(a.plan, /otra vuelta al comercio|dar otra vuelta al comercio/);
    assert.match(a.nota, /eliges/);
  }
  // Un comercio a medias también elegirá al terminarlo; un restaurante recién abierto va a la tienda.
  assert.equal(anuncioPrestigio(mio(nuevo())).elige, false);
  const tienda = terminarLinea(nuevo(), { linea: 'comercio', yaComercio: false });
  assert.equal(anuncioPrestigio(mio(tienda)).elige, true);
  for (const e of [nuevo(), primerLujo(), otroLujo(), supermercado()]) {
    const a = anuncioPrestigio(mio(e));
    assert.doesNotMatch(`${a.plan} ${a.boton} ${a.nota}`, /undefined|NaN|\[object/);
    assert.deepEqual(a.destino, destinoPrestigio(mio(e)));
  }
});

test('la pestaña Misiones del último nivel dice adónde lleva y cuenta las estrellas de esperar', () => {
  const casos = [
    [conVentas(primerLujo()), /Cerrar el restaurante y abrir una tienda/, /Vas a abrir una tienda de barrio/],
    [conVentas(otroLujo()), /Abrir un nuevo negocio/, /eliges si vuelves a la hostelería/],
    [conVentas(supermercado()), /Abrir un nuevo negocio/, /eliges si vuelves a la hostelería/],
  ];
  for (const [e, boton, nota] of casos) {
    const html = renderPestana('misiones', e, null, null, {});
    const claro = texto(html);
    assert.match(claro, boton);
    assert.match(claro, nota);
    assert.match(html, /data-accion="prestigiar"/);
    assert.doesNotMatch(html, /undefined|NaN|\[object/);
    for (const dias of DIAS_DE_ESPERA) assert.match(claro, new RegExp(`${dias} días más: 🌟 \\d+`), `${dias} días`);
  }
});

test('antes del último nivel, la pestaña Misiones no promete un bar y dice lo que de verdad toca', () => {
  const resto = renderPestana('misiones', irALocal(nuevo(), { linea: 'restaurante', categoria: 2 }), null, null, {});
  const claro = texto(resto);
  assert.match(claro, /podrás cerrar el restaurante y abrir una tienda/);
  assert.doesNotMatch(claro, /desde un bar/);
  assert.doesNotMatch(resto, /undefined|NaN/);
  // Con el comercio ya hecho (o dentro del comercio) se elegirá.
  const hecho = irALocal(nuevo(), { linea: 'restaurante', categoria: 2 });
  mio(hecho).historial = [{ linea: 'comercio', categoria: 3, clientes: 1, ingresos: 1, invertido: 0, estrellas: 9 }];
  assert.match(texto(renderPestana('misiones', hecho, null, null, {})), /elegir entre volver a la hostelería/);
  const enTienda = texto(renderPestana('misiones', irALocal(nuevo(), { linea: 'comercio', categoria: 1 }), null, null, {}));
  assert.match(enTienda, /elegir entre volver a la hostelería/);
  assert.doesNotMatch(enTienda, /undefined|NaN|bar\b/);
});

// ---------- Mejoras de prestigio, franjas y novedades ----------

test('las mejoras de prestigio usan los nombres de la línea del local', () => {
  // Desde la 0.41.0 no están en la pestaña Misiones, sino en el árbol de habilidades (js/ui/arbol.js).
  const tienda = htmlMapa(modeloArbol(mio(supermercado())), 'propinas');
  const bar = htmlMapa(modeloArbol(mio(nuevo())), 'propinas');
  assert.match(tienda, /Clientes generosos/);
  assert.match(tienda, /Agenda de contactos/);
  assert.doesNotMatch(tienda, /Propinas|Recetario de la familia/);
  assert.match(bar, /Propinas/);
  assert.match(bar, /Recetario de la familia/);
  assert.doesNotMatch(bar, /Clientes generosos/);
  for (const id of IDS_MEJORAS_PRESTIGIO) {
    for (const linea of ['restaurante', 'comercio']) {
      const t = textosMejoraPrestigio(id, linea);
      assert.ok(t.nombre && t.descripcion && t.icono, `${id} ${linea}`);
    }
  }
  // El valor de cada nivel: sin bares ni guisos en una tienda.
  for (const id of IDS_MEJORAS_PRESTIGIO) {
    for (const v of [0, 5, 20]) {
      assert.doesNotMatch(textoValorPrestigio(id, v, 'comercio'), /undefined|NaN|lentejas|bar\b|recetas/i, id);
      assert.doesNotMatch(textoValorPrestigio(id, v, 'restaurante'), /undefined|NaN/, id);
    }
  }
  assert.equal(textoValorPrestigio('recetario', 20), 'recetas −20 % y abres con el guiso de lentejas'); // el restaurante, como siempre
});

test('las franjas del reloj: nombres de tienda en un comercio y los de siempre en un restaurante', () => {
  const franjas = new Set();
  for (let min = 0; min < 24 * 60; min += 15) franjas.add(franjaDeMinuto(min));
  const r = mio(nuevo());
  const c = mio(terminarLinea(nuevo(), { linea: 'comercio', yaComercio: false }));
  for (const f of franjas) {
    assert.equal(nombreFranja(f, r), T.franjas[f]);
    assert.ok(nombreFranja(f, c), f);
    assert.doesNotMatch(nombreFranja(f, c), /undefined|Comidas|Meriendas|Cenas|Desayunos/, f);
  }
  assert.equal(nombreFranja('comida', 'comercio'), '🛒 Mediodía');
  assert.equal(nombreFranja('comida', 'restaurante'), '🍽️ Comidas');
  assert.equal(new Set([...franjas].map((f) => nombreFranja(f, 'comercio'))).size, franjas.size); // ninguna se repite
});

test('«un» y «una»: la categoría con artículo, en las nueve', () => {
  const esperado = {
    bar: ['el bar de barrio', 'un bar de barrio'], casa_comidas: ['la casa de comidas', 'una casa de comidas'],
    marisqueria: ['la marisquería', 'una marisquería'], autor: ['la cocina de autor', 'una cocina de autor'],
    lujo: ['el restaurante de lujo', 'un restaurante de lujo'], tienda: ['la tienda de barrio', 'una tienda de barrio'],
    mercadillo: ['el mercadillo', 'un mercadillo'], tienda_grande: ['la tienda grande', 'una tienda grande'],
    supermercado: ['el supermercado', 'un supermercado'],
  };
  let vistas = 0;
  for (const linea of ['restaurante', 'comercio']) {
    for (const c of datosNegocio({ linea }).categorias) {
      assert.deepEqual([categoriaConArticulo(c), categoriaConArticulo(c, { indefinido: true })], esperado[c.id], c.id);
      vistas += 1;
    }
  }
  assert.equal(vistas, 9);
  // El mensaje de éxito al prestigiar: la tienda, no «un tienda».
  assert.match(T.prestigio.exito(9, categoriaConArticulo(datosNegocio({ linea: 'comercio' }).categorias[0])), /vuelves a empezar en la tienda de barrio\.$/);
  assert.match(T.prestigio.exito(1, categoriaConArticulo(datosNegocio({ linea: 'restaurante' }).categorias[0])), /1 estrella de prestigio y vuelves a empezar en el bar de barrio\.$/);
});

test('las novedades de cambiar de línea llevan el icono de la línea nueva', () => {
  const e = nuevo();
  const restoATienda = { tipo: 'prestigio', local: 0, id: 'comercio', de: 'restaurante', nivel: 1, intervalo: 5 };
  const tiendaARestaurante = { tipo: 'prestigio', local: 0, id: 'restaurante', de: 'comercio', nivel: 2, intervalo: 6 };
  const mismaLinea = { tipo: 'prestigio', local: 0, id: 'restaurante', nivel: 2, intervalo: 7 };
  const bot = { tipo: 'linea', local: 0, id: 'comercio', antes: 'Casa Paqui', nombre: 'Ultramarinos Remedios', intervalo: 8 };
  assert.equal(iconoNovedad(restoATienda), '🛒');
  assert.equal(iconoNovedad(tiendaARestaurante), '🍽️');
  assert.equal(iconoNovedad(mismaLinea), '');
  assert.equal(iconoNovedad(bot), '🛒');
  assert.equal(iconoNovedad({ tipo: 'mejora', id: 'rotulo' }), '');
  assert.equal(iconoNovedad(undefined), '');
  assert.match(textoNovedad(e, restoATienda), /cierra su restaurante de lujo y abre una tienda de barrio 🏪/);
  assert.match(textoNovedad(e, tiendaARestaurante), /cierra su supermercado y abre un bar de barrio 🍺/);
  assert.doesNotMatch(textoNovedad(e, mismaLinea), /cierra su/);
});

test('esperar días da lo mismo en la pestaña Misiones que en la pantalla', () => {
  const e = conVentas(otroLujo());
  const l = mio(e);
  const m = modeloPasoALinea({ origen: l, destino: destinoPrestigio(l) });
  assert.deepEqual(esperaEstrellas(l), m.estrellas.espera);
  assert.deepEqual(esperaEstrellas(mio(nuevo())), []); // sin ventas, nada que comparar
});
