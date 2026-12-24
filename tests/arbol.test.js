// Árbol de habilidades del prestigio (docs/arbol-prestigio.md): catálogo, canales del motor, requisitos y motivos de rechazo,
// ruta combinada, repartir de nuevo, rebajas y reventa, sabotajes, ausencia, comercio, servidor y modo desarrollador.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearEstado, avanzar } from '../js/sim/estado.js';
import {
  aplicarAccion, aplicarEnLocal, costeObjeto, costeAspecto, costeLogo, costeMejora, valorVenta, motivoOpcionBloqueada,
} from '../js/sim/acciones.js';
import {
  crearLocal, estadisticasLocal, limitesCapacidad, factorDistancia, factorRuta, visibilidad, sueldoMejora, escalar,
} from '../js/sim/local.js';
import { analizarPlano } from '../js/sim/plano.js';
import { ULTIMA_CATEGORIA } from '../js/sim/datos/categorias.js';
import { OBJETOS, IDS_OBJETOS, IDS_OBJETOS_PRESTIGIO } from '../js/sim/datos/objetos.js';
import { IDS_OBJETOS_COMERCIO } from '../js/sim/datos/comercio/objetos.js';
import {
  MEJORAS_PRESTIGIO, IDS_ARBOL, IDS_MEJORAS_PRESTIGIO, IDS_RAMAS, RAMAS, CANALES, COSTE_ARBOL, REGLAS_ARBOL, LINEA_COMERCIO,
  bonoPrestigio, costeNodo, estrellasGastadas, nivelPrestigio, prestigioInicial, textosMejoraPrestigio, valorPrestigio, valoresNodo,
} from '../js/sim/datos/prestigio.js';
import { motivoNoMejorar, motivoNoReiniciar, modoReinicio } from '../js/sim/prestigio.js';
import { recompensaMinijuego, MAX_POR_DIA } from '../js/sim/minijuegos.js';
import { ponerseAlDia } from '../js/sim/sinConexion.js';
import { costeDefensa, duracionSabotaje, malaFamaPorCamara } from '../js/sim/sabotajes.js';
import { SABOTAJES, IDS_SABOTAJES, MALA_FAMA_SUMA } from '../js/sim/datos/sabotajes.js';
import { IDS_DEFENSAS } from '../js/sim/datos/defensas.js';
import { EPOCA_MS, INTERVALOS_POR_DIA, MS_POR_INTERVALO, msDesdeIntervalo } from '../js/sim/tiempo.js';
import { llenarArbol, quitarMejorasPrestigio } from '../js/dev/herramientas.js';
import { crearPartidaEnLinea } from '../js/red/enLinea.js';
import { atender, crearAlmacenMemoria } from '../servidor/sync.js';
import { cumplirMisiones, colocar } from './ayudas/misiones.js';

const T0 = EPOCA_MS + 400 * 24 * 3600 * 1000 + 13 * 3600 * 1000;
const nuevo = (opciones = {}) => crearEstado({ semilla: 9, nombre: 'Casa Prueba', ahoraMs: T0, bots: 0, ...opciones });
const mejorar = (e, id) => aplicarAccion(e, { tipo: 'mejorarPrestigio', id });
const reiniciar = (e) => aplicarAccion(e, { tipo: 'reiniciarArbol' });
const alMaximo = (ids = IDS_ARBOL) => Object.fromEntries(ids.map((id) => [id, MEJORAS_PRESTIGIO[id].max]));
/** Un estado con estas estrellas y estos nodos. */
function con({ estrellas = 0, mejoras = {}, vueltas = 1, total = 200, ...opciones } = {}) {
  const e = nuevo(opciones);
  e.locales[0].prestigio = { estrellas, total, vueltas, mejoras: { ...mejoras } };
  return e;
}
/** Un local suelto con (y sin) estos nodos. */
const local = (mejoras, categoria = 2, linea = undefined) => ({ ...crearLocal('A', categoria, linea), prestigio: { ...prestigioInicial(), mejoras } });
/** Deja el local del jugador como un lujo con sus misiones cumplidas (se puede abrir un negocio nuevo). */
function terminarLujo(e) {
  const l = e.locales[0];
  const lujo = crearLocal(l.nombre, ULTIMA_CATEGORIA);
  for (const k of ['niveles', 'platos', 'plano', 'almacen', 'poseidos', 'categoria', 'records', 'dinero']) l[k] = lujo[k];
  cumplirMisiones(l);
  return e;
}

// ---------- Catálogo ----------

test('catálogo: 30 nodos en 5 ramas, 126 estrellas, ids únicos y costes y valores bien puestos', () => {
  assert.equal(IDS_ARBOL.length, 30);
  assert.equal(new Set(IDS_ARBOL).size, 30);
  assert.equal(COSTE_ARBOL, 126);
  assert.deepEqual(IDS_RAMAS, ['servicio', 'negocio', 'clientela', 'aspecto', 'resistencia']);
  const porRama = Object.fromEntries(IDS_RAMAS.map((r) => [r, 0]));
  let niveles = 0;
  for (const id of IDS_ARBOL) {
    const m = MEJORAS_PRESTIGIO[id];
    porRama[m.rama] += costeNodo(id);
    niveles += m.max;
    assert.ok(m.icono && m.nombre && m.descripcion, id);
    assert.equal(m.valores.length, m.max + 1, id);
    assert.equal(m.valores[0], 0, id);
    for (let n = 0; n < m.max; n++) {
      assert.ok(Number.isInteger(m.costes[n]) && m.costes[n] > 0, id);
      assert.ok(m.valores[n + 1] > m.valores[n], id);
    }
    assert.ok(m.columna >= 1 && m.columna <= 4 && Number.isInteger(m.fila), id);
  }
  assert.equal(niveles, 79);
  assert.deepEqual(porRama, { servicio: 23, negocio: 49, clientela: 27, aspecto: 13, resistencia: 14 });
  // Dos nodos no caen en el mismo sitio.
  assert.equal(new Set(IDS_ARBOL.map((id) => `${MEJORAS_PRESTIGIO[id].rama} ${MEJORAS_PRESTIGIO[id].columna} ${MEJORAS_PRESTIGIO[id].fila}`)).size, 30);
});

test('las 8 mejoras de siempre siguen igual: ids, orden, costes, valores y sin requisitos', () => {
  assert.deepEqual(IDS_MEJORAS_PRESTIGIO, ['ahorros', 'fama_inicial', 'propinas', 'sin_conexion', 'proveedores', 'diarias', 'recetario', 'nombre_conocido']);
  const resumen = Object.fromEntries(IDS_MEJORAS_PRESTIGIO.map((id) => [id, [MEJORAS_PRESTIGIO[id].costes, MEJORAS_PRESTIGIO[id].valores]]));
  assert.deepEqual(resumen, {
    ahorros: [[1, 1, 2, 3], [0, 5000, 15000, 40000, 100000]],
    fama_inicial: [[1, 2, 3], [0, 10, 20, 30]],
    propinas: [[1, 1, 2, 2, 3], [0, 4, 8, 12, 16, 20]],
    sin_conexion: [[1, 1, 2, 3], [0, 2, 4, 7, 10]],
    proveedores: [[1, 2, 3, 4], [0, 4, 8, 12, 16]],
    diarias: [[1, 1, 2], [0, 20, 40, 60]],
    recetario: [[1, 2, 2], [0, 20, 35, 50]],
    nombre_conocido: [[1, 2, 3], [0, 4, 8, 12]],
  });
  for (const id of IDS_MEJORAS_PRESTIGIO) {
    const m = MEJORAS_PRESTIGIO[id];
    assert.equal(m.exige, undefined, id);
    assert.equal(m.enRama, undefined, id);
    assert.deepEqual(m.canales, [], `${id}: el motor la lee por su id`);
  }
});

test('requisitos: existen, van de izquierda a derecha dentro de la rama y solo los finales piden estrellas en ella', () => {
  const finales = [];
  for (const id of IDS_ARBOL) {
    const m = MEJORAS_PRESTIGIO[id];
    if (m.exige) {
      const antes = MEJORAS_PRESTIGIO[m.exige[0]];
      assert.ok(antes, id);
      assert.ok(m.exige[1] >= 1 && m.exige[1] <= antes.max, id);
      assert.equal(antes.rama, m.rama, id);
      assert.ok(antes.columna < m.columna, `${id}: sin ciclos`);
      assert.ok(!antes.sabotajes || m.sabotajes, `${id}: quien juega solo no necesita un nodo de sabotajes`);
    }
    if (m.enRama) finales.push([id, m.enRama, m.columna]);
  }
  assert.deepEqual(finales, [['equipo_de_oro', 12, 4], ['casa_grande', 20, 4], ['leyenda', 14, 4], ['placa_oro', 7, 4]]);
});

test('con estrellas de sobra se llena todo lo que está a la venta, y cada final se alcanza sin salir de su rama', () => {
  const vendibles = IDS_ARBOL.filter((id) => MEJORAS_PRESTIGIO[id].listo !== false);
  const llenar = (e, ids) => {
    for (let sigue = true; sigue;) {
      sigue = false;
      for (const id of ids) { const r = mejorar(e, id); if (r.ok) { e = r.estado; sigue = true; } }
    }
    return e;
  };
  const e = llenar(con({ estrellas: COSTE_ARBOL }), IDS_ARBOL);
  const fuera = IDS_ARBOL.filter((id) => nivelPrestigio(e.locales[0], id) < MEJORAS_PRESTIGIO[id].max);
  for (const id of fuera) assert.ok(!vendibles.includes(id) || !vendibles.includes(MEJORAS_PRESTIGIO[id].exige?.[0]), id);
  assert.equal(e.locales[0].prestigio.estrellas, COSTE_ARBOL - estrellasGastadas(e.locales[0]));
  for (const rama of ['servicio', 'negocio', 'clientela']) {
    const ids = IDS_ARBOL.filter((id) => MEJORAS_PRESTIGIO[id].rama === rama);
    const r = llenar(con({ estrellas: 100 }), ids).locales[0];
    assert.ok(ids.every((id) => nivelPrestigio(r, id) === MEJORAS_PRESTIGIO[id].max), rama);
  }
});

test('máximos de cada canal: los de la tabla del diseño', () => {
  const lleno = local(alMaximo());
  const maximos = Object.fromEntries(CANALES.map((c) => [c, bonoPrestigio(lleno, c)]));
  assert.deepEqual(maximos, {
    servicio: 17, ruta: 50, produccion: 20, aforo: 15, minijuegos: 50, ingresos: 10, genero: 10, sueldos: 20, trato: 13, atractivo: 7,
    decoracion: 30, ambiente: 15, exclusivos: 40, horas: 4, sabotaje: 30, defensas: 40, mala_fama: 8,
  });
  for (const c of CANALES) {
    assert.equal(bonoPrestigio(local({}), c), 0);
    assert.equal(bonoPrestigio(crearLocal('Vecino'), c), 0, 'sin prestigio (los vecinos automáticos), nada');
  }
  assert.equal(bonoPrestigio(lleno, 'no_existe'), 0);
  assert.equal(bonoPrestigio(undefined, 'ruta'), 0);
});

// ---------- Comprar ----------

test('motivos de rechazo, en su orden y sin cobrar nada', () => {
  const falla = (e, id, texto) => {
    const antes = structuredClone(e);
    assert.match(motivoNoMejorar(e.locales[0], id), texto);
    const r = mejorar(e, id);
    assert.equal(r.ok, false);
    assert.match(r.error, texto);
    assert.deepEqual(e, antes, 'no cambia nada');
  };
  falla(con({ estrellas: 9 }), 'inventado', /no existe/);
  falla(con({ estrellas: 9 }), '__proto__', /no existe/);
  falla(con({ estrellas: 9, mejoras: { manitas: 2 } }), 'manitas', /al máximo/);
  falla(con({ estrellas: 9 }), 'ruta_combinada', /^Antes necesitas Manos rápidas \(nivel 1\)\.$/);
  falla(con({ estrellas: 9, mejoras: { manos_rapidas: 1 } }), 'sala_agil', /^Antes necesitas Manos rápidas \(nivel 2\)\.$/);
  falla(con({ mejoras: { manos_rapidas: 3, sala_agil: 2 } }), 'equipo_de_oro', /^Gasta 5 estrellas más en la rama Servicio\.$/);
  falla(con({ mejoras: { manos_rapidas: 3, sala_agil: 3, fuegos_vivos: 2 } }), 'equipo_de_oro', /^Gasta 1 estrella más en la rama Servicio\.$/);
  falla(con({ estrellas: 1, mejoras: { manos_rapidas: 1, ruta_combinada: 1 } }), 'ruta_combinada', /estrellas de prestigio suficientes/);
  const bot = { ...crearLocal('B'), bot: { estrategia: 'familiar' } };
  assert.match(aplicarEnLocal(bot, { tipo: 'mejorarPrestigio', id: 'manitas' }), /vecinos automáticos/);
  assert.equal(bot.prestigio, undefined);
  // En una tienda, el requisito se llama como allí.
  assert.match(motivoNoMejorar(local({}, 0, LINEA_COMERCIO), 'buen_ojo'), /Clientes generosos/);
});

test('comprar: cobra lo que cuesta cada nivel; las estrellas de la rama cuentan también las de las mejoras de siempre', () => {
  let e = con({ estrellas: 20, mejoras: { propinas: 5, proveedores: 3, ahorros: 1 } }); // 9 + 6 + 1 = 16 en Negocio
  assert.equal(estrellasGastadas(e.locales[0], 'negocio'), 16);
  for (const id of ['buen_ojo', 'buen_ojo', 'buen_genero']) e = mejorar(e, id).estado;
  assert.equal(e.locales[0].prestigio.estrellas, 20 - 1 - 2 - 1);
  assert.equal(estrellasGastadas(e.locales[0], 'negocio'), 20);
  assert.equal(estrellasGastadas(e.locales[0]), 20);
  const r = mejorar(e, 'casa_grande');
  assert.equal(r.ok, true, r.error);
  assert.equal(r.estado.locales[0].prestigio.estrellas, 12);
  assert.equal(r.estado.locales[0].prestigio.total, 200, 'lo ganado no baja');
});

test('un nodo ya comprado funciona aunque le falte el requisito, y un id desconocido se ignora y se conserva', () => {
  const l = local({ ruta_combinada: 2, de_otra_version: 3 });
  assert.equal(bonoPrestigio(l, 'ruta'), 30);
  assert.equal(nivelPrestigio(l, 'de_otra_version'), 0);
  let e = con({ estrellas: 5, mejoras: { de_otra_version: 3 } });
  e = mejorar(e, 'manitas').estado;
  e = avanzar(e, e.intervalo + 20).estado;
  assert.equal(e.locales[0].prestigio.mejoras.de_otra_version, 3);
  assert.equal(estrellasGastadas(e.locales[0]), 1);
});

// ---------- Motor ----------

test('factorRuta: sin el nodo es factorDistancia; crece con la ruta, rinde más de lejos y nunca pasa de 1 / (1 − r)', () => {
  for (const d of [0, 1, 2, 3.7, 6.4, 8, 20, 500]) {
    assert.equal(factorRuta(d, 0), factorDistancia(d));
    let antes = factorDistancia(d);
    for (const r of [0.15, 0.3, 0.5]) {
      const f = factorRuta(d, r);
      assert.ok(f > antes, `${d} con ${r}`);
      assert.ok(f / factorDistancia(d) < 1 / (1 - r));
      antes = f;
    }
  }
  const mejora = (d) => factorRuta(d, 0.5) / factorDistancia(d) - 1;
  assert.ok(mejora(8) > mejora(4) && mejora(4) > mejora(2));
  assert.ok(Math.abs(mejora(6.4) - 0.271) < 0.001, 'lo que dice la tabla del diseño');
});

test('un prestigio sin nodos nuevos no cambia ni un decimal, y los nodos de una rama solo cambian lo suyo', () => {
  const base = crearLocal('A', 3);
  const analisis = analizarPlano(base);
  assert.deepEqual(estadisticasLocal(local({}, 3)), estadisticasLocal(base));
  assert.deepEqual(limitesCapacidad(local({}, 3), 11), limitesCapacidad(base, 11));
  const cambia = (mejoras) => {
    const l = local(mejoras, 3);
    const a = limitesCapacidad(base, 11, analisis), b = limitesCapacidad(l, 11);
    return Object.fromEntries(Object.keys(a).filter((k) => a[k] !== b[k]).map((k) => [k, Math.round((b[k] / a[k] - 1) * 1000) / 10]));
  };
  assert.deepEqual(cambia({ manos_rapidas: 3 }), { sala: 12 });
  assert.deepEqual(cambia({ fuegos_vivos: 3 }), { cocina: 15 });
  assert.deepEqual(cambia({ sala_agil: 3 }), { mesas: 10 });
  assert.deepEqual(cambia({ equipo_de_oro: 1 }), { mesas: 5, cocina: 5, sala: 5 });
  assert.deepEqual(Object.keys(cambia({ ruta_combinada: 3 })), ['sala']);
  assert.deepEqual(cambia({ buen_ojo: 3, leyenda: 1, decorador: 3 }), {});
});

test('cada nodo hace lo que dice en las cuentas del local', () => {
  const l0 = local({});
  const cerca = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} frente a ${b}`);
  // Ingresos y atractivo se suman a los de las mejoras de siempre: un solo tanto por cien.
  cerca(estadisticasLocal(local({ propinas: 5, buen_ojo: 3, casa_grande: 1 })).propina / estadisticasLocal(l0).propina, 1.3);
  cerca(visibilidad(local({ nombre_conocido: 3, boca_a_boca: 2, leyenda: 1 }), 'cena') / visibilidad(l0, 'cena'), 1.19);
  assert.equal(sueldoMejora('camarero', local({ equipo_fiel: 3 })), escalar(sueldoMejora('camarero', l0), 80));
  assert.equal(costeMejora('camarero', 2, local({ equipo_fiel: 3 })), costeMejora('camarero', 2, l0), 'contratar cuesta lo mismo');
  assert.equal(recompensaMinijuego(local({ manitas: 2 }), 'cocina', 'perfecto'), escalar(recompensaMinijuego(l0, 'cocina', 'perfecto'), 150));
  assert.equal(MAX_POR_DIA, 4, 'los cobros al día no cambian');
  // Ambiente: solo lo que ponen los objetos, no los 20 de base.
  const conPlanta = (mejoras) => { const l = local(mejoras); l.niveles.ampliacion = 3; colocar(l, 'planta'); return estadisticasLocal(l); };
  const a = conPlanta({}), b = conPlanta({ buen_gusto: 3 });
  cerca(b.ambiente - a.ambiente, a.analisis.ambienteObjetos * 0.15 * a.analisis.agobio);
  // Horas: suman a las del encargado de noche, con el tope de 24.
  assert.equal(estadisticasLocal(l0).limiteHoras, 4);
  assert.equal(estadisticasLocal(local({ turno_largo: 2 })).limiteHoras, 8);
  const noche = local({ turno_largo: 2 });
  noche.niveles.turno_noche = 10;
  assert.equal(estadisticasLocal(noche).limiteHoras, 24);
});

test('en la simulación, buen género baja los gastos y buen trato sube la valoración sin tocar nada más ese intervalo', () => {
  const aMediodia = avanzar(con(), nuevo().intervalo + 160).estado;
  const tras = (mejoras) => {
    const e = structuredClone(aMediodia);
    e.locales[0].prestigio.mejoras = mejoras;
    return avanzar(e, e.intervalo + 1).estado.locales[0].stats.hoy;
  };
  const sin = tras({}), genero = tras({ buen_genero: 3 }), trato = tras({ buen_trato: 3 });
  assert.ok(sin.clientes > 0);
  assert.equal(genero.ingresos, sin.ingresos);
  assert.ok(genero.gastos < sin.gastos);
  assert.equal(trato.ingresos, sin.ingresos);
  assert.ok(trato.sumaValoraciones > sin.sumaValoraciones);
});

test('los vecinos automáticos no notan el árbol: ni prestigio ni números del generador de más', () => {
  const e = con({ mejoras: alMaximo(), bots: 3 });
  const fin = avanzar(e, e.intervalo + INTERVALOS_POR_DIA).estado;
  for (const b of fin.locales.slice(1)) assert.equal(b.prestigio, undefined);
});

// ---------- Precios ----------

test('rebajas: «Decorador» a la decoración, el aspecto y el logo; «Pieza única» a los exclusivos; nada a lo demás', () => {
  const l0 = local({}), l = local({ decorador: 3, pieza_unica: 2 });
  for (const tipo of new Set([...IDS_OBJETOS, ...IDS_OBJETOS_COMERCIO])) {
    const o = OBJETOS[tipo];
    const rebaja = o.requierePrestigio ? 40 : o.efectos.ambiente && !o.efectos.plazas && !o.efectos.seccion ? 30 : 0;
    assert.equal(costeObjeto(tipo, 1, l), escalar(costeObjeto(tipo, 1, l0), 100 - rebaja), tipo);
  }
  for (const [tipo, esperada] of [['planta', true], ['barra', false], ['mesa_terraza', false], ['puesto_fruta', false], ['fogon', false], ['cartel_ofertas', true]]) {
    assert.equal(costeObjeto(tipo, 0, l) < costeObjeto(tipo, 0, l0), esperada, tipo);
  }
  assert.equal(costeAspecto('suelo', 'azul', l), escalar(costeAspecto('suelo', 'azul', l0), 70));
  const sinLogo = { icono: 'ninguno', color: 'base' };
  assert.equal(costeLogo(sinLogo, 'pizza', 'rojo', l), escalar(costeLogo(sinLogo, 'pizza', 'rojo', l0), 70));
  // Sin local (precios del bar, para el techo de los vecinos) no hay rebaja.
  assert.equal(costeObjeto('planta', 0), OBJETOS.planta.costeBase);
});

test('comprar con todas las rebajas, repartir de nuevo y vender sin ellas nunca da beneficio', () => {
  for (const vueltas of [1, 2, 3, 8]) {
    for (let categoria = 0; categoria <= ULTIMA_CATEGORIA; categoria++) {
      const barato = local({ proveedores: 4, decorador: 3, pieza_unica: 2 }, categoria), caro = local({}, categoria);
      barato.prestigio.vueltas = vueltas;
      caro.prestigio.vueltas = vueltas;
      for (const tipo of new Set([...IDS_OBJETOS, ...IDS_OBJETOS_COMERCIO])) {
        for (const n of [0, 1, 4]) {
          assert.ok(valorVenta(tipo, n + 1, caro) <= costeObjeto(tipo, n, barato), `${tipo} n.º ${n + 1}, categoría ${categoria}, vuelta ${vueltas}`);
        }
      }
    }
  }
});

test('aspecto con requiereNodo: hace falta el nodo para elegirla, y sin el campo no cambia nada', () => {
  const opcion = { id: 'x', requiereNodo: ['coleccion', 2] };
  assert.match(motivoOpcionBloqueada(local({ coleccion: 1 }), opcion), /Colección \(nivel 2\)/);
  assert.equal(motivoOpcionBloqueada(local({ coleccion: 2 }), opcion), null);
  assert.equal(motivoOpcionBloqueada(local({}), { id: 'y' }), null);
  assert.match(motivoOpcionBloqueada(local({}), { id: 'z', requiereVueltas: 1 }), /primer negocio nuevo/);
});

// ---------- Sabotajes ----------

test('sabotajes: duran menos (nunca menos de 6 ni más que antes), las defensas cuestan menos y te pillan con menos mala fama', () => {
  const sin = local({}), l = local({ persiana: 2, vigilancia: 2, buen_vecino: 1 });
  for (const id of IDS_SABOTAJES) {
    const antes = duracionSabotaje(sin, id), ahora = duracionSabotaje(l, id);
    assert.ok(ahora <= antes, id);
    assert.ok(ahora === antes || ahora >= 6, id);
    if (SABOTAJES[id].dura >= 12 && !SABOTAJES[id].duraConHolgura) assert.equal(ahora, Math.floor(SABOTAJES[id].dura * 0.7), id);
  }
  // Primero la persiana y después el antigrafiti.
  assert.equal(duracionSabotaje({ ...l, defensas: { antigrafiti: true } }, 'mancha'), Math.floor(Math.floor(SABOTAJES.mancha.dura * 0.7) / 2));
  for (const id of IDS_DEFENSAS) assert.equal(costeDefensa(id, l), escalar(costeDefensa(id, sin), 60), id);
  assert.equal(malaFamaPorCamara(sin), MALA_FAMA_SUMA);
  assert.equal(malaFamaPorCamara(l), MALA_FAMA_SUMA - 8);
});

// ---------- Comercio ----------

test('en una tienda: servicio a las cajas, ruta y producción a la reposición, aforo a los pasillos', () => {
  const tienda = (mejoras) => local(mejoras, 1, LINEA_COMERCIO);
  const l0 = tienda({});
  assert.deepEqual(limitesCapacidad(l0, 5), limitesCapacidad(crearLocal('A', 1, LINEA_COMERCIO), 5));
  const cambia = (mejoras) => {
    const a = limitesCapacidad(l0, 5), b = limitesCapacidad(tienda(mejoras), 5);
    return Object.keys(a).filter((k) => b[k] > a[k]);
  };
  assert.deepEqual(cambia({ manos_rapidas: 1 }), ['cajas']);
  assert.deepEqual(cambia({ ruta_combinada: 1 }), ['reposicion']);
  assert.deepEqual(cambia({ fuegos_vivos: 1 }), ['reposicion']);
  assert.deepEqual(cambia({ sala_agil: 1 }), ['pasillos']);
  assert.deepEqual(cambia({ equipo_de_oro: 1 }), ['cajas', 'pasillos', 'reposicion']);
  for (const id of IDS_ARBOL) assert.ok(textosMejoraPrestigio(id, LINEA_COMERCIO).nombre, id);
  assert.doesNotMatch(textosMejoraPrestigio('ruta_combinada', LINEA_COMERCIO).descripcion, /mesa|plato|camarero/);
});

test('en una tienda los nodos nuevos dan una cifra menor, siempre creciente; las 8 de siempre, la misma', () => {
  for (const id of IDS_ARBOL) {
    const aqui = valoresNodo(id, LINEA_COMERCIO), { valores, valoresComercio, max } = MEJORAS_PRESTIGIO[id];
    assert.equal(valoresNodo(id), valores, id);
    assert.equal(aqui.length, max + 1, id);
    for (let n = 0; n < max; n++) assert.ok(aqui[n + 1] > aqui[n] && aqui[n + 1] <= valores[n + 1], id);
    if (IDS_MEJORAS_PRESTIGIO.includes(id)) assert.equal(valoresComercio, undefined, id);
    assert.equal(valorPrestigio(local({ [id]: max }, 1, LINEA_COMERCIO), id), aqui[max], id);
    assert.equal(valorPrestigio(local({ [id]: max }, 1), id), valores[max], id);
  }
  assert.equal(textosMejoraPrestigio('manos_rapidas', LINEA_COMERCIO).valoresComercio, undefined);
});

// ---------- Repartir de nuevo ----------

test('repartir de nuevo: el comodín, una vez en la partida; al terminar la vuelta, una vez por vuelta', () => {
  let e = con({ estrellas: 2, mejoras: { propinas: 3, manos_rapidas: 1, de_otra_version: 1 } });
  assert.equal(modoReinicio(e.locales[0]), 'comodin');
  let r = reiniciar(e);
  assert.equal(r.ok, true, r.error);
  let p = r.estado.locales[0].prestigio;
  assert.deepEqual(p, { estrellas: 2 + 4 + 1, total: 200, vueltas: 1, mejoras: { de_otra_version: 1 }, reinicio: { comodin: true } });
  // Con el árbol vacío no hay nada que repartir; con algo y sin comodín, hay que terminar la vuelta.
  assert.match(reiniciar(r.estado).error, /nada que reiniciar/);
  e = mejorar(r.estado, 'manitas').estado;
  assert.match(reiniciar(e).error, /cuando termines esta vuelta/);
  // Terminada la vuelta, la suya; dos veces no.
  terminarLujo(e);
  assert.equal(modoReinicio(e.locales[0]), 'fin');
  r = reiniciar(e);
  assert.equal(r.ok, true, r.error);
  assert.deepEqual(r.estado.locales[0].prestigio.reinicio, { comodin: true, vuelta: 1 });
  e = mejorar(r.estado, 'manitas').estado;
  assert.match(reiniciar(e).error, /Ya has repartido/);
  // En la vuelta siguiente se puede otra vez, y el campo sobrevive al negocio nuevo.
  e = aplicarAccion(e, { tipo: 'prestigiar' }).estado;
  p = e.locales[0].prestigio;
  assert.equal(p.vueltas, 2);
  assert.deepEqual(p.reinicio, { comodin: true, vuelta: 1 });
  assert.match(reiniciar(e).error, /cuando termines esta vuelta/);
  e.locales[0].linea = 'restaurante';
  terminarLujo(e);
  assert.equal(motivoNoReiniciar(e.locales[0]), null);
});

test('al terminar la vuelta se gasta la de la vuelta y el comodín se guarda; los exclusivos siguen abiertos', () => {
  const e = terminarLujo(con({ mejoras: { ahorros: 2 } }));
  const r = reiniciar(e).estado.locales[0].prestigio;
  assert.deepEqual(r.reinicio, { vuelta: 1 });
  assert.equal(r.total, 200);
  assert.match(aplicarEnLocal({ ...crearLocal('B'), bot: {} }, { tipo: 'reiniciarArbol' }), /vecinos automáticos/);
});

// ---------- Ausencia y determinismo ----------

test('con el árbol entero, dos tramos de ausencia dan lo mismo que uno, y dos partidas iguales, lo mismo', () => {
  const e = con({ mejoras: alMaximo(), bots: 2 });
  const hasta = (horas) => msDesdeIntervalo(e.intervalo) + horas * 3600000;
  const uno = ponerseAlDia(e, hasta(3)).estado;
  assert.deepEqual(ponerseAlDia(structuredClone(e), hasta(3)).estado, uno);
  // En una calle con amigos (abiertoHasta y presenteHasta puestos), partir la ausencia no cambia el resultado.
  const calle = structuredClone(e);
  Object.assign(calle.locales[0], { abiertoHasta: e.intervalo + 1500, presenteHasta: e.intervalo + 100 });
  const entero = avanzar(calle, e.intervalo + 700).estado;
  const aTrozos = avanzar(avanzar(calle, e.intervalo + 333).estado, e.intervalo + 700).estado;
  assert.deepEqual(aTrozos, entero);
});

// ---------- Servidor ----------

test('el servidor compra, rechaza y reparte igual que el navegador, y dice que conoce el árbol', async () => {
  const almacen = crearAlmacenMemoria();
  const c = await atender(almacen, 'ana', { op: 'crear', nombreCalle: 'Calle', nombreLocal: 'Casa Ana', bots: 1 }, T0, 77);
  assert.equal(c.arbol, REGLAS_ARBOL);
  almacen.calles.get(c.calle.id).estado.locales[0].prestigio = { estrellas: 8, total: 20, vueltas: 1, mejoras: { propinas: 2 } };
  const leido = (await almacen.leerEstado(c.calle.id)).estado;
  const t = leido.intervalo;
  const plan = [
    [t + 1, 'sala_agil', false], [t + 1, 'manos_rapidas', true], [t + 1, 'manos_rapidas', true], [t + 2, 'sala_agil', true],
    [t + 2, 'ruta_combinada', true], [t + 3, 'equipo_de_oro', false], [t + 4, null, true], [t + 5, 'buen_ojo', false], [t + 5, 'buen_trato', false],
    [t + 5, 'fama_inicial', true], [t + 5, 'buen_trato', true],
  ].map(([intervalo, id, ok]) => ({ intervalo, ok, accion: id ? { tipo: 'mejorarPrestigio', id } : { tipo: 'reiniciarArbol' } }));
  let cliente = leido;
  for (const a of plan) {
    if (a.intervalo > cliente.intervalo) cliente = avanzar(cliente, a.intervalo).estado;
    const r = aplicarAccion(cliente, a.accion);
    assert.equal(r.ok, a.ok, `${a.accion.id ?? 'reiniciar'}: ${r.error}`);
    if (r.ok) cliente = r.estado;
  }
  const s = await atender(almacen, 'ana', {
    op: 'sincronizar', calle: c.calle.id, acciones: plan.map(({ intervalo, accion }) => ({ intervalo, accion })),
  }, T0 + 5 * MS_POR_INTERVALO);
  assert.equal(s.arbol, REGLAS_ARBOL);
  assert.deepEqual(s.rechazadas.map((r) => r.n), plan.flatMap((a, n) => (a.ok ? [] : [n])));
  assert.deepEqual(s.estado.locales[0].prestigio, cliente.locales[0].prestigio);
  assert.deepEqual(s.estado.locales[0].prestigio.reinicio, { comodin: true });
});

test('web nueva con un servidor de antes: se sabe porque su respuesta no trae `arbol`', async () => {
  let conArbol = false;
  const e = nuevo();
  const partida = crearPartidaEnLinea({
    calle: { id: 'c1', codigo: 'ABCDEF', indice: 0 }, almacen: { getItem: () => null, setItem: () => {} },
    llamar: async () => ({ ok: true, estado: structuredClone(e), rechazadas: [], noProcesadas: [], ...(conArbol ? { arbol: REGLAS_ARBOL } : {}) }),
  });
  assert.equal(partida.info().sinArbol, false, 'hasta que responda no se sabe');
  await partida.sincronizar();
  assert.equal(partida.info().sinArbol, true);
  conArbol = true; // se despliega
  await partida.sincronizar();
  assert.equal(partida.info().sinArbol, false);
});

// ---------- Modo desarrollador ----------

test('modo desarrollador: llenar el árbol o una rama, y dejarlo como nuevo', () => {
  const e = con({ estrellas: 4 });
  const lleno = llenarArbol(e).locales[0];
  for (const id of IDS_ARBOL) assert.equal(nivelPrestigio(lleno, id), MEJORAS_PRESTIGIO[id].listo === false ? 0 : MEJORAS_PRESTIGIO[id].max, id);
  assert.equal(lleno.prestigio.estrellas, 4, 'no gasta');
  const rama = llenarArbol(e, 'servicio').locales[0];
  assert.equal(estrellasGastadas(rama), estrellasGastadas(rama, 'servicio'));
  assert.equal(estrellasGastadas(rama), 23);
  assert.throws(() => llenarArbol(e, 'cocina'));
  assert.deepEqual(e.locales[0].prestigio.mejoras, {}, 'no muta la entrada');
  const usado = reiniciar(llenarArbol(e)).estado;
  assert.equal(quitarMejorasPrestigio(usado).locales[0].prestigio.reinicio, undefined);
  assert.equal(RAMAS.length, 5);
});
