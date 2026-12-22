// Minijuegos de arreglo de S4 (docs/sabotaje.md, 6.4): espantar, desmentir, rueda y cables. Solo la lógica pura (sin DOM ni
// lienzo), el registro `ARREGLOS_UI`, el catálogo `listo` de la interfaz y los textos. Lo que se ve y se oye se prueba a mano.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as espantar from '../js/ui/minijuegos/arreglos/espantarLogica.js';
import * as desmentir from '../js/ui/minijuegos/arreglos/desmentirLogica.js';
import * as rueda from '../js/ui/minijuegos/arreglos/ruedaLogica.js';
import * as cables from '../js/ui/minijuegos/arreglos/cablesLogica.js';
import { ARREGLOS_UI, IDS_ARREGLOS } from '../js/ui/minijuegos/arreglos/index.js';
import { opcionesDeArreglo } from '../js/ui/panelSabotajes.js';
import { CATALOGO_UI, IDS_SABOTAJES_LISTOS, GRUPOS_SABOTAJES } from '../js/ui/textosSabotajes.js';
import { SABOTAJES, IDS_SABOTAJES } from '../js/sim/datos/sabotajes.js';
import { EFECTOS } from '../js/ui/sonido.js';
import { T } from '../js/textos.js';

const SEMILLAS = [0, 1, 7, 12345, 99999, 4294967295];
const JSONcopia = (x) => JSON.parse(JSON.stringify(x));

// ---------- Espantar ----------

test('espantar moscas: matar a todas termina, no se puede fallar y el avance se guarda y se retoma', () => {
  for (const semilla of SEMILLAS) {
    const j = espantar.crearJuego({ variante: 'moscas', semilla });
    assert.equal(j.total, espantar.DIFICULTAD.moscas.cantidad);
    assert.equal(j.guardar(), null, 'sin empezar no hay nada que guardar');
    let pasos = 0;
    while (!j.terminado && pasos++ < 20000) {
      j.avanzar(1 / 30);
      const mosca = j.bichos.find((b) => b.viva);
      if (mosca) j.golpear(mosca.x, mosca.y);
    }
    assert.ok(j.terminado, `semilla ${semilla}`);
    assert.equal(j.quedan, 0);
    assert.equal(j.fraccion(), 1);
    assert.ok(['bien', 'perfecto'].includes(j.resultado()));
  }
  const j = espantar.crearJuego({ variante: 'moscas', semilla: 5 });
  assert.equal(j.golpear(0, 0), 0, 'un manotazo en falso no mata nada');
  assert.equal(j.fallos, 1);
  for (let i = 0; i < 30; i++) j.avanzar(1 / 30);
  const avance = JSONcopia(j.guardar());
  assert.ok(avance.fraccion >= 0 && avance.fraccion < 1);
  assert.equal(espantar.crearJuego({ variante: 'moscas', semilla: 5, progreso: avance }).retomado, true);
  assert.equal(espantar.crearJuego({ variante: 'moscas', semilla: 6, progreso: avance }).retomado, false, 'otra semilla: de cero');
  assert.equal(espantar.crearJuego({ variante: 'palomas', semilla: 5, progreso: avance }).retomado, false, 'otra variante: de cero');
  assert.equal(espantar.crearJuego({ variante: 'moscas', semilla: 5, progreso: { v: 1 } }).retomado, false, 'basura: de cero');
});

test('espantar palomas: hay que barrer cerca; con el escobazo del teclado basta uno fuerte', () => {
  for (const semilla of SEMILLAS) {
    const j = espantar.crearJuego({ variante: 'palomas', semilla });
    assert.equal(j.total, espantar.DIFICULTAD.palomas.cantidad);
    let pasos = 0;
    while (!j.terminado && pasos++ < 20000) {
      j.avanzar(1 / 30);
      const paloma = j.bichos.find((b) => !b.vuela);
      if (paloma) j.barrer(paloma.x, paloma.y, 6);
    }
    assert.ok(j.terminado, `semilla ${semilla}`);
  }
  const j = espantar.crearJuego({ variante: 'palomas', semilla: 3 });
  const p = j.bichos[0];
  assert.equal(j.asustar(p.x, p.y, 1), 0, 'un roce no las espanta');
  assert.equal(j.escobazo(p.x, p.y) >= 1, true);
});

// ---------- Desmentir ----------

test('desmentir: las tres variantes se pueden terminar y salen siempre iguales de la misma semilla', () => {
  for (const variante of desmentir.VARIANTES) {
    for (const semilla of SEMILLAS) {
      const j = desmentir.crearJuego({ variante, semilla });
      assert.deepEqual(desmentir.crearJuego({ variante, semilla }).elementos, j.elementos);
      if (variante === 'inspeccion') {
        const equivocado = j.elementos.findIndex((e) => e.id !== j.siguiente);
        assert.equal(j.pulsar(equivocado), 'mal');
        assert.equal(j.fallos, 1);
        let pasos = 0;
        while (!j.terminado && pasos++ < 50) {
          const k = j.elementos.findIndex((e) => e.id === j.siguiente);
          assert.equal(j.pulsar(k), 'bien');
          j.avanzar(1);
        }
      } else {
        for (let k = 0; k < j.elementos.length && !j.terminado; k++) j.pulsar(k);
      }
      assert.ok(j.terminado, `${variante} ${semilla}`);
      assert.equal(j.pendientes, 0);
      assert.equal(j.fraccion(), 1);
      assert.ok(['bien', 'perfecto'].includes(j.resultado()));
    }
  }
});

test('desmentir: el avance se guarda, se retoma y no vale para otra variante ni otra semilla', () => {
  const j = desmentir.crearJuego({ variante: 'reserva_fantasma', semilla: 4 });
  j.pulsar(0);
  j.avanzar(1);
  const avance = JSONcopia(j.guardar());
  const k = desmentir.crearJuego({ variante: 'reserva_fantasma', semilla: 4, progreso: avance });
  assert.equal(k.retomado, true);
  assert.equal(k.marca(0), j.marca(0));
  assert.equal(desmentir.crearJuego({ variante: 'resena_falsa', semilla: 4, progreso: avance }).retomado, false);
  assert.equal(desmentir.crearJuego({ variante: 'reserva_fantasma', semilla: 5, progreso: avance }).retomado, false);
});

// ---------- Rueda ----------

test('rueda: cuatro pasos (aflojar, quitar, poner, apretar), las tuercas en cruz y sin forma de fallar', () => {
  const D = rueda.DIFICULTAD;
  for (const semilla of SEMILLAS) {
    const j = rueda.crearJuego({ semilla });
    assert.ok(rueda.CRUCES.some((c) => c.join() === j.cruz.join()));
    // en cruz: la segunda tuerca está enfrente de la primera (las dos suman 2 o 4 en el orden 0 arriba-izq, 1 arriba-der...)
    assert.equal((j.cruz[0] + 2) % 4, j.cruz[1]);
    assert.equal((j.cruz[2] + 2) % 4, j.cruz[3]);
    const tuercas = () => {
      let pasos = 0;
      const fase = j.fase;
      while (j.fase === fase && pasos++ < 50) {
        const n = D.tuercas[j.actual];
        assert.equal(j.presionar(n.x, n.y), 'tuerca');
        for (let i = 0; i < 40 && j.sosteniendo; i++) { j.mantener(n.x, n.y, 0.05); j.avanzar(0.05); }
        j.soltar(n.x, n.y);
      }
    };
    assert.equal(j.fase, 'aflojar');
    tuercas();
    assert.equal(j.fase, 'quitar');
    assert.equal(j.presionar(D.cubo.x, D.cubo.y), 'coger');
    assert.equal(j.soltar(D.cubo.x + 10, D.cubo.y), 'vuelve', 'soltada cerca del cubo, vuelve');
    j.presionar(D.cubo.x, D.cubo.y);
    assert.equal(j.soltar(D.suelo.x, D.suelo.y), 'quitada');
    assert.equal(j.fase, 'poner');
    assert.equal(j.presionar(D.repuesto.x, D.repuesto.y), 'coger');
    assert.equal(j.soltar(D.repuesto.x, 20), 'vuelve', 'soltada lejos del cubo, vuelve');
    j.presionar(D.repuesto.x, D.repuesto.y);
    assert.equal(j.soltar(D.cubo.x, D.cubo.y), 'puesta');
    assert.equal(j.fase, 'apretar');
    tuercas();
    assert.ok(j.terminado);
    assert.equal(j.fraccion(), 1);
    assert.ok(['bien', 'perfecto'].includes(j.resultado()));
  }
});

test('rueda: pulsar otra tuerca solo cuenta un fallo por pulsación; se guarda por fase y se retoma', () => {
  const D = rueda.DIFICULTAD;
  const j = rueda.crearJuego({ semilla: 1 });
  const otra = D.tuercas.findIndex((_, k) => k !== j.actual);
  assert.equal(j.presionar(D.tuercas[otra].x, D.tuercas[otra].y), 'orden');
  assert.equal(j.presionar(D.tuercas[otra].x, D.tuercas[otra].y), 'orden');
  assert.equal(j.fallos, 1);
  const avance = JSONcopia(j.guardar());
  assert.equal(rueda.crearJuego({ semilla: 1, progreso: avance }).retomado, true);
  assert.equal(rueda.crearJuego({ semilla: 2, progreso: avance }).retomado, false);
  assert.equal(rueda.crearJuego({ semilla: 1, progreso: { ...avance, fase: 'poner' } }).retomado, false, 'una fase que no casa con las ruedas');
});

// ---------- Cables ----------

test('cables: las tomas son una permutación que no deja ningún cable en su sitio natural', () => {
  for (const semilla of SEMILLAS) {
    const tomas = cables.tomasDeSemilla(semilla);
    assert.deepEqual([...tomas].sort(), [0, 1, 2, 3]);
    assert.ok(!tomas.every((c, j) => c === j));
    assert.deepEqual(cables.secuenciaDeSemilla(semilla).slice().sort(), [0, 1, 2, 3]);
    assert.deepEqual(cables.tomasDeSemilla(semilla), tomas, 'determinista');
  }
});

test('cables apagon: cada cable a su toma; equivocarse suelta el cable y solo cuenta un fallo', () => {
  for (const semilla of SEMILLAS) {
    const j = cables.crearJuego({ variante: 'apagon', semilla });
    assert.equal(j.elegirToma(0), 'nada');
    const cable = j.tomas[0] === 0 ? 1 : 0;
    assert.equal(j.elegirCable(cable), 'elegido');
    const mala = j.tomas.findIndex((c) => c !== cable);
    assert.equal(j.elegirToma(mala), 'mal');
    assert.equal(j.fallos, 1);
    assert.equal(j.elegido, -1);
    for (let c = 0; c < 4; c++) {
      assert.equal(j.elegirCable(c), 'elegido');
      assert.equal(j.elegirToma(j.tomas.indexOf(c)), 'bien');
      j.avanzar(1);
      if (c === 1) {
        const avance = JSONcopia(j.guardar());
        assert.equal(cables.crearJuego({ variante: 'apagon', semilla, progreso: avance }).retomado, true);
        assert.equal(cables.crearJuego({ variante: 'ruido', semilla, progreso: avance }).retomado, false);
      }
    }
    assert.ok(j.terminado);
    assert.equal(j.resultado(), 'perfecto', 'con 4 s de juego y un solo fallo, todavía es perfecto');
  }
  const torpe = cables.crearJuego({ variante: 'apagon', semilla: 1 });
  const cable0 = torpe.tomas[0] === 0 ? 1 : 0;
  for (let i = 0; i < 2; i++) { torpe.elegirCable(cable0); torpe.elegirToma(torpe.tomas.findIndex((c) => c !== cable0)); }
  assert.equal(torpe.fallos, 2);
  for (let c = 0; c < 4; c++) { torpe.elegirCable(c); torpe.elegirToma(torpe.tomas.indexOf(c)); }
  assert.equal(torpe.resultado(), 'bien', 'con dos fallos ya no es perfecto');
});

test('cables ruido: bajar los mandos en el orden en que suenan; fallar los sube otra vez', () => {
  for (const semilla of SEMILLAS) {
    const j = cables.crearJuego({ variante: 'ruido', semilla });
    const s = j.secuencia;
    assert.equal(j.pulsarMando(s[0]), 'bien');
    assert.equal(j.pulsarMando(s[0]), 'ya', 'un mando bajado no se vuelve a pulsar');
    assert.equal(j.pulsarMando(s[2]), 'mal');
    assert.equal(j.hechos, 0, 'se empieza otra vez');
    assert.equal(j.fallos, 1);
    for (const k of s) assert.equal(j.pulsarMando(k), 'bien');
    assert.ok(j.terminado);
  }
});

// ---------- Registro, catálogo y textos ----------

test('ARREGLOS_UI: los cinco juegos cumplen el contrato y cubren los diez sabotajes', () => {
  assert.deepEqual([...IDS_ARREGLOS].sort(), ['cables', 'desmentir', 'espantar', 'limpieza', 'rueda']);
  for (const [id, m] of Object.entries(ARREGLOS_UI)) {
    assert.equal(m.id, id);
    assert.equal(typeof m.iniciar, 'function');
    for (const campo of ['nombre', 'titulo', 'instrucciones', 'instruccionesTactil']) assert.ok(typeof m[campo] === 'string' && m[campo].length > 4, `${id}.${campo}`);
    for (const [v, x] of Object.entries(m.variantes)) {
      for (const campo of ['titulo', 'instrucciones', 'instruccionesTactil']) assert.ok(typeof x[campo] === 'string' && x[campo].length > 4, `${id}.${v}.${campo}`);
      assert.ok(x.icono.length >= 1);
      assert.match(x.instruccionesTactil, /dedo/i, `${id}.${v} dice cómo se juega con el dedo`);
    }
  }
  // cada sabotaje usa un juego que existe, y su id es una variante de ese juego
  for (const id of IDS_SABOTAJES) {
    const juego = SABOTAJES[id].arreglo;
    assert.ok(Object.hasOwn(ARREGLOS_UI, juego), `${id} → ${juego}`);
    assert.ok(Object.hasOwn(ARREGLOS_UI[juego].variantes, id), `${id} es variante de ${juego}`);
  }
});

test('opcionesDeArreglo: con los cinco juegos, todos los sabotajes ofrecen el minijuego gratis y pagar', () => {
  for (const id of IDS_SABOTAJES) {
    const opciones = opcionesDeArreglo({}, { id }, 100);
    assert.deepEqual(opciones.map((o) => o.modo), ['minijuego', 'pagar'], id);
    assert.equal(opciones[0].coste, 0);
    assert.equal(opciones[0].juego, SABOTAJES[id].arreglo);
    assert.equal(opciones[0].variante, id);
  }
});

test('catálogo de la interfaz: los diez están listos, con grupo, icono, botón y sonido de llegada que existen', () => {
  assert.equal(IDS_SABOTAJES_LISTOS.length, IDS_SABOTAJES.length);
  for (const id of IDS_SABOTAJES) {
    const d = CATALOGO_UI[id];
    assert.equal(d.listo, true, id);
    assert.ok(GRUPOS_SABOTAJES.includes(d.grupo), `${id}.grupo`);
    assert.ok(typeof d.jugar === 'string' && d.jugar.length > 4, `${id}.jugar`);
    assert.ok(d.iconoArreglo.length >= 1);
    assert.ok(EFECTOS.includes(d.sonidoLlegada), `${id}.sonidoLlegada «${d.sonidoLlegada}» no es un efecto`);
  }
  for (const g of GRUPOS_SABOTAJES) {
    assert.ok(IDS_SABOTAJES.some((id) => CATALOGO_UI[id].grupo === g), `el grupo ${g} no está vacío`);
    assert.ok(T.sabotaje.dialogo.grupos[g].length > 4);
  }
});

test('palomas sin terraza y apagón fuera de hora siguen explicando por qué no se puede', () => {
  assert.equal(CATALOGO_UI.palomas.sinGracia, 'No tiene terraza.');
  assert.match(CATALOGO_UI.apagon.sinGracia, /20:30/);
});

test('textos de los minijuegos de S4: cada variante tiene título e instrucciones de ratón y de dedo', () => {
  const tx = T.sabotaje;
  for (const v of ['moscas', 'palomas']) for (const c of ['titulo', 'instrucciones', 'instruccionesTactil', 'lienzo', 'ayuda']) assert.ok(tx.espantar[c][v].length > 4, `espantar.${c}.${v}`);
  for (const v of ['resena_falsa', 'reserva_fantasma', 'inspeccion']) for (const c of ['titulo', 'instrucciones', 'instruccionesTactil']) assert.ok(tx.desmentir[c][v].length > 4, `desmentir.${c}.${v}`);
  for (const v of ['apagon', 'ruido']) for (const c of ['titulo', 'instrucciones', 'instruccionesTactil']) assert.ok(tx.cables[c][v].length > 4, `cables.${c}.${v}`);
  for (const f of ['aflojar', 'quitar', 'poner', 'apretar']) assert.ok(tx.rueda.fases[f].nombre.length > 2 && tx.rueda.fases[f].ayuda.length > 5, f);
  assert.equal(tx.rueda.paso(2, 4, 'Quitar'), 'Paso 2 de 4: Quitar');
  assert.ok(tx.espantar.quedanMoscas(1).includes('1 mosca') && tx.espantar.quedanMoscas(5).includes('5 moscas'));
  assert.ok(tx.arreglo.seguir('🪰 Espantar jugando', 40).includes('40'));
  assert.ok(tx.cables.tuTurno(1).includes('1 mando') && tx.cables.tuTurno(3).includes('3 mandos'));
});
