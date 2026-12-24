// El negocio del comercio: tienda de barrio → mercadillo → tienda grande → supermercado (diseño y porqués, en
// docs/comercio.md; el contrato de cada función, en negocios/index.js; los catálogos, en datos/comercio/).
//
// El bucle: el camión llena la trastienda → los reponedores pasan el género a las estanterías → los clientes las vacían →
// las cajas cobran. Lo que topa la entrada de gente son las cajas y los pasillos; lo que falta en las baldas no echa a
// nadie, pero deja cestas a medias, y eso se paga en la valoración, en la fama y en lo que atrae la tienda.
//
// Estado propio (solo en locales de esta línea):
//   local.existencias = { basicos, bebidas, frescos, congelados, hogar, bazar }  unidades en las estanterías
//   local.reservas    unidades en la trastienda (valen para cualquier sección)
//   local.reparto     número del último camión recibido (null: aún ninguno)
//   local.stats.hoy.pedidas y .vendidas   unidades buscadas y encontradas hoy
//   local.records.mejorSurtido            mejor tanto por cien de lo buscado que se ha encontrado en un día entero
// Todo va en «unidades base»: sin el factor `cesta` de la categoría. En unidades (y no en tantos por uno), el mueble nuevo
// llega vacío y al quitar uno solo se pierde lo que ya no cabe.
//
// Solo + − × ÷ y Math.sqrt; las secciones se recorren siempre en el orden de IDS_SECCIONES.
import { DATOS_NEGOCIOS, datosNegocio } from '../datos/negocios.js';
import { OBJETOS, nivelObjeto, factorNivel, BONO_ESTILO, coincideEstilo, factorRepeticion } from '../datos/objetos.js';
import { PRODUCTOS, IDS_PRODUCTOS, IDS_SECCIONES, PRODUCTOS_POR_SECCION } from '../datos/comercio/productos.js';
import { IDS_OBJETOS_COMERCIO } from '../datos/comercio/objetos.js';
import { LINEA_COMERCIO, bonoPrestigio } from '../datos/prestigio.js';
import {
  conBono, cumpleRequisito, factorPropinasPrestigio, factorRuta, horasSinDueno, maxMejora, multiplicadorPrecios, sueldosDelDia,
  visibilidad,
} from '../local.js';
import {
  accesoObjeto, analizarPlano, dimensiones, distancias, mapaZona, reservadas, zonasDelLocal, MAX_CAMARAS_UTILES,
} from '../plano.js';
import { INTERVALOS_POR_DIA } from '../tiempo.js';

// --- Valores de equilibrio (docs/comercio.md, «Decisiones tomadas en C2») ------------------------------------
export const RITMO_REPONEDOR = 10; // unidades que repone una persona en un intervalo, sin distancia
export const REPOSICION_DUENO = 0.5; // el dueño repone a media jornada: también cobra
export const PRIMER_CAMION = 72; // intervalo del día en que llega el primero (las 6:00)
export const BALDA_LLENA = 0.3; // hasta aquí de llena, una balda no se nota vacía
export const CASILLA_LIBRE = 0.25; // lo que vale, para autocolocar, cada casilla por la que se puede andar
export const DENSIDAD_COMODA_TIENDA = 0.5; // parte de la tienda ocupada a partir de la cual agobia

/** Unidades que se lleva un cliente de esta categoría por cada unidad base. */
export function factorCesta(local) {
  const { categorias } = DATOS_NEGOCIOS[LINEA_COMERCIO];
  return (categorias[local?.categoria ?? 0] ?? categorias[0]).cesta / 100;
}

function porSeccion(valor) {
  const r = {};
  for (const s of IDS_SECCIONES) r[s] = valor(s);
  return r;
}

// --- Plano ----------------------------------------------------------------------------------------------------

/**
 * Análisis del plano de un comercio, sin caché (la pone analizarPlano):
 *  puestos          [{ uid, tipo, seccion | caja, usable, distancia }] muebles de venta y cajas
 *  capacidadSeccion unidades que caben en los muebles usables de cada sección; capacidadVenta, la suma
 *  capacidadTrastienda, camaras, factorCamaras, muebleFrio (cuántos refrigerados hay)
 *  cajas, cajasRapidas, cajasAuto: factores de nivel de las usables, de mejor a peor
 *  distanciaMedia   de la trastienda a las estanterías, ponderada por capacidad (frena la reposición)
 *  distanciaCajas   media de la puerta a las cajas
 *  libresAccesibles casillas libres a las que se llega desde la puerta, sin las reservadas (el aforo)
 *  ocupacion, agobio, parteAcera (parte de la capacidad de venta que está en la acera), ambienteObjetos, colocados,
 *  sinAcceso, mejorados. `mesas` y `plazas` van vacías para el código común.
 */
export function analizarPlanoComercio(local) {
  const zonas = zonasDelLocal(local);
  const res = reservadas(zonas);
  const r = {
    mesas: [], plazas: 0, puestos: [], sinAcceso: 0, distanciaMedia: 0, distanciaCajas: 0, capacidadSeccion: porSeccion(() => 0),
    capacidadVenta: 0, capacidadTrastienda: 0, cajas: [], cajasRapidas: [], cajasAuto: [], libresAccesibles: 0, ocupacion: 0,
    agobio: 1, parteAcera: 0, camaras: 0, factorCamaras: 1, muebleFrio: 0, colocados: {}, ambienteObjetos: 0, mejorados: 0,
  };
  const s = zonas.sala;
  const mapaSala = mapaZona(local, zonas, 'sala');
  const puerta = res.sala.find((c) => c.tipo === 'puerta');
  const pase = res.sala.find((c) => c.tipo === 'pase');
  const distPuerta = distancias(mapaSala, s.ancho, s.alto, puerta.x, puerta.y);
  const distPase = distancias(mapaSala, s.ancho, s.alto, pase.x, pase.y);
  const paseAPuerta = distPase[puerta.y * s.ancho + puerta.x];
  let distAcera = null;
  if (zonas.terraza.alto > 0) {
    const t = zonas.terraza;
    const ent = res.terraza[0];
    distAcera = distancias(mapaZona(local, zonas, 'terraza'), t.ancho, t.alto, ent.x, ent.y);
  }

  let sumaDist = 0, sumaCajas = 0, enAcera = 0;
  const nivelesCamaras = [];
  const estiloLocal = local.estilo ?? 'taberna';
  const repetidos = {};
  for (const o of local.plano.objetos) {
    const { efectos: e } = OBJETOS[o.tipo];
    const z = zonas[o.zona];
    const { w, h } = dimensiones(o.tipo, o.rot);
    if (o.x + w > z.ancho || o.y + h > z.alto) continue; // fuera del plano (no debería pasar)
    r.colocados[o.tipo] = (r.colocados[o.tipo] ?? 0) + 1;
    const nivel = nivelObjeto(o);
    const f = factorNivel(nivel);
    if (nivel > 1) r.mejorados += 1;
    if (e.ambiente) {
      const k = repetidos[o.tipo] ?? 0;
      repetidos[o.tipo] = k + 1;
      r.ambienteObjetos += e.ambiente * f * factorRepeticion(o.tipo, k) * (coincideEstilo(o.tipo, estiloLocal) ? 1 + BONO_ESTILO : 1);
    }
    if (e.reservas) r.capacidadTrastienda += e.reservas * f;
    if (e.camara) { r.camaras += e.camara; nivelesCamaras.push(f); }
    if (e.frio) r.muebleFrio += 1;
    if (e.caja) {
      // Una caja solo necesita que se llegue desde la puerta.
      const distancia = accesoObjeto(o, s.ancho, s.alto, distPuerta, distPuerta);
      const usable = distancia >= 0;
      r.puestos.push({ uid: o.uid, tipo: o.tipo, caja: e.caja, usable, distancia });
      if (!usable) { r.sinAcceso += 1; continue; }
      (e.caja === 'auto' ? r.cajasAuto : e.caja === 'rapida' ? r.cajasRapidas : r.cajas).push(f);
      sumaCajas += distancia;
    } else if (e.seccion) {
      // Un mueble de venta, desde la puerta (los clientes) y desde la trastienda (los reponedores).
      let distancia = -1;
      if (o.zona === 'sala') distancia = accesoObjeto(o, s.ancho, s.alto, distPuerta, distPase);
      else if (distAcera && paseAPuerta >= 0) {
        const d = accesoObjeto(o, zonas.terraza.ancho, zonas.terraza.alto, distAcera, distAcera);
        distancia = d < 0 ? -1 : paseAPuerta + 1 + d;
      }
      const usable = distancia >= 0;
      r.puestos.push({ uid: o.uid, tipo: o.tipo, seccion: e.seccion, usable, distancia });
      if (!usable) { r.sinAcceso += 1; continue; }
      const unidades = e.unidades * f;
      r.capacidadSeccion[e.seccion] += unidades;
      r.capacidadVenta += unidades;
      if (o.zona === 'terraza') enAcera += unidades;
      sumaDist += distancia * unidades;
    }
  }
  if (r.capacidadVenta > 0) {
    r.distanciaMedia = sumaDist / r.capacidadVenta;
    r.parteAcera = enAcera / r.capacidadVenta;
  }
  for (const lista of [r.cajas, r.cajasRapidas, r.cajasAuto]) lista.sort((a, b) => b - a);
  const cajas = r.cajas.length + r.cajasRapidas.length + r.cajasAuto.length;
  if (cajas > 0) r.distanciaCajas = sumaCajas / cajas;
  if (nivelesCamaras.length > 0) {
    nivelesCamaras.sort((a, b) => b - a);
    const utiles = nivelesCamaras.slice(0, MAX_CAMARAS_UTILES);
    r.factorCamaras = utiles.reduce((a, b) => a + b, 0) / utiles.length;
  }
  let ocupadas = 0;
  for (let c = 0; c < mapaSala.length; c++) {
    if (mapaSala[c] !== 0) ocupadas += 1;
    else if (distPuerta[c] >= 0) r.libresAccesibles += 1;
  }
  r.libresAccesibles -= distPuerta[0] >= 0 ? 2 : 1; // la puerta y, si se llega, el paso a la trastienda (casilla 0)
  r.ocupacion = ocupadas / mapaSala.length;
  r.agobio = r.ocupacion <= DENSIDAD_COMODA_TIENDA ? 1 : Math.max(0.4, 1 - 1.5 * (r.ocupacion - DENSIDAD_COMODA_TIENDA));
  return r;
}

/**
 * Lo que minimiza autocolocar: que reponer pille cerca, que las cajas estén junto a la puerta y que quede sitio para
 * andar. Todo mueble quita sus casillas; lo que pesa es no dejar otras encerradas, que en una tienda es perder aforo.
 */
export function costeSitioComercio(analisis) {
  return analisis.distanciaMedia + 0.5 * analisis.distanciaCajas - CASILLA_LIBRE * analisis.libresAccesibles;
}

// --- Capacidad y estadísticas ---------------------------------------------------------------------------------

/** Las partes de un comercio que topan la entrada de clientes. */
export const PARTES_COMERCIO = ['cajas', 'pasillos'];

// Los canales del árbol del prestigio (datos/prestigio.js), en una tienda: `servicio`, las cajas; `ruta` y `produccion`, la
// reposición; `aforo`, los pasillos. Sin nodos, ni una operación de más.

/** Unidades por intervalo que pasan de la trastienda a las estanterías. */
export function ritmoReposicion(local, analisis) {
  const n = local.niveles;
  return conBono(local, 'produccion', (REPOSICION_DUENO + n.reponedor) * RITMO_REPONEDOR * (1 + 0.1 * n.jefe_tienda)
    * factorRuta(analisis.distanciaMedia, bonoPrestigio(local, 'ruta') / 100));
}

/**
 * Cajas en marcha: las atendidas por el dueño y los cajeros (primero las normales) y las de autoservicio, dos por caja
 * atendida. `equivalentes`: cuántas cajas normales sin mejorar valen (una rápida vale 1,3 si hay tres atendidas por cada
 * una; una de autoservicio, 0,6).
 */
export function cajasEnMarcha(local, analisis) {
  const { cajas, cajasRapidas, cajasAuto } = analisis;
  const atendidas = Math.min(cajas.length + cajasRapidas.length, 1 + local.niveles.cajero);
  const normales = Math.min(cajas.length, atendidas);
  const rapidas = atendidas - normales;
  const rapidasUtiles = Math.min(rapidas, Math.floor(atendidas / 3));
  const autos = Math.min(cajasAuto.length, 2 * atendidas);
  let equivalentes = 0;
  for (let k = 0; k < normales; k++) equivalentes += cajas[k];
  for (let k = 0; k < rapidas; k++) equivalentes += cajasRapidas[k] * (k < rapidasUtiles ? 1.3 : 1);
  for (let k = 0; k < autos; k++) equivalentes += cajasAuto[k] * 0.6;
  return { atendidas, autos, equivalentes };
}

function velocidadCaja(local) {
  return conBono(local, 'servicio', (1 + 0.05 * local.niveles.escaner) * (1 + 0.05 * local.niveles.jefe_tienda));
}

/** Minutos de caja de una compra de `unidades` (base): un carro el triple de lleno tarda más, pero no el triple. */
function minutosDeCaja(local, unidades) {
  return 3 + 0.4 * unidades * Math.sqrt(factorCesta(local));
}

/** Minutos de caja de una compra media en este local: la de ayer (o la de hoy) y, sin ventas aún, la de una tienda nueva. */
export function preparacionTipica(local) {
  const s = local.stats;
  const dia = s?.ayer?.pedidas > 0 ? s.ayer : s?.hoy;
  return minutosDeCaja(local, dia?.pedidas > 0 ? dia.pedidas / dia.clientes : UNIDADES_TIPICAS);
}
const UNIDADES_TIPICAS = 3; // unidades base

/**
 * Clientes por intervalo que permite cada parte. `cajas` y `pasillos` topan el servicio; `reposicion` y `trastienda` son
 * los clientes a los que se les puede llenar la cesta día tras día, y solo informan (PARTES_COMERCIO).
 */
export function limitesComercio(local, preparacionMedia, analisis) {
  const prep = Math.max(1, preparacionMedia);
  const unidades = Math.max(0.5, (prep - 3) / (0.4 * Math.sqrt(factorCesta(local)))); // las que corresponden a ese tiempo
  return {
    cajas: (cajasEnMarcha(local, analisis).equivalentes * 5 * velocidadCaja(local)) / prep,
    pasillos: conBono(local, 'aforo', (analisis.libresAccesibles * 5) / (10 + prep)), // una persona por casilla libre
    reposicion: ritmoReposicion(local, analisis) / unidades,
    trastienda: (analisis.capacidadTrastienda * (1 + local.niveles.reparto)) / INTERVALOS_POR_DIA / unidades,
  };
}

export function estadisticasComercio(local, analisis) {
  const n = local.niveles;
  const l = limitesComercio(local, preparacionTipica(local), analisis);
  const { atendidas, autos, equivalentes } = cajasEnMarcha(local, analisis);
  return {
    analisis,
    asientos: 0, mesas: 0, // no hay: los lee código común
    cajasAtendidas: atendidas,
    cajasAuto: autos,
    cajasEquivalentes: equivalentes,
    velocidad: velocidadCaja(local),
    reposicion: ritmoReposicion(local, analisis),
    capacidad: Math.min(l.cajas, l.pasillos),
    calidad: (1 + 0.06 * Math.min(analisis.camaras, MAX_CAMARAS_UTILES) * analisis.factorCamaras) * (1 + 0.05 * n.jefe_tienda) * (1 + 0.03 * n.climatizacion),
    ambiente: (20 + conBono(local, 'ambiente', analisis.ambienteObjetos) + 3 * n.climatizacion) * analisis.agobio,
    visibilidad: visibilidad(local, 'comida'),
    sueldoDia: sueldosDelDia(local),
    limiteHoras: horasSinDueno(local, 4 + 2 * n.turno_noche),
    propina: factorPropinasPrestigio(local), // «Clientes generosos» del prestigio; los muebles no dan propina
  };
}

// --- Existencias ------------------------------------------------------------------------------------------------

/** Un local nuevo abre con las estanterías llenas y la trastienda vacía: el primer camión llega con el primer intervalo. */
function estadoInicial(local) {
  return {
    records: { ...local.records, mejorSurtido: 0 },
    existencias: { ...analizarPlanoComercio(local).capacidadSeccion },
    reservas: 0,
    reparto: null,
  };
}

/** Número del camión que toca en el intervalo i con `entregas` al día (la primera, a las 6:00). */
export function turnoReparto(i, entregas) {
  return Math.floor(((i - PRIMER_CAMION) * entregas) / INTERVALOS_POR_DIA);
}

/** Intervalo en el que llega el próximo camión después de i. */
export function proximoReparto(local, i) {
  const entregas = 1 + local.niveles.reparto;
  return PRIMER_CAMION + Math.ceil(((turnoReparto(i, entregas) + 1) * INTERVALOS_POR_DIA) / entregas);
}

/**
 * El camión y los reponedores. Se guarda el número del último camión, no la hora: tras dormir la calle o cerrar por
 * ausencia, el primer intervalo abierto recibe el que tocaba.
 */
function alEmpezarIntervalo(local, i, stats) {
  const { capacidadSeccion, capacidadTrastienda } = stats.analisis;
  const turno = turnoReparto(i, 1 + local.niveles.reparto);
  if (local.reparto !== turno) {
    local.reparto = turno;
    local.reservas = capacidadTrastienda;
  }
  local.reservas = Math.min(local.reservas, capacidadTrastienda); // si se ha quitado una estantería de almacén
  const ex = local.existencias;
  let falta = 0;
  for (const s of IDS_SECCIONES) {
    ex[s] = Math.min(ex[s], capacidadSeccion[s]); // lo mismo con las de venta
    falta += capacidadSeccion[s] - ex[s];
  }
  const repuesto = Math.min(stats.reposicion, falta, local.reservas);
  if (!(repuesto > 0)) return;
  for (const s of IDS_SECCIONES) {
    ex[s] = Math.min(capacidadSeccion[s], ex[s] + (repuesto * (capacidadSeccion[s] - ex[s])) / falta);
  }
  local.reservas -= repuesto;
}

/** Al acabar el día: el récord de lo encontrado, si ha entrado gente bastante para que cuente. */
function alCerrarDia(local, dia) {
  if (!(dia.pedidas > 0)) return;
  const { categorias } = datosNegocio(local);
  const mision = categorias[local.categoria ?? 0]?.misiones.find((m) => m.tipo === 'surtidoDia');
  if (dia.clientes < (mision?.clientes ?? CLIENTES_DIA_SURTIDO)) return;
  const surtido = surtidoDelDia(dia);
  if (!(surtido <= (local.records.mejorSurtido ?? 0))) local.records.mejorSurtido = surtido;
}
const CLIENTES_DIA_SURTIDO = 400; // en las categorías sin misión de surtido

/** De lo que se ha buscado en un día (stats.hoy o stats.ayer), qué tanto por cien se ha encontrado; null sin ventas. */
export function surtidoDelDia(dia) {
  return dia?.pedidas > 0 ? (100 * dia.vendidas) / dia.pedidas : null;
}

// --- La cesta ---------------------------------------------------------------------------------------------------

/**
 * Lo que casi nunca cambia de un intervalo a otro: qué hay a la venta en cada sección, a qué precio medio y cuánto pesa
 * para un perfil. Se guarda por local y perfil, y solo vale mientras no cambien los precios, los productos a la venta, la
 * calidad ni qué secciones tienen mueble: con la calle llena de supermercados, es la mitad del tiempo de cálculo.
 */
const surtidos = new WeakMap(); // local → { firma: [números], perfiles: Map(perfil → surtido) }
const firmaNueva = new Array(IDS_PRODUCTOS.length + IDS_SECCIONES.length + 2).fill(0);

function surtidosDe(local, capacidadSeccion, calidadMult, escalaPrecios) {
  let n = 0, igual = true;
  let guardado = surtidos.get(local);
  const poner = (v) => {
    if (guardado && guardado.firma[n] !== v) igual = false;
    firmaNueva[n++] = v;
  };
  poner(calidadMult);
  poner(escalaPrecios);
  for (const s of IDS_SECCIONES) poner(capacidadSeccion[s] > 0 ? 1 : 0);
  for (const id of IDS_PRODUCTOS) {
    const estado = local.platos[id];
    poner(estado && estado.desbloqueado && estado.activo ? estado.precio : 0);
  }
  if (!guardado || !igual) {
    guardado = { firma: firmaNueva.slice(), perfiles: new Map() };
    surtidos.set(local, guardado);
  }
  return guardado.perfiles;
}

/** Lo que ve un perfil en las secciones abiertas: { cobertura, secciones }. No depende de lo llenas que estén. */
function surtidoPara(local, perfil, capacidadSeccion, calidadMult, escalaPrecios) {
  let sumaGustos = 0;
  for (const s of IDS_SECCIONES) sumaGustos += perfil.gustos[s] ?? 0;
  const secciones = [];
  let cobertura = 0;
  for (const s of IDS_SECCIONES) {
    if (!(capacidadSeccion[s] > 0)) continue;
    let n = 0, sw = 0, precio = 0, coste = 0, calidad = 0, valor = 0;
    const partes = [];
    for (const p of PRODUCTOS_POR_SECCION[s]) {
      const estado = local.platos[p.id];
      if (!estado || !estado.desbloqueado || !estado.activo) continue;
      const ref = p.precioRef * escalaPrecios;
      const r = Math.min(1, (perfil.tolerancia * ref) / estado.precio); // lo que está caro se compra menos
      const w = r * r * r; // al cubo: con el cuadrado (el del diseño) compensaba cobrar un 40 % de más
      n += 1;
      sw += w;
      precio += w * estado.precio;
      coste += w * p.coste * escalaPrecios;
      calidad += w * p.calidad * calidadMult;
      valor += (w * calidadMult * ref) / estado.precio;
      partes.push([p.id, w]);
    }
    if (n === 0) continue;
    const gusto = perfil.gustos[s] ?? 0;
    const parte = (gusto / sumaGustos) * ((1.25 * n) / (n + 1)); // con más donde elegir, se cubre más de lo que busca
    cobertura += parte;
    for (const x of partes) x[1] /= sw;
    secciones.push({ id: s, gusto, parte, pago: sw / n, precio: precio / sw, coste: coste / sw, calidad: calidad / sw, valor: valor / sw, partes });
  }
  return { cobertura, secciones };
}

/**
 * La cesta media de un perfil (pedidoMedio, clientes.js). Por cada sección con mueble que sirva y algo a la venta: cuánto
 * querría llevarse (`quiere`, unidades base), a qué precio y cuánto hay en la balda (`lleno`, 0–1). Además de lo común:
 *  cobertura  parte de lo que busca que existe en esta tienda (0–1)
 *  llenado    parte de lo que querría que se ve en las baldas (0–1)
 *  secciones  lo de surtidoPara: compartido entre intervalos, no se debe modificar
 * Los precios, costes y unidades del `reparto` llevan ya el factor de cesta de la categoría. El `reparto` se calcula al
 * leerlo: en la simulación, el que cuenta es el de lo vendido (vender).
 */
function pedidoMedio(local, perfil, franja, calidadMult, conReparto, stats) {
  const { capacidadSeccion } = (stats?.analisis ?? analizarPlano(local));
  const escalaPrecios = multiplicadorPrecios(local) / 100;
  const perfiles = surtidosDe(local, capacidadSeccion, calidadMult, escalaPrecios);
  let surtido = perfiles.get(perfil);
  if (!surtido) {
    surtido = surtidoPara(local, perfil, capacidadSeccion, calidadMult, escalaPrecios);
    perfiles.set(perfil, surtido);
  }
  const { cobertura, secciones } = surtido;
  if (!(cobertura > 0)) return null;
  const cesta = factorCesta(local);
  const unidades = perfil.cesta * (0.4 + 0.6 * cobertura) * (1 + 0.05 * local.niveles.carritos);
  const quiere = {};
  const lleno = {};
  let total = 0, cogido = 0, precio = 0, coste = 0, calidad = 0, valor = 0, gusto = 0;
  for (const x of secciones) {
    const q = ((unidades * x.parte) / cobertura) * x.pago;
    const ll = Math.min(1, local.existencias[x.id] / capacidadSeccion[x.id] / BALDA_LLENA);
    const coge = q * ll;
    quiere[x.id] = q;
    lleno[x.id] = ll;
    total += q;
    cogido += coge;
    precio += cesta * coge * x.precio;
    coste += cesta * coge * x.coste;
    calidad += q * x.calidad;
    valor += q * x.valor;
    gusto += q * x.gusto;
  }
  const pedido = {
    precio, coste, calidad: calidad / total, valor: valor / total, gusto: gusto / total,
    preparacion: minutosDeCaja(local, total), cobertura, llenado: cogido / total, quiere, lleno, secciones,
  };
  return conReparto ? conSuReparto(pedido, cesta) : pedido;
}

/** El mismo pedido, con el `reparto` que se calcula al leerlo. */
function conSuReparto({ precio, coste, calidad, valor, gusto, preparacion, cobertura, llenado, quiere, lleno, secciones }, cesta) {
  return {
    precio, coste, calidad, valor, gusto, preparacion, cobertura, llenado, quiere, lleno, secciones,
    get reparto() { return repartoDe(secciones, (x) => cesta * (quiere[x.id] * lleno[x.id])); },
  };
}

/** Unidades de cada producto: [[id, unidades], …], con las que tocan a cada sección. */
function repartoDe(secciones, unidades) {
  const reparto = [];
  for (const x of secciones) {
    const u = unidades(x);
    for (const [id, parte] of x.partes) reparto.push([id, u * parte]);
  }
  return reparto;
}

/** Lo que atrae encontrar lo que se busca: lo que hay a la venta y lo llenas que están las baldas. */
function factoresExtra(local, perfil, pedido) {
  return { surtido: 1.3 * pedido.cobertura * pedido.llenado };
}

/**
 * Descuenta de las estanterías lo que se llevan los clientes de un intervalo. Si de una sección no hay para todos, se
 * reparte por igual. Cambia el pedido de cada línea por lo que de verdad se ha vendido y le pone `faltante` (0–1: lo que
 * no encontró) y `falta` (lo mismo, en unidades de cada sección).
 */
function vender(local, lineas) {
  const ex = local.existencias;
  const quieren = porSeccion(() => 0);
  for (const { s, pedido } of lineas) for (const x of pedido.secciones) quieren[x.id] += s * pedido.quiere[x.id] * pedido.lleno[x.id];
  const racion = porSeccion((s) => (quieren[s] > ex[s] ? ex[s] / quieren[s] : 1));
  for (const s of IDS_SECCIONES) ex[s] = racion[s] < 1 ? 0 : ex[s] - quieren[s];
  const cesta = factorCesta(local);
  const { hoy } = local.stats;
  hoy.pedidas ??= 0;
  hoy.vendidas ??= 0;
  for (const linea of lineas) {
    const { s, pedido } = linea;
    let precio = 0, coste = 0, total = 0, vendido = 0;
    const falta = {};
    const lleva = {};
    for (const x of pedido.secciones) {
      const q = pedido.quiere[x.id];
      const l = q * pedido.lleno[x.id] * racion[x.id];
      lleva[x.id] = l;
      total += q;
      vendido += l;
      falta[x.id] = q - l;
      precio += cesta * l * x.precio;
      coste += cesta * l * x.coste;
    }
    hoy.pedidas += s * total;
    hoy.vendidas += s * vendido;
    const { calidad, valor, gusto, preparacion, cobertura, llenado, quiere, lleno, secciones } = pedido;
    linea.pedido = {
      precio, coste, calidad, valor, gusto, preparacion, cobertura, llenado, quiere, lleno, secciones,
      faltante: 1 - vendido / total, falta,
    };
    if ('reparto' in pedido) linea.pedido.reparto = repartoDe(secciones, (x) => cesta * lleva[x.id]);
  }
}

// --- Lo que opina la gente ----------------------------------------------------------------------------------------

const surtidoEsperado = (local) => datosNegocio(local).categorias[local.categoria ?? 0].surtidoEsperado / 100;

/** Valoración (1–5): la calidad del género, encontrar lo que se busca, el ambiente y la espera. */
function valoracion(f, pedido, espera, factorEspera, extra, local) {
  const faltante = pedido.faltante ?? 0;
  const surtido = Math.min(1.2, (pedido.cobertura * (1 - faltante)) / surtidoEsperado(local));
  const v = 1.6 + 0.9 * Math.min(f.calidad, 2.5) + 0.7 * surtido + 0.35 * Math.min(f.ambiente, 2.5)
    - 0.35 * factorEspera * Math.min(espera, 3) - 1.2 * faltante + extra;
  return Math.min(5, Math.max(1, v));
}

const sensibilidad = (peso) => 0.5 + peso / 4;

/** Motivos de queja y cuánto pesa cada uno. ctx.local: el local que se valora (por lo que se espera de su categoría). */
function motivosQueja(muestra, ctx) {
  const { perfil, pedido } = muestra;
  const w = perfil.pesos;
  const esperado = ctx.local ? surtidoEsperado(ctx.local) : 1;
  return {
    precio: (Math.max(0, muestra.relacionPrecio - 1) * 2.5 + Math.max(0, 1 / pedido.valor - 1.15) * 2) * sensibilidad(w.precio),
    surtido: (2.5 * (pedido.faltante ?? 0) + 1.2 * Math.max(0, 0.8 - pedido.cobertura / esperado)) * sensibilidad(w.surtido),
    espera: Math.max(0, Math.min(ctx.espera, 3) - 0.25) * sensibilidad(w.rapidez),
    agobio: (1 - ctx.agobio) * 3 * sensibilidad(w.ambiente),
    calidad: Math.max(0, 1.05 - pedido.calidad / 50) * 2 * sensibilidad(w.calidad),
  };
}

/**
 * Con queja de surtido, la reseña dice de qué sección: la que más unidades le ha dejado a deber a este cliente o, si lo
 * que hay está lleno, la que más echa en falta de las que no existen.
 */
function detalleResena(muestra, causa) {
  if (causa !== 'surtido') return null;
  const { perfil, pedido } = muestra;
  let seccion = null, mayor = 0;
  if ((pedido.faltante ?? 0) > 0.05) for (const s of IDS_SECCIONES) if (pedido.falta[s] > mayor) { seccion = s; mayor = pedido.falta[s]; }
  if (!seccion) {
    for (const s of IDS_SECCIONES) if (pedido.quiere[s] === undefined && perfil.gustos[s] > mayor) { seccion = s; mayor = perfil.gustos[s]; }
  }
  return seccion ? { seccion } : null;
}

/**
 * Inspección de sanidad: cuánto frío hay en la trastienda para lo que hay refrigerado en la tienda. Cada cámara cubre
 * tres muebles y el primero no necesita ninguna: una tienda recién abierta, con su nevera, va justa, pero no suspende.
 */
export function holguraFrio(limites, local, analisis) {
  return analisis.muebleFrio > 0 ? (1.1 + 3 * analisis.camaras) / analisis.muebleFrio : Infinity;
}

// --- Misiones ---------------------------------------------------------------------------------------------------------

/** Secciones con algún mueble que sirva y algún producto a la venta. */
export function seccionesAbiertas(local, analisis = analizarPlano(local)) {
  return IDS_SECCIONES.filter((s) => analisis.capacidadSeccion[s] > 0
    && PRODUCTOS_POR_SECCION[s].some((p) => local.platos[p.id].desbloqueado && local.platos[p.id].activo));
}

function valorMision(local, m, analisis) {
  if (m.tipo === 'secciones') return seccionesAbiertas(local, analisis).length;
  if (m.tipo === 'surtidoDia') return local.records?.mejorSurtido ?? 0;
  return 0;
}

function textoMision(m) {
  switch (m.tipo) {
    case 'recetas': return `Trabaja con ${m.valor} productos`;
    case 'secciones': return `Abre ${m.valor} secciones`;
    case 'surtidoDia': return `Que se encuentre el ${m.valor} % de lo que se busca en un día (mín. ${m.clientes} clientes)`;
    default: return null; // las comunes
  }
}

// --- Vecinos automáticos (y las herramientas de equilibrio) -----------------------------------------------------------

const muebles = (s) => IDS_OBJETOS_COMERCIO.filter((id) => OBJETOS[id].efectos.seccion === s);

/** Qué compras alivian cada cuello de botella (los de cuelloComercio). */
const AYUDA = {
  clientela: new Set(['rotulo', 'toldo', 'escaparate', 'luces', 'climatizacion', 'cartel_ofertas', 'degustacion', 'carritos', 'receta']),
  cajas: new Set(['caja', 'caja_rapida', 'caja_auto', 'cajero', 'escaner', 'jefe_tienda']),
  pasillos: new Set(['ampliacion', 'escaner']),
  reposicion: new Set(['reponedor', 'jefe_tienda']),
  trastienda: new Set(['estanteria_almacen', 'reparto']),
  ...porSeccion((s) => new Set([...muebles(s), 'ampliacion'])),
};

/**
 * Qué frena a la tienda. Mira el último día con ventas: si nadie se marcha y hay de todo, falta clientela; si se marcha
 * gente sin comprar, las cajas o los pasillos; si falta género, por orden, la trastienda (no llega para lo que se busca),
 * los reponedores (no dan abasto en la hora punta) o la sección más vacía.
 */
export function cuelloComercio(local, analisis = analizarPlano(local)) {
  const l = limitesComercio(local, preparacionTipica(local), analisis);
  const servicio = l.pasillos < l.cajas ? 'pasillos' : 'cajas';
  const dia = local.stats?.ayer?.pedidas > 0 ? local.stats.ayer : local.stats?.hoy;
  if (!(dia?.pedidas > 0)) return servicio;
  const sinGenero = 1 - dia.vendidas / dia.pedidas;
  const marchados = dia.perdidos / Math.max(1, dia.clientes + dia.perdidos);
  if (sinGenero < 0.04 && marchados < 0.02) return 'clientela';
  if (sinGenero < 0.04 || marchados > sinGenero * 1.5) return servicio;
  if (analisis.capacidadTrastienda * (1 + local.niveles.reparto) < 1.1 * dia.pedidas) return 'trastienda';
  // En la hora punta se busca un 10 % de lo del día: si reponer no llega a la mitad, las baldas se vacían.
  if (ritmoReposicion(local, analisis) * 12 < 0.06 * dia.pedidas) return 'reposicion';
  let peor = null, menos = Infinity;
  for (const s of seccionesAbiertas(local, analisis)) {
    const lleno = local.existencias[s] / analisis.capacidadSeccion[s];
    if (lleno < menos) { menos = lleno; peor = s; }
  }
  return peor ?? servicio;
}

/** Un cajero sin caja no cobra a nadie. */
function sinTrabajo(local, id, analisis) {
  return id === 'cajero' && 1 + local.niveles.cajero >= analisis.cajas.length + analisis.cajasRapidas.length;
}

/** Lo que hace falta para lo que piden las misiones: cajas para los cajeros, y muebles y cámaras para abrir secciones. */
function equipoDelPersonal(local, ids, analisis) {
  if (ids.has('cajero') && 1 + local.niveles.cajero >= analisis.cajas.length + analisis.cajasRapidas.length) ids.add('caja');
  const { misiones } = datosNegocio(local).categorias[local.categoria ?? 0];
  const seVende = (id) => (OBJETOS[id].desdeCategoria ?? 0) <= (local.categoria ?? 0);
  // Un puesto en la acera necesita el permiso.
  if (local.niveles.terraza === 0 && misiones.some((m) => m.tipo === 'objetos' && OBJETOS[m.objeto].zona === 'terraza')) ids.add('terraza');
  const faltaAbrir = misiones.some((m) => m.tipo === 'secciones' && seccionesAbiertas(local, analisis).length < m.valor);
  const faltaSurtido = misiones.some((m) => m.tipo === 'recetas' && IDS_PRODUCTOS.filter((id) => local.platos[id].desbloqueado).length < m.valor);
  if (!faltaAbrir && !faltaSurtido) return;
  for (const s of IDS_SECCIONES) {
    if (analisis.capacidadSeccion[s] > 0) continue;
    const mueble = muebles(s).find((id) => seVende(id) && OBJETOS[id].zona === 'sala');
    if (mueble) ids.add(mueble);
  }
  if (!faltaSurtido || IDS_PRODUCTOS.some((id) => !local.platos[id].desbloqueado && cumpleRequisito(local, PRODUCTOS[id].requiere, analisis))) return;
  // No queda ningún proveedor al que se pueda llamar: hacen falta cámaras o jefe de tienda.
  ids.add('camara_fria');
  if (maxMejora('jefe_tienda', local) > local.niveles.jefe_tienda) ids.add('jefe_tienda');
}

export const comercio = {
  ...DATOS_NEGOCIOS[LINEA_COMERCIO],
  estadoInicial,
  analizar: analizarPlanoComercio,
  costeSitio: costeSitioComercio,
  limites: limitesComercio,
  partesCapacidad: PARTES_COMERCIO,
  estadisticas: estadisticasComercio,
  alCerrarDia,
  alEmpezarIntervalo,
  pedidoMedio,
  factoresExtra,
  vender,
  valoracion,
  motivosQueja,
  falta: () => 0, // no friega nada
  detalleResena,
  holguraSanidad: holguraFrio,
  valorMision,
  textoMision,
  bots: { ayuda: AYUDA, objetosPlazas: [], cuello: cuelloComercio, sinTrabajo, equipoDelPersonal },
};
