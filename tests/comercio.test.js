// Línea de comercio, fase C2 (docs/comercio.md): cajas y pasillos, existencias y camión, la cesta, la valoración,
// las misiones, las acciones de cada línea, la migración v13 → v14, la calle mixta, los vecinos y el servidor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { crearEstado, avanzar, statsIniciales, VERSION_ESTADO } from '../js/sim/estado.js';
import { migrarEstado } from '../js/sim/migraciones.js';
import {
  capacidad, crearLocal, cumpleRequisito, estadisticasLocal, limitesCapacidad, maxMejora, maxNivelObjeto, precioReferencia, costePlato,
} from '../js/sim/local.js';
import { analizarPlano, autocolocar, insertarObjeto, zonasDelLocal } from '../js/sim/plano.js';
import { aplicarAccion, precioMaximo } from '../js/sim/acciones.js';
import { pedidoMedio, puntuacion } from '../js/sim/clientes.js';
import { motivoNoSubir, progresoMisiones } from '../js/sim/misiones.js';
import { convertirDiaria, textoDiaria } from '../js/sim/diarias.js';
import { generarResenas } from '../js/sim/resenas.js';
import { efectosDelDia, factorAtraccion, factorDemanda } from '../js/sim/eventos.js';
import { decidirBot, techoBots } from '../js/sim/bots.js';
import { ponerseAlDia } from '../js/sim/sinConexion.js';
import { aplicarApertura, destinoPrestigio, estrellasPorPrestigio } from '../js/sim/prestigio.js';
import { admiteSabotajes, efectosSabotaje, motivoNoSabotear, sabotajesVacios, NEUTRO } from '../js/sim/sabotajes.js';
import { DATOS_NEGOCIOS, datosNegocio } from '../js/sim/datos/negocios.js';
import {
  ESCALA_INGRESOS, ESCALA_INGRESOS_COMERCIO, LINEAS, LINEA_COMERCIO, prestigioInicial,
} from '../js/sim/datos/prestigio.js';
import { PLATOS, IDS_PLATOS } from '../js/sim/datos/platos.js';
import { MEJORAS, IDS_MEJORAS } from '../js/sim/datos/mejoras.js';
import { OBJETOS, IDS_OBJETOS, ZONAS } from '../js/sim/datos/objetos.js';
import { PERFILES } from '../js/sim/datos/perfiles.js';
import { ESTRATEGIAS, IDS_ESTRATEGIAS } from '../js/sim/datos/bots.js';
import { CATEGORIAS_COMERCIO, ULTIMA_CATEGORIA_COMERCIO } from '../js/sim/datos/comercio/categorias.js';
import { IDS_PRODUCTOS, IDS_SECCIONES, PRODUCTOS, PRODUCTOS_POR_SECCION } from '../js/sim/datos/comercio/productos.js';
import { IDS_MEJORAS_COMERCIO, MEJORAS_COMERCIO } from '../js/sim/datos/comercio/mejoras.js';
import { IDS_OBJETOS_COMERCIO, OBJETOS_COMERCIO, TAMANOS_COMERCIO } from '../js/sim/datos/comercio/objetos.js';
import { CURVA_COMERCIO, MEZCLA_COMERCIO, PERFILES_COMERCIO } from '../js/sim/datos/comercio/perfiles.js';
import { ESTRATEGIAS_COMERCIO, IDS_ESTRATEGIAS_COMERCIO, NOMBRES_BOTS_COMERCIO } from '../js/sim/datos/comercio/bots.js';
import {
  cajasEnMarcha, comercio, cuelloComercio, factorCesta, holguraFrio, limitesComercio, proximoReparto, ritmoReposicion,
  seccionesAbiertas, surtidoDelDia, turnoReparto, PRIMER_CAMION, RITMO_REPONEDOR,
} from '../js/sim/negocios/comercio.js';
import { EPOCA_MS, INTERVALOS_POR_DIA, MS_POR_INTERVALO, msDesdeIntervalo } from '../js/sim/tiempo.js';
import { atender, crearAlmacenMemoria } from '../servidor/sync.js';
import { cumplirMisiones } from './ayudas/misiones.js';

const copia = (x) => structuredClone(x);
const cerca = (a, b, texto = '') => assert.ok(Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(b)), `${texto} ${a} ≈ ${b}`);
const bien = (r) => { assert.equal(r.ok, true, r.error); return r.estado; };
const mal = (e, accion, motivo, quien) => assert.deepEqual(aplicarAccion(e, accion, quien), { ok: false, error: motivo }, `${accion.tipo} ${accion.id ?? accion.plato ?? accion.objeto ?? ''}`);
const calle = (opciones = {}) => crearEstado({ semilla: 1, nombre: 'Tienda', ahoraMs: EPOCA_MS, linea: LINEA_COMERCIO, ...opciones });
const tienda = (categoria = 0) => {
  const l = crearLocal('Tienda', categoria, LINEA_COMERCIO);
  l.stats = statsIniciales(0);
  return l;
};
function colocar(l, tipo) {
  const p = autocolocar(l, tipo);
  assert.ok(p, `no cabe ${tipo}`);
  return insertarObjeto(l, tipo, p.zona, p.x, p.y, p.rot);
}
function vender(l, tipo) { l.plano.objetos = l.plano.objetos.filter((o) => o.tipo !== tipo); }

// ---------- Catálogos ----------

test('catálogos: 24 productos en seis secciones, con ids que no chocan con los del restaurante', () => {
  assert.equal(LINEAS.comercio.id, LINEA_COMERCIO);
  assert.equal(IDS_PRODUCTOS.length, 24);
  assert.deepEqual(IDS_SECCIONES, ['basicos', 'bebidas', 'frescos', 'congelados', 'hogar', 'bazar']);
  for (const s of IDS_SECCIONES) assert.equal(PRODUCTOS_POR_SECCION[s].length, 4, s);
  for (const id of IDS_PRODUCTOS) {
    const p = PRODUCTOS[id];
    assert.equal(p.id, id);
    assert.ok(Number.isInteger(p.precioRef) && Number.isInteger(p.coste) && Number.isInteger(p.investigacion), id);
    assert.ok(p.precioRef > p.coste && p.coste > 0, id);
    assert.equal(p.requiere.seccion, p.seccion, id);
    assert.equal(PLATOS[id], p);
    assert.ok(!IDS_PLATOS.includes(id), `${id} ya es un plato`);
  }
  assert.deepEqual(IDS_PRODUCTOS.filter((id) => PRODUCTOS[id].inicial), ['pan_barra', 'leche', 'agua']);
  for (const [propios, ids, union] of [
    [MEJORAS_COMERCIO, IDS_MEJORAS, MEJORAS], [OBJETOS_COMERCIO, IDS_OBJETOS, OBJETOS], [ESTRATEGIAS_COMERCIO, IDS_ESTRATEGIAS, ESTRATEGIAS],
  ]) {
    for (const id of Object.keys(propios)) {
      assert.ok(!ids.includes(id), `${id} ya existía`);
      assert.equal(union[id], propios[id], `la unión lo encuentra: ${id}`);
    }
  }
  assert.equal(new Set(IDS_MEJORAS_COMERCIO).size, IDS_MEJORAS_COMERCIO.length);
  for (const id of IDS_MEJORAS_COMERCIO) assert.ok(MEJORAS[id], id);
  for (const id of IDS_OBJETOS_COMERCIO) assert.ok(OBJETOS[id], id);
});

test('catálogos: muebles, perfiles, mezcla, curva y vecinos con datos válidos', () => {
  for (const o of Object.values(OBJETOS_COMERCIO)) {
    assert.ok(ZONAS.includes(o.zona), o.id);
    assert.ok(Number.isInteger(o.costeBase) && o.costeBase > 0, o.id);
    if (o.efectos.seccion) assert.ok(IDS_SECCIONES.includes(o.efectos.seccion) && o.efectos.unidades > 0, o.id);
    if (o.desdeCategoria !== undefined) assert.ok(o.desdeCategoria > 0 && o.desdeCategoria <= ULTIMA_CATEGORIA_COMERCIO, o.id);
  }
  for (const s of IDS_SECCIONES) assert.ok(Object.values(OBJETOS_COMERCIO).some((o) => o.efectos.seccion === s), `ningún mueble de ${s}`);
  assert.deepEqual(Object.keys(PERFILES_COMERCIO), Object.keys(PERFILES), 'los mismos ids: local.cola y los eventos los comparten');
  for (const p of Object.values(PERFILES_COMERCIO)) {
    assert.deepEqual(Object.keys(p.gustos), IDS_SECCIONES, p.id);
    assert.ok(p.pesos.surtido > 0 && p.cesta > 0 && p.abandono > 0 && p.abandono < 1, p.id);
  }
  for (const [franja, mezcla] of Object.entries(MEZCLA_COMERCIO)) {
    assert.equal(Object.values(mezcla).reduce((a, b) => a + b, 0), 100, franja);
  }
  assert.equal(CURVA_COMERCIO.length, 24);
  assert.equal(new Set(NOMBRES_BOTS_COMERCIO).size, NOMBRES_BOTS_COMERCIO.length);
  for (const e of Object.values(ESTRATEGIAS_COMERCIO)) {
    for (const id of Object.keys(e.pesos)) assert.ok(id === 'receta' || IDS_MEJORAS_COMERCIO.includes(id) || IDS_OBJETOS_COMERCIO.includes(id), `${e.id}: ${id}`);
  }
});

test('categorías: multiplicador = precios × cesta, límites y misiones de cosas que existen y se pueden cumplir', () => {
  assert.deepEqual(CATEGORIAS_COMERCIO.map((c) => c.id), ['tienda', 'mercadillo', 'tienda_grande', 'supermercado']);
  const ids = new Set();
  CATEGORIAS_COMERCIO.forEach((c, k) => {
    assert.equal(c.multiplicador, Math.floor((c.precios * c.cesta) / 100), c.id);
    const anterior = CATEGORIAS_COMERCIO[k - 1];
    if (anterior) for (const campo of ['precios', 'cesta', 'costes', 'exigencia', 'surtidoEsperado', 'nivelMueble']) assert.ok(c[campo] >= anterior[campo], `${c.id}: ${campo}`);
    const l = tienda(k);
    for (const [id, limite] of Object.entries(c.limites ?? {})) {
      assert.ok(IDS_MEJORAS_COMERCIO.includes(id), `${c.id}: ${id}`);
      assert.ok(limite <= MEJORAS[id].max, `${c.id}: ${id}`);
      assert.equal(maxMejora(id, l), limite);
    }
    assert.equal(maxNivelObjeto(l), c.nivelMueble);
    for (const m of c.misiones) {
      assert.ok(!ids.has(m.id), `repetida: ${m.id}`);
      ids.add(m.id);
      if (m.tipo === 'recetas') assert.ok(m.valor <= IDS_PRODUCTOS.length, m.id);
      if (m.tipo === 'secciones') assert.ok(m.valor <= IDS_SECCIONES.length, m.id);
      if (m.tipo === 'surtidoDia') assert.ok(m.valor <= 100 && m.clientes > 0, m.id);
      if (m.tipo === 'mejora') assert.ok(m.nivel <= maxMejora(m.mejora, l), m.id);
      if (m.tipo === 'objetos') assert.ok(IDS_OBJETOS_COMERCIO.includes(m.objeto) && (OBJETOS[m.objeto].desdeCategoria ?? 0) <= k, m.id);
    }
  });
  assert.equal(CATEGORIAS_COMERCIO[ULTIMA_CATEGORIA_COMERCIO].limites, null, 'el supermercado no tiene límites');
});

// ---------- Local nuevo y plano ----------

test('una tienda recién abierta: tres productos, estanterías llenas, trastienda sin estrenar y todo con acceso', () => {
  const l = crearLocal('Tienda', 0, LINEA_COMERCIO);
  assert.deepEqual(Object.keys(l.platos), IDS_PRODUCTOS);
  assert.deepEqual(Object.keys(l.niveles), IDS_MEJORAS_COMERCIO);
  assert.deepEqual(l.existencias, { basicos: 120, bebidas: 80, frescos: 0, congelados: 0, hogar: 0, bazar: 0 });
  assert.equal(l.reservas, 0);
  assert.equal(l.reparto, null);
  assert.equal(l.records.mejorSurtido, 0);
  const a = analizarPlano(l);
  assert.equal(a.sinAcceso, 0);
  assert.deepEqual([a.cajas, a.capacidadVenta, a.capacidadTrastienda, a.muebleFrio], [[1], 200, 1400, 1]);
  assert.deepEqual(seccionesAbiertas(l), ['basicos', 'bebidas']);
  // Los campos del comercio no están en un restaurante.
  const r = crearLocal('Bar');
  for (const k of ['existencias', 'reservas', 'reparto']) assert.equal(k in r, false, k);
  assert.equal('mejorSurtido' in r.records, false);
});

test('plano: un mueble encerrado no vende ni cobra, y las distancias ponderan por capacidad', () => {
  const l = tienda();
  const a = analizarPlano(l);
  const de = (tipo) => a.puestos.find((p) => p.tipo === tipo).distancia;
  cerca(a.distanciaMedia, (120 * de('estanteria') + 80 * de('nevera')) / 200);
  assert.equal(a.ocupacion, 4 / 24);
  // La nevera en la esquina, encerrada entre carteles.
  const { sala } = zonasDelLocal(l);
  l.plano.objetos = l.plano.objetos.filter((o) => o.tipo !== 'nevera');
  insertarObjeto(l, 'nevera', 'sala', 0, sala.alto - 1, 0);
  insertarObjeto(l, 'cartel_ofertas', 'sala', 1, sala.alto - 1, 0);
  insertarObjeto(l, 'cartel_ofertas', 'sala', 0, sala.alto - 2, 0);
  const b = analizarPlano(l);
  assert.equal(b.sinAcceso, 1);
  assert.equal(b.capacidadSeccion.bebidas, 0);
  assert.equal(b.capacidadVenta, 120);
  assert.deepEqual(seccionesAbiertas(l), ['basicos']);
});

test('los tamaños crecen con cada ampliación y el nivel de un mueble aumenta lo que cabe', () => {
  assert.equal(TAMANOS_COMERCIO.length, MEJORAS.ampliacion.max + 1);
  const l = tienda(ULTIMA_CATEGORIA_COMERCIO);
  let antes = 0;
  for (let n = 0; n < TAMANOS_COMERCIO.length; n++) {
    l.niveles.ampliacion = n;
    const { sala, cocina } = zonasDelLocal(l);
    assert.ok(sala.ancho * sala.alto + cocina.ancho * cocina.alto > antes, `nivel ${n}`);
    antes = sala.ancho * sala.alto + cocina.ancho * cocina.alto;
  }
  const base = analizarPlano(l).capacidadSeccion.basicos;
  l.plano.objetos.find((o) => o.tipo === 'estanteria').nivel = 3;
  assert.ok(analizarPlano(l).capacidadSeccion.basicos > base);
});

// ---------- Capacidad ----------

test('cajas: hace falta quien cobre; las rápidas y las de autoservicio rinden con una caja atendida detrás', () => {
  const l = tienda();
  const con = (cajas, cajasRapidas, cajasAuto, cajero) => {
    l.niveles.cajero = cajero;
    return cajasEnMarcha(l, { cajas, cajasRapidas, cajasAuto });
  };
  assert.deepEqual(con([1], [], [], 0), { atendidas: 1, autos: 0, equivalentes: 1 });
  assert.equal(con([1, 1, 1], [], [], 0).equivalentes, 1, 'tres cajas y solo el dueño');
  assert.equal(con([1], [], [], 5).equivalentes, 1, 'cinco cajeros y una caja');
  assert.equal(con([1, 1, 1], [], [], 1).equivalentes, 2);
  assert.equal(con([1.3, 1, 1], [], [], 0).equivalentes, 1.3, 'el dueño atiende la mejor');
  cerca(con([1, 1], [1, 1], [], 3).equivalentes, 2 + 1.3 + 1, 'una rápida cada tres atendidas');
  cerca(con([1], [], [1, 1, 1], 0).equivalentes, 1 + 2 * 0.6, 'dos automáticas por caja atendida');
  assert.equal(con([], [], [1, 1], 4).equivalentes, 0, 'sin ninguna caja atendida no hay autoservicio');
});

test('capacidad: la topan las cajas o los pasillos; reposición y trastienda solo informan', () => {
  const l = tienda();
  const a = analizarPlano(l);
  const lim = limitesCapacidad(l, 4.2, a);
  assert.deepEqual(Object.keys(lim), ['cajas', 'pasillos', 'reposicion', 'trastienda']);
  assert.deepEqual(comercio.partesCapacidad, ['cajas', 'pasillos']);
  cerca(lim.cajas, 5 / 4.2);
  cerca(lim.pasillos, (a.libresAccesibles * 5) / 14.2);
  assert.equal(capacidad(l, 4.2, a), Math.min(lim.cajas, lim.pasillos));
  const sinGenero = tienda();
  vender(sinGenero, 'estanteria_almacen');
  assert.equal(limitesCapacidad(sinGenero, 4.2).trastienda, 0);
  assert.equal(capacidad(sinGenero, 4.2), capacidad(l, 4.2, a), 'la trastienda no echa a nadie de la cola');
  // Una caja y un cajero más, el doble; los escáneres, un 5 % por nivel.
  colocar(l, 'caja');
  l.niveles.cajero = 1;
  cerca(limitesCapacidad(l, 4.2).cajas, 2 * lim.cajas);
  l.niveles.escaner = 2;
  cerca(limitesCapacidad(l, 4.2).cajas, 2.2 * lim.cajas);
  // Cada mueble quita pasillo.
  assert.ok(limitesCapacidad(l, 4.2).pasillos < lim.pasillos);
});

test('cola: con una sola caja se forma y parte de la gente se marcha; con más cajas, se atiende a más', () => {
  const jugar = (cajeros) => {
    const e = calle();
    const [l] = e.locales;
    l.niveles.rotulo = 3; l.niveles.toldo = 2; l.niveles.escaparate = 2; l.niveles.luces = 2; // que entre gente de sobra
    l.niveles.reponedor = 2;
    l.niveles.cajero = cajeros;
    for (let k = 0; k < cajeros; k++) colocar(l, 'caja');
    return avanzar(e, e.intervalo + INTERVALOS_POR_DIA).estado.locales[0].stats.hoy;
  };
  const [una, dos] = [jugar(0), jugar(1)];
  assert.ok(una.perdidos > 0);
  assert.ok(dos.clientes > una.clientes, `${dos.clientes} > ${una.clientes}`);
  assert.ok(dos.perdidos < una.perdidos, `${dos.perdidos} < ${una.perdidos}`);
});

// ---------- Camión, reposición y venta ----------

test('camión: el primero a las 6:00 y uno más por cada nivel de reparto, repartidos por el día', () => {
  assert.equal(PRIMER_CAMION, 72);
  for (const entregas of [1, 2, 3]) {
    const llegadas = [];
    for (let i = INTERVALOS_POR_DIA; i < 2 * INTERVALOS_POR_DIA; i++) if (turnoReparto(i, entregas) !== turnoReparto(i - 1, entregas)) llegadas.push(i % INTERVALOS_POR_DIA);
    assert.equal(llegadas.length, entregas);
    assert.ok(llegadas.includes(PRIMER_CAMION), `${entregas}: ${llegadas}`);
  }
  const l = tienda();
  for (const reparto of [0, 1, 2]) {
    l.niveles.reparto = reparto;
    for (const i of [0, 71, 72, 73, 200, 287, 1000]) {
      const p = proximoReparto(l, i);
      assert.ok(p > i && p <= i + INTERVALOS_POR_DIA, `${reparto} ${i} ${p}`);
      assert.notEqual(turnoReparto(p, 1 + reparto), turnoReparto(i, 1 + reparto));
      assert.equal(turnoReparto(p - 1, 1 + reparto), turnoReparto(i, 1 + reparto));
    }
  }
});

test('reposición: pasa de la trastienda a las baldas en proporción a lo que falta, sin inventar género', () => {
  const l = tienda();
  const stats = estadisticasLocal(l);
  l.reparto = turnoReparto(0, 1); // el camión de este turno ya vino
  l.existencias = { ...l.existencias, basicos: 0, bebidas: 40 };
  l.reservas = 1000;
  comercio.alEmpezarIntervalo(l, 0, stats);
  cerca(l.existencias.basicos, (stats.reposicion * 120) / 160);
  cerca(l.existencias.bebidas, 40 + (stats.reposicion * 40) / 160);
  cerca(l.reservas, 1000 - stats.reposicion);
  // Queda menos en la trastienda de lo que se podría reponer.
  l.existencias.basicos = 0;
  l.existencias.bebidas = 80;
  l.reservas = 2;
  comercio.alEmpezarIntervalo(l, 1, stats);
  cerca(l.existencias.basicos, 2);
  assert.equal(l.reservas, 0);
  // Con todo lleno no se mueve nada.
  l.existencias = { ...stats.analisis.capacidadSeccion };
  l.reservas = 50;
  comercio.alEmpezarIntervalo(l, 2, stats);
  assert.deepEqual(l.existencias, stats.analisis.capacidadSeccion);
  assert.equal(l.reservas, 50);
  // El camión llena la trastienda; al quitar estanterías se pierde lo que no cabe.
  comercio.alEmpezarIntervalo(l, PRIMER_CAMION, stats);
  assert.equal(l.reservas, 1400);
  comercio.alEmpezarIntervalo(l, PRIMER_CAMION + 1, { ...stats, analisis: { ...stats.analisis, capacidadTrastienda: 700, capacidadSeccion: { ...stats.analisis.capacidadSeccion, bebidas: 0 } } });
  assert.equal(l.reservas, 700);
  assert.equal(l.existencias.bebidas, 0);
});

test('reponedores: cada uno suma, el jefe de tienda ayuda y la distancia frena', () => {
  const l = tienda();
  const cerquita = { distanciaMedia: 1 };
  const base = ritmoReposicion(l, cerquita);
  l.niveles.reponedor = 2;
  cerca(ritmoReposicion(l, cerquita) - base, 2 * RITMO_REPONEDOR * (base / (0.5 * RITMO_REPONEDOR)));
  const conDos = ritmoReposicion(l, cerquita);
  l.niveles.jefe_tienda = 1;
  cerca(ritmoReposicion(l, cerquita), 1.1 * conDos);
  assert.ok(ritmoReposicion(l, { distanciaMedia: 12 }) < ritmoReposicion(l, cerquita));
});

test('vender: descuenta de la balda justo lo vendido, en unidades base, y nunca baja de cero', () => {
  for (const categoria of [0, 3]) {
    const l = tienda(categoria);
    const stats = estadisticasLocal(l);
    const linea = (id, s) => ({ id, s, pedido: pedidoMedio(l, PERFILES_COMERCIO[id], 'comida', stats.calidad, true, stats) });
    const antes = copia(l.existencias);
    const lineas = [linea('familia', 3), linea('estudiante', 5)];
    const pedido = copia(lineas[0].pedido);
    comercio.vender(l, lineas);
    for (const s of ['basicos', 'bebidas']) cerca(antes[s] - l.existencias[s], 3 * lineas[0].pedido.quiere[s] + 5 * lineas[1].pedido.quiere[s], s);
    cerca(l.stats.hoy.pedidas, l.stats.hoy.vendidas, 'había de todo');
    cerca(lineas[0].pedido.faltante, 0);
    cerca(lineas[0].pedido.precio, pedido.precio, 'se cobra lo que se quería');
    cerca(pedido.precio, pedido.reparto.reduce((n, [id, q]) => n + q * l.platos[id].precio, 0), 'el reparto cuadra con el precio');
  }
});

test('vender: si no hay para todos, se reparte por igual y se anota lo que falta', () => {
  const l = tienda();
  const stats = estadisticasLocal(l);
  const pedido = pedidoMedio(l, PERFILES_COMERCIO.familia, 'comida', stats.calidad, true, stats);
  const quieren = 100 * pedido.quiere.basicos;
  assert.ok(quieren > 120);
  const lineas = [{ id: 'familia', s: 60, pedido }, { id: 'familia', s: 40, pedido }];
  comercio.vender(l, lineas);
  assert.equal(l.existencias.basicos, 0);
  assert.deepEqual(lineas[0].pedido, lineas[1].pedido);
  cerca(lineas[0].pedido.falta.basicos, pedido.quiere.basicos * (1 - 120 / quieren));
  assert.ok(lineas[0].pedido.faltante > 0 && lineas[0].pedido.faltante < 1);
  assert.ok(lineas[0].pedido.precio < pedido.precio);
  assert.ok(l.stats.hoy.vendidas < l.stats.hoy.pedidas);
  cerca(surtidoDelDia(l.stats.hoy), 100 * (1 - lineas[0].pedido.faltante));
  assert.equal(surtidoDelDia({ clientes: 0 }), null);
  assert.equal(surtidoDelDia(null), null);
});

test('un mueble nuevo llega vacío y se llena desde la trastienda', () => {
  const e = calle();
  const [l] = e.locales;
  l.dinero = 1e7;
  const r = bien(aplicarAccion(e, { tipo: 'comprarObjeto', objeto: 'expositor_fresco' }));
  const p = autocolocar(r.locales[0], 'expositor_fresco');
  const c = bien(aplicarAccion(r, { tipo: 'colocarObjeto', objeto: 'expositor_fresco', ...p }));
  assert.equal(c.locales[0].existencias.frescos, 0);
  const d = avanzar(c, c.intervalo + 5).estado.locales[0];
  assert.ok(d.existencias.frescos > 0 && d.existencias.frescos < 100);
});

test('sin trastienda las baldas se vacían, se vende menos y la fama cae', () => {
  const jugar = (quitar) => {
    const e = calle();
    if (quitar) vender(e.locales[0], 'estanteria_almacen');
    return avanzar(e, e.intervalo + INTERVALOS_POR_DIA + 1).estado.locales[0];
  };
  const [con, sin] = [jugar(false), jugar(true)];
  assert.ok(sin.stats.ayer.vendidas <= 200 + 1e-9, 'no se vende más de lo que había');
  assert.ok(sin.stats.ayer.ingresos < con.stats.ayer.ingresos / 2);
  assert.ok(sin.fama < con.fama);
  assert.equal(cuelloComercio(sin), 'trastienda');
  for (const s of IDS_SECCIONES) assert.ok(sin.existencias[s] >= 0);
});

// ---------- La cesta y la valoración ----------

test('cesta: lo que se guarda entre intervalos no se queda viejo al cambiar precios, productos, calidad o muebles', () => {
  const l = tienda();
  const { familia } = PERFILES_COMERCIO;
  const nueva = () => { const x = copia(l); return copia(pedidoMedio(x, familia, 'comida', 1, true)); }; // un local distinto: sin nada guardado
  const comprobar = (texto) => assert.deepEqual(copia(pedidoMedio(l, familia, 'comida', 1, true)), nueva(), texto);
  comprobar('de salida');
  l.platos.leche.precio = 400;
  comprobar('precio');
  l.platos.agua.activo = false;
  comprobar('producto retirado');
  l.platos.agua.activo = true;
  l.platos.zumos.desbloqueado = l.platos.zumos.activo = true;
  comprobar('producto nuevo');
  l.existencias.bebidas = 3;
  comprobar('existencias');
  l.niveles.carritos = 1;
  comprobar('mejora');
  vender(l, 'nevera');
  comprobar('mueble quitado');
  assert.notEqual(pedidoMedio(l, familia, 'comida', 1).calidad, pedidoMedio(l, familia, 'comida', 2).calidad);
  assert.deepEqual(puntuacion(l, familia, 'comida', estadisticasLocal(l), pedidoMedio(l, familia, 'comida')), puntuacion(l, familia, 'comida'));
});

test('cesta: solo lo que está a la venta en un mueble que sirva; más secciones, cestas más grandes', () => {
  const l = tienda();
  const familia = () => pedidoMedio(l, PERFILES_COMERCIO.familia, 'comida');
  const antes = familia();
  assert.deepEqual(Object.keys(antes.quiere), ['basicos', 'bebidas']);
  assert.ok(antes.cobertura > 0 && antes.cobertura < 1);
  assert.equal(antes.llenado, 1);
  l.niveles.ampliacion = 2;
  colocar(l, 'expositor_fresco');
  assert.deepEqual(Object.keys(familia().quiere), ['basicos', 'bebidas'], 'sin proveedor de frescos no hay frescos');
  l.platos.verdura.desbloqueado = true;
  l.platos.verdura.activo = true;
  l.existencias.frescos = 100;
  const despues = familia();
  assert.ok(despues.cobertura > antes.cobertura);
  assert.ok(despues.precio > antes.precio);
  // Todo retirado: nadie entra.
  for (const id of IDS_PRODUCTOS) l.platos[id].activo = false;
  assert.equal(familia(), null);
  assert.equal(puntuacion(l, PERFILES_COMERCIO.familia, 'comida'), 0);
});

test('cesta: los precios altos venden menos; el factor de la categoría multiplica las unidades cobradas, no las existencias', () => {
  const l = tienda();
  const q = () => pedidoMedio(l, PERFILES_COMERCIO.estudiante, 'comida', 1);
  const base = q();
  for (const id of ['pan_barra', 'leche']) l.platos[id].precio *= 2;
  assert.ok(q().quiere.basicos < base.quiere.basicos);
  cerca(q().quiere.bebidas, base.quiere.bebidas);
  assert.ok(q().valor < base.valor);
  const s = tienda(3);
  assert.equal(factorCesta(s), 3);
  const grande = pedidoMedio(s, PERFILES_COMERCIO.estudiante, 'comida', 1);
  cerca(grande.quiere.basicos, base.quiere.basicos);
  cerca(grande.precio, 6 * base.precio, 'precios ×2 y cesta ×3');
  cerca(precioReferencia('leche', s), 2 * precioReferencia('leche', tienda()));
  assert.ok(costePlato('leche', s) < precioReferencia('leche', s));
});

test('una balda a medias atrae y vende menos', () => {
  const l = tienda();
  const antes = puntuacion(l, PERFILES_COMERCIO.familia, 'comida');
  l.existencias.basicos = 0.5 * 120;
  assert.equal(pedidoMedio(l, PERFILES_COMERCIO.familia, 'comida').llenado, 1, 'a media altura no se nota');
  l.existencias.basicos = 0.15 * 120;
  const p = pedidoMedio(l, PERFILES_COMERCIO.familia, 'comida');
  assert.ok(p.llenado < 1);
  assert.ok(puntuacion(l, PERFILES_COMERCIO.familia, 'comida') < antes);
});

test('valoración: sube con la calidad y el surtido, baja con la espera y lo que falta, y no sale de 1–5', () => {
  const l = tienda();
  const v = ({ calidad = 1, ambiente = 0.5, cobertura = 0.35, faltante = 0, espera = 0 }) => comercio.valoracion({ calidad, ambiente }, { cobertura, faltante }, espera, 1, 0, l);
  const base = v({});
  assert.ok(v({ calidad: 1.5 }) > base);
  assert.ok(v({ cobertura: 0.6 }) > base);
  assert.ok(v({ faltante: 0.4 }) < base);
  assert.ok(v({ espera: 2 }) < base);
  assert.equal(v({ calidad: 9, ambiente: 9, cobertura: 9 }), Math.min(5, 1.6 + 0.9 * 2.5 + 0.7 * 1.2 + 0.35 * 2.5));
  assert.equal(v({ calidad: 0.1, ambiente: 0, faltante: 1, espera: 9 }), 1);
});

test('reseñas: la queja de surtido dice de qué sección y no gasta números del generador', () => {
  const l = tienda();
  const stats = estadisticasLocal(l);
  const { familia } = PERFILES_COMERCIO;
  const pedido = pedidoMedio(l, familia, 'comida', stats.calidad, true, stats);
  const muestra = { perfil: familia, s: 1, pedido, relacionPrecio: 0.5, valoracion: 2 };
  const motivos = comercio.motivosQueja(muestra, { espera: 0, agobio: 1, limpieza: 0, local: l });
  assert.deepEqual(Object.keys(motivos), DATOS_NEGOCIOS.comercio.causasQueja);
  assert.ok(motivos.surtido > 0, 'una familia busca más que pan y agua');
  assert.deepEqual(comercio.detalleResena(muestra, 'surtido'), { seccion: 'frescos' }, 'lo que más le gusta de lo que no existe');
  assert.equal(comercio.detalleResena(muestra, 'precio'), null);
  const conFalta = { ...muestra, pedido: { ...pedido, faltante: 0.5, falta: { basicos: 0.1, bebidas: 0.7 } } };
  assert.deepEqual(comercio.detalleResena(conFalta, 'surtido'), { seccion: 'bebidas' });
  // Las mismas reseñas con y sin el detalle: solo cambia el campo de más.
  const ctx = { semilla: 5, indice: 0, espera: 0, agobio: 1, limpieza: 0, local: l };
  let vistas = 0;
  for (let i = 0; i < 400; i++) {
    const con = generarResenas([conFalta], { ...ctx, intervalo: i, negocio: comercio });
    const sin = generarResenas([conFalta], { ...ctx, intervalo: i, negocio: { ...comercio, detalleResena: null } });
    assert.deepEqual(con.map(({ seccion, ...r }) => r), sin);
    for (const r of con) {
      assert.equal('seccion' in r, r.causa === 'surtido');
      vistas += r.causa === 'surtido' ? 1 : 0;
    }
  }
  assert.ok(vistas > 0);
});

test('sanidad: el primer mueble frío no pide cámara; cada cámara cubre tres más', () => {
  const holgura = (muebleFrio, camaras) => holguraFrio(null, null, { muebleFrio, camaras });
  assert.equal(holgura(0, 0), Infinity);
  assert.ok(holgura(1, 0) >= 1);
  assert.ok(holgura(2, 0) < 1);
  assert.ok(holgura(4, 1) >= 1);
  assert.ok(holgura(5, 1) < 1);
});

// ---------- Eventos ----------

test('eventos: cada línea tiene sus efectos; en un restaurante no cambia nada', () => {
  const futbol = efectosDelDia('futbol', LINEA_COMERCIO);
  assert.equal(factorDemanda(futbol, 'merienda', 'familia'), 1.25);
  assert.equal(factorDemanda(futbol, 'cena', 'familia'), 1);
  assert.equal(factorDemanda(efectosDelDia('futbol'), 'cena', 'familia'), 1.25);
  const lluvia = efectosDelDia('lluvia', LINEA_COMERCIO);
  const l = tienda();
  cerca(factorAtraccion(lluvia, l, { plazas: 0, parteAcera: 0, camaras: 0 }), 1.03);
  cerca(factorAtraccion(lluvia, l, { plazas: 0, parteAcera: 1, camaras: 0 }), 0.78);
});

// ---------- Misiones ----------

test('misiones: secciones y surtido del día; el récord solo cuenta con gente bastante', () => {
  const l = tienda();
  const de = (tipo) => progresoMisiones(l).find((m) => m.tipo === tipo);
  assert.equal(de('secciones').actual, 2);
  assert.equal(de('surtidoDia').actual, 0);
  assert.match(de('recetas').texto, /productos/);
  assert.match(de('secciones').texto, /secciones/);
  assert.match(de('surtidoDia').texto, /80 %/);
  const { clientes } = CATEGORIAS_COMERCIO[0].misiones.find((m) => m.tipo === 'surtidoDia');
  comercio.alCerrarDia(l, { clientes: clientes - 1, pedidas: 100, vendidas: 100 });
  assert.equal(l.records.mejorSurtido, 0, 'con poca gente es fácil');
  comercio.alCerrarDia(l, { clientes, pedidas: 100, vendidas: 82 });
  assert.equal(l.records.mejorSurtido, 82);
  assert.equal(de('surtidoDia').hecha, true);
  comercio.alCerrarDia(l, { clientes, pedidas: 100, vendidas: 60 });
  assert.equal(l.records.mejorSurtido, 82, 'el récord no baja');
  comercio.alCerrarDia(l, { clientes: 0 });
  assert.equal(l.records.mejorSurtido, 82);
});

test('subir de categoría: pide las misiones y abre el mercadillo con lo de la persona', () => {
  const e = calle();
  assert.notEqual(motivoNoSubir(e.locales[0]), null);
  assert.equal(aplicarAccion(e, { tipo: 'subirCategoria' }).ok, false);
  const [l] = e.locales;
  l.records = { ...l.records, mejorDiaClientes: 1e6, mejorSurtido: 100 };
  l.niveles.ampliacion = 2;
  for (const id of IDS_MEJORAS_COMERCIO) l.niveles[id] = Math.max(l.niveles[id], maxMejora(id, l));
  for (const id of IDS_PRODUCTOS) l.platos[id].desbloqueado = true;
  l.platos.verdura.activo = true;
  colocar(l, 'expositor_fresco');
  l.stats.hoy.pedidas = 50;
  l.stats.hoy.vendidas = 40;
  assert.equal(motivoNoSubir(l), null);
  const s = bien(aplicarAccion(e, { tipo: 'subirCategoria' })).locales[0];
  assert.equal(s.linea, LINEA_COMERCIO);
  assert.equal(s.categoria, 1);
  assert.equal(s.nombre, l.nombre);
  assert.deepEqual(s.existencias, analizarPlano(s).capacidadSeccion);
  assert.equal(s.reparto, null);
  assert.equal(s.records.mejorSurtido, 0);
  assert.equal(s.stats.hoy.pedidas, undefined, 'lo buscado hoy era de la tienda anterior');
  assert.equal(s.historial.at(-1).linea, LINEA_COMERCIO);
  assert.equal(s.historial.at(-1).categoria, 0);
});

test('en un restaurante, el historial no lleva la línea: queda como siempre', () => {
  const e = crearEstado({ semilla: 1, nombre: 'Bar', ahoraMs: EPOCA_MS });
  cumplirMisiones(e.locales[0]);
  const s = bien(aplicarAccion(e, { tipo: 'subirCategoria' })).locales[0];
  assert.equal(datosNegocio(s).id, 'restaurante');
  assert.deepEqual(Object.keys(s.historial[0]), ['categoria', 'clientes', 'ingresos', 'invertido']);
});

// ---------- Acciones ----------

test('acciones: lo del restaurante se rechaza en un comercio y al revés, sin cambiar nada', () => {
  const t = calle();
  const r = crearEstado({ semilla: 1, nombre: 'Bar', ahoraMs: EPOCA_MS });
  for (const e of [t, r]) { e.locales[0].dinero = 1e8; }
  const antes = [copia(t), copia(r)];
  for (const id of ['camarero', 'cocinero', 'utensilios', 'manteles']) mal(t, { tipo: 'comprarMejora', id }, 'Esa mejora no existe.');
  for (const id of ['cajero', 'reponedor', 'escaner', 'reparto']) mal(r, { tipo: 'comprarMejora', id }, 'Esa mejora no existe.');
  for (const objeto of ['mesa_4', 'fogon', 'barra', 'camara']) mal(t, { tipo: 'comprarObjeto', objeto }, 'Ese objeto no existe.');
  for (const objeto of ['caja', 'estanteria', 'camara_fria']) mal(r, { tipo: 'comprarObjeto', objeto }, 'Ese objeto no existe.');
  mal(t, { tipo: 'investigarPlato', id: 'guiso_lentejas' }, 'Ese producto no existe.');
  mal(t, { tipo: 'fijarPrecio', plato: 'tostada_tomate', precio: 300 }, 'Ese producto no existe.');
  mal(t, { tipo: 'alternarPlato', plato: 'tostada_tomate', activo: false }, 'Ese producto no existe.');
  mal(r, { tipo: 'investigarPlato', id: 'pasta_arroz' }, 'Ese plato no existe.');
  mal(r, { tipo: 'fijarPrecio', plato: 'leche', precio: 300 }, 'Ese plato no existe.');
  mal(t, { tipo: 'cobrarMinijuego', juego: 'cocina', resultado: 'bien' }, 'Ese minijuego no existe.');
  assert.equal(aplicarAccion(t, { tipo: 'cobrarMinijuego', juego: 'suelo', resultado: 'bien' }).ok, true);
  assert.deepEqual([t, r], antes);
});

test('acciones: proveedores, precios y muebles por categoría', () => {
  const e = calle();
  const [l] = e.locales;
  l.dinero = 1e8;
  mal(e, { tipo: 'investigarPlato', id: 'leche' }, 'Ya trabajas con ese proveedor.');
  mal(e, { tipo: 'investigarPlato', id: 'verdura' }, 'Te falta equipo para trabajar con ese proveedor.');
  mal(e, { tipo: 'alternarPlato', plato: 'verdura', activo: true }, 'Todavía no trabajas con ese proveedor.');
  const s = bien(aplicarAccion(e, { tipo: 'investigarPlato', id: 'pasta_arroz' })).locales[0];
  assert.equal(s.platos.pasta_arroz.desbloqueado, true);
  assert.equal(s.dinero, l.dinero - PRODUCTOS.pasta_arroz.investigacion);
  assert.equal(bien(aplicarAccion(e, { tipo: 'fijarPrecio', plato: 'leche', precio: 199 })).locales[0].platos.leche.precio, 199);
  for (const precio of [1.5, '199', NaN, 0, -5, precioMaximo('leche', l) + 1]) assert.equal(aplicarAccion(e, { tipo: 'fijarPrecio', plato: 'leche', precio }).ok, false, String(precio));
  // Lo que aún no se vende en esta categoría.
  for (const [objeto, categoria] of [['mesa_bazar', 1], ['congelador', 2], ['caja_auto', 3]]) {
    const r = aplicarAccion(e, { tipo: 'comprarObjeto', objeto });
    assert.equal(r.ok, false);
    assert.match(r.error, new RegExp(CATEGORIAS_COMERCIO[categoria].nombre, 'i'));
  }
});

test('requisitos: un mueble de la sección y, según el producto, cámaras o jefe de tienda', () => {
  const l = tienda(3);
  l.niveles.ampliacion = 4;
  assert.equal(cumpleRequisito(l, PRODUCTOS.verdura.requiere), false);
  colocar(l, 'expositor_fresco');
  assert.equal(cumpleRequisito(l, PRODUCTOS.verdura.requiere), true);
  assert.equal(cumpleRequisito(l, PRODUCTOS.queso_embutido.requiere), false);
  colocar(l, 'camara_fria');
  assert.equal(cumpleRequisito(l, PRODUCTOS.queso_embutido.requiere), true);
  assert.equal(cumpleRequisito(l, PRODUCTOS.carne_pescado.requiere), false, 'pide dos cámaras');
  colocar(l, 'mesa_bazar');
  assert.equal(cumpleRequisito(l, PRODUCTOS.pequeno_electro.requiere), false);
  l.niveles.jefe_tienda = 1;
  assert.equal(cumpleRequisito(l, PRODUCTOS.pequeno_electro.requiere), true);
});

test('sabotajes: un comercio ni los recibe, ni los gasta, ni compra defensas', () => {
  const e = crearEstado({ semilla: 3, nombre: 'Bar', ahoraMs: EPOCA_MS + 13 * 12 * MS_POR_INTERVALO, sabotajes: true });
  const t = tienda();
  Object.assign(t, { prestigio: prestigioInicial(), sabotajes: sabotajesVacios(), defensas: {}, stats: statsIniciales(e.intervalo) });
  e.locales.push(t);
  for (const l of e.locales) { l.dinero = 1e7; l.sabotajes = sabotajesVacios(); l.defensas = {}; }
  assert.deepEqual(e.locales.map(admiteSabotajes), [true, false]);
  assert.equal(motivoNoSabotear(e, 0, 1, 'mancha', e.intervalo), 'Los comercios no entran en las bromas de la calle.');
  assert.equal(motivoNoSabotear(e, 1, 0, 'mancha', e.intervalo), 'Desde un comercio no se gastan bromas.');
  mal(e, { tipo: 'sabotear', objetivo: 1, sabotaje: 'mancha' }, 'Los comercios no entran en las bromas de la calle.', 0);
  mal(e, { tipo: 'sabotear', objetivo: 0, sabotaje: 'mancha' }, 'Desde un comercio no se gastan bromas.', 1);
  mal(e, { tipo: 'comprarDefensa', id: 'videocamara' }, 'A los comercios no se les gastan bromas: no te hace falta.', 1);
  t.sabotajes.activos = [{ id: 'mancha', desde: e.intervalo, queda: 20 }]; // no debería pasar, pero no haría nada
  assert.equal(efectosSabotaje(e, t, e.intervalo, 'comida'), NEUTRO);
});

// ---------- Diarias, ausencia y prestigio ----------

test('diarias: las de un comercio piden sus productos y, al cambiar de línea, se convierten las que no valen', () => {
  for (let semilla = 1; semilla < 60; semilla++) {
    for (const m of calle({ semilla }).locales[0].diaria.misiones) if (m.tipo === 'platosDia') assert.ok(IDS_PRODUCTOS.includes(m.plato), m.plato);
  }
  const diaria = {
    dia: 0, bonus: false, cuenta: { clientes: 5, ingresos: 5, sumaValoraciones: 5, platos: { tostada_tomate: 4, leche: 2 } },
    misiones: [
      { id: 'd0', tipo: 'platosDia', nivel: 'facil', plato: 'tostada_tomate', objetivo: 10, hecha: false, reclamada: false },
      { id: 'd1', tipo: 'platosDia', nivel: 'media', plato: 'tostada_tomate', objetivo: 10, hecha: true, reclamada: false },
      { id: 'd2', tipo: 'platosDia', nivel: 'dificil', plato: 'leche', objetivo: 10, hecha: false, reclamada: false },
    ],
  };
  const [d1, d2] = copia(diaria.misiones.slice(1));
  convertirDiaria(diaria, tienda());
  assert.equal(diaria.misiones[0].tipo, 'clientesDia');
  assert.ok(Number.isInteger(diaria.misiones[0].objetivo) && diaria.misiones[0].objetivo > 0);
  assert.equal('plato' in diaria.misiones[0], false);
  assert.deepEqual(diaria.misiones.slice(1), [d1, d2], 'la hecha y la que vale no se tocan');
  assert.deepEqual(diaria.cuenta.platos, { leche: 2 });
  assert.match(textoDiaria(d2), /^Vende 10 × leche/);
  assert.match(textoDiaria(d1), /^Sirve/);
  assert.equal(convertirDiaria(undefined, tienda()), undefined);
});

test('ausencia: la tienda sigue abierta un rato, cierra y al volver recibe el camión que tocaba', () => {
  const e = avanzar(calle({ bots: 2 }), INTERVALOS_POR_DIA).estado;
  const r = ponerseAlDia(e, msDesdeIntervalo(e.intervalo) + 60 * 3600 * 1000);
  const [l] = r.estado.locales;
  assert.ok(Number.isInteger(l.dinero));
  assert.ok(l.dinero > e.locales[0].dinero, 'ha vendido algo sin ti');
  const s = avanzar(r.estado, r.estado.intervalo + 1).estado.locales[0];
  assert.equal(s.reparto, turnoReparto(r.estado.intervalo, 1));
  for (const id of IDS_SECCIONES) assert.ok(s.existencias[id] >= 0 && s.existencias[id] <= analizarPlano(s).capacidadSeccion[id]);
});

test('prestigio: del restaurante se va a la tienda, y las estrellas de un supermercado van con su propia escala', () => {
  assert.deepEqual(destinoPrestigio(crearLocal('Lujo', 4)), { linea: LINEA_COMERCIO, categoria: 0 }, 'la puerta de entrada (puerta.test.js)');
  const con = (linea, ingresos) => {
    const l = crearLocal('X', DATOS_NEGOCIOS[linea].ultimaCategoria, linea);
    l.stats = { ...statsIniciales(0), ingresosTotales: ingresos };
    return estrellasPorPrestigio(l);
  };
  assert.equal(DATOS_NEGOCIOS.restaurante.escalaPrestigio, ESCALA_INGRESOS);
  assert.equal(con('restaurante', 4 * ESCALA_INGRESOS).raiz, 2);
  assert.equal(con(LINEA_COMERCIO, 4 * ESCALA_INGRESOS_COMERCIO).raiz, 2);
  assert.ok(ESCALA_INGRESOS_COMERCIO > ESCALA_INGRESOS);
});

test('prestigio: el recetario regala el primer proveedor en un comercio', () => {
  const l = tienda();
  l.prestigio = { estrellas: 0, total: 9, vueltas: 1, mejoras: { recetario: 1 } };
  aplicarApertura(l);
  assert.equal(l.platos.pasta_arroz.desbloqueado, true);
  assert.equal(l.platos.pasta_arroz.activo, true);
  assert.equal(l.platos.guiso_lentejas, undefined);
});

// ---------- Migración ----------

test('migración v13 → v14: los restaurantes quedan idénticos; un comercio a medias se completa', () => {
  assert.ok(VERSION_ESTADO >= 14);
  const e = crearEstado({ semilla: 5, nombre: 'Casa Ana', ahoraMs: EPOCA_MS, bots: 3 });
  const v13 = { ...avanzar(e, 400).estado, version: 13 };
  const antes = copia(v13);
  const m = migrarEstado(13, v13);
  assert.deepEqual(v13, antes, 'no muta la entrada');
  assert.equal(m.version, VERSION_ESTADO);
  assert.deepEqual({ ...m, version: 13 }, antes, 'solo cambia la versión');
  assert.deepEqual(migrarEstado(13, copia(m)), m, 'repetirla no hace nada');
  // Y sigue jugando igual.
  assert.deepEqual(avanzar(m, m.intervalo + 300).estado, avanzar({ ...copia(antes), version: VERSION_ESTADO }, m.intervalo + 300).estado);
  // Un comercio sin sus campos: los de uno recién abierto.
  const roto = copia(antes);
  roto.locales[0] = { ...tienda(1), dinero: 777 };
  for (const k of ['existencias', 'reservas', 'reparto']) delete roto.locales[0][k];
  delete roto.locales[0].records.mejorSurtido;
  const [l] = migrarEstado(13, roto).locales;
  assert.deepEqual(l.existencias, analizarPlano(l).capacidadSeccion);
  assert.deepEqual([l.dinero, l.reservas, l.reparto, l.records.mejorSurtido], [777, 0, null, 0]);
  // Uno con todo no pierde nada.
  const entero = avanzar(calle(), 300).estado;
  assert.deepEqual(migrarEstado(13, { ...copia(entero), version: 13 }), entero);
  assert.equal(migrarEstado(VERSION_ESTADO + 1, copia(m)), null);
});

// ---------- Determinismo y calle mixta ----------

test('determinismo: dos partidas iguales, y en dos tramos lo mismo que en uno', () => {
  const uno = avanzar(calle({ bots: 3 }), 700).estado;
  assert.deepEqual(avanzar(calle({ bots: 3 }), 700).estado, uno);
  assert.deepEqual(avanzar(avanzar(calle({ bots: 3 }), 251).estado, 700).estado, uno);
  assert.deepEqual(avanzar(JSON.parse(JSON.stringify(avanzar(calle({ bots: 3 }), 251).estado)), 700).estado, uno, 'guardar y cargar no cambia nada');
  const [l] = uno.locales;
  assert.ok(Number.isInteger(l.dinero));
  assert.ok(l.stats.clientesTotales > 0);
  assert.ok(l.fama >= 1 && l.fama <= 5);
});

test('lint: el código de la línea de comercio no usa nada que dependa del motor de JavaScript', () => {
  const datos = readdirSync('js/sim/datos/comercio').map((f) => `js/sim/datos/comercio/${f}`);
  assert.equal(datos.length, 6);
  for (const f of ['js/sim/negocios/comercio.js', ...datos]) {
    const codigo = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    assert.ok(!/\*\*|Date\.now|new Date|performance\.|document\.|window\./.test(codigo), f);
    for (const [, fn] of codigo.matchAll(/Math\.(\w+)/g)) assert.ok(['min', 'max', 'floor', 'ceil', 'sqrt'].includes(fn), `${f}: Math.${fn}`);
  }
});

test('calle mixta: las tiendas no quitan clientes a los restaurantes; la fama del barrio es común', () => {
  const montar = (lineas) => {
    const e = crearEstado({ semilla: 9, nombre: 'X', ahoraMs: EPOCA_MS });
    e.locales = lineas.map((linea, k) => {
      const l = crearLocal(`Local ${k}`, 0, linea);
      l.stats = statsIniciales(e.intervalo);
      return l;
    });
    return avanzar(e, INTERVALOS_POR_DIA * 2).estado;
  };
  const mixta = montar(['restaurante', LINEA_COMERCIO, 'restaurante', LINEA_COMERCIO]);
  for (const l of mixta.locales) assert.ok(l.stats.clientesTotales > 0, l.nombre);
  // El factor del barrio depende de lo invertido por todos, sean de la línea que sean.
  const e = crearEstado({ semilla: 9, nombre: 'X', ahoraMs: EPOCA_MS });
  const vecina = tienda();
  vecina.stats = statsIniciales(e.intervalo);
  e.locales.push(vecina);
  const rica = copia(e);
  for (const id of ['rotulo', 'toldo', 'escaparate', 'luces']) rica.locales[1].niveles[id] = 2;
  const [pobre2, rica2] = [avanzar(e, INTERVALOS_POR_DIA).estado, avanzar(rica, INTERVALOS_POR_DIA).estado];
  assert.ok(rica2.barrio.fama > pobre2.barrio.fama);
  assert.ok(rica2.locales[0].stats.clientesTotales > pobre2.locales[0].stats.clientesTotales, 'una buena tienda trae gente a la calle');
  // Con el barrio igual, el reparto de un mercado no mira al otro: una tienda sin nada a la venta no regala clientes.
  const cerrada = copia(e);
  for (const id of IDS_PRODUCTOS) cerrada.locales[1].platos[id].activo = false;
  const sinVender = avanzar(cerrada, INTERVALOS_POR_DIA).estado;
  assert.equal(sinVender.locales[1].stats.clientesTotales, 0);
  assert.ok(pobre2.locales[1].stats.clientesTotales > 0);
  assert.deepEqual(sinVender.locales[0], pobre2.locales[0]);
});

test('vecinos: con una estrategia de comercio compran cosas de comercio y no se arruinan', () => {
  assert.equal(techoBots(calle({ bots: 2 })) > 0, true);
  for (const estrategia of IDS_ESTRATEGIAS_COMERCIO) {
    const e = calle({ semilla: 4 });
    const b = tienda();
    b.bot = { estrategia };
    b.stats = statsIniciales(e.intervalo);
    b.dinero = 1e6;
    e.locales.push(b);
    let compras = 0;
    for (let k = 0; k < 40; k++) {
      const antes = JSON.stringify([b.niveles, b.poseidos, b.platos]);
      e.intervalo += 12;
      decidirBot(e, 1, 1e9);
      if (JSON.stringify([b.niveles, b.poseidos, b.platos]) !== antes) compras += 1;
    }
    assert.ok(compras > 3, estrategia);
    assert.ok(b.dinero >= 0);
    for (const tipo of Object.keys(b.poseidos)) assert.ok(IDS_OBJETOS_COMERCIO.includes(tipo) && (OBJETOS[tipo].desdeCategoria ?? 0) === 0, tipo);
    assert.deepEqual(Object.keys(b.niveles), IDS_MEJORAS_COMERCIO);
  }
});

test('los vecinos automáticos de una calle nueva siguen siendo restaurantes', () => {
  const e = calle({ bots: 5 });
  assert.deepEqual(e.locales.map((l) => l.linea), [LINEA_COMERCIO, ...Array(5).fill('restaurante')]);
  for (const l of e.locales.slice(1)) assert.ok(IDS_ESTRATEGIAS.includes(l.bot.estrategia));
});

// ---------- Servidor ----------

const T0 = EPOCA_MS + 400 * 24 * 3600 * 1000 + 13 * 3600 * 1000;
/** Calle con dos personas: Ana, con su restaurante, y Beto, con un comercio (puesto a mano: la puerta de entrada es de C5). */
async function calleConTienda() {
  const almacen = crearAlmacenMemoria();
  const r = await atender(almacen, 'ana', { op: 'crear', nombreCalle: 'Calle Mayor', nombreLocal: 'Casa Ana', bots: 1, sabotajes: true }, T0, 99);
  const id = r.calle.id;
  const { calle: suya } = await atender(almacen, 'beto', { op: 'unirse', codigo: r.calle.codigo, nombreLocal: 'Ultramarinos Beto' }, T0);
  const { estado } = almacen.calles.get(id);
  const viejo = estado.locales[suya.indice];
  const l = crearLocal(viejo.nombre, 0, LINEA_COMERCIO);
  for (const k of ['prestigio', 'racha', 'sabotajes', 'defensas']) if (viejo[k] !== undefined) l[k] = viejo[k];
  l.stats = statsIniciales(estado.intervalo);
  l.dinero = 1000000;
  estado.locales[suya.indice] = l;
  return { almacen, id, indice: suya.indice };
}

test('servidor: reproduce las acciones de una tienda y da lo mismo que el cliente', async () => {
  const { almacen, id, indice } = await calleConTienda();
  const inicial = (await atender(almacen, 'beto', { op: 'sincronizar', calle: id, acciones: [] }, T0)).estado;
  const i = inicial.intervalo;
  const acciones = [
    { intervalo: i + 2, accion: { tipo: 'comprarMejora', id: 'reponedor' } },
    { intervalo: i + 5, accion: { tipo: 'investigarPlato', id: 'pasta_arroz' } },
    { intervalo: i + 5, accion: { tipo: 'fijarPrecio', plato: 'leche', precio: 165 } },
    { intervalo: i + 9, accion: { tipo: 'comprarObjeto', objeto: 'cartel_ofertas', posicion: autocolocar(inicial.locales[indice], 'cartel_ofertas') } },
  ];
  let cliente = copia(inicial);
  for (const a of acciones) {
    cliente = avanzar(cliente, a.intervalo).estado;
    cliente = bien(aplicarAccion(cliente, a.accion, indice));
  }
  cliente = avanzar(cliente, i + 20).estado;
  const r = await atender(almacen, 'beto', { op: 'sincronizar', calle: id, acciones }, T0 + 20 * MS_POR_INTERVALO);
  assert.deepEqual(r.rechazadas, []);
  assert.equal(r.estado.intervalo, i + 20);
  const mio = r.estado.locales[indice];
  for (const k of ['linea', 'dinero', 'fama', 'existencias', 'reservas', 'reparto', 'niveles', 'platos', 'plano', 'cola', 'stats', 'records']) {
    assert.deepEqual(mio[k], cliente.locales[indice][k], k);
  }
  assert.equal(mio.niveles.reponedor, 1);
});

test('servidor: rechaza en una tienda lo de un restaurante, y las bromas con su motivo', async () => {
  const { almacen, id, indice } = await calleConTienda();
  const t = T0 + 60 * MS_POR_INTERVALO;
  const i = Math.floor((t - EPOCA_MS) / MS_POR_INTERVALO);
  const enviar = (quien, ...acciones) => atender(almacen, quien, { op: 'sincronizar', calle: id, acciones: acciones.map((accion) => ({ intervalo: i, accion })) }, t);
  const b = await enviar('beto', { tipo: 'comprarMejora', id: 'camarero' }, { tipo: 'comprarObjeto', objeto: 'mesa_4' }, { tipo: 'comprarMejora', id: 'cajero' }, { tipo: 'sabotear', objetivo: 0, sabotaje: 'mancha' });
  assert.deepEqual(b.rechazadas.map((x) => [x.n, x.motivo]), [
    [0, 'Esa mejora no existe.'], [1, 'Ese objeto no existe.'], [3, 'Desde un comercio no se gastan bromas.'],
  ]);
  assert.equal(b.estado.locales[indice].niveles.cajero, 1);
  const a = await enviar('ana', { tipo: 'comprarMejora', id: 'cajero' }, { tipo: 'sabotear', objetivo: indice, sabotaje: 'mancha' });
  assert.deepEqual(a.rechazadas.map((x) => x.motivo), ['Esa mejora no existe.', 'Los comercios no entran en las bromas de la calle.']);
});

test('límites a mano: sin cajas no se vende y sin productos tampoco, pero nada se rompe', () => {
  for (const romper of [(l) => vender(l, 'caja'), (l) => { for (const id of IDS_PRODUCTOS) l.platos[id].activo = false; }, (l) => { l.plano.objetos = []; }]) {
    const e = calle();
    romper(e.locales[0]);
    const l = avanzar(e, INTERVALOS_POR_DIA + 1).estado.locales[0];
    assert.equal(l.stats.clientesTotales, 0);
    assert.ok(Number.isFinite(l.dinero) && Number.isFinite(l.fama) && Number.isFinite(l.espera));
    assert.ok(Object.values(l.existencias).every((x) => Number.isFinite(x) && x >= 0));
    assert.ok(Object.values(limitesComercio(l, 4, analizarPlano(l))).every((x) => Number.isFinite(x) && x >= 0));
  }
});
