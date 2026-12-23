// Gráficos de la calle en 3D (0.40.4): solo la lógica pura que se separó en módulos sin DOM ni three.js.
//  - temporada.js: el calendario de temporadas, la elegida con el ajuste y la forzada del modo desarrollador;
//  - presupuesto.js: los topes por calidad (baja = mínimo o apagado) y el ajuste «Vida en la calle»;
//  - trafico.js: coches sin colisionar, parada ante el paso de peatones, aparición, palomas y perros;
//  - climaReglas.js: humedad del suelo y nieve acumulada (se posa y se derrite);
//  - camaraCine.js: los planos de cámara y su reproductor;
//  - fotoLocal.js: nombre del fichero, fecha, medidas del marco y compartir;
//  - que los textos, los ajustes, los botones y la documentación existen.
// La parte de three.js (vistaCalle3d, climaCalle, vehiculos, animales, decoracionTemporada…) no se prueba aquí: es visual.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import {
  temporadaDe, elegirTemporada, leerDecoracion, guardarDecoracion, colorCopa, TEMPORADAS, CLAVE_TEMPORADA,
} from '../js/ui/calle3d/temporada.js';
import { enTemporadaNavidena } from '../js/ui/calle3d/nieve.js';
import {
  PRESUPUESTO_CALLE, presupuestoCalle, cuantosCaben, elementosDeTramo, leerVida, guardarVida, CLAVE_VIDA,
} from '../js/ui/calle3d/presupuesto.js';
import {
  MODELOS_VEHICULO, COCHES, carrilZ, elegirModelo, velocidadMaxima, huecoHasta, delanteDe, distanciaALinea, velocidadObjetivo,
  avanzarVelocidad, puedeCruzar, puedeAparecer, vehiculosObjetivo, amenazaCercana, debeHuir, seguirDueno, esperaAleatoria, sitioDelGato,
  DECEL_COMODA, HUECO_MIN,
} from '../js/ui/calle3d/trafico.js';
import {
  TIEMPOS, avanzarHumedad, avanzarNieve, aspectoMojado, opacidadDestello, opacidadCharcos, nieveEnMobiliario,
} from '../js/ui/calle3d/climaReglas.js';
import {
  poseEnPlano, limitarPose, planoPresentacion, planoCelebracion, crearReproductor, DURACION_PRESENTACION, DURACION_REDUCIDO,
  leerPresentacion, guardarPresentacion, presentacionVista, marcarPresentacionVista, CLAVE_PRESENTACION,
} from '../js/ui/calle3d/camaraCine.js';
import { nombreFichero, fechaLarga, disposicionMarco, puedeCompartir } from '../js/ui/fotoLocal.js';
import { EFECTOS } from '../js/ui/sonido.js';
import { T } from '../js/textos.js';

const leer = (ruta) => readFileSync(new URL(`../${ruta}`, import.meta.url), 'utf8');

/** Un localStorage de mentira. */
function memoria(inicial = {}) {
  const m = new Map(Object.entries(inicial));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), _m: m };
}
/** Generador sembrado (mulberry32) para las simulaciones. */
function azarSembrado(semilla) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const fecha = (a, m, d) => new Date(a, m - 1, d, 12, 0, 0);

// ---------- Temporadas ----------
test('temporadas: los límites del calendario', () => {
  const casos = [
    [[2026, 12, 1], 'navidad'], [[2026, 12, 31], 'navidad'], [[2027, 1, 1], 'navidad'], [[2027, 1, 6], 'navidad'],
    [[2027, 1, 7], null], [[2027, 2, 14], null], [[2027, 3, 19], null],
    [[2027, 3, 20], 'primavera'], [[2027, 5, 15], 'primavera'], [[2027, 6, 19], 'primavera'],
    [[2027, 6, 20], 'fiestas'], [[2027, 6, 30], 'fiestas'],
    [[2027, 7, 1], 'verano'], [[2027, 8, 9], 'verano'],
    [[2027, 8, 10], 'fiestas'], [[2027, 8, 20], 'fiestas'],
    [[2027, 8, 21], 'verano'], [[2027, 9, 22], 'verano'],
    [[2027, 9, 23], 'otono'], [[2027, 11, 30], 'otono'],
  ];
  for (const [[a, m, d], esperada] of casos) assert.equal(temporadaDe(fecha(a, m, d)), esperada, `${a}-${m}-${d}`);
});

test('temporadas: cada día del año tiene una temporada válida y Navidad coincide con la nieve de Navidad', () => {
  const vistas = new Set();
  for (let dia = 0; dia < 366; dia++) {
    const f = new Date(2028, 0, 1 + dia, 12); // año bisiesto: están todos los días
    const t = temporadaDe(f);
    assert.ok(t === null || TEMPORADAS.includes(t), `${f.toDateString()}: ${t}`);
    assert.equal(t === 'navidad', enTemporadaNavidena(f), f.toDateString());
    vistas.add(t);
  }
  for (const t of [null, ...TEMPORADAS]) assert.ok(vistas.has(t), `se llega a ${t}`);
});

test('temporadas: una fecha inválida no decora', () => {
  assert.equal(temporadaDe(new Date('no es una fecha')), null);
  assert.equal(temporadaDe('2027-05-01'), null);
});

test('temporadas: elegirTemporada respeta el ajuste y lo que fuerza el modo desarrollador', () => {
  const primavera = fecha(2027, 4, 10);
  assert.equal(elegirTemporada({ fecha: primavera }), 'primavera');
  assert.equal(elegirTemporada({ fecha: primavera, activa: false }), null, 'ajuste apagado: nada');
  assert.equal(elegirTemporada({ fecha: primavera, activa: false, forzada: 'navidad' }), null, 'apagado manda sobre lo forzado');
  assert.equal(elegirTemporada({ fecha: primavera, forzada: 'otono' }), 'otono');
  assert.equal(elegirTemporada({ fecha: primavera, forzada: 'ninguna' }), null);
  assert.equal(elegirTemporada({ fecha: primavera, forzada: 'auto' }), 'primavera');
  assert.equal(elegirTemporada({ fecha: primavera, forzada: 'inventada' }), 'primavera', 'una temporada que no existe se ignora');
  for (const t of TEMPORADAS) assert.equal(elegirTemporada({ fecha: fecha(2027, 2, 1), forzada: t }), t);
});

test('temporadas: el ajuste «Decoración de temporada» se guarda con clave nueva y es sí por defecto', () => {
  assert.equal(CLAVE_TEMPORADA, 'la-calle:temporada');
  const m = memoria();
  assert.equal(leerDecoracion(m), true);
  guardarDecoracion(m, false);
  assert.equal(m._m.get(CLAVE_TEMPORADA), 'no');
  assert.equal(leerDecoracion(m), false);
  guardarDecoracion(m, true);
  assert.equal(leerDecoracion(m), true);
  assert.equal(leerDecoracion({ getItem() { throw new Error('sin acceso'); } }), true);
  assert.equal(leerDecoracion(null), true);
});

test('temporadas: las copas de los árboles cambian solo en otoño y primavera', () => {
  assert.match(colorCopa('otono', 3), /^#[0-9a-f]{6}$/);
  assert.match(colorCopa('primavera', 1), /^#[0-9a-f]{6}$/);
  for (const t of ['navidad', 'verano', 'fiestas', null, undefined]) assert.equal(colorCopa(t, 2), null);
  assert.equal(colorCopa('otono', 3), colorCopa('otono', 3), 'estable');
});

// ---------- Presupuesto por calidad ----------
test('presupuesto: en baja todo lo nuevo es mínimo o está apagado', () => {
  const b = PRESUPUESTO_CALLE.baja;
  assert.equal(b.charcos, 0);
  assert.equal(b.ondas, 0);
  assert.equal(b.destellos, false);
  assert.equal(b.perros, 0);
  assert.equal(b.palomas, 0);
  assert.equal(b.gato, false);
  assert.equal(b.bici, false);
  assert.equal(b.sonidoAmbiente, false);
  assert.equal(b.hojas, 0);
  assert.equal(b.petalos, 0);
  assert.equal(b.decoBalcones, false);
  assert.equal(b.decoArboles, false);
  assert.ok(b.cruces >= 1, 'el paso de peatones sí funciona');
});

test('presupuesto: media y alta suben sin pasarse y las tres calidades tienen las mismas claves', () => {
  const claves = Object.keys(PRESUPUESTO_CALLE.baja).sort();
  for (const c of ['media', 'alta']) assert.deepEqual(Object.keys(PRESUPUESTO_CALLE[c]).sort(), claves, c);
  for (const k of claves) {
    const [b, m, a] = ['baja', 'media', 'alta'].map((c) => PRESUPUESTO_CALLE[c][k]);
    if (typeof b === 'number') { assert.ok(b <= m && m <= a, `${k}: ${b} ≤ ${m} ≤ ${a}`); assert.ok(a <= 100, `${k} tiene tope razonable`); }
  }
  assert.ok(PRESUPUESTO_CALLE.alta.palomas <= 8 && PRESUPUESTO_CALLE.alta.perros <= 2 && PRESUPUESTO_CALLE.alta.cruces <= 3);
  assert.equal(presupuestoCalle('baja'), PRESUPUESTO_CALLE.baja);
  assert.equal(presupuestoCalle('rarísima'), PRESUPUESTO_CALLE.media, 'una calidad desconocida usa la media');
});

test('presupuesto: cuantosCaben y elementosDeTramo nunca se pasan del tope', () => {
  for (const tope of [0, 1, 4, 8]) {
    for (const afluencia of [0, 0.3, 1, 2, -1, NaN]) {
      const n = cuantosCaben(tope, afluencia);
      assert.ok(Number.isInteger(n) && n >= 0 && n <= tope, `${tope}/${afluencia} → ${n}`);
      if (tope > 0) assert.ok(n >= 1);
    }
  }
  assert.equal(cuantosCaben(0, 1), 0);
  assert.ok(cuantosCaben(8, 0) < cuantosCaben(8, 1));
  for (const ancho of [5, 6.4]) {
    assert.equal(elementosDeTramo(ancho, 0), 0);
    for (const d of [0.45, 0.8, 1]) { const n = elementosDeTramo(ancho, d, 5, 34); assert.ok(n >= 2 && n <= 34, `${ancho}/${d}: ${n}`); }
    assert.ok(elementosDeTramo(ancho, 0.45) <= elementosDeTramo(ancho, 1));
  }
  assert.equal(elementosDeTramo(100, 1, 5, 12), 12);
});

test('presupuesto: el ajuste «Vida en la calle» se guarda con clave nueva y es sí por defecto', () => {
  assert.equal(CLAVE_VIDA, 'la-calle:vida-calle');
  const m = memoria();
  assert.equal(leerVida(m), true);
  guardarVida(m, false);
  assert.equal(leerVida(m), false);
  assert.equal(m._m.get(CLAVE_VIDA), 'no');
});

// ---------- Tráfico ----------
const CALLE = { acera: 2.6, calzada: 4.2 };

test('tráfico: los dos sentidos van por carriles distintos y las motos y bicis, por un lado de su carril', () => {
  const ida = carrilZ(1, CALLE), vuelta = carrilZ(-1, CALLE);
  assert.ok(ida > CALLE.acera && ida < CALLE.acera + CALLE.calzada / 2);
  assert.ok(vuelta > CALLE.acera + CALLE.calzada / 2 && vuelta < CALLE.acera + CALLE.calzada);
  assert.ok(Math.abs(vuelta - ida) > 1.5, 'los coches de sentidos opuestos no se tocan');
  assert.ok(carrilZ(1, CALLE, 'bici') < ida && carrilZ(-1, CALLE, 'bici') > vuelta, 'la bici va hacia la acera de su lado');
});

test('tráfico: hay 3 modelos de coche y una moto y una bici; el azar elige solo de ahí', () => {
  assert.deepEqual([...COCHES].sort(), ['furgoneta', 'sedan', 'utilitario']);
  assert.deepEqual(Object.keys(MODELOS_VEHICULO).sort(), ['bici', 'furgoneta', 'moto', 'sedan', 'utilitario']);
  const azar = azarSembrado(7);
  const vistos = new Set();
  for (let i = 0; i < 400; i++) vistos.add(elegirModelo(azar, { bici: true }));
  assert.deepEqual([...vistos].sort(), ['bici', 'furgoneta', 'moto', 'sedan', 'utilitario']);
  const sinBici = new Set();
  for (let i = 0; i < 400; i++) sinBici.add(elegirModelo(azar));
  assert.deepEqual([...sinBici].sort(), ['furgoneta', 'sedan', 'utilitario'], 'sin la vida extra no hay bicis ni motos');
  for (const m of Object.keys(MODELOS_VEHICULO)) {
    const [a, b] = MODELOS_VEHICULO[m].vmax;
    assert.equal(velocidadMaxima(m, 0), a);
    assert.equal(velocidadMaxima(m, 1), b);
    assert.ok(velocidadMaxima(m, 5) <= b && velocidadMaxima(m, -5) >= a);
  }
});

test('tráfico: delante, hueco y velocidad segura detrás de otro vehículo', () => {
  const a = { x: 0, sentido: 1, v: 3, vmax: 3.5, largo: 1.5 };
  const b = { x: 4, sentido: 1, v: 1, vmax: 3, largo: 1.5 };
  const contrario = { x: 2, sentido: -1, v: 3, vmax: 3, largo: 1.5 };
  assert.equal(delanteDe(a, [a, b, contrario]), b, 'el de su mismo sentido');
  assert.equal(delanteDe(b, [a, b, contrario]), null);
  assert.equal(delanteDe(contrario, [a, b, contrario]), null, 'ni el que viene por el otro carril');
  assert.equal(huecoHasta(a, b), 4 - 1.5);
  assert.equal(huecoHasta({ ...a, sentido: -1, x: 4 }, { ...b, sentido: -1, x: 0 }), 4 - 1.5);
  const pegado = velocidadObjetivo(a, { delante: { ...b, x: a.x + 1.5 + HUECO_MIN, v: 0 } });
  assert.ok(pegado < 0.01, 'con el de delante parado y a hueco mínimo, no avanza');
  assert.ok(velocidadObjetivo(a, { delante: b }) <= a.vmax);
  assert.equal(velocidadObjetivo(a, { delante: { ...b, x: 100 } }), a.vmax, 'lejos, a su velocidad');
});

test('tráfico: avanzarVelocidad acelera poco a poco y frena más fuerte', () => {
  assert.equal(avanzarVelocidad(0, 3, 0.1) < 1, true);
  assert.equal(avanzarVelocidad(3, 0, 0.1) < 3 - 0.5, true);
  assert.equal(avanzarVelocidad(3, 3, 0.1), 3);
  assert.equal(avanzarVelocidad(1, 0, 10), 0);
  assert.equal(avanzarVelocidad(0, 1, 10), 1);
});

test('tráfico: ante el paso de peatones con gente cruzando, el coche para antes de la línea y luego sigue', () => {
  const cebra = { x: 50, ancho: 1.6, ocupada: true };
  const c = { x: 38, sentido: 1, v: 3, vmax: 3.5, largo: 1.5 };
  for (let i = 0; i < 60 * 25; i++) {
    c.v = avanzarVelocidad(c.v, velocidadObjetivo(c, { cebra }), 1 / 60);
    c.x += c.v / 60;
    assert.ok(distanciaALinea(c, cebra) > -0.05, `no pasa de la línea (d = ${distanciaALinea(c, cebra).toFixed(3)})`);
  }
  assert.ok(c.v < 0.05, 'parado');
  assert.ok(distanciaALinea(c, cebra) < 0.6, 'y cerca de la línea, no a mitad de calle');
  cebra.ocupada = false;
  for (let i = 0; i < 60 * 6; i++) { c.v = avanzarVelocidad(c.v, velocidadObjetivo(c, { cebra }), 1 / 60); c.x += c.v / 60; }
  assert.ok(c.x > cebra.x + cebra.ancho, 'cuando se despeja, cruza');
  // El del otro sentido también.
  const d = { x: 62, sentido: -1, v: 3, vmax: 3.5, largo: 1.5 };
  cebra.ocupada = true;
  for (let i = 0; i < 60 * 25; i++) { d.v = avanzarVelocidad(d.v, velocidadObjetivo(d, { cebra }), 1 / 60); d.x += -d.v / 60; assert.ok(distanciaALinea(d, cebra) > -0.05); }
  assert.ok(d.v < 0.05);
});

test('tráfico: puedeCruzar no deja si hay un coche encima o llegando sin tiempo de parar', () => {
  const cebra = { x: 50, ancho: 1.6, ocupada: false };
  const coche = (x, v, sentido = 1) => ({ x, sentido, v, vmax: 3.5, largo: 1.5 });
  assert.equal(puedeCruzar(cebra, []), true);
  assert.equal(puedeCruzar(cebra, [coche(50, 0)]), false, 'parado encima de la cebra');
  assert.equal(puedeCruzar(cebra, [coche(49.5, 3)]), false, 'cruzándola');
  assert.equal(puedeCruzar(cebra, [coche(47.5, 3.5)]), false, 'llega sin tiempo de parar');
  assert.equal(puedeCruzar(cebra, [coche(20, 3.5)]), true, 'lejos, tiene tiempo');
  assert.equal(puedeCruzar(cebra, [coche(70, 3.5)]), true, 'ya la pasó');
  assert.equal(puedeCruzar(cebra, [coche(53, 3.5, -1)]), false, 'el del otro sentido, llegando sin tiempo de parar');
  assert.equal(puedeCruzar(cebra, [coche(70, 3.5, -1)]), true, 'el del otro sentido, aún lejos');
  assert.equal(puedeCruzar(cebra, [coche(90, 3.5, -1)]), true);
  assert.equal(puedeCruzar(cebra, [coche(53, 0, 1)]), true, 'uno que ya la pasó y está parado más allá');
});

test('tráfico: puedeAparecer deja hueco y vehiculosObjetivo respeta el tope', () => {
  const v = [{ x: 0, sentido: 1, largo: 1.5 }];
  assert.equal(puedeAparecer(v, 1, 2, 1.5), false);
  assert.equal(puedeAparecer(v, 1, 20, 1.5), true);
  assert.equal(puedeAparecer(v, -1, 2, 1.5), true, 'por el otro carril sí');
  for (const tope of [0, 1, 3, 4]) for (const af of [0, 0.5, 1, 5, NaN]) {
    const n = vehiculosObjetivo(tope, af);
    assert.ok(n >= 0 && n <= tope && (tope === 0 ? n === 0 : n >= 1), `${tope}/${af}: ${n}`);
  }
});

test('tráfico: simulación larga con gente cruzando: nunca se solapan dos vehículos ni se mete ninguno en la cebra ocupada', () => {
  for (const semilla of [1, 2, 3, 4, 5]) {
    const azar = azarSembrado(semilla);
    const cebra = { x: 0, ancho: 1.6, ocupada: false };
    let coches = [];
    let hasta = 0;
    const dt = 1 / 30;
    let t = 0;
    let cruces = 0;
    let adentro = false;
    for (let paso = 0; paso < 30 * 600; paso++) {
      t += dt;
      // Aparecen vehículos por los dos extremos (con el hueco mínimo y casi siempre coches).
      if (azar() < dt * 0.6) {
        const sentido = azar() < 0.5 ? 1 : -1;
        const modelo = elegirModelo(azar, { bici: true });
        const largo = MODELOS_VEHICULO[modelo].largo;
        const x = -sentido * 30;
        if (puedeAparecer(coches, sentido, x, largo)) { const vmax = velocidadMaxima(modelo, azar()); coches.push({ x, sentido, v: vmax * 0.8, vmax, largo, modelo }); }
      }
      // Alguien cruza cuando puede (como en la vista).
      if (cebra.ocupada && t > hasta) cebra.ocupada = false;
      if (!cebra.ocupada && azar() < dt * 0.25 && puedeCruzar(cebra, coches)) {
        cebra.ocupada = true; hasta = t + 3 + azar() * 2; cruces++;
        for (const c of coches) assert.ok(c.x + c.largo / 2 < cebra.x - cebra.ancho / 2 || c.x - c.largo / 2 > cebra.x + cebra.ancho / 2, 'al empezar a cruzar no hay nadie encima');
        adentro = true;
      }
      for (const c of coches) {
        const delante = delanteDe(c, coches);
        c.v = avanzarVelocidad(c.v, velocidadObjetivo(c, { delante, cebra }), dt);
      }
      for (const c of coches) c.x += c.sentido * c.v * dt;
      for (const c of coches) {
        const d = delanteDe(c, coches);
        if (d) assert.ok(huecoHasta(c, d) > 0, `semilla ${semilla}, t=${t.toFixed(1)}: se tocan (hueco ${huecoHasta(c, d).toFixed(3)})`);
        if (cebra.ocupada && adentro) {
          const solapa = c.x + c.largo / 2 > cebra.x - cebra.ancho / 2 && c.x - c.largo / 2 < cebra.x + cebra.ancho / 2;
          assert.ok(!solapa, `semilla ${semilla}, t=${t.toFixed(1)}: un vehículo entra en la cebra con gente cruzando`);
        }
      }
      coches = coches.filter((c) => Math.abs(c.x) < 40);
    }
    assert.ok(cruces > 20, `hubo cruces (${cruces})`);
  }
});

test('tráfico: las palomas huyen de quien se acerca y los perros siguen a su dueño', () => {
  const paloma = { x: 10, z: 1.5 };
  assert.equal(debeHuir(paloma, [{ x: 10.5, z: 1.8 }]), true);
  assert.equal(debeHuir(paloma, [{ x: 14, z: 1.5 }]), false);
  assert.equal(debeHuir(paloma, [], 1), false);
  const cerca = { x: 9.8, z: 1.4 };
  assert.equal(amenazaCercana(paloma, [{ x: 30, z: 0 }, cerca]), cerca);
  const lejana = { x: 12, z: 1.5 };
  assert.equal(amenazaCercana(paloma, [lejana], 3), lejana, 'con más radio sí la ve');
  assert.equal(amenazaCercana(paloma, [lejana]), null);
  let perro = { x: 0, z: 0, rumbo: 0 };
  const dueno = { x: 5, z: 1, sentido: 1 };
  for (let i = 0; i < 120; i++) perro = { ...perro, ...seguirDueno(perro, dueno, 1 / 30) };
  assert.ok(Math.abs(perro.x - (dueno.x + 0.62)) < 0.05 && Math.abs(perro.z - (dueno.z + 0.28)) < 0.05, 'llega a su sitio junto al dueño');
  const otro = seguirDueno({ x: 0, z: 0 }, { x: 5, z: 1, sentido: -1 }, 0.5);
  assert.ok(otro.x > 0);
  const e = esperaAleatoria(() => 0.5, 10, 20);
  assert.equal(e, 15);
  assert.equal(sitioDelGato(0, 5), -1);
  for (const n of [1, 3, 8]) for (const semilla of [0, 7, 123456, -9]) { const i = sitioDelGato(n, semilla); assert.ok(i >= 0 && i < n); }
});

// ---------- Clima ----------
test('clima: el suelo se moja con la lluvia, se seca despacio y la nieve que se derrite lo deja húmedo', () => {
  let h = 0;
  for (let i = 0; i < TIEMPOS.mojarse * 10; i++) h = avanzarHumedad(h, { lluvia: 1 }, 0.1);
  assert.ok(Math.abs(h - 1) < 1e-9);
  const mitad = avanzarHumedad(0, { lluvia: 1 }, TIEMPOS.mojarse / 2);
  assert.ok(Math.abs(mitad - 0.5) < 1e-9);
  let seco = 1;
  for (let i = 0; i < TIEMPOS.secarse * 10; i++) seco = avanzarHumedad(seco, {}, 0.1);
  assert.ok(Math.abs(seco) < 1e-6, 'se seca del todo');
  assert.equal(avanzarHumedad(0, { derritiendo: 1 }, 1000), 0.55, 'derritiéndose la nieve queda a medio mojar');
  assert.equal(avanzarHumedad(1, { derritiendo: 1 }, 1000), 0.55, 'y baja hasta ahí');
  for (const raro of [NaN, -3, 7, undefined]) { const r = avanzarHumedad(raro, { lluvia: 1 }, 1); assert.ok(r >= 0 && r <= 1); }
  assert.equal(avanzarHumedad(0.4, { lluvia: 1 }, -5), 0.4, 'un dt negativo no cambia nada');
});

test('clima: la nieve se acumula poco a poco, no se posa con lluvia y se derrite al volver el buen tiempo', () => {
  let n = 0;
  for (let i = 0; i < TIEMPOS.nevarEntera * 10; i++) n = avanzarNieve(n, { nevando: 1 }, 0.1).nieve;
  assert.ok(Math.abs(n - 1) < 1e-6, 'nevada fuerte: cubre todo en ~100 s');
  const fina = avanzarNieve(0, { nevando: 0.3 }, 10).nieve;
  const fuerte = avanzarNieve(0, { nevando: 1 }, 10).nieve;
  assert.ok(fina > 0 && fina < fuerte, 'una nevada fina acumula menos');
  assert.equal(avanzarNieve(0.5, { nevando: 1, lluvia: true }, 10).nieve < 0.5, true, 'con lluvia no se posa: se derrite');
  const sin = avanzarNieve(1, {}, 60);
  assert.ok(sin.nieve < 1 && sin.derritiendo === 1);
  const normal = avanzarNieve(1, {}, 60).nieve;
  const calor = avanzarNieve(1, { calor: true }, 60).nieve;
  const lluvia = avanzarNieve(1, { lluvia: true }, 60).nieve;
  assert.ok(calor < normal && lluvia < normal, 'el calor y la lluvia la derriten antes');
  let todo = 1;
  for (let i = 0; i < TIEMPOS.derretirse * 10; i++) todo = avanzarNieve(todo, {}, 0.1).nieve;
  assert.ok(todo < 1e-6, 'al final no queda nada');
  assert.equal(avanzarNieve(0, {}, 100).derritiendo, 0, 'sin nieve no hay nada que derretir');
  for (const raro of [NaN, -3, 7]) { const r = avanzarNieve(raro, { nevando: 1 }, 1).nieve; assert.ok(r >= 0 && r <= 1); }
});

test('clima: el aspecto mojado, los destellos y los charcos solo suben con la humedad y la nieve los tapa en la vista', () => {
  const seco = aspectoMojado(0), mojado = aspectoMojado(1);
  assert.deepEqual(seco, { rugosidad: 1, oscuro: 1 });
  assert.ok(mojado.rugosidad < 0.5 && mojado.oscuro < 1 && mojado.oscuro > 0.5);
  assert.equal(opacidadDestello(0, 1), 0);
  assert.ok(opacidadDestello(1, 1) > opacidadDestello(1, 0), 'de noche se ven más');
  assert.ok(opacidadDestello(1, 0) > 0 && opacidadDestello(1, 0) < 0.2);
  assert.equal(opacidadCharcos(0.2), 0);
  assert.ok(opacidadCharcos(1) > 0.5 && opacidadCharcos(1) <= 0.6);
  assert.equal(nieveEnMobiliario(0.1), 0);
  assert.equal(nieveEnMobiliario(1), 1);
  assert.ok(nieveEnMobiliario(0.6) > 0 && nieveEnMobiliario(0.6) < 0.6, 'llega más tarde que en los tejados');
});

// ---------- Cámara cinemática ----------
const FINAL = { x: 20, giro: 0.2, distancia: 25 };

test('cámara: el plano de presentación empieza lejos y acaba exactamente en el encuadre normal', () => {
  const p = planoPresentacion(FINAL, { distMax: 34 });
  assert.ok(p.duracion >= 2.5 && p.duracion <= 4, '~3 s');
  const ini = poseEnPlano(p, 0), fin = poseEnPlano(p, p.duracion);
  assert.ok(ini.distancia > FINAL.distancia && ini.distancia <= 34);
  assert.ok(Math.abs(ini.x - FINAL.x) > 1 && Math.abs(ini.giro - FINAL.giro) > 0.1);
  assert.deepEqual(fin, FINAL);
  assert.deepEqual(poseEnPlano(p, 99), FINAL, 'después del final se queda quieta');
  assert.deepEqual(poseEnPlano(p, -5), ini, 'antes del principio también');
  let anterior = Infinity;
  for (let t = 0; t <= p.duracion + 1e-9; t += p.duracion / 40) {
    const { distancia } = poseEnPlano(p, t);
    assert.ok(distancia <= anterior + 1e-9, 'se acerca sin ir y venir');
    anterior = distancia;
  }
  const medio = poseEnPlano(p, p.duracion / 2);
  assert.ok(medio.distancia < ini.distancia && medio.distancia > fin.distancia);
});

test('cámara: con movimiento reducido el plano es corto y casi no se mueve', () => {
  const p = planoPresentacion(FINAL, { distMax: 34, reducido: true });
  assert.equal(p.duracion, DURACION_REDUCIDO);
  const ini = poseEnPlano(p, 0);
  assert.equal(ini.x, FINAL.x);
  assert.equal(ini.giro, FINAL.giro);
  assert.ok(ini.distancia / FINAL.distancia < 1.2, 'un zoom mínimo');
  assert.deepEqual(poseEnPlano(p, p.duracion), FINAL);
  assert.ok(planoCelebracion(FINAL, 33, { reducido: true }).duracion <= DURACION_REDUCIDO);
});

test('cámara: el plano de celebración se acerca al local y vuelve al mismo sitio', () => {
  const p = planoCelebracion(FINAL, 33, { distMin: 9 });
  assert.equal(p.nombre, 'celebracion');
  assert.deepEqual(poseEnPlano(p, 0), FINAL);
  assert.deepEqual(poseEnPlano(p, p.duracion), FINAL);
  const cerca = poseEnPlano(p, 1.5);
  assert.equal(cerca.x, 33);
  assert.ok(cerca.distancia < FINAL.distancia && cerca.distancia >= 9);
  const muyCerca = planoCelebracion({ x: 5, giro: 0, distancia: 10 }, 5, { distMin: 9 });
  assert.ok(poseEnPlano(muyCerca, 1.5).distancia >= 9, 'no pasa del zoom mínimo');
});

test('cámara: limitarPose respeta el raíl, el giro y el zoom', () => {
  const lim = { raiL: { x0: 2, x1: 40 }, giroMax: 0.45, distMin: 9, distMax: 34 };
  assert.deepEqual(limitarPose({ x: -9, giro: 3, distancia: 100 }, lim), { x: 2, giro: 0.45, distancia: 34 });
  assert.deepEqual(limitarPose({ x: 99, giro: -3, distancia: 1 }, lim), { x: 40, giro: -0.45, distancia: 9 });
  assert.deepEqual(limitarPose(FINAL, lim), FINAL);
});

test('cámara: el reproductor avanza con el tiempo, termina una sola vez y se cancela con cualquier cosa', () => {
  const r = crearReproductor();
  assert.equal(r.activo(), false);
  assert.equal(r.avanzar(0.1), null);
  const p = planoPresentacion(FINAL);
  r.iniciar(p);
  assert.equal(r.activo(), true);
  let ultimo = null;
  let pasos = 0;
  while (r.activo() && pasos < 1000) { ultimo = r.avanzar(0.1); pasos++; }
  assert.equal(ultimo.terminado, true);
  assert.deepEqual(ultimo.pose, FINAL);
  assert.ok(Math.abs(pasos * 0.1 - DURACION_PRESENTACION) < 0.2);
  assert.equal(r.activo(), false);
  r.iniciar(p);
  r.avanzar(0.5);
  r.cancelar();
  assert.equal(r.activo(), false);
  assert.equal(r.avanzar(0.1), null);
  r.iniciar(p);
  const primero = r.avanzar(100); // un salto enorme (pestaña en segundo plano)
  assert.equal(primero.terminado, true);
});

test('cámara: la presentación se enseña una vez por sesión y se puede apagar en Ajustes', () => {
  const sesion = memoria();
  assert.equal(presentacionVista(sesion), false);
  marcarPresentacionVista(sesion);
  assert.equal(presentacionVista(sesion), true);
  assert.equal(presentacionVista(null), true, 'sin sessionStorage no se molesta');
  const m = memoria();
  assert.equal(CLAVE_PRESENTACION, 'la-calle:presentacion');
  assert.equal(leerPresentacion(m), true);
  guardarPresentacion(m, false);
  assert.equal(leerPresentacion(m), false);
});

// ---------- Foto ----------
test('foto: el nombre del fichero lleva el local y la fecha, sin tildes ni símbolos', () => {
  const f = fecha(2026, 12, 3);
  assert.equal(nombreFichero('El Rincón de la Esquina', f), 'la-calle-el-rincon-de-la-esquina-2026-12-03.png');
  assert.equal(nombreFichero('', f), 'la-calle-2026-12-03.png');
  assert.equal(nombreFichero('¡¡¡???', f), 'la-calle-2026-12-03.png');
  assert.equal(nombreFichero(undefined, f), 'la-calle-2026-12-03.png');
  const largo = nombreFichero('x'.repeat(200), f);
  assert.ok(largo.length < 70 && largo.endsWith('-2026-12-03.png'));
  assert.match(nombreFichero('Bar "Pepe" / Niño & Co.', f), /^la-calle-bar-pepe-nino-co-2026-12-03\.png$/);
});

test('foto: la fecha sale en español, siempre', () => {
  assert.equal(fechaLarga(fecha(2026, 12, 23)), '23 de diciembre de 2026');
  assert.equal(fechaLarga(fecha(2027, 1, 1)), '1 de enero de 2027');
  assert.equal(fechaLarga(fecha(2027, 9, 9)), '9 de septiembre de 2027');
});

test('foto: las medidas del marco dejan sitio para el pie y no pasan del máximo', () => {
  for (const [w, h] of [[800, 450], [1600, 900], [3840, 2160], [360, 640], [10, 10]]) {
    const d = disposicionMarco(w, h, 2400);
    assert.ok(d.foto.w <= 2400 && d.foto.h <= 2400);
    assert.ok(Math.abs(d.foto.w / d.foto.h - w / h) < 0.02, `${w}x${h} conserva la proporción`);
    assert.equal(d.foto.x, d.margen);
    assert.equal(d.foto.y, d.margen);
    assert.ok(d.lienzo.w === d.foto.w + 2 * d.margen);
    assert.ok(d.lienzo.h > d.foto.h + d.margen + 40, 'cabe el pie con el texto');
    assert.equal(d.pie.y, d.foto.y + d.foto.h);
    assert.ok(d.pie.y + d.pie.alto <= d.lienzo.h + 0.5, 'el pie cabe dentro del lienzo');
    assert.ok(d.margen >= 14);
  }
  assert.equal(disposicionMarco(800, 450, 2400).escala, 1, 'si cabe, no se reduce');
  assert.ok(disposicionMarco(4800, 2700, 2400).escala < 1);
  assert.ok(disposicionMarco(0, 0).foto.w >= 1, 'una medida cero no rompe nada');
});

test('foto: compartir solo si el navegador sabe compartir archivos', () => {
  class Archivo { constructor(partes, nombre, opciones) { this.nombre = nombre; this.type = opciones?.type; } }
  assert.equal(puedeCompartir(undefined, Archivo), false);
  assert.equal(puedeCompartir({}, Archivo), false);
  assert.equal(puedeCompartir({ share() {} }, Archivo), false, 'sin canShare');
  assert.equal(puedeCompartir({ share() {}, canShare: () => false }, Archivo), false);
  assert.equal(puedeCompartir({ share() {}, canShare: (d) => d.files.length === 1 && d.files[0].type === 'image/png' }, Archivo), true);
  assert.equal(puedeCompartir({ share() {}, canShare() { throw new Error('boom'); } }, Archivo), false);
  assert.equal(puedeCompartir({ share() {}, canShare: () => true }, null), false, 'sin File');
});

// ---------- Textos, ajustes, botones y documentos ----------
test('textos: los de la calle en 3D y los del modo desarrollador existen', () => {
  const c = T.calle3d;
  for (const k of ['titulo', 'etiqueta']) assert.ok(c.cine[k]);
  for (const k of ['titulo', 'dialogo', 'descargar', 'compartir', 'cerrar', 'descargada', 'compartida', 'texto', 'error']) assert.ok(c.foto[k], k);
  for (const a of ['decoracion', 'vida', 'presentacion']) for (const k of ['etiqueta', 'si', 'no']) assert.ok(c.ajustes[a][k], `${a}.${k}`);
  const g = T.desarrollador.graficos;
  assert.deepEqual(Object.keys(g.temporadas).sort(), ['auto', 'fiestas', 'navidad', 'ninguna', 'otono', 'primavera', 'verano']);
  assert.deepEqual(Object.keys(g.climas).sort(), ['auto', 'despejado', 'lluvia', 'nieve']);
  for (const t of TEMPORADAS) assert.ok(g.temporadas[t], t);
  assert.ok(T.desarrollador.secciones.graficos);
  assert.match(g.hechoTemporada('x'), /x/);
  assert.match(g.hechoClima('y'), /y/);
});

test('sonido: el claxon lejano y el ladrido son efectos del juego', () => {
  assert.ok(EFECTOS.includes('claxon'));
  assert.ok(EFECTOS.includes('ladrido'));
  assert.ok(EFECTOS.includes('aleteo'), 'el aleteo de las palomas ya existía');
});

test('interfaz: los botones 🎬 y 📷, los tres ajustes y las teclas están en la página y en app.js', () => {
  const html = leer('index.html');
  assert.match(html, /data-camara="cine"/);
  assert.match(html, /data-camara="foto"/);
  for (const id of ['decoracion-ajuste', 'vida-ajuste', 'presentacion-ajuste']) assert.ok(html.includes(`id="${id}"`), id);
  const app = leer('js/ui/app.js');
  for (const trozo of ["tecla === 'c'", "tecla === 'v'", 'hacerFotoCalle', 'cinematica()', "'decoracion-ajuste'", 'vistaCalle:']) assert.ok(app.includes(trozo), trozo);
  const dev = leer('js/ui/desarrollador.js');
  for (const accion of ['temporadaCalle', 'climaCalle', 'nieveYa', 'sueloMojado', 'cineCalle', 'fotoCalle']) assert.ok(dev.includes(`${accion}()`), accion);
});

test('módulos: la vista de la calle usa los módulos nuevos y fotoLocal.js exporta lo prometido', () => {
  const vista = leer('js/ui/calle3d/vistaCalle3d.js');
  for (const modulo of ['climaCalle', 'decoracionTemporada', 'particulasTemporada', 'vehiculos', 'animales', 'camaraCine', 'fotoLocal']) assert.ok(vista.includes(`${modulo}.js`), modulo);
  const foto = leer('js/ui/fotoLocal.js');
  for (const nombre of ['capturarFoto', 'descargarFoto', 'compartirFoto', 'mostrarFoto']) assert.match(foto, new RegExp(`export (async )?function ${nombre}`));
  assert.ok(existsSync(new URL('../docs/graficos.md', import.meta.url)), 'docs/graficos.md');
  assert.doesNotMatch(foto, /preserveDrawingBuffer\s*:\s*true/, 'la captura no necesita preserveDrawingBuffer');
});

test('módulos: lo de js/sim queda intacto (la calle en 3D es solo visual)', () => {
  for (const f of ['js/ui/calle3d/climaReglas.js', 'js/ui/calle3d/trafico.js', 'js/ui/calle3d/temporada.js', 'js/ui/calle3d/camaraCine.js', 'js/ui/calle3d/presupuesto.js']) {
    assert.doesNotMatch(leer(f), /from '\.\.\/\.\.\/sim|from 'three'/, `${f} no depende de la simulación ni de three.js`);
  }
});

test('DECEL_COMODA es positiva y el hueco mínimo deja sitio', () => {
  assert.ok(DECEL_COMODA > 0 && HUECO_MIN > 0.3);
});
