// Modo desarrollador (js/dev): contraseña con sal, reloj propio, partida de pruebas aparte e herramientas. Sin DOM.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import {
  hashClave, iguales, crearGestorClave, CLAVE_HASH, CLAVE_INTENTOS, SAL_FIJA, MIN_CARACTERES, FALLOS_LIBRES, ESPERA_BASE_MS,
} from '../js/dev/clave.js';
import { crearReloj } from '../js/dev/reloj.js';
import {
  CLAVE_DESARROLLO, guardarDesarrollo, cargarDesarrollo, borrarDesarrollo, exportarTexto, importarTexto, crearSesionDesarrollo,
  ajustesIniciales,
} from '../js/dev/sandbox.js';
import {
  catalogoLineas, irALocal, construirTodo, desbloquearTodo, desbloquearMejoras, desbloquearRecetas, sumarDinero, fijarDinero,
  reponerDinero, monedas, DINERO_TOPE, DINERO_UMBRAL, fijarPrestigio, quitarMejorasPrestigio, avanzarIntervalos,
  intervalosHastaHora, forzarEvento, llenarClientes, filasEstadisticas, misionesPendientes, reiniciarCupoMinijuegos,
  UNIDADES_ALMACEN, forzarSabotaje, terminarLinea,
} from '../js/dev/herramientas.js';
import { CLAVE } from '../js/guardado.js';
import { crearEstado, avanzar, VERSION_ESTADO } from '../js/sim/estado.js';
import { DATOS_NEGOCIOS } from '../js/sim/datos/negocios.js';
import { analizarPlano } from '../js/sim/plano.js';
import { CATEGORIAS } from '../js/sim/datos/categorias.js';
import { IDS_MEJORAS } from '../js/sim/datos/mejoras.js';
import { IDS_PLATOS } from '../js/sim/datos/platos.js';
import { IDS_OBJETOS, nivelObjeto } from '../js/sim/datos/objetos.js';
import { IDS_PERFILES } from '../js/sim/datos/perfiles.js';
import { IDS_EVENTOS } from '../js/sim/datos/eventos.js';
import { maxMejora } from '../js/sim/local.js';
import { prestigioDe } from '../js/sim/datos/prestigio.js';
import { motivoNoPrestigiar, puedeElegirLinea, estrellasPorPrestigio } from '../js/sim/prestigio.js';
import { EPOCA_MS, INTERVALOS_POR_DIA, msDesdeIntervalo, intervaloDesdeMs } from '../js/sim/tiempo.js';
import { minijuegosVacios, MAX_POR_DIA } from '../js/sim/minijuegos.js';

const subtle = webcrypto.subtle;

function almacenFalso(inicial = {}) {
  const datos = { ...inicial };
  const escrituras = [];
  return {
    getItem: (k) => (k in datos ? datos[k] : null),
    setItem: (k, v) => { escrituras.push(k); datos[k] = String(v); },
    removeItem: (k) => { escrituras.push(k); delete datos[k]; },
    datos,
    escrituras,
  };
}

const base = () => crearEstado({ semilla: 1, nombre: 'Prueba', ahoraMs: EPOCA_MS });
const local = (e) => e.locales[e.jugador];

// ---------- Contraseña ----------

test('hashClave da el SHA-256 hexadecimal de sal + contraseña', async () => {
  assert.equal(await hashClave('abc', '', subtle), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(await hashClave('bc', 'a', subtle), await hashClave('abc', '', subtle)); // se concatena la sal delante
  assert.notEqual(await hashClave('abc', 'x', subtle), await hashClave('abc', 'y', subtle));
  await assert.rejects(() => hashClave('abc', '', null));
});

test('iguales compara cadenas', () => {
  assert.equal(iguales('abc', 'abc'), true);
  assert.equal(iguales('abc', 'abd'), false);
  assert.equal(iguales('abc', 'ab'), false);
  assert.equal(iguales('abc', null), false);
});

test('la primera vez se crea la contraseña (mínimo 6, dos veces) y solo se guarda su hash con sal', async () => {
  const a = almacenFalso();
  const g = crearGestorClave({ almacen: a, subtle, hashFijo: '', azar: () => 'sal-de-prueba' });
  assert.equal(g.hayClave(), false);
  assert.equal((await g.verificar('lo que sea')).ok, false);
  assert.equal((await g.crear('corta', 'corta')).ok, false); // 5 caracteres
  assert.equal((await g.crear('secreto1', 'secreto2')).ok, false); // no coinciden
  assert.equal(a.datos[CLAVE_HASH], undefined);
  assert.equal((await g.crear('secreto1', 'secreto1')).ok, true);
  assert.equal(g.hayClave(), true);
  const guardado = JSON.parse(a.datos[CLAVE_HASH]);
  assert.equal(guardado.sal, 'sal-de-prueba');
  assert.equal(guardado.hash, await hashClave('secreto1', 'sal-de-prueba', subtle));
  assert.ok(!a.datos[CLAVE_HASH].includes('secreto1'), 'la contraseña no se guarda');
  assert.equal((await g.crear('otra-clave', 'otra-clave')).ok, false); // ya hay una: se cambia, no se crea
  assert.ok(MIN_CARACTERES >= 6);
});

test('verificar acepta la buena y rechaza la mala, sin dar pistas', async () => {
  const a = almacenFalso();
  const g = crearGestorClave({ almacen: a, subtle, hashFijo: '', azar: () => 's' });
  await g.crear('secreto1', 'secreto1');
  assert.deepEqual(await g.verificar('secreto1'), { ok: true });
  const mala = await g.verificar('secreto2');
  assert.equal(mala.ok, false);
  assert.equal(mala.error, 'Contraseña incorrecta.');
  const g2 = crearGestorClave({ almacen: a, subtle, hashFijo: '' }); // otra «sesión» con el mismo almacén
  assert.equal((await g2.verificar('secreto1')).ok, true);
});

test('tras varios fallos hay que esperar, y la espera se cumple y se olvida al acertar', async () => {
  let ahora = 1000000;
  const a = almacenFalso();
  const g = crearGestorClave({ almacen: a, subtle, hashFijo: '', azar: () => 's', ahora: () => ahora });
  await g.crear('secreto1', 'secreto1');
  for (let i = 0; i < FALLOS_LIBRES; i++) assert.equal((await g.verificar('mala-clave')).ok, false);
  assert.ok(g.esperaMs() >= ESPERA_BASE_MS - 1);
  const bloqueado = await g.verificar('secreto1'); // aunque sea la buena, mientras dure la espera no entra
  assert.equal(bloqueado.ok, false);
  assert.match(bloqueado.error, /Espera/);
  ahora += ESPERA_BASE_MS + 1;
  assert.equal(g.esperaMs(), 0);
  assert.equal((await g.verificar('secreto1')).ok, true);
  assert.equal(a.datos[CLAVE_INTENTOS], undefined);
  // un fallo más tras la espera la duplica
  for (let i = 0; i < FALLOS_LIBRES; i++) await g.verificar('mala-clave');
  ahora += ESPERA_BASE_MS + 1;
  await g.verificar('mala-clave');
  assert.ok(g.esperaMs() > ESPERA_BASE_MS);
});

test('cambiar pide la actual y valida la nueva', async () => {
  const a = almacenFalso();
  const g = crearGestorClave({ almacen: a, subtle, hashFijo: '', azar: () => 's' });
  assert.equal((await g.cambiar('x', 'nueva-clave', 'nueva-clave')).ok, false); // sin contraseña aún
  await g.crear('secreto1', 'secreto1');
  assert.equal((await g.cambiar('equivocada', 'nueva-clave', 'nueva-clave')).ok, false);
  assert.equal((await g.cambiar('secreto1', 'corta', 'corta')).ok, false);
  assert.equal((await g.cambiar('secreto1', 'nueva-clave', 'otra-cosa')).ok, false);
  assert.equal((await g.verificar('secreto1')).ok, true); // nada cambió
  assert.equal((await g.cambiar('secreto1', 'nueva-clave', 'nueva-clave')).ok, true);
  assert.equal((await g.verificar('nueva-clave')).ok, true);
  assert.equal((await g.verificar('secreto1')).ok, false);
});

test('con un hash fijado en el código, la contraseña es la suya y no se crea ni se cambia', async () => {
  const hashFijo = await hashClave('la-del-codigo', SAL_FIJA, subtle);
  const a = almacenFalso();
  const g = crearGestorClave({ almacen: a, subtle, hashFijo });
  assert.equal(g.fijada(), true);
  assert.equal(g.hayClave(), true);
  assert.equal((await g.verificar('la-del-codigo')).ok, true);
  assert.equal((await g.verificar('otra-cosa')).ok, false);
  assert.equal((await g.crear('nueva-clave', 'nueva-clave')).ok, false);
  assert.equal((await g.cambiar('la-del-codigo', 'nueva-clave', 'nueva-clave')).ok, false);
  assert.equal(a.datos[CLAVE_HASH], undefined);
  // un hash que no es SHA-256 hexadecimal no cuenta como fijado
  assert.equal(crearGestorClave({ almacen: a, subtle, hashFijo: 'abc' }).fijada(), false);
  assert.equal(crearGestorClave({ almacen: a, subtle, hashFijo: '' }).fijada(), false);
});

test('sin WebCrypto no se puede comprobar y lo dice', async () => {
  const g = crearGestorClave({ almacen: almacenFalso(), subtle: null, hashFijo: '', azar: () => 's' });
  const r = await g.crear('secreto1', 'secreto1');
  assert.equal(r.ok, false);
  assert.match(r.error, /WebCrypto/);
});

// ---------- Reloj ----------

test('el reloj sin desfase ni pausa es el real', () => {
  let t = 5000;
  const r = crearReloj({ real: () => t });
  assert.equal(r.ahora(), 5000);
  t = 7000;
  assert.equal(r.ahora(), 7000);
});

test('el reloj se pausa, se reanuda sin contar lo pausado y se fija en un intervalo', () => {
  let t = 1000;
  const r = crearReloj({ real: () => t });
  r.pausar();
  t = 9000;
  assert.equal(r.ahora(), 1000);
  assert.equal(r.pausado(), true);
  r.reanudar();
  assert.equal(r.ahora(), 1000);
  t = 9500;
  assert.equal(r.ahora(), 1500);
  r.fijarIntervalo(100);
  assert.equal(r.ahora(), msDesdeIntervalo(100));
  assert.equal(intervaloDesdeMs(r.ahora()), 100);
  r.pausar();
  t = 20000;
  r.fijarIntervalo(200); // pausado: se fija igualmente
  assert.equal(r.ahora(), msDesdeIntervalo(200));
  r.reiniciar();
  assert.equal(r.ahora(), 20000);
  assert.equal(r.pausado(), false);
});

// ---------- Partida de pruebas ----------

test('la partida de pruebas se guarda y carga aparte, sin tocar la real', () => {
  assert.equal(CLAVE_DESARROLLO, 'la-calle:desarrollo');
  assert.notEqual(CLAVE_DESARROLLO, CLAVE);
  const real = JSON.stringify({ version: VERSION_ESTADO, guardadoEn: 1, estado: base() });
  const a = almacenFalso({ [CLAVE]: real });
  const e = base();
  assert.equal(guardarDesarrollo(a, e, { dineroInfinito: true, programado: { dia: 3, id: 'x' } }, 123), true);
  assert.deepEqual(a.escrituras, [CLAVE_DESARROLLO]);
  assert.equal(a.datos[CLAVE], real);
  const c = cargarDesarrollo(a);
  assert.deepEqual(c.estado, JSON.parse(JSON.stringify(e)));
  assert.deepEqual(c.ajustes, { dineroInfinito: true, programado: { dia: 3, id: 'x' } });
  borrarDesarrollo(a);
  assert.equal(cargarDesarrollo(a), null);
  assert.equal(a.datos[CLAVE], real);
  assert.equal(cargarDesarrollo(almacenFalso({ [CLAVE_DESARROLLO]: '{no es json' })), null);
});

test('entrar y salir: la real vuelve tal cual, la de pruebas se conserva y la clave real nunca se escribe', () => {
  const a = almacenFalso();
  const reloj = crearReloj({ real: () => 12345 });
  const crearPartida = ({ nombre, ahoraMs }) => crearEstado({ semilla: 7, nombre, ahoraMs });
  const s = crearSesionDesarrollo({ almacen: a, reloj, ahoraMs: () => EPOCA_MS + 1000, crearPartida });
  const real = base();
  local(real).dinero = 424242;
  const copia = structuredClone(real);
  assert.equal(s.activa(), false);
  assert.equal(s.guardar(real), false); // fuera del modo no guarda nada
  assert.deepEqual(a.escrituras, []);

  const pruebas = s.entrar(real);
  assert.equal(s.activa(), true);
  assert.equal(local(pruebas).nombre, 'Prueba'); // conserva el nombre
  assert.notEqual(pruebas.semilla, real.semilla); // es otra partida
  assert.equal(reloj.ahora(), msDesdeIntervalo(pruebas.intervalo)); // el reloj se pone en su sitio
  assert.throws(() => s.entrar(real));

  local(pruebas).dinero = 999;
  s.guardar(pruebas);
  const devuelta = s.salir(pruebas);
  assert.deepEqual(devuelta, copia); // la real, tal cual estaba
  assert.equal(s.activa(), false);
  assert.equal(reloj.ahora(), 12345); // reloj real otra vez
  assert.ok(a.escrituras.length > 0);
  assert.ok(a.escrituras.every((k) => k === CLAVE_DESARROLLO), `solo se escribe la clave de pruebas: ${a.escrituras}`);
  assert.equal(a.datos[CLAVE], undefined);

  // la próxima vez se retoma la de pruebas
  const otra = s.entrar(real);
  assert.equal(local(otra).dinero, 999);
  s.salir(otra);
  assert.ok(a.escrituras.every((k) => k === CLAVE_DESARROLLO));
});

test('reiniciar borra la partida de pruebas y reemplazar pone otra; ambas solo tocan la clave de pruebas', () => {
  const a = almacenFalso();
  const reloj = crearReloj({ real: () => 0 });
  const crearPartida = ({ nombre, ahoraMs }) => crearEstado({ semilla: 9, nombre, ahoraMs });
  const s = crearSesionDesarrollo({ almacen: a, reloj, ahoraMs: () => EPOCA_MS, crearPartida });
  const real = base();
  const pruebas = s.entrar(real);
  assert.ok(CLAVE_DESARROLLO in a.datos);
  s.cambiarAjustes({ dineroInfinito: true });
  const nueva = s.reiniciar();
  assert.equal(CLAVE_DESARROLLO in a.datos, false);
  assert.deepEqual(s.ajustes(), ajustesIniciales());
  assert.deepEqual(nueva, pruebas);
  const copia = s.copiaReal();
  assert.deepEqual(copia, real);
  s.reemplazar(copia);
  assert.deepEqual(cargarDesarrollo(a).estado, JSON.parse(JSON.stringify(real)));
  assert.ok(a.escrituras.every((k) => k === CLAVE_DESARROLLO));
  assert.equal(a.datos[CLAVE], undefined);
});

test('exportar e importar la partida de pruebas como texto', () => {
  const e = avanzar(base(), 50).estado;
  const texto = exportarTexto(e, { dineroInfinito: true, programado: null });
  const r = importarTexto(texto);
  assert.equal(r.ok, true);
  assert.deepEqual(r.estado, JSON.parse(JSON.stringify(e)));
  assert.equal(r.ajustes.dineroInfinito, true);
  for (const malo of ['', '   ', 'esto no es json', '{"version": 12}', '{"version": 12, "estado": {"locales": []}}', 'null', '42']) {
    const x = importarTexto(malo);
    assert.equal(x.ok, false, malo);
    assert.equal(typeof x.error, 'string');
  }
  assert.equal(importarTexto(undefined).ok, false);
});

// ---------- Herramientas ----------

test('el catálogo de líneas sale de los datos: el restaurante y el comercio con todas sus categorías', () => {
  const lineas = catalogoLineas();
  assert.deepEqual(lineas.map((l) => l.id), ['restaurante', 'comercio']);
  assert.deepEqual(lineas[1].categorias.map((c) => c.id), ['tienda', 'mercadillo', 'tienda_grande', 'supermercado']);
  const r = lineas.find((l) => l.id === 'restaurante');
  assert.ok(r);
  assert.equal(r.categorias.length, CATEGORIAS.length);
  assert.deepEqual(r.categorias.map((c) => c.indice), CATEGORIAS.map((_, i) => i));
});

test('ir a un local crea uno nuevo de esa categoría y conserva lo de la persona', () => {
  const e0 = base();
  local(e0).prestigio = { estrellas: 4, total: 9, vueltas: 2, mejoras: { propinas: 1 } };
  local(e0).apariencia = { ...local(e0).apariencia, paredes: 'cal' };
  local(e0).nombre = 'Casa Lola';
  const copia = structuredClone(e0);
  const e = irALocal(e0, { categoria: 3 });
  assert.deepEqual(e0, copia, 'no muta la entrada');
  const l = local(e);
  assert.equal(l.categoria, 3);
  assert.equal(l.linea, 'restaurante');
  assert.equal(l.nombre, 'Casa Lola');
  assert.deepEqual(l.prestigio, local(e0).prestigio);
  assert.deepEqual(l.apariencia, local(e0).apariencia);
  assert.equal(l.stats.clientesTotales, 0);
  assert.ok(l.opiniones);
  assert.throws(() => irALocal(e0, { categoria: 99 }));
  assert.throws(() => irALocal(e0, { linea: 'no-existe', categoria: 0 }));
  // la partida sigue funcionando
  const despues = avanzar(e, e.intervalo + INTERVALOS_POR_DIA).estado;
  assert.ok(Number.isFinite(local(despues).dinero));
});

test('terminar una línea deja la partida lista para abrir un negocio nuevo, con o sin elección de línea', () => {
  const e0 = base();
  const copia = structuredClone(e0);
  for (const [opciones, elige] of [
    [{ yaComercio: false }, false], [{ yaComercio: true }, true], [{ linea: 'comercio' }, true],
  ]) {
    const l = local(terminarLinea(e0, opciones));
    assert.equal(l.linea, opciones.linea ?? 'restaurante');
    assert.equal(l.categoria, DATOS_NEGOCIOS[l.linea].ultimaCategoria);
    assert.equal(motivoNoPrestigiar(l), null);
    assert.equal(puedeElegirLinea(l), elige);
    assert.ok(estrellasPorPrestigio(l).total >= 7, 'las estrellas de una partida normal');
  }
  assert.deepEqual(e0, copia, 'no muta la entrada');
  // Quitar y volver a poner el comercio terminado no lo repite.
  const dos = terminarLinea(terminarLinea(e0, { yaComercio: true }), { yaComercio: true });
  assert.equal(local(dos).historial.filter((h) => h.linea === 'comercio').length, 1);
  assert.equal(puedeElegirLinea(local(terminarLinea(dos, { yaComercio: false }))), false);
  assert.throws(() => terminarLinea(e0, { linea: 'no-existe' }));
});

test('«con todo ya construido» deja mejoras, recetas y muebles listos y la simulación sigue', () => {
  for (const categoria of [0, 2, CATEGORIAS.length - 1]) {
    const e = irALocal(base(), { categoria, todoConstruido: true });
    const l = local(e);
    for (const id of IDS_MEJORAS) assert.ok(l.niveles[id] >= maxMejora(id, l), `${id} en la categoría ${categoria}`);
    for (const id of IDS_PLATOS) assert.ok(l.platos[id].desbloqueado && l.platos[id].activo, id);
    assert.ok(l.plano.objetos.length > 4, 'se han colocado muebles');
    for (const tipo of IDS_OBJETOS) assert.ok((l.almacen[tipo] ?? 0) >= UNIDADES_ALMACEN, `almacén de ${tipo}`);
    const maxNivel = Math.max(...l.plano.objetos.map((o) => nivelObjeto(o)));
    assert.ok(maxNivel >= 2, 'los muebles colocados están mejorados');
    // todo lo que se tiene está contado: colocados + almacén
    const colocados = {};
    for (const o of l.plano.objetos) colocados[o.tipo] = (colocados[o.tipo] ?? 0) + 1;
    for (const tipo of IDS_OBJETOS) assert.equal(l.poseidos[tipo], (colocados[tipo] ?? 0) + (l.almacen[tipo] ?? 0), `poseidos de ${tipo}`);
    const despues = avanzar(e, e.intervalo + 100).estado;
    assert.ok(Number.isFinite(local(despues).dinero));
  }
});

test('ir a un comercio de cualquier categoría: vacío o con todo construido, sigue jugando y las estadísticas se leen bien', () => {
  for (let categoria = 0; categoria < DATOS_NEGOCIOS.comercio.categorias.length; categoria++) {
    for (const todoConstruido of [false, true]) {
      const e0 = base();
      const copia = structuredClone(e0);
      const e = irALocal(e0, { linea: 'comercio', categoria, todoConstruido });
      assert.deepEqual(e0, copia, 'no muta la entrada');
      const l = local(e);
      assert.equal(l.linea, 'comercio');
      assert.equal(l.categoria, categoria);
      assert.equal(l.nombre, local(e0).nombre);
      for (const m of l.diaria?.misiones ?? []) assert.ok(m.tipo !== 'platosDia' || m.hecha || l.platos[m.plato], 'ninguna diaria pide un plato que aquí no existe');
      const despues = avanzarIntervalos(e, INTERVALOS_POR_DIA + 20).estado;
      assert.ok(local(despues).stats.clientesTotales > 0);
      for (const x of [e, despues]) {
        const filas = filasEstadisticas(x);
        assert.equal(new Set(filas.map((f) => f.id)).size, filas.length);
        for (const f of filas) {
          assert.equal(typeof f.etiqueta, 'string', f.id);
          assert.ok(!/NaN|undefined|Infinity/.test(f.valor), `${f.id}: ${f.valor}`);
        }
        for (const id of ['cajas', 'existencias', 'reservas', 'camion', 'surtidoHoy']) assert.ok(filas.some((f) => f.id === id), id);
        assert.ok(!filas.some((f) => f.id === 'plazas' || f.id === 'mesas'));
      }
      if (!todoConstruido) continue;
      for (const id of DATOS_NEGOCIOS.comercio.idsMejoras) assert.ok(l.niveles[id] >= maxMejora(id, l), id);
      const a = analizarPlano(l);
      assert.equal(a.sinAcceso, 0);
      assert.ok(a.cajas.length > l.niveles.cajero, 'una caja por cajero y la del dueño');
      assert.deepEqual(l.existencias, a.capacidadSeccion);
      assert.equal(l.reservas, a.capacidadTrastienda);
      assert.equal(misionesPendientes(local(desbloquearTodo(irALocal(e0, { linea: 'comercio', categoria })))), 0);
    }
  }
  // Y de vuelta a un restaurante no queda nada del comercio.
  const vuelta = local(irALocal(irALocal(base(), { linea: 'comercio', categoria: 1 }), { categoria: 1 }));
  for (const k of ['existencias', 'reservas', 'reparto']) assert.equal(k in vuelta, false, k);
});

test('en un comercio no se pueden forzar sabotajes: se dice por qué', () => {
  assert.throws(() => forzarSabotaje(irALocal(base(), { linea: 'comercio', categoria: 0 }), 'mancha'), /no entran en las bromas/);
});

test('construirTodo, desbloquearMejoras y desbloquearRecetas mutan solo el local que se les pasa', () => {
  const e = base();
  const copia = structuredClone(e);
  const l = structuredClone(local(e));
  desbloquearMejoras(l);
  desbloquearRecetas(l);
  assert.deepEqual(e, copia);
  assert.ok(IDS_MEJORAS.every((id) => l.niveles[id] >= maxMejora(id, l)));
  construirTodo(l);
  assert.ok(l.plano.objetos.length > local(e).plano.objetos.length);
});

test('desbloquear todo: fama máxima, reseñas buenas y el progreso de misiones solo sube', () => {
  const e0 = irALocal(base(), { categoria: 1 });
  const antes = misionesPendientes(local(e0));
  const e = desbloquearTodo(e0);
  const l = local(e);
  assert.equal(l.fama, 5);
  assert.equal(l.records.mejorFama, 5);
  assert.ok(l.opiniones.total >= 120);
  assert.ok(l.opiniones.sumaEstrellas / l.opiniones.total >= 4.5);
  assert.ok(misionesPendientes(l) <= antes);
  assert.ok(Number.isFinite(local(avanzar(e, e.intervalo + 50).estado).dinero));
});

test('dinero: sumar, fijar y el dinero infinito', () => {
  const e = base();
  const copia = structuredClone(e);
  const mas = sumarDinero(e, monedas(1000));
  assert.deepEqual(e, copia);
  assert.equal(local(mas).dinero, local(e).dinero + 100000);
  assert.equal(local(fijarDinero(e, monedas(5))).dinero, 500);
  assert.throws(() => fijarDinero(e, -1));
  assert.throws(() => sumarDinero(e, NaN));
  const l = local(structuredClone(e));
  const est = { locales: [l], jugador: 0 };
  assert.equal(reponerDinero(est, { dineroInfinito: false }), false);
  assert.equal(reponerDinero(est, { dineroInfinito: true }), true); // 2000 céntimos < umbral
  assert.equal(l.dinero, DINERO_TOPE);
  assert.equal(reponerDinero(est, { dineroInfinito: true }), false); // ya está alto
  l.dinero = DINERO_UMBRAL - 1;
  assert.equal(reponerDinero(est, { dineroInfinito: true }), true);
  assert.ok(DINERO_UMBRAL < DINERO_TOPE);
});

test('prestigio: se fijan estrellas, total y vueltas, y se quitan las mejoras', () => {
  const e = base();
  const p = fijarPrestigio(e, { estrellas: 7, total: 30, vueltas: 4 });
  const pd = prestigioDe(local(p));
  assert.deepEqual([pd.estrellas, pd.total, pd.vueltas], [7, 30, 4]);
  assert.throws(() => fijarPrestigio(e, { estrellas: -1, total: 0, vueltas: 0 }));
  assert.throws(() => fijarPrestigio(e, { estrellas: 1.5, total: 0, vueltas: 0 }));
  assert.throws(() => fijarPrestigio(e, { estrellas: NaN, total: 0, vueltas: 0 }));
  local(p).prestigio.mejoras = { propinas: 2 };
  assert.deepEqual(local(quitarMejorasPrestigio(p)).prestigio.mejoras, {});
  assert.equal(local(quitarMejorasPrestigio(p)).prestigio.estrellas, 7);
});

test('tiempo: avanzar de golpe deja un estado válido y la simulación sigue después', () => {
  const e = base();
  const { estado, resumen } = avanzarIntervalos(e, INTERVALOS_POR_DIA * 2 + 5);
  assert.equal(estado.intervalo, e.intervalo + INTERVALOS_POR_DIA * 2 + 5);
  assert.equal(resumen.intervalos, INTERVALOS_POR_DIA * 2 + 5);
  assert.ok(Number.isFinite(local(estado).dinero) && Number.isFinite(resumen.ingresos));
  assert.ok(estado.barrio.evento);
  const mas = avanzar(estado, estado.intervalo + 10).estado;
  assert.equal(mas.intervalo, estado.intervalo + 10);
  // en tramos o de golpe da lo mismo que avanzar a pelo (el modo solo parte el avance por días)
  assert.deepEqual(avanzarIntervalos(e, 100).estado, avanzar(e, e.intervalo + 100).estado);
  assert.equal(avanzarIntervalos(e, 0).estado.intervalo, e.intervalo);
  assert.throws(() => avanzarIntervalos(e, -1));
  assert.throws(() => avanzarIntervalos(e, 1.5));
  assert.throws(() => avanzarIntervalos(e, 1e9));
});

test('tiempo: ir a una hora avanza hasta la próxima vez que sea esa hora', () => {
  const e = base(); // intervalo 0 = 00:00
  assert.equal(intervalosHastaHora(e, 12, 0), 12 * 12);
  assert.equal(intervalosHastaHora(e, 0, 0), 0);
  const tarde = avanzarIntervalos(e, 13 * 12).estado; // 13:00
  assert.equal(intervalosHastaHora(tarde, 12, 0), INTERVALOS_POR_DIA - 12);
  assert.equal(intervalosHastaHora(tarde, 14, 30), 90 / 5);
  assert.throws(() => intervalosHastaHora(e, 24, 0));
  assert.throws(() => intervalosHastaHora(e, 10, 60));
  assert.throws(() => intervalosHastaHora(e, 'a', 0));
});

test('eventos: se fuerza el de hoy y el de mañana, y el de mañana sobrevive al cambio de día', () => {
  const e = base();
  const [id1, id2] = IDS_EVENTOS;
  const f = forzarEvento(e, { hoy: id1, manana: id2 });
  assert.equal(f.estado.barrio.evento.id, id1);
  assert.equal(f.estado.barrio.evento.proximo, id2);
  assert.deepEqual(f.programado, { dia: f.estado.barrio.evento.dia + 1, id: id2 });
  assert.equal(e.barrio.evento.id === id1 && e.barrio.evento.proximo === id2, false, 'no muta la entrada');
  const sigue = avanzarIntervalos(f.estado, INTERVALOS_POR_DIA + 20, f.programado).estado; // ya es el día siguiente
  assert.equal(sigue.barrio.evento.dia, f.estado.barrio.evento.dia + 1);
  assert.equal(sigue.barrio.evento.id, id2);
  const normal = forzarEvento(e, { hoy: null });
  assert.equal(normal.estado.barrio.evento.id, null);
  assert.equal(normal.programado, null);
  assert.throws(() => forzarEvento(e, { hoy: 'no-existe' }));
});

test('clientes: llenar las colas y la tabla de estadísticas', () => {
  const e = base();
  const lleno = llenarClientes(e);
  for (const id of IDS_PERFILES) assert.ok(local(lleno).cola[id] >= 40);
  assert.ok(IDS_PERFILES.every((id) => local(e).cola[id] === 0), 'no muta la entrada');
  const filas = filasEstadisticas(lleno);
  assert.ok(filas.length >= 10);
  for (const f of filas) {
    assert.equal(typeof f.etiqueta, 'string');
    assert.equal(typeof f.valor, 'string');
    assert.ok(!/NaN|undefined|Infinity/.test(f.valor), `${f.id}: ${f.valor}`);
  }
  assert.ok(filas.some((f) => f.id === 'ambiente') && filas.some((f) => f.id === 'ingresosHoy') && filas.some((f) => f.id === 'cola'));
  const todo = irALocal(e, { categoria: 4, todoConstruido: true });
  for (const f of filasEstadisticas(todo)) assert.ok(!/NaN|undefined|Infinity/.test(f.valor), `${f.id}: ${f.valor}`);
});

test('el cupo de los minijuegos de la partida de pruebas se puede reiniciar', () => {
  const e = base();
  local(e).minijuegos = { dia: 0, hechos: MAX_POR_DIA, ultimo: 5 };
  reiniciarCupoMinijuegos(e);
  assert.deepEqual(local(e).minijuegos, minijuegosVacios());
});
