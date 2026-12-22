// Plano del local: cuadrícula por zonas, colocación de objetos y las tres reglas de la distribución
// (acceso desde la puerta y el pase, distancia del pase a las mesas y agobio).
//
// La cuadrícula, la colocación y la caché son comunes a todas las líneas de negocio; el tamaño del local y los
// muebles de salida salen de los datos de cada una (datos/negocios.js) y el análisis lo pone cada negocio con
// registrarAnalizador. El del restaurante está aquí y viene ya registrado.
import {
  OBJETOS, TAMANOS, nivelObjeto, factorNivel, PROPINA_POR_NIVEL, BONO_ESTILO, coincideEstilo, factorRepeticion,
} from './datos/objetos.js';
import { datosNegocio, idNegocio } from './datos/negocios.js';
import { LINEA_RESTAURANTE } from './datos/prestigio.js';

export const MAX_CAMARAS_UTILES = 5; // cámaras que suman calidad (las demás solo cuentan para las recetas)
export const DENSIDAD_COMODA = 0.5; // plazas por casilla de sala a partir de las cuales la gente come agobiada
// La puerta está siempre en la columna 4 de la última fila de la sala. Como la sala crece hacia la derecha
// y hacia abajo, al ampliar la casilla de la puerta siempre cae en una fila nueva (vacía) o sigue reservada.
export const COLUMNA_PUERTA = TAMANOS[0].ancho - 2;

export function zonasDelLocal(local) {
  const { tamanos } = datosNegocio(local);
  const t = tamanos[Math.min(local.niveles.ampliacion, tamanos.length - 1)];
  return {
    cocina: { ancho: t.ancho, alto: t.cocina },
    sala: { ancho: t.ancho, alto: t.sala },
    terraza: { ancho: t.ancho, alto: Math.min(3, local.niveles.terraza) },
  };
}

/** Casillas que no se pueden ocupar: la entrada, el pase de la cocina y la salida a la terraza. */
export function reservadas(zonas) {
  return {
    cocina: [],
    sala: [
      { x: COLUMNA_PUERTA, y: zonas.sala.alto - 1, tipo: 'puerta' },
      { x: 0, y: 0, tipo: 'pase' },
    ],
    terraza: zonas.terraza.alto > 0 ? [{ x: COLUMNA_PUERTA, y: 0, tipo: 'entrada' }] : [],
  };
}

export function dimensiones(tipo, rot) {
  const o = OBJETOS[tipo];
  return rot ? { w: o.alto, h: o.ancho } : { w: o.ancho, h: o.alto };
}

function esReservada(lista, x, y) {
  return lista.some((r) => r.x === x && r.y === y);
}

/** Mapa de ocupación de una zona: 0 libre, uid del objeto si está ocupada. */
export function mapaZona(local, zonas, zona, ignorarUid = null) {
  const { ancho, alto } = zonas[zona];
  const mapa = new Array(ancho * alto).fill(0);
  for (const o of local.plano.objetos) {
    if (o.zona !== zona || o.uid === ignorarUid) continue;
    const { w, h } = dimensiones(o.tipo, o.rot);
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const x = o.x + dx, y = o.y + dy;
        if (x < ancho && y < alto) mapa[y * ancho + x] = o.uid;
      }
    }
  }
  return mapa;
}

/** Devuelve null si se puede colocar, o el motivo por el que no. */
export function comprobarColocacion(local, tipo, zona, x, y, rot, ignorarUid = null) {
  const o = OBJETOS[tipo];
  if (!o) return 'Ese objeto no existe.';
  if (o.zona !== zona) return `Eso va en la ${datosNegocio(local).nombresZonas[o.zona]}.`;
  const zonas = zonasDelLocal(local);
  const z = zonas[zona];
  if (!z || z.alto === 0) return zona === 'terraza' ? datosNegocio(local).sinTerraza : 'Esa zona no existe.';
  if (![x, y].every(Number.isInteger) || (rot !== 0 && rot !== 1)) return 'Posición no válida.';
  const { w, h } = dimensiones(tipo, rot);
  if (x < 0 || y < 0 || x + w > z.ancho || y + h > z.alto) return 'No cabe ahí.';
  const mapa = mapaZona(local, zonas, zona, ignorarUid);
  const res = reservadas(zonas)[zona];
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      if (esReservada(res, x + dx, y + dy)) return 'Esa casilla tiene que quedar libre para pasar.';
      if (mapa[(y + dy) * z.ancho + x + dx] !== 0) return 'Ahí ya hay algo.';
    }
  }
  return null;
}

/** Recorrido en anchura por las casillas libres: distancia desde el origen (−1 si no se llega). */
export function distancias(mapa, ancho, alto, ox, oy) {
  const dist = new Array(ancho * alto).fill(-1);
  if (mapa[oy * ancho + ox] !== 0) return dist;
  const cola = [oy * ancho + ox];
  dist[cola[0]] = 0;
  for (let i = 0; i < cola.length; i++) {
    const c = cola[i];
    const x = c % ancho, y = (c - x) / ancho;
    const vecinos = [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]];
    for (const [nx, ny] of vecinos) {
      if (nx < 0 || ny < 0 || nx >= ancho || ny >= alto) continue;
      const n = ny * ancho + nx;
      if (mapa[n] !== 0 || dist[n] !== -1) continue;
      dist[n] = dist[c] + 1;
      cola.push(n);
    }
  }
  return dist;
}

/** Mejor casilla libre junto al objeto: la más cercana al pase entre las que se alcanzan también desde la entrada. */
export function accesoObjeto(o, ancho, alto, distEntrada, distPase) {
  const { w, h } = dimensiones(o.tipo, o.rot);
  let mejor = -1;
  for (let dy = -1; dy <= h; dy++) {
    for (let dx = -1; dx <= w; dx++) {
      const borde = (dy === -1 || dy === h) !== (dx === -1 || dx === w); // lados, sin esquinas
      if (!borde) continue;
      const x = o.x + dx, y = o.y + dy;
      if (x < 0 || y < 0 || x >= ancho || y >= alto) continue;
      const c = y * ancho + x;
      if (distEntrada[c] < 0 || distPase[c] < 0) continue;
      if (mejor < 0 || distPase[c] < mejor) mejor = distPase[c];
    }
  }
  return mejor; // −1 si no tiene acceso
}

// Caché del último análisis de cada local: el plano casi nunca cambia de un intervalo al siguiente y
// analizarlo (recorridos en anchura) es lo más caro de la simulación. La huella resume todo lo que influye.
const cacheAnalisis = new WeakMap();
const CODIGO_ZONA = { cocina: 1, sala: 2, terraza: 3 };
const CODIGO_TIPO = Object.fromEntries(Object.keys(OBJETOS).map((id, k) => [id, k + 1])); // solo para la caché: no se guarda

// Analizador del plano de cada línea: id → { analizar(local), costeSitio(analisis) }.
const analizadores = new Map();

/**
 * Registra cómo se analiza el plano de los locales de una línea (lo llama negocios/index.js con cada negocio).
 * analizar(local): el análisis, sin caché. costeSitio(analisis): lo que autocolocar intenta que sea lo menor posible.
 */
export function registrarAnalizador(linea, analizar, costeSitio) {
  analizadores.set(linea, { analizar, costeSitio });
}

function analizadorDe(local) {
  const linea = idNegocio(local);
  const a = analizadores.get(linea);
  if (!a) throw new Error(`La línea de negocio «${linea}» no tiene analizador del plano: falta importar js/sim/negocios/index.js.`);
  return a;
}

function huellaPlano(local) {
  let h = Math.imul(local.niveles.ampliacion + 1, 0x9e3779b1) ^ Math.imul(local.niveles.terraza + 7, 0x85ebca6b);
  const estilo = local.estilo ?? 'taberna'; // el bono de estilo de la decoración depende de él
  for (let i = 0; i < estilo.length; i++) h = Math.imul(h ^ estilo.charCodeAt(i), 0x2545f491);
  const linea = idNegocio(local);
  const otraLinea = linea !== LINEA_RESTAURANTE;
  for (const o of local.plano.objetos) {
    const v = ((((o.uid * 64 + o.x) * 64 + o.y) * 2 + o.rot) * 4 + CODIGO_ZONA[o.zona]) * 4 + nivelObjeto(o);
    h = Math.imul(h ^ v, 0x27d4eb2f) ^ (h >>> 15);
    h = Math.imul(h ^ o.tipo.length, 0x165667b1);
    if (otraLinea) h = Math.imul(h ^ CODIGO_TIPO[o.tipo], 0x9e3779b1);
  }
  const huella = `${local.plano.objetos.length}:${h}`;
  // Al cambiar de línea el objeto `local` es el mismo y los uid vuelven a empezar: fuera del restaurante, la huella
  // lleva la línea para no dar por bueno el análisis del negocio anterior. Cuenta también el tipo de cada mueble, no solo lo
  // largo que es su nombre: autocolocar los prueba todos con el mismo uid y en un comercio hay varios igual de largos.
  return otraLinea ? `${linea}:${huella}` : huella;
}

/**
 * Análisis del plano (en un restaurante, analizarPlanoRestaurante). Devuelve un objeto compartido con la caché: no se
 * debe modificar.
 */
export function analizarPlano(local) {
  const huella = huellaPlano(local);
  const guardado = cacheAnalisis.get(local);
  if (guardado && guardado.huella === huella) return guardado.analisis;
  const analisis = analizadorDe(local).analizar(local);
  cacheAnalisis.set(local, { huella, analisis });
  return analisis;
}

/**
 * Análisis del plano de un restaurante, sin caché: mesas usables, distancias, agobio y equipo colocado.
 *
 * Niveles de los muebles (datos/objetos.js): `fogones`, `fregaderos` y `camaras` siguen contando el equipo sin
 * mejorar (de ellos dependen las reglas de personal: cada cocinero necesita fuegos, cada friegaplatos un
 * fregadero), y los niveles se dan aparte como multiplicadores medios, que valen exactamente 1 sin mejoras:
 *  - factorFogones: media de los factores de nivel de los fuegos, ponderada por sus fogones equivalentes;
 *  - factorFregado: media de los fregaderos;
 *  - factorCamaras: media de las MAX_CAMARAS_UTILES cámaras de más nivel (las demás no suman calidad);
 *  - propina: 1 + PROPINA_POR_NIVEL × (niveles por encima del 1 de las mesas usables, ponderados por plazas);
 *  - ambienteObjetos ya suma el ambiente de cada objeto multiplicado por su factor de nivel, por el rendimiento
 *    decreciente de repetir el mismo tipo (factorRepeticion, datos/objetos.js) y, en la decoración nueva, por el
 *    bono de estilo (+BONO_ESTILO si el estilo del local es uno de los suyos). Sin decoración nueva y con las
 *    cantidades normales de los objetos de antes, ambas cosas valen 1 y la suma es la de siempre.
 * mejorados: cuántos muebles colocados están por encima del nivel 1.
 */
export function analizarPlanoRestaurante(local) {
  const zonas = zonasDelLocal(local);
  const res = reservadas(zonas);
  const r = {
    mesas: [], plazas: 0, plazasSala: 0, plazasTerraza: 0, plazasBarra: 0, sinAcceso: 0, distanciaMedia: 0, densidad: 0, agobio: 1,
    fogones: 0, fregaderos: 0, camaras: 0, colocados: {}, ambienteObjetos: 0,
    factorFogones: 1, factorFregado: 1, factorCamaras: 1, propina: 1, mejorados: 0,
  };
  const s = zonas.sala;
  const mapaSala = mapaZona(local, zonas, 'sala');
  const puerta = res.sala.find((c) => c.tipo === 'puerta');
  const pase = res.sala.find((c) => c.tipo === 'pase');
  const distPuerta = distancias(mapaSala, s.ancho, s.alto, puerta.x, puerta.y);
  const distPase = distancias(mapaSala, s.ancho, s.alto, pase.x, pase.y);
  const paseAPuerta = distPase[puerta.y * s.ancho + puerta.x];

  let mapaTerraza = null, distTerraza = null;
  if (zonas.terraza.alto > 0) {
    const t = zonas.terraza;
    const ent = res.terraza[0];
    mapaTerraza = mapaZona(local, zonas, 'terraza');
    distTerraza = distancias(mapaTerraza, t.ancho, t.alto, ent.x, ent.y);
  }

  let sumaDist = 0;
  // Sumas para los multiplicadores de nivel (solo se usan si hay algún mueble mejorado).
  let fogonesNivel = 0, fregaderosNivel = 0, plazasExtra = 0;
  const nivelesCamaras = [];
  const estiloLocal = local.estilo ?? 'taberna';
  const repetidos = {}; // tipo → unidades ya contadas (para el rendimiento decreciente del ambiente)
  for (const o of local.plano.objetos) {
    const def = OBJETOS[o.tipo];
    const z = zonas[o.zona];
    const { w, h } = dimensiones(o.tipo, o.rot);
    if (o.x + w > z.ancho || o.y + h > z.alto) continue; // fuera del plano (no debería pasar)
    r.colocados[o.tipo] = (r.colocados[o.tipo] ?? 0) + 1;
    const e = def.efectos;
    const nivel = nivelObjeto(o);
    const f = factorNivel(nivel);
    if (nivel > 1) r.mejorados += 1;
    let ambiente = nivel > 1 ? (e.ambiente ?? 0) * f : e.ambiente ?? 0;
    if (ambiente > 0) {
      const k = repetidos[o.tipo] ?? 0;
      repetidos[o.tipo] = k + 1;
      const rendimiento = factorRepeticion(o.tipo, k);
      if (rendimiento !== 1) ambiente *= rendimiento;
      if (coincideEstilo(o.tipo, estiloLocal)) ambiente *= 1 + BONO_ESTILO;
    }
    r.ambienteObjetos += ambiente;
    r.fogones += e.fogones ?? 0;
    r.fregaderos += e.fregadero ?? 0;
    r.camaras += e.camara ?? 0;
    fogonesNivel += (e.fogones ?? 0) * f;
    fregaderosNivel += (e.fregadero ?? 0) * f;
    if (e.camara) nivelesCamaras.push(f);
    if (!e.plazas) continue;
    let distancia = -1;
    if (o.zona === 'sala') {
      distancia = accesoObjeto(o, s.ancho, s.alto, distPuerta, distPase);
    } else if (o.zona === 'terraza' && distTerraza && paseAPuerta >= 0) {
      const d = accesoObjeto(o, zonas.terraza.ancho, zonas.terraza.alto, distTerraza, distTerraza);
      distancia = d < 0 ? -1 : paseAPuerta + 1 + d;
    }
    const usable = distancia >= 0;
    r.mesas.push({ uid: o.uid, tipo: o.tipo, plazas: e.plazas, usable, distancia });
    if (!usable) { r.sinAcceso += 1; continue; }
    r.plazas += e.plazas;
    if (o.zona === 'sala') r.plazasSala += e.plazas;
    if (o.zona === 'terraza') r.plazasTerraza += e.plazas; // para los eventos de calle (la lluvia)
    if (o.tipo === 'barra') r.plazasBarra += e.plazas; // para los eventos de calle (el fútbol)
    sumaDist += distancia * e.plazas;
    plazasExtra += e.plazas * (nivel - 1);
  }
  if (r.mejorados > 0) {
    if (r.fogones > 0) r.factorFogones = fogonesNivel / r.fogones;
    if (r.fregaderos > 0) r.factorFregado = fregaderosNivel / r.fregaderos;
    if (nivelesCamaras.length > 0) {
      nivelesCamaras.sort((a, b) => b - a);
      const utiles = nivelesCamaras.slice(0, MAX_CAMARAS_UTILES);
      r.factorCamaras = utiles.reduce((a, b) => a + b, 0) / utiles.length;
    }
    if (r.plazas > 0) r.propina = 1 + (PROPINA_POR_NIVEL * plazasExtra) / r.plazas;
  }
  r.distanciaMedia = r.plazas > 0 ? sumaDist / r.plazas : 0;
  r.densidad = r.plazasSala / (s.ancho * s.alto);
  r.agobio = r.densidad <= DENSIDAD_COMODA ? 1 : Math.max(0.4, 1 - 1.2 * (r.densidad - DENSIDAD_COMODA));
  return r;
}

/** Lo que minimiza autocolocar en un restaurante: la distancia media del pase a las mesas. */
export function costeSitioRestaurante(analisis) {
  return analisis.distanciaMedia;
}

registrarAnalizador(LINEA_RESTAURANTE, analizarPlanoRestaurante, costeSitioRestaurante);

/**
 * Busca el mejor sitio para un objeto: no deja mesas sin acceso y, entre los sitios válidos, elige el que deja
 * el menor costeSitio de su negocio (en un restaurante, la menor distancia media del pase a las mesas; en empate, el
 * primero de arriba abajo y de izquierda a derecha).
 */
export function autocolocar(local, tipo) {
  const zona = OBJETOS[tipo].zona;
  const z = zonasDelLocal(local)[zona];
  if (!z || z.alto === 0) return null;
  const { costeSitio } = analizadorDe(local);
  const sinAccesoAntes = analizarPlano(local).sinAcceso;
  let mejor = null, mejorCoste = Infinity;
  for (let y = 0; y < z.alto; y++) {
    for (let x = 0; x < z.ancho; x++) {
      for (const rot of [0, 1]) {
        if (comprobarColocacion(local, tipo, zona, x, y, rot) !== null) continue;
        local.plano.objetos.push({ uid: -1, tipo, zona, x, y, rot });
        const a = analizarPlano(local);
        local.plano.objetos.pop();
        const nueva = a.mesas.find((m) => m.uid === -1);
        if (a.sinAcceso !== sinAccesoAntes || (nueva && !nueva.usable)) continue;
        const coste = costeSitio(a);
        if (coste < mejorCoste) { mejor = { zona, x, y, rot }; mejorCoste = coste; }
      }
    }
  }
  return mejor;
}

/** Coloca un objeto (ya comprobado) y devuelve su uid. */
export function insertarObjeto(local, tipo, zona, x, y, rot) {
  const uid = local.plano.siguienteUid++;
  local.plano.objetos.push({ uid, tipo, zona, x, y, rot });
  return uid;
}

/** Plano con el que abre un local (sin local, el de un restaurante): dos mesas para dos, un fogón y un fregadero. */
export function planoInicial(local) {
  return datosNegocio(local).planoInicial();
}
