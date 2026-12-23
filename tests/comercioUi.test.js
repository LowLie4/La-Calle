// Interfaz del comercio, fase C3 (js/ui/negocio.js, escena.js, modeloComercio.js, paneles.js, textosResenas.js, textosEventos.js,
// tutorial.js y pasoALinea.js). Todo son funciones de texto y de datos, sin navegador: las pestañas devuelven HTML en cadena.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearEstado, avanzar, statsIniciales } from '../js/sim/estado.js';
import { crearLocal, estadisticasLocal } from '../js/sim/local.js';
import { insertarObjeto, autocolocar } from '../js/sim/plano.js';
import { EPOCA_MS, INTERVALOS_POR_DIA } from '../js/sim/tiempo.js';
import { irALocal, llenarExistencias } from '../js/dev/herramientas.js';
import { datosNegocio } from '../js/sim/datos/negocios.js';
import { OBJETOS } from '../js/sim/datos/objetos.js';
import { SECCIONES, IDS_SECCIONES } from '../js/sim/datos/comercio/productos.js';
import { EVENTOS, IDS_EVENTOS } from '../js/sim/datos/eventos.js';
import { estrellasPorPrestigio } from '../js/sim/prestigio.js';
import { TOPE_VUELTA } from '../js/sim/datos/prestigio.js';
import { T } from '../js/textos.js';
import {
  renderPestana, renderPestanas, filtrosDeTienda, filtroInicialDe, filaResena, seccionSeguridad, textoNovedad, FILTROS_TIENDA, PESTANAS,
} from '../js/ui/paneles.js';
import { textosDe, idLinea, nombrePestana, datosMejora } from '../js/ui/negocio.js';
import { escenaDe, escenaCalleDe } from '../js/ui/escena.js';
import {
  modeloSurtido, modeloLocalComercio, existenciasSeccion, horaCamion, seccionMasEchada, articuloEnFiltroComercio, UMBRAL_AVISO_EXISTENCIAS,
} from '../js/ui/modeloComercio.js';
import {
  FRASES, FRASES_COMERCIO, FRASES_NORMAL_COMERCIO, CORTAS_COMERCIO, NOMBRES, textoResena, textoCorto, resenaBreve, autorResena,
  nombreCausa, iconoCausa, CONSEJOS_COMERCIO,
} from '../js/ui/textosResenas.js';
import { tarjetaEvento, nombreEvento, comoTeAfecta, textoInicioDia, eventosAusencia } from '../js/ui/textosEventos.js';
import { momentosDestacados } from '../js/ui/resumenAusencia.js';
import {
  PASOS, PASOS_COMERCIO, CLAVE_TUTORIAL, CLAVE_TUTORIAL_COMERCIO, PERFIL_RESTAURANTE, PERFIL_COMERCIO, PERFIL_COMERCIO_PRUEBA,
  perfilTutorial, calcularProgreso, progresoNuevo, progresoInicial, leerProgreso, guardarProgreso,
} from '../js/ui/tutorial.js';
import {
  modeloPasoALinea, htmlPasoALinea, estrellasEsperando, ingresosPorDia, DIAS_DE_ESPERA,
} from '../js/ui/pasoALinea.js';

const AHORA = EPOCA_MS + 400 * 24 * 3600 * 1000 + 13 * 3600 * 1000;
const PESTANAS_PANEL = ['mobiliario', 'personal', 'menu', 'fachada', 'local', 'calle', 'misiones', 'opiniones'];
const CATEGORIAS_COMERCIO = [0, 1, 2, 3];
const mio = (e) => e.locales[e.jugador];
const texto = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const base = () => crearEstado({ semilla: 11, nombre: 'Casa Lola', ahoraMs: AHORA });
/** Una tienda de la categoría dada, con dos días de partida para que haya ventas y reseñas. */
function tienda(categoria, { todoConstruido = false, dias = 2 } = {}) {
  const e = irALocal(base(), { linea: 'comercio', categoria, todoConstruido });
  return dias > 0 ? avanzar(e, e.intervalo + INTERVALOS_POR_DIA * dias).estado : e;
}
const restaurante = (categoria = 0) => irALocal(base(), { linea: 'restaurante', categoria });
const opcionesCalle = { enLinea: false, miembros: [], ahora: 1 };
/** Un local de otra persona en la calle (con sus estadísticas, como los de una partida de verdad). */
function vecino(estado, nombre, linea = 'restaurante') {
  const l = crearLocal(nombre, 0, linea);
  l.stats = statsIniciales(estado.intervalo);
  estado.locales.push(l);
  return estado.locales.length - 1;
}

// ---------- Textos de todas las pestañas ----------

test('las ocho pestañas de una tienda no dicen undefined, NaN ni [object] en ninguna categoría ni filtro', () => {
  for (const categoria of CATEGORIAS_COMERCIO) {
    for (const todoConstruido of [false, true]) {
      const e = tienda(categoria, { todoConstruido });
      const l = mio(e);
      for (const id of PESTANAS_PANEL) {
        const filtros = id === 'mobiliario' ? filtrosDeTienda(l).map((f) => f.id) : [undefined];
        for (const filtro of filtros) {
          const html = renderPestana(id, e, null, null, opcionesCalle, filtro);
          assert.ok(html.length > 50, `${id}/${filtro}`);
          assert.doesNotMatch(html, /undefined|NaN|\[object/, `categoría ${categoria}, pestaña ${id}, filtro ${filtro}`);
        }
      }
    }
  }
});

test('en una tienda ninguna pestaña habla de camareros, cocineros, recetas, platos ni mesas del restaurante', () => {
  // Se salvan: «Mesa de bazar» (un mueble de tienda), el «Recetario» del árbol de prestigio y los iconos del logo.
  const prohibidas = /camarer|cociner|restaurante|\bplatos?\b|\bmesas?\b(?! de bazar)|comensal/i;
  for (const categoria of CATEGORIAS_COMERCIO) {
    const e = tienda(categoria, { todoConstruido: true });
    for (const id of PESTANAS_PANEL) {
      const filtros = id === 'mobiliario' ? filtrosDeTienda(mio(e)).map((f) => f.id).filter((f) => f !== 'estilo') : [undefined]; // Aspecto lleva el catálogo del logo
      for (const filtro of filtros) {
        const t = texto(renderPestana(id, e, null, null, opcionesCalle, filtro));
        assert.doesNotMatch(t, prohibidas, `categoría ${categoria}, pestaña ${id}, filtro ${filtro}`);
      }
    }
  }
});

test('las pestañas de una tienda se llaman Muebles y Surtido y las demás, como siempre', () => {
  assert.equal(nombrePestana('mobiliario', 'comercio'), 'Muebles');
  assert.equal(nombrePestana('menu', 'comercio'), 'Surtido');
  assert.equal(nombrePestana('personal', 'comercio'), T.pestanas.personal);
  assert.equal(nombrePestana('mobiliario', 'restaurante'), 'Tienda');
  assert.equal(nombrePestana('menu', 'restaurante'), 'Menú');
  const barra = renderPestanas('menu', {}, {}, [], 'comercio');
  assert.match(barra, /Muebles/);
  assert.match(barra, /Surtido/);
  assert.match(barra, /data-corto="Equipo"/);
  for (const id of PESTANAS) assert.match(barra, new RegExp(`data-pestana="${id}"`)); // las teclas y los ids no cambian
  assert.equal(renderPestanas('menu'), renderPestanas('menu', {}, {}, [], 'restaurante')); // sin línea, el restaurante
});

test('Muebles: los nueve filtros de la tienda y qué muestra cada uno con los tipos reales', () => {
  const l = mio(tienda(0, { dias: 0 }));
  const filtros = filtrosDeTienda(l);
  assert.deepEqual(filtros.map((f) => f.id), ['venta', 'cajas', 'trastienda', 'acera', 'decoracion', 'obras', 'equipo', 'estilo', 'almacen']);
  assert.deepEqual(filtros.map((f) => f.nombre), ['Venta', 'Cajas', 'Trastienda', 'Acera', 'Decoración', 'Obras', 'Equipo', 'Aspecto', 'Almacén']);
  assert.equal(filtroInicialDe(l), 'venta');
  assert.equal(filtroInicialDe(mio(restaurante())), 'sala');
  assert.deepEqual(filtrosDeTienda(mio(restaurante())), FILTROS_TIENDA);
  const ids = datosNegocio(l).idsObjetos;
  const en = (f) => ids.filter((id) => articuloEnFiltroComercio(OBJETOS[id], f));
  assert.ok(en('venta').includes('estanteria') && en('venta').includes('nevera') && en('venta').includes('mesa_bazar'));
  assert.deepEqual(en('cajas'), ['caja', 'caja_rapida', 'caja_auto']);
  assert.deepEqual(en('trastienda'), ['estanteria_almacen', 'camara_fria']);
  assert.ok(en('acera').includes('puesto_fruta') && en('acera').includes('puesto_ropa'));
  assert.ok(en('decoracion').includes('cartel_ofertas') && !en('decoracion').includes('estanteria'));
  // Todo lo que se vende en la tienda cae en algún filtro de artículos.
  for (const id of ids) assert.ok(['venta', 'cajas', 'trastienda', 'acera', 'decoracion'].some((f) => en(f).includes(id)), id);
});

test('Muebles: cada filtro de artículos enseña sus tarjetas y el Almacén solo sale si hay algo guardado', () => {
  const e = tienda(0, { dias: 0 });
  assert.match(renderPestana('mobiliario', e, null, null, {}, 'venta'), /data-objeto="estanteria"/);
  assert.match(renderPestana('mobiliario', e, null, null, {}, 'cajas'), /data-objeto="caja"/);
  assert.match(renderPestana('mobiliario', e, null, null, {}, 'trastienda'), /data-objeto="estanteria_almacen"/);
  assert.match(renderPestana('mobiliario', e, null, null, {}, 'acera'), /data-objeto="puesto_fruta"/);
  assert.match(renderPestana('mobiliario', e, null, null, {}, 'acera'), /Necesitas<\/small><b>Permiso/); // sin el permiso de la acera
  assert.match(renderPestana('mobiliario', e, null, null, {}, 'obras'), /Ampliar la tienda/);
  assert.match(renderPestana('mobiliario', e, null, null, {}, 'equipo'), /Escáneres/);
  assert.match(renderPestana('mobiliario', e, null, null, {}, 'estilo'), /Uniforme de cajero/);
  assert.doesNotMatch(renderPestana('mobiliario', e, null, null, {}, 'venta'), /data-filtro="almacen"/);
  // Con un filtro de restaurante (el que había abierto antes de cambiar de local) se abre la venta.
  assert.match(renderPestana('mobiliario', e, null, null, {}, 'sala'), /aria-pressed="true"[^>]*>\s*<span aria-hidden="true">🥫/);
  const guardada = structuredClone(e);
  mio(guardada).almacen.estanteria = 1;
  assert.match(renderPestana('mobiliario', guardada, null, null, {}, 'venta'), /data-filtro="almacen"/);
  assert.match(renderPestana('mobiliario', guardada, null, null, {}, 'almacen'), /data-almacen="estanteria"/);
});

test('Personal: cajeros, reponedores y jefe de tienda, con su sueldo', () => {
  const t = texto(renderPestana('personal', tienda(2), null, null, {}));
  for (const palabra of ['Cajeros', 'Reponedores', 'Jefe de tienda', 'Sueldo']) assert.match(t, new RegExp(palabra));
  assert.doesNotMatch(t, /Camareros|Cocineros|Friegaplatos/);
});

test('las mejoras compartidas con el restaurante se llaman de otra forma en una tienda', () => {
  const e = tienda(0, { dias: 0 });
  assert.equal(datosMejora('ampliacion', mio(e)).nombre, 'Ampliar la tienda');
  assert.equal(datosMejora('terraza', mio(e)).nombre, 'Permiso de puesto en la acera');
  assert.equal(datosMejora('ampliacion', mio(restaurante())).nombre, 'Ampliar el local');
  assert.match(renderPestana('mobiliario', e, null, null, {}, 'obras'), /Permiso de puesto en la acera/);
  assert.match(renderPestana('mobiliario', restaurante(), null, null, {}, 'obras'), /Permiso de terraza/);
});

// ---------- Surtido ----------

test('Surtido: seis secciones con su barra de existencias, y 📦 si queda menos del 15 %', () => {
  const e = tienda(1, { todoConstruido: true, dias: 0 });
  const l = mio(e);
  const stats = estadisticasLocal(l);
  const modelo = modeloSurtido(l, stats, e.intervalo);
  assert.deepEqual(modelo.map((s) => s.id), IDS_SECCIONES);
  const alimentacion = modelo.find((s) => s.id === 'basicos');
  assert.ok(alimentacion.capacidad > 0);
  // Llena: sin aviso.
  l.existencias.basicos = alimentacion.capacidad;
  assert.equal(existenciasSeccion(l, stats.analisis, 'basicos').vacia, false);
  // Justo por encima y por debajo del umbral.
  l.existencias.basicos = alimentacion.capacidad * (UMBRAL_AVISO_EXISTENCIAS + 0.02);
  assert.equal(existenciasSeccion(l, stats.analisis, 'basicos').vacia, false);
  l.existencias.basicos = alimentacion.capacidad * (UMBRAL_AVISO_EXISTENCIAS - 0.02);
  const vacia = existenciasSeccion(l, stats.analisis, 'basicos');
  assert.equal(vacia.vacia, true);
  assert.ok(vacia.pct >= 0 && vacia.pct < 15);
  const html = renderPestana('menu', e, null, null, {});
  assert.match(html, /aviso-existencias/);
  assert.match(html, /📦/);
  assert.match(html, /role="progressbar"/);
  // Una sección sin ningún mueble no tiene barra y lo dice.
  const sinMueble = modelo.find((s) => s.sinMueble);
  if (sinMueble) assert.match(texto(html), new RegExp(`No tienes ningún mueble de ${SECCIONES[sinMueble.id].nombre.toLowerCase()}`));
});

test('Surtido: los productos fichados llevan margen y los demás, «Fichar proveedor» con lo que piden', () => {
  const e = tienda(0, { dias: 0 });
  const html = renderPestana('menu', e, null, null, {});
  assert.match(html, /data-alternar="pan_barra"/);
  assert.match(html, /data-precio="pan_barra"/);
  assert.match(html, /margen \d+ %/);
  assert.match(html, /data-accion="investigarPlato"/);
  assert.match(html, /Fichar proveedor/);
  assert.match(texto(html), /Para fichar a este proveedor necesitas un mueble de/);
  // Las cámaras frías de Queso y embutido.
  assert.match(texto(html), /1 × cámara fría|cámara fría/);
  const modelo = modeloSurtido(mio(e), estadisticasLocal(mio(e)), e.intervalo);
  for (const s of modelo) for (const p of [...s.aLaVenta, ...s.porFichar]) {
    assert.ok(Number.isFinite(p.precio) && Number.isFinite(p.margenPct) && Number.isFinite(p.sugerido), p.id);
  }
  // Sin ningún producto a la venta, avisa.
  const vacio = structuredClone(e);
  for (const id of Object.keys(mio(vacio).platos)) mio(vacio).platos[id].activo = false;
  assert.match(renderPestana('menu', vacio, null, null, {}), /No tienes ningún producto a la venta/);
});

test('Surtido: el consejo de una sección vacía dice la hora del camión', () => {
  const e = tienda(0, { dias: 0 });
  const l = mio(e);
  l.reservas = 0;
  l.existencias.basicos = 0;
  const modelo = modeloSurtido(l, estadisticasLocal(l), e.intervalo);
  const alimentacion = modelo.find((s) => s.id === 'basicos');
  assert.match(alimentacion.consejo, /próximo camión llega a las \d\d:\d\d/);
});

// ---------- Local ----------

test('Local: límites, qué frena, próximo camión y lo que se encuentra', () => {
  const e = tienda(1, { todoConstruido: true });
  const l = mio(e);
  const stats = estadisticasLocal(l);
  const m = modeloLocalComercio(e, l, stats);
  assert.deepEqual(m.limites.map((x) => x.id), ['cajas', 'pasillos', 'reposicion', 'trastienda']);
  assert.ok(m.limites.every((x) => Number.isFinite(x.valor)));
  assert.equal(m.limites.filter((x) => x.frena).length >= 1, true);
  assert.match(m.camion, /^\d\d:\d\d$/);
  assert.ok(m.camionesAlDia >= 1);
  assert.ok(m.secciones.length > 0);
  const t = texto(renderPestana('local', e, null, null, {}));
  for (const palabra of ['Cajas', 'Pasillos', 'Reposición', 'Trastienda', 'te frena', 'Próximo camión a las', 'Lo que más te frena ahora', 'Lo que se encuentra']) {
    assert.match(t, new RegExp(palabra), palabra);
  }
  assert.doesNotMatch(t, /Mesas|Fogones|fregader/i);
});

test('el primer camión llega a las 06:00 y con más repartos hay uno cada pocas horas', () => {
  const e = irALocal(base(), { linea: 'comercio', categoria: 0 });
  const l = mio(e);
  assert.equal(horaCamion(l, 0), '06:00');
  l.niveles.reparto = 1;
  assert.equal(horaCamion(l, 0), '06:00');
  assert.equal(horaCamion(l, 73), '18:00');
});

test('Local: lo que se encuentra sale de lo pedido y lo vendido, y sin ventas dice que no hay datos', () => {
  const e = irALocal(base(), { linea: 'comercio', categoria: 0 });
  let l = mio(e);
  let m = modeloLocalComercio(e, l, estadisticasLocal(l));
  assert.equal(m.encontrado.hoy, null);
  assert.match(texto(renderPestana('local', e, null, null, {})), /Aún no hay ventas/);
  l.stats.hoy.pedidas = 200;
  l.stats.hoy.vendidas = 150;
  l.stats.ayer = { ...l.stats.hoy, pedidas: 100, vendidas: 80, clientes: 10, perdidos: 0, ingresos: 1000, gastos: 0, sumaValoraciones: 40 };
  l.records.mejorSurtido = 91.4;
  m = modeloLocalComercio(e, l, estadisticasLocal(l));
  assert.deepEqual(m.encontrado, { hoy: 75, ayer: 80, record: 91 });
  assert.match(texto(renderPestana('local', e, null, null, {})), /Hoy se ha encontrado 75 %/);
});

// ---------- Calle, sabotajes y visitas ----------

test('un comercio no tiene sección de Seguridad ni botón de bromas, ni como vecino ni como jugador', () => {
  const e = tienda(0, { dias: 0 });
  e.barrio.sabotaje = { activo: true, cambio: null };
  assert.equal(seccionSeguridad(e, mio(e), { enLinea: true }), '');
  assert.doesNotMatch(renderPestana('local', e, null, null, { enLinea: true }), /class="seguridad"/);
  // Un restaurante sí la tiene (la regla de la calle activa los sabotajes).
  const r = restaurante();
  r.barrio.sabotaje = { activo: true, cambio: null };
  assert.match(seccionSeguridad(r, mio(r), { enLinea: true }), /class="seguridad"/);
  // Un restaurante con un vecino comercio en la calle: botón de broma para el restaurante vecino, no para el comercio.
  const calle = restaurante();
  calle.barrio.sabotaje = { activo: true, cambio: null };
  const kRestaurante = vecino(calle, 'Bar vecino');
  const kTienda = vecino(calle, 'Tienda vecina', 'comercio');
  const html = renderPestana('calle', calle, null, null, { enLinea: true, miembros: [], ahora: 1 });
  assert.match(html, new RegExp(`data-broma="${kRestaurante}"`));
  assert.doesNotMatch(html, new RegExp(`data-broma="${kTienda}"`));
  assert.match(html, /linea-negocio/); // la tienda vecina enseña su línea
  assert.doesNotMatch(renderPestana('calle', restaurante(), null, null, opcionesCalle), /linea-negocio/);
  // Y si el jugador es el comercio, tampoco gasta bromas a nadie.
  const yo = tienda(0, { dias: 0 });
  yo.barrio.sabotaje = { activo: true, cambio: null };
  vecino(yo, 'Bar vecino');
  assert.doesNotMatch(renderPestana('calle', yo, null, null, { enLinea: true, miembros: [], ahora: 1 }), /data-broma=/);
});

test('las novedades de la calle hablan de tiendas cuando el vecino lo es', () => {
  const e = restaurante();
  const k = vecino(e, 'La Esquina', 'comercio');
  assert.match(textoNovedad(e, { tipo: 'mejora', local: k, id: 'terraza', nivel: 1 }), /puestos a la acera/);
  assert.match(textoNovedad(e, { tipo: 'mejora', local: k, id: 'ampliacion', nivel: 1 }), /ha ampliado la tienda/);
  assert.match(textoNovedad(e, { tipo: 'mejora', local: k, id: 'cajero', nivel: 2 }), /cajeros/i);
  assert.match(textoNovedad(e, { tipo: 'receta', local: k, id: 'pasta_arroz' }), /ficha a un proveedor nuevo: pasta y arroz/);
  assert.match(textoNovedad(e, { tipo: 'mejora', local: e.jugador, id: 'terraza', nivel: 1 }), /mesas a la acera/); // el restaurante, igual que siempre
});

// ---------- Reseñas ----------

test('las reseñas de una tienda: 20 frases por causa y 5 por sección de surtido', () => {
  for (const causa of ['precio', 'espera', 'agobio', 'calidad', 'gracia', 'todoBien']) {
    assert.equal(FRASES_COMERCIO[causa].length, 20, causa);
    assert.equal(new Set(FRASES_COMERCIO[causa]).size, 20, `${causa}: frases repetidas`);
  }
  for (const s of IDS_SECCIONES) {
    assert.equal(FRASES_COMERCIO.surtido[s].length, 5, s);
    assert.equal(new Set(FRASES_COMERCIO.surtido[s]).size, 5, s);
  }
  assert.ok(FRASES_COMERCIO.surtido.general.length >= 5);
  assert.ok(FRASES_NORMAL_COMERCIO.length >= 10);
  for (const lista of Object.values(CORTAS_COMERCIO)) assert.ok(lista.length >= 5);
  // Los autores son los mismos que los del restaurante y las frases del restaurante no cambian.
  assert.ok(NOMBRES.length >= 50);
  assert.equal(FRASES.espera.length, 20);
});

test('todas las frases de reseña de una tienda se resuelven con texto, sin undefined ni NaN', () => {
  const causas = ['precio', 'surtido', 'espera', 'agobio', 'calidad', 'gracia', 'todoBien'];
  for (const causa of causas) {
    for (const seccion of [undefined, ...IDS_SECCIONES, 'inventada']) {
      for (let frase = 0; frase < 25; frase++) {
        for (const estrellas of [1, 3, 5]) {
          const r = { causa, estrellas, frase, autor: frase * 7, seccion };
          for (const linea of ['comercio', 'restaurante']) {
            const t = textoResena(r, linea);
            assert.ok(typeof t === 'string' && t.length > 5, `${causa}/${seccion}/${frase}`);
            assert.doesNotMatch(t, /undefined|NaN/);
            assert.ok(textoCorto(r, linea).length > 1);
            assert.match(resenaBreve(r, linea), /^⭐/);
          }
        }
      }
      assert.ok(autorResena({ autor: 3 }).length > 2);
    }
  }
});

test('la reseña de surtido de una sección usa las frases de esa sección y las demás causas no mezclan', () => {
  for (const s of IDS_SECCIONES) {
    for (let frase = 0; frase < 5; frase++) {
      const t = textoResena({ causa: 'surtido', estrellas: 2, frase, autor: 1, seccion: s }, 'comercio');
      assert.ok(FRASES_COMERCIO.surtido[s].includes(t), `${s}/${frase}`);
    }
  }
  // Una sin sección usa el banco general; una «todo bien» de 3 estrellas o menos, el normal.
  assert.ok(FRASES_COMERCIO.surtido.general.includes(textoResena({ causa: 'surtido', estrellas: 2, frase: 0, autor: 1 }, 'comercio')));
  assert.ok(FRASES_NORMAL_COMERCIO.includes(textoResena({ causa: 'todoBien', estrellas: 3, frase: 0, autor: 1 }, 'comercio')));
  // Un evento de calle (autor múltiplo de 3) la precede con una frase de tienda.
  const conEvento = textoResena({ causa: 'espera', estrellas: 2, frase: 0, autor: 0, evento: 'lluvia' }, 'comercio');
  assert.match(conEvento, /lluvia|chaparrón/);
  // Sin línea, el restaurante: el texto de siempre.
  assert.equal(textoResena({ causa: 'espera', estrellas: 2, frase: 0, autor: 1 }), FRASES.espera[0]);
  assert.equal(resenaBreve({ estrellas: 2, causa: 'espera', frase: 0, autor: 0 }), '⭐⭐ Tardaron mucho');
});

test('Opiniones de una tienda: causas con nombre de tienda, la sección que más echan en falta y consejos', () => {
  assert.equal(nombreCausa('espera', 'comercio'), 'Cola');
  assert.equal(nombreCausa('espera', 'restaurante'), 'Espera');
  assert.equal(nombreCausa('espera'), 'Espera');
  assert.equal(iconoCausa('calidad', 'comercio'), '🥬');
  const rs = [
    { causa: 'surtido', seccion: 'frescos' }, { causa: 'surtido', seccion: 'frescos' }, { causa: 'surtido', seccion: 'bazar' },
    { causa: 'precio', seccion: 'bazar' }, { causa: 'surtido' },
  ];
  assert.deepEqual(seccionMasEchada(rs), { id: 'frescos', nombre: 'Frescos', icono: '🥬', n: 2 });
  assert.equal(seccionMasEchada([]), null);
  for (const c of ['precio', 'surtido', 'espera', 'agobio', 'calidad']) assert.ok(CONSEJOS_COMERCIO[c](40).length > 10, c);
  assert.match(CONSEJOS_COMERCIO.surtido(40, '🧊 congelados'), /sobre todo en 🧊 congelados/);
  const e = tienda(0);
  const t = texto(renderPestana('opiniones', e, null, null, {}));
  assert.match(t, /Cola|Surtido|Género|Pasillos/);
  assert.doesNotMatch(t, /Limpieza|Espera \d/);
  // La fila de una reseña de surtido enseña de qué sección.
  assert.match(filaResena({ causa: 'surtido', seccion: 'hogar', estrellas: 2, frase: 0, autor: 0 }, 'comercio'), /🧻 Hogar/);
  assert.doesNotMatch(filaResena({ causa: 'surtido', seccion: 'hogar', estrellas: 2, frase: 0, autor: 0 }), /🧻/);
});

// ---------- Eventos ----------

test('cada evento tiene su versión de tienda y el crítico pasa a ser la prensa del barrio', () => {
  const e = tienda(0, { todoConstruido: true, dias: 0 });
  for (const id of IDS_EVENTOS) {
    e.barrio.evento = { id, proximo: null };
    const t = tarjetaEvento(e);
    assert.ok(t.nombre && t.descripcion && t.consejo, id);
    assert.doesNotMatch(`${t.nombre}${t.descripcion}${t.consejo}`, /undefined|NaN/);
    assert.doesNotMatch(`${t.descripcion} ${t.consejo}`, /camarer|cociner|comensal|fregader|crítico/i, id);
    assert.equal(typeof comoTeAfecta(id, mio(e)) === 'string' || comoTeAfecta(id, mio(e)) === null, true);
  }
  e.barrio.evento = { id: 'critico', proximo: 'sanidad' };
  assert.equal(tarjetaEvento(e).nombre, 'Prensa del barrio');
  assert.equal(nombreEvento('critico', 'comercio'), '🧐 Prensa del barrio');
  assert.equal(nombreEvento('critico'), `🧐 ${EVENTOS.critico.nombre}`);
  assert.match(tarjetaEvento(e).manana, /Inspección de sanidad/);
  assert.match(textoInicioDia(e), /Prensa del barrio/);
  for (const id of ['futbol', 'lluvia', 'sanidad', 'calor', 'critico']) assert.ok(comoTeAfecta(id, mio(e)).length > 10, id);
  // El restaurante conserva sus textos.
  const r = restaurante();
  r.barrio.evento = { id: 'critico', proximo: null };
  assert.equal(tarjetaEvento(r).nombre, EVENTOS.critico.nombre);
  assert.equal(tarjetaEvento(r).descripcion, EVENTOS.critico.descripcion);
});

test('«Mientras no estabas» de una tienda habla de unidades vendidas y de la prensa', () => {
  const antes = tienda(0, { dias: 0 });
  const despues = structuredClone(antes);
  const resumen = {
    porHora: [], platos: { pan_barra: 12 }, diarias: [], resenas: { total: 1, sumaEstrellas: 2, mejor: { estrellas: 2, causa: 'espera', frase: 0, autor: 0 }, peor: { estrellas: 2, causa: 'espera', frase: 0, autor: 0 } },
    eventos: [{ dia: 1, id: 'critico', clientes: 20, neto: 5000 }],
  };
  const t = momentosDestacados(antes, despues, resumen).join('\n');
  assert.match(t, /Lo más vendido: Pan de barra \(12 unidades\)/);
  assert.match(t, /Prensa del barrio/);
  assert.match(t, /Tres cajas y una abierta|Cola eterna|[Cc]aja/);
  assert.doesNotMatch(t, /raciones|crítico/i);
  assert.equal(eventosAusencia({ eventos: [] }, despues).length, 0);
});

// ---------- Escena ----------

test('escenaDe: el restaurante igual que antes y la tienda con cajeros, reponedores y baldas', () => {
  // Restaurante: lo que hacía app.js (camareros = 1 + nivel con mesas usables, tope 6; manteles si los hay).
  const r = restaurante();
  const lr = mio(r);
  lr.niveles.camarero = 3;
  lr.niveles.manteles = 1;
  const sr = estadisticasLocal(lr);
  const er = escenaDe(lr, sr);
  assert.equal(er.linea, 'restaurante');
  assert.equal(er.camareros, Math.min(6, sr.analisis.mesas.some((m) => m.usable) ? 1 + lr.niveles.camarero : 0));
  assert.equal(er.manteles, true);
  assert.equal(er.cocineros, sr.cocineros ?? 0);
  lr.niveles.camarero = 20;
  assert.equal(escenaDe(lr, estadisticasLocal(lr)).camareros, 6);
  assert.deepEqual(Object.keys(er).sort(), ['camareros', 'cocineros', 'linea', 'manteles']);
  // Tienda: sin camareros ni cocineros; cajeros y reponedores contratados; baldas de 0 a 1.
  const t = irALocal(base(), { linea: 'comercio', categoria: 1, todoConstruido: true });
  const lt = mio(t);
  lt.niveles.reponedor = 2;
  llenarExistencias(lt, 0.5);
  const st = estadisticasLocal(lt);
  const et = escenaDe(lt, st);
  assert.equal(et.linea, 'comercio');
  assert.equal(et.camareros, 0);
  assert.equal(et.cocineros, 0);
  assert.equal(et.manteles, false);
  assert.equal(et.reponedores, 2);
  assert.equal(et.cajeros, st.cajasAtendidas);
  assert.deepEqual(Object.keys(et.llenado), IDS_SECCIONES);
  for (const v of Object.values(et.llenado)) assert.ok(v >= 0 && v <= 1);
  assert.ok(et.reservas >= 0 && et.reservas <= 1);
  // La calle: la línea y, de la tienda, cuánto género hay.
  assert.deepEqual(escenaCalleDe(lr, sr), { linea: 'restaurante', mesas: sr.mesas, terrazaMesas: sr.analisis.colocados.mesa_terraza ?? 0 });
  const ct = escenaCalleDe(lt, st);
  assert.equal(ct.linea, 'comercio');
  assert.equal(ct.mesas, 0);
  assert.ok(ct.llenado >= 0 && ct.llenado <= 1);
  // Cada categoría de tienda y un local sin existencias: nada de NaN.
  for (const categoria of CATEGORIAS_COMERCIO) {
    const x = mio(irALocal(base(), { linea: 'comercio', categoria }));
    x.existencias = Object.fromEntries(IDS_SECCIONES.map((s) => [s, 0]));
    const ex = escenaDe(x, estadisticasLocal(x));
    for (const v of [...Object.values(ex.llenado), ex.reservas, ex.cajeros, ex.reponedores]) assert.ok(Number.isFinite(v));
  }
});

test('idLinea y textosDe aceptan un local o el id de la línea y desconocen lo raro sin romper', () => {
  assert.equal(idLinea(mio(restaurante())), 'restaurante');
  assert.equal(idLinea(mio(tienda(0, { dias: 0 }))), 'comercio');
  assert.equal(idLinea('comercio'), 'comercio');
  assert.equal(idLinea('inventada'), 'restaurante');
  assert.equal(textosDe('comercio').nombre, 'Comercio');
});

// ---------- Tutorial de la primera tienda ----------

test('el tutorial de la tienda: cuatro pasos, clave nueva con el prefijo del juego y textos completos', () => {
  assert.deepEqual(PASOS_COMERCIO.map((p) => p.id), ['seccion', 'caja', 'reponedor', 'proveedor']);
  assert.equal(CLAVE_TUTORIAL_COMERCIO, 'la-calle:tutorial-comercio');
  assert.notEqual(CLAVE_TUTORIAL_COMERCIO, CLAVE_TUTORIAL);
  assert.ok(CLAVE_TUTORIAL_COMERCIO.startsWith('la-calle:'));
  assert.equal(CLAVE_TUTORIAL, 'la-calle:tutorial'); // la de siempre no se renombra
  assert.deepEqual(PASOS.map((p) => p.id), ['mesa', 'carta', 'camarero', 'fachada', 'misiones', 'calle']);
  for (const p of PASOS_COMERCIO) {
    const t = T.tutorialComercio.pasos[p.id];
    assert.ok(t.titulo && t.texto && t.textoTactil, p.id);
  }
  assert.ok(T.tutorialComercio.titulo && T.tutorialComercio.terminado);
});

test('el tutorial de la tienda se completa leyendo el estado, paso a paso', () => {
  const e = irALocal(base(), { linea: 'comercio', categoria: 0 });
  const l = mio(e);
  let p = calcularProgreso(progresoNuevo(), e, null, PASOS_COMERCIO);
  assert.equal(p.paso, 0); // una tienda recién abierta no tiene nada hecho
  // 1. un mueble de venta más
  const s1 = autocolocar(l, 'estanteria');
  insertarObjeto(l, 'estanteria', s1.zona, s1.x, s1.y, s1.rot);
  p = calcularProgreso(p, e, null, PASOS_COMERCIO);
  assert.equal(p.paso, 1);
  // 2. otra caja
  const s2 = autocolocar(l, 'caja');
  insertarObjeto(l, 'caja', s2.zona, s2.x, s2.y, s2.rot);
  p = calcularProgreso(p, e, null, PASOS_COMERCIO);
  assert.equal(p.paso, 2);
  // 3. un reponedor
  l.niveles.reponedor = 1;
  p = calcularProgreso(p, e, null, PASOS_COMERCIO);
  assert.equal(p.paso, 3);
  // 4. un proveedor nuevo
  l.platos.pasta_arroz.desbloqueado = true;
  p = calcularProgreso(p, e, null, PASOS_COMERCIO);
  assert.equal(p.paso, 4);
  assert.equal(p.completado, true);
});

test('cada línea tiene su tutorial y la partida de pruebas solo lo tiene en una tienda, y en memoria', () => {
  const t = irALocal(base(), { linea: 'comercio', categoria: 0 });
  const r = restaurante();
  assert.equal(perfilTutorial(r), PERFIL_RESTAURANTE);
  assert.equal(perfilTutorial(t), PERFIL_COMERCIO);
  assert.equal(perfilTutorial(t, true), PERFIL_COMERCIO_PRUEBA);
  assert.equal(perfilTutorial(t, true).enMemoria, true);
  assert.equal(perfilTutorial(r, true).pasos.length, 0); // el restaurante de pruebas, sin tutorial
  const datos = {};
  const almacen = { getItem: (k) => datos[k] ?? null, setItem: (k, v) => { datos[k] = String(v); } };
  // Una tienda nueva empieza de cero (aunque lleve «clientes»: no se salta el tutorial) y guarda en su clave.
  assert.deepEqual(progresoInicial(almacen, t, PERFIL_COMERCIO), { paso: 0, saltado: false, completado: false });
  guardarProgreso(almacen, { paso: 2, saltado: false, completado: false }, PERFIL_COMERCIO);
  assert.deepEqual(Object.keys(datos), [CLAVE_TUTORIAL_COMERCIO]);
  assert.equal(leerProgreso(almacen, PERFIL_COMERCIO).paso, 2);
  assert.equal(leerProgreso(almacen, PERFIL_RESTAURANTE), null); // el del restaurante no se toca
  assert.equal(leerProgreso(almacen), null); // sin perfil, el del restaurante
});

// ---------- El paso a otra línea ----------

test('el paso a otra línea: columnas, estrellas de hoy y esperando más días', () => {
  const e = restaurante(4);
  const l = mio(e);
  l.stats.ingresosTotales = 100000000;
  l.stats.ayer = { ingresos: 2000000, clientes: 100, perdidos: 0, gastos: 0, sumaValoraciones: 400 };
  const m = modeloPasoALinea({ origen: l, destino: { linea: 'comercio', categoria: 0 } });
  assert.equal(m.cambiaDeLinea, true);
  assert.equal(m.titulo, 'Cerrar el restaurante y abrir una tienda');
  assert.equal(m.cartel.texto, 'Próxima apertura');
  assert.equal(m.estrellas.hoy, estrellasPorPrestigio(l).total); // la cuenta es la del motor
  assert.ok(m.llevas.length >= 5 && m.dejas.length >= 5);
  assert.ok(m.llevas.some((x) => /estrellas de prestigio/.test(x)));
  assert.ok(m.dejas.some((x) => /dinero/i.test(x)) && m.dejas.some((x) => /carta|recetas/i.test(x)));
  assert.match(m.uniformes, /camareros pasan a ser cajeros/);
  assert.deepEqual(m.estrellas.espera.map((x) => x.dias), DIAS_DE_ESPERA);
  let anterior = m.estrellas.hoy;
  for (const x of m.estrellas.espera) {
    assert.ok(x.total >= anterior && x.total <= TOPE_VUELTA, `${x.dias} días`);
    assert.equal(x.extra, x.total - m.estrellas.hoy);
    anterior = x.total;
  }
  assert.ok(m.estrellas.espera.at(-1).total > m.estrellas.hoy); // esperar compensa mientras no se llegue al tope
  assert.equal(estrellasEsperando(l, 0), m.estrellas.hoy);
  assert.equal(estrellasEsperando(l, 100000), TOPE_VUELTA);
  const html = htmlPasoALinea(m, { prueba: true });
  assert.doesNotMatch(html, /undefined|NaN|\[object/);
  for (const trozo of ['Próxima apertura', 'Te llevas', 'Dejas atrás', 'Cerrar y abrir una tienda', 'data-paso="confirmar"', 'data-paso="cancelar"', 'paso-persiana', 'PRUEBA']) {
    assert.ok(html.includes(trozo), trozo);
  }
  assert.doesNotMatch(htmlPasoALinea(m), /PRUEBA/);
});

test('el paso de una tienda a un restaurante, y de un restaurante a otro, y sin ventas aún', () => {
  const e = irALocal(base(), { linea: 'comercio', categoria: 0 });
  const l = mio(e);
  assert.equal(ingresosPorDia(l), 0);
  const m = modeloPasoALinea({ origen: l, destino: { linea: 'restaurante', categoria: 0 } });
  assert.equal(m.titulo, 'Cerrar la tienda y abrir un restaurante');
  assert.match(m.uniformes, /cajeros pasan a ser camareros y reponedores, cocineros/);
  assert.ok(m.dejas.some((x) => /surtido|proveedores/i.test(x)));
  assert.equal(m.estrellas.sinDatos, true);
  assert.match(htmlPasoALinea(m), /Aún no hay ventas/);
  const mismo = modeloPasoALinea({ origen: mio(restaurante()), destino: { linea: 'restaurante', categoria: 0 } });
  assert.equal(mismo.cambiaDeLinea, false);
  assert.equal(mismo.uniformes, null);
  assert.equal(mismo.titulo, 'Cerrar el restaurante y abrir un restaurante');
  assert.doesNotMatch(htmlPasoALinea(mismo), /undefined|NaN/);
});
