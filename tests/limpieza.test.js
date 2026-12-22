// Minijuego de limpieza (S3 de docs/sabotaje.md): lógica pura, lo visual que sale de la semilla, el registro de arreglos y el hueco
// de `opcionesDeArreglo`. Sin DOM ni three: el lienzo, el 3D y los diálogos se comprueban a mano.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearJuego, fasesDe, DIFICULTAD as D } from '../js/ui/minijuegos/arreglos/limpiezaLogica.js';
import { ARREGLOS_UI, IDS_ARREGLOS } from '../js/ui/minijuegos/arreglos/index.js';
import {
  COLORES_PINTADA, COLORES_BOLSA, NUM_FORMAS, NUM_SITIOS, NUM_BOLSAS, NUM_PAPELES, NUM_CHARCOS, AREA_BASURA,
  formaPintada, manchasDeSemilla, basuraDeSemilla, visualDeLocal,
} from '../js/ui/sabotajeVisual.js';
import { dentroDePintada } from '../js/ui/sabotajeLienzo.js';
import { opcionesDeArreglo } from '../js/ui/panelSabotajes.js';
import { SABOTAJES } from '../js/sim/datos/sabotajes.js';
import { crearEstado, statsIniciales } from '../js/sim/estado.js';
import { crearLocal } from '../js/sim/local.js';
import { prestigioInicial } from '../js/sim/datos/prestigio.js';
import { EPOCA_MS } from '../js/sim/tiempo.js';
import { sabotajesVacios, ponerSabotaje } from '../js/sim/sabotajes.js';
import { T } from '../js/textos.js';

const SEMILLAS = [0, 1, 7, 12345, 99999, 4294967295];
const DT = 1 / 60;

/** Un jugador de prueba: va a la celda pendiente más cercana de la fase (o a la bolsa o al papel), 60 fotogramas por segundo. */
function jugar(juego, { velocidad = 300, maxSegundos = 300 } = {}) {
  let x = 10;
  let y = 100;
  let t = 0;
  const mover = (tx, ty) => {
    const dx = tx - x;
    const dy = ty - y;
    const d = Math.hypot(dx, dy);
    const paso = Math.min(d, velocidad * DT);
    if (d > 0.5) { x += (dx / d) * paso; y += (dy / d) * paso; }
    return d;
  };
  while (!juego.terminado && t < maxSegundos) {
    const f = juego.fase;
    if (f === 'bolsas') {
      if (juego.llevando < 0) {
        const b = juego.bolsas.find((q) => !q.dentro);
        if (mover(b.x, b.y) < 3) juego.agarrar(x, y);
      } else {
        const c = D.contenedor;
        if (mover(c.x + c.ancho / 2, c.y + c.alto / 2) < 3) juego.soltar(x, y);
        else juego.arrastrar(x, y);
      }
    } else if (f === 'papeles') {
      const p = juego.papeles.find((q) => !q.quitado);
      mover(p.x, p.y);
      juego.tocar(x, y);
    } else {
      let objetivo = null;
      let mejor = Infinity;
      for (const i of juego.celdasSucias) {
        const pendiente = f === 'enjabonar' ? !juego.jabon[i] : f === 'frotar' ? juego.pasadas[i] < D.frotar.pasadas : juego.espuma[i];
        if (!pendiente) continue;
        const cx = ((i % D.columnas) + 0.5) * D.celda;
        const cy = (Math.floor(i / D.columnas) + 0.5) * D.celda;
        const coste = Math.hypot(cx - x, cy - y) + (f === 'aclarar' ? cy * 0.5 : 0); // en aclarar, de arriba abajo
        if (coste < mejor) { mejor = coste; objetivo = [cx, cy]; }
      }
      if (objetivo) {
        if (mover(objetivo[0], objetivo[1]) <= 1) { x += Math.sin(t * 30) * 4; y += Math.cos(t * 30) * 4; }
        else { x += Math.sin(t * 25) * 2; y += Math.cos(t * 25) * 2; }
      }
      juego.tocar(x, y);
    }
    juego.avanzar(DT);
    t += DT;
  }
  return t;
}

// ---------- Lo visual sale de la semilla ----------

test('manchasDeSemilla: determinista, cuatro sitios, mismo color y valores en rango', () => {
  for (const s of SEMILLAS) {
    const a = manchasDeSemilla(s);
    assert.deepEqual(a, manchasDeSemilla(s));
    assert.equal(a.length, NUM_SITIOS);
    assert.deepEqual(a.map((m) => m.sitio), [0, 1, 2, 3]);
    assert.equal(new Set(a.map((m) => m.color)).size, 1, 'las cuatro manchas llevan el mismo bote');
    for (const m of a) {
      assert.ok(m.forma >= 0 && m.forma < NUM_FORMAS);
      assert.ok(m.color >= 0 && m.color < COLORES_PINTADA.length);
      assert.ok(Math.abs(m.dx) <= 0.1 && Math.abs(m.dy) <= 0.1);
      assert.ok(m.escala >= 0.85 && m.escala <= 1.15);
    }
  }
  const colores = new Set(SEMILLAS.map((s) => manchasDeSemilla(s)[0].color));
  assert.ok(colores.size > 1, 'semillas distintas, colores distintos');
});

test('basuraDeSemilla: determinista, con sus bolsas, papeles y charcos dentro del área', () => {
  for (const s of SEMILLAS) {
    const b = basuraDeSemilla(s);
    assert.deepEqual(b, basuraDeSemilla(s));
    assert.equal(b.bolsas.length, NUM_BOLSAS);
    assert.equal(b.papeles.length, NUM_PAPELES);
    assert.equal(b.charcos.length, NUM_CHARCOS);
    for (const p of [...b.bolsas, ...b.papeles, ...b.charcos, b.caja]) {
      assert.ok(p.u >= 0 && p.u <= 1 && p.v >= 0 && p.v <= 1, JSON.stringify(p));
    }
    for (const bolsa of b.bolsas) assert.ok(bolsa.color >= 0 && bolsa.color < COLORES_BOLSA.length);
    // las bolsas no se pisan (separación mínima del reparto, en píxeles de la acera)
    for (let i = 0; i < b.bolsas.length; i++) {
      for (let j = i + 1; j < b.bolsas.length; j++) {
        const d = Math.hypot((b.bolsas[i].u - b.bolsas[j].u) * AREA_BASURA.ancho, (b.bolsas[i].v - b.bolsas[j].v) * AREA_BASURA.alto);
        assert.ok(d >= 20, `bolsas ${i} y ${j} muy juntas (${d.toFixed(1)} px)`);
      }
    }
  }
  assert.notDeepEqual(basuraDeSemilla(1), basuraDeSemilla(2));
});

test('semillas raras no rompen nada', () => {
  for (const rara of [NaN, undefined, null, -5, 1.5, Infinity, '12']) {
    assert.equal(manchasDeSemilla(rara).length, NUM_SITIOS);
    assert.equal(basuraDeSemilla(rara).bolsas.length, NUM_BOLSAS);
  }
  assert.deepEqual(manchasDeSemilla(NaN), manchasDeSemilla(0));
});

test('formaPintada: lóbulos y chorretones en coordenadas unitarias y misma forma para dibujar y para medir', () => {
  for (let f = 0; f < NUM_FORMAS; f++) {
    const forma = formaPintada(f);
    assert.ok(forma.lobulos.length >= 6);
    assert.ok(forma.chorretones.length >= 2);
    assert.equal(formaPintada(f), forma, 'cacheada');
    assert.equal(dentroDePintada(f, 100, 100, 30, 100, 100), true, 'el centro está dentro');
    assert.equal(dentroDePintada(f, 100, 100, 30, 300, 300), false);
  }
  assert.equal(formaPintada(NUM_FORMAS), formaPintada(0));
  assert.equal(dentroDePintada(0, 100, 100, 30, 100, 100 + 30 * 3, { chorretones: false }), false);
});

// ---------- visualDeLocal ----------

const T0 = EPOCA_MS + 400 * 24 * 3600 * 1000 + 13 * 3600 * 1000;
function calle({ sabotajes = true } = {}) {
  const e = crearEstado({ semilla: 7, nombre: 'Casa Ana', ahoraMs: T0, bots: 0, sabotajes });
  const l = crearLocal('Bar Beto');
  l.prestigio = prestigioInicial();
  l.stats = statsIniciales(e.intervalo);
  e.locales.push(l);
  for (const x of e.locales) { x.sabotajes = sabotajesVacios(); x.defensas = {}; x.dinero = 1000000; delete x.presenteHasta; }
  e.jugador = 0;
  e.intervalo += 13 * 12;
  return e;
}

test('visualDeLocal: sin nada no hay sabotaje ni defensas', () => {
  const e = calle();
  const v = visualDeLocal(e, e.locales[0], e.intervalo);
  assert.equal(v.sabotaje, null);
  assert.deepEqual(v.defensas, { camara: false, alarma: false, vigilante: false });
});

test('visualDeLocal: el sabotaje activo y las defensas que se ven; la antigrafiti no se ve', () => {
  const e = calle();
  ponerSabotaje(e, 0, 'mancha', e.intervalo);
  const l = e.locales[0];
  l.defensas = { videocamara: true, antigrafiti: true, alarma: { lista: e.intervalo - 1 }, vigilante: { hasta: e.intervalo + 100 } };
  const v = visualDeLocal(e, l, e.intervalo);
  assert.equal(v.sabotaje.id, 'mancha');
  assert.equal(v.sabotaje.uid, l.sabotajes.activos[0].uid);
  assert.equal(v.sabotaje.semilla, l.sabotajes.activos[0].semilla);
  assert.deepEqual(v.defensas, { camara: true, alarma: true, vigilante: true });
  assert.equal(Object.hasOwn(v.defensas, 'antigrafiti'), false);
  // una alarma que se está rearmando no se ve
  l.defensas.alarma = { lista: e.intervalo + 50 };
  assert.equal(visualDeLocal(e, l, e.intervalo).defensas.alarma, false);
});

// ---------- Fases ----------

test('fasesDe: tres pasos y uno menos con antigrafiti', () => {
  assert.deepEqual(fasesDe('mancha'), ['enjabonar', 'frotar', 'aclarar']);
  assert.deepEqual(fasesDe('mancha', true), ['enjabonar', 'aclarar']);
  assert.deepEqual(fasesDe('basura'), ['bolsas', 'papeles', 'aclarar']);
  assert.deepEqual(fasesDe('basura', true), ['bolsas', 'aclarar']);
});

test('crearJuego: empieza en el primer paso, sin avance y sin nada que guardar', () => {
  for (const variante of ['mancha', 'basura']) {
    const j = crearJuego({ variante, semilla: 3 });
    assert.equal(j.fase, fasesDe(variante)[0]);
    assert.equal(j.indiceFase, 0);
    assert.equal(j.terminado, false);
    assert.equal(j.fraccion(), 0);
    assert.equal(j.guardar(), null);
    assert.ok(j.celdasSucias.length > 20, 'hay suficiente que limpiar');
  }
  assert.equal(crearJuego({ variante: 'cualquiera' }).variante, 'mancha');
});

test('las manchas tienen celdas suficientes y las cuatro, algo que limpiar', () => {
  for (const s of SEMILLAS) {
    const j = crearJuego({ variante: 'mancha', semilla: s });
    assert.equal(j.manchas.length, NUM_SITIOS);
    for (const m of j.manchas) assert.ok(m.celdas.length >= 5, `semilla ${s}: mancha con ${m.celdas.length} celdas`);
    for (const m of j.manchas) {
      assert.ok(m.cy - m.radio * 0.5 > D.rotulo.y + D.rotulo.alto, 'la pintada no tapa el rótulo');
    }
  }
});

// ---------- Jugar de principio a fin ----------

test('pintada: enjabonar, frotar y aclarar la termina bien en menos de 40 s de juego', () => {
  for (const s of SEMILLAS) {
    const j = crearJuego({ variante: 'mancha', semilla: s });
    const fasesVistas = [];
    let ultima = j.fase;
    fasesVistas.push(ultima);
    const t = jugarConRegistro(j, (f) => { if (f !== ultima) { fasesVistas.push(f); ultima = f; } });
    assert.ok(j.terminado, `semilla ${s} no terminó`);
    assert.deepEqual(fasesVistas.filter((f) => f !== 'fin'), ['enjabonar', 'frotar', 'aclarar']);
    assert.ok(t < 45, `semilla ${s}: ${t.toFixed(1)} s`);
    assert.ok(['bien', 'perfecto'].includes(j.resultado()));
    assert.equal(j.fraccion(), 1);
  }
});

function jugarConRegistro(j, alFase) {
  // Igual que jugar(), pero avisando de la fase de cada fotograma (para comprobar el orden).
  const original = j.avanzar.bind(j);
  j.avanzar = (dt) => { alFase(j.fase); original(dt); };
  return jugar(j);
}

test('pintada con antigrafiti: sin fase de frotar y más corta', () => {
  for (const s of SEMILLAS) {
    const a = crearJuego({ variante: 'mancha', semilla: s, antigrafiti: true });
    assert.deepEqual(a.fases, ['enjabonar', 'aclarar']);
    const ta = jugar(a);
    assert.ok(a.terminado);
    const b = crearJuego({ variante: 'mancha', semilla: s });
    const tb = jugar(b);
    assert.ok(ta < tb, `${ta.toFixed(1)} s con antigrafiti, ${tb.toFixed(1)} s sin ella`);
  }
});

test('basura: bolsas al contenedor, papeles y aclarar; con y sin antigrafiti', () => {
  for (const s of SEMILLAS) {
    for (const antigrafiti of [false, true]) {
      const j = crearJuego({ variante: 'basura', semilla: s, antigrafiti });
      jugar(j);
      assert.ok(j.terminado, `semilla ${s} antigrafiti ${antigrafiti}`);
      assert.equal(j.dentro, NUM_BOLSAS);
      assert.ok(j.bolsas.every((b) => b.dentro));
    }
  }
});

test('nunca se falla: el resultado es siempre bien o perfecto', () => {
  const j = crearJuego({ variante: 'mancha', semilla: 1 });
  jugar(j, { velocidad: 80, maxSegundos: 900 }); // muy despacio
  assert.ok(j.terminado);
  assert.equal(j.resultado(), 'bien');
});

test('perfecto: rápido y sin mojar el rótulo; mojarlo lo quita', () => {
  const j = crearJuego({ variante: 'mancha', semilla: 1 });
  jugar(j);
  assert.equal(j.mojoRotulo, false);
  assert.equal(j.resultado(), 'perfecto');
  const k = crearJuego({ variante: 'mancha', semilla: 1 });
  const r = D.rotulo;
  k.tocar(r.x + r.ancho / 2, r.y + r.alto / 2);
  assert.equal(k.mojoRotulo, true);
  jugar(k);
  assert.equal(k.resultado(), 'bien');
});

// ---------- Reglas de cada paso ----------

test('enjabonar: hace falta el 90 % de CADA mancha, no solo del total', () => {
  const j = crearJuego({ variante: 'mancha', semilla: 12345 });
  // enjabona todas menos la última mancha entera
  for (const m of j.manchas.slice(0, -1)) for (const i of m.celdas) j.tocar(((i % D.columnas) + 0.5) * D.celda, (Math.floor(i / D.columnas) + 0.5) * D.celda);
  assert.equal(j.fase, 'enjabonar');
  assert.ok(j.fraccionFase() < 1);
  const ultima = j.manchas.at(-1);
  for (const i of ultima.celdas) j.tocar(((i % D.columnas) + 0.5) * D.celda, (Math.floor(i / D.columnas) + 0.5) * D.celda);
  assert.equal(j.fase, 'frotar');
});

test('frotar: las pasadas de una celda deben separarse al menos 0,25 s', () => {
  const k = crearJuego({ variante: 'mancha', semilla: 12345 });
  for (const i of k.celdasSucias) k.tocar(((i % D.columnas) + 0.5) * D.celda, (Math.floor(i / D.columnas) + 0.5) * D.celda);
  assert.equal(k.fase, 'frotar');
  const i0 = k.celdasSucias[0];
  const x = ((i0 % D.columnas) + 0.5) * D.celda;
  const y = (Math.floor(i0 / D.columnas) + 0.5) * D.celda;
  k.tocar(x, y);
  assert.equal(k.pasadas[i0], 1);
  for (let n = 0; n < 5; n++) { k.tocar(x, y); k.avanzar(0.01); } // solo han pasado 0,05 s
  assert.equal(k.pasadas[i0], 1, 'las pasadas pegadas no cuentan');
  k.avanzar(0.3);
  k.tocar(x, y);
  assert.equal(k.pasadas[i0], 2);
  k.avanzar(0.3);
  k.tocar(x, y);
  assert.equal(k.pasadas[i0], D.frotar.pasadas);
  k.avanzar(0.3);
  k.tocar(x, y);
  assert.equal(k.pasadas[i0], D.frotar.pasadas, 'no pasa de tres');
});

test('aclarar: la espuma escurre hacia abajo si se aclara de abajo arriba', () => {
  const j = crearJuego({ variante: 'mancha', semilla: 12345, antigrafiti: true });
  // se enjabona hasta que cambia de fase (con el mínimo del 90 % la fase acaba antes de tocar la última celda)
  for (const i of j.celdasSucias) {
    if (j.fase !== 'enjabonar') break;
    j.tocar(((i % D.columnas) + 0.5) * D.celda, (Math.floor(i / D.columnas) + 0.5) * D.celda);
  }
  assert.equal(j.fase, 'aclarar');
  assert.ok(j.celdasSucias.every((i) => j.espuma[i] === 1), 'al empezar a aclarar todo tiene espuma');
  // una celda con otra con espuma justo encima
  const par = j.celdasSucias.find((i) => i >= D.columnas && j.celdasSucias.includes(i - D.columnas));
  assert.ok(par !== undefined);
  const xy = (i) => [((i % D.columnas) + 0.5) * D.celda, (Math.floor(i / D.columnas) + 0.5) * D.celda];
  // aclara la de abajo (con radio pequeño: solo esa celda y vecinas) y deja la de arriba con espuma
  j.tocar(...xy(par), 0.3);
  assert.equal(j.espuma[par], 0);
  assert.equal(j.espuma[par - D.columnas], 1);
  j.avanzar(D.aclarar.rebrote + 0.1);
  assert.equal(j.espuma[par], 1, 'la espuma de arriba escurre sobre la celda limpia');
});

test('basura: una bolsa solo cuenta si cae en el contenedor, y se puede coger de cualquiera', () => {
  const j = crearJuego({ variante: 'basura', semilla: 7 });
  const b = j.bolsas[0];
  assert.equal(j.agarrar(b.x + 500, b.y), false, 'lejos de todas no coge nada');
  assert.equal(j.agarrar(b.x, b.y), true);
  assert.equal(j.llevando, 0);
  assert.equal(j.agarrar(b.x, b.y), false, 'ya llevas una');
  j.arrastrar(30, 30);
  assert.deepEqual(j.soltar(30, 30), { dentro: false });
  assert.equal(b.dentro, false);
  assert.equal(j.llevando, -1);
  j.agarrar(b.x, b.y);
  const c = D.contenedor;
  assert.deepEqual(j.soltar(c.x + c.ancho / 2, c.y + c.alto / 2), { dentro: true });
  assert.equal(b.dentro, true);
  assert.equal(j.dentro, 1);
  assert.equal(j.soltar(0, 0), null, 'sin nada en la mano');
  assert.equal(j.tocar(10, 10), 0, 'en el paso de las bolsas, tocar no hace nada');
});

test('barrer: la escoba quita los papeles que roza y acaba al llegar al 90 %', () => {
  const j = crearJuego({ variante: 'basura', semilla: 7 });
  for (const b of j.bolsas) { j.agarrar(b.x, b.y); const c = D.contenedor; j.soltar(c.x + 10, c.y + 40); }
  assert.equal(j.fase, 'papeles');
  const p = j.papeles[0];
  assert.ok(j.tocar(p.x, p.y) >= 1);
  assert.equal(p.quitado, true);
  for (const q of j.papeles) j.tocar(q.x, q.y);
  assert.equal(j.fase, 'aclarar');
});

test('táctil: un toque con el dedo cubre más que con el ratón, y el restregón fuerte del teclado, más aún', () => {
  const centro = (j) => [j.manchas[1].cx, j.manchas[1].cy];
  const cubre = (opciones, escala = 1) => {
    const j = crearJuego({ variante: 'mancha', semilla: 3, ...opciones });
    return j.tocar(...centro(j), escala);
  };
  const raton = cubre({});
  assert.ok(raton > 0);
  assert.ok(cubre({ tactil: true }) > raton, 'el dedo llega un 25 % más lejos');
  assert.ok(cubre({}, D.golpe) > raton, 'el restregón fuerte cubre más');
});

// ---------- Teclado: todo se puede hacer con tocar / agarrar a distancia de teclado ----------

test('teclado: el agarre con Espacio llega más lejos que el normal', () => {
  const j = crearJuego({ variante: 'basura', semilla: 7 });
  const b = j.bolsas[0];
  const lejos = D.bolsas.radio * 1.7; // fuera del agarre normal, dentro del de teclado (×2)
  // un punto a esa distancia de la bolsa 0 y a más del agarre normal de cualquier bolsa
  let punto = null;
  for (let k = 0; k < 16 && !punto; k++) {
    const a = (k / 16) * Math.PI * 2;
    const p = { x: b.x + Math.cos(a) * lejos, y: b.y + Math.sin(a) * lejos };
    if (j.bolsas.every((q) => Math.hypot(q.x - p.x, q.y - p.y) > D.bolsas.radio)) punto = p;
  }
  assert.ok(punto, 'hay un lado libre');
  assert.equal(j.agarrar(punto.x, punto.y), false);
  assert.equal(j.agarrar(punto.x, punto.y, D.teclado), true);
});

// ---------- Guardar y retomar ----------

test('guardar: nada hasta empezar; luego un JSON simple que se retoma igual', () => {
  const j = crearJuego({ variante: 'mancha', semilla: 12345 });
  assert.equal(j.guardar(), null);
  const m = j.manchas[0];
  j.tocar(m.cx, m.cy);
  j.avanzar(0.5);
  const g = j.guardar();
  assert.ok(g);
  assert.doesNotThrow(() => JSON.stringify(g));
  assert.equal(g.fase, 'enjabonar');
  assert.ok(g.fraccion > 0 && g.fraccion < 1);
  const k = crearJuego({ variante: 'mancha', semilla: 12345, progreso: JSON.parse(JSON.stringify(g)) });
  assert.equal(k.retomado, true);
  assert.equal(k.fase, 'enjabonar');
  assert.deepEqual(k.jabon, j.jabon);
  assert.equal(k.segundos, j.segundos);
  assert.deepEqual(k.guardar(), g);
});

test('guardar: se retoma a mitad de la fase de frotar con las pasadas y el tiempo', () => {
  const j = crearJuego({ variante: 'mancha', semilla: 99999 });
  for (const i of j.celdasSucias) j.tocar(((i % D.columnas) + 0.5) * D.celda, (Math.floor(i / D.columnas) + 0.5) * D.celda);
  assert.equal(j.fase, 'frotar');
  const i0 = j.celdasSucias[0];
  j.tocar(((i0 % D.columnas) + 0.5) * D.celda, (Math.floor(i0 / D.columnas) + 0.5) * D.celda);
  j.avanzar(3);
  const k = crearJuego({ variante: 'mancha', semilla: 99999, progreso: JSON.parse(JSON.stringify(j.guardar())) });
  assert.equal(k.fase, 'frotar');
  assert.equal(k.pasadas[i0], j.pasadas[i0]);
  assert.equal(k.segundos, 3);
  const t = jugar(k);
  assert.ok(k.terminado);
  assert.ok(t > 0);
});

test('guardar: las bolsas ya en el contenedor se recuerdan', () => {
  const j = crearJuego({ variante: 'basura', semilla: 7 });
  const c = D.contenedor;
  for (const b of j.bolsas.slice(0, 2)) { j.agarrar(b.x, b.y); j.soltar(c.x + 30, c.y + 40); }
  const k = crearJuego({ variante: 'basura', semilla: 7, progreso: JSON.parse(JSON.stringify(j.guardar())) });
  assert.equal(k.dentro, 2);
  assert.equal(k.fase, 'bolsas');
  assert.deepEqual(k.bolsas.map((b) => b.dentro), j.bolsas.map((b) => b.dentro));
});

test('guardar: un avance de otro sabotaje o roto se ignora y se empieza de cero', () => {
  const j = crearJuego({ variante: 'mancha', semilla: 12345 });
  j.tocar(j.manchas[0].cx, j.manchas[0].cy);
  j.avanzar(1);
  const g = j.guardar();
  const malos = [
    { ...g, semilla: 1 }, { ...g, variante: 'basura' }, { ...g, antigrafiti: true }, { ...g, v: 99 }, { ...g, fase: 'nada' },
    { ...g, t: -1 }, { ...g, t: 'x' }, { ...g, jabon: [99999] }, { ...g, pasadas: [1, 2] }, { ...g, espuma: 'no' },
    null, 7, 'texto', [], {},
  ];
  for (const p of malos) {
    const k = crearJuego({ variante: 'mancha', semilla: 12345, progreso: p });
    assert.equal(k.retomado, false, JSON.stringify(p)?.slice(0, 60));
    assert.equal(k.fase, 'enjabonar');
    assert.equal(k.segundos, 0);
    assert.equal(k.jabon.reduce((a, v) => a + v, 0), 0);
  }
});

test('terminado: no queda nada que guardar y nada más cambia', () => {
  const j = crearJuego({ variante: 'basura', semilla: 7 });
  jugar(j);
  assert.equal(j.guardar(), null);
  assert.equal(j.tocar(100, 100), 0);
  assert.equal(j.agarrar(10, 10), false);
  const t = j.segundos;
  j.avanzar(5);
  assert.equal(j.segundos, t);
});

// ---------- Registro, hueco de S2 y textos ----------

test('ARREGLOS_UI: limpieza cumple el contrato de un arreglo', () => {
  assert.ok(IDS_ARREGLOS.includes('limpieza')); // S4 añade espantar, desmentir, rueda y cables (tests/arreglos.test.js)
  const m = ARREGLOS_UI.limpieza;
  assert.equal(m.id, 'limpieza');
  assert.equal(typeof m.iniciar, 'function');
  const texto = (v, min) => typeof v === 'string' && v.length >= min; // el icono es un emoji: ocupa 2 caracteres
  for (const campo of ['nombre', 'icono', 'titulo', 'instrucciones', 'instruccionesTactil']) assert.ok(texto(m[campo], campo === 'icono' ? 1 : 4), campo);
  for (const v of ['mancha', 'basura']) {
    const x = m.variantes[v];
    for (const campo of ['icono', 'titulo', 'instrucciones', 'instruccionesTactil']) assert.ok(texto(x[campo], campo === 'icono' ? 1 : 4), `${v}.${campo}`);
    assert.match(x.instrucciones, /teclado|Espacio/i, 'dice cómo se juega con teclado');
    assert.match(x.instruccionesTactil, /dedo/i);
  }
  for (const s of Object.values(SABOTAJES)) if (s.arreglo === 'limpieza') assert.ok(Object.hasOwn(ARREGLOS_UI, s.arreglo));
});

test('textos de la limpieza: cada fase tiene nombre y ayuda, y los pasos se leen bien', () => {
  const tx = T.sabotaje.limpieza;
  for (const f of ['enjabonar', 'frotar', 'aclarar', 'bolsas', 'papeles']) {
    assert.ok(tx.fases[f].nombre.length > 2 && tx.fases[f].ayuda.length > 5, f);
  }
  assert.equal(tx.paso(2, 3, 'Frotar'), 'Paso 2 de 3: Frotar');
  for (const v of ['mancha', 'basura']) assert.ok(tx.titulo[v]);
  assert.ok(T.sabotaje.arreglo.seguirLimpiando(40).includes('40'));
});

test('opcionesDeArreglo: el minijuego va primero y es gratis; pagar sigue ahí', () => {
  const e = calle();
  for (const id of ['mancha', 'basura']) {
    ponerSabotaje(e, 0, id, e.intervalo);
    const l = e.locales[0];
    const opciones = opcionesDeArreglo(l, l.sabotajes.activos[0], e.intervalo);
    assert.deepEqual(opciones.map((o) => o.modo), ['minijuego', 'pagar']);
    assert.equal(opciones[0].juego, 'limpieza');
    assert.equal(opciones[0].coste, 0);
    assert.equal(opciones[0].variante, id);
    assert.equal(opciones[0].antigrafiti, false);
    assert.ok(opciones[1].coste >= 0);
    l.defensas = { antigrafiti: true };
    assert.equal(opcionesDeArreglo(l, l.sabotajes.activos[0], e.intervalo)[0].antigrafiti, true);
    l.defensas = {};
  }
});

test('opcionesDeArreglo: con un id que no existe o sin minijuego registrado solo se puede pagar', () => {
  const e = calle();
  ponerSabotaje(e, 0, 'mancha', e.intervalo);
  const l = e.locales[0];
  const activo = { ...l.sabotajes.activos[0], id: 'inventado' };
  assert.deepEqual(opcionesDeArreglo(l, activo, e.intervalo).map((o) => o.modo), ['pagar']);
});
