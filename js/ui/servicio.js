// Ciclo de servicio del interior: los clientes entran cuando hay mesas libres, leen la carta, llaman al
// camarero, él toma nota y la lleva al pase, la cocina prepara los platos, el camarero los sirve, los
// clientes comen y se van, y el camarero recoge y limpia la mesa. Mientras no hay nada que hacer los
// camareros esperan junto al pase.
//
// Es solo decoración: la simulación (js/sim) cuenta clientes por intervalo y esto solo lo escenifica. La
// ocupación que da la simulación marca cuánta gente debería haber sentada; el resto (tiempos, grupos,
// qué mesa) es aleatorio. Lo comparten la vista 2D del interior y la 3D, que solo dibujan el estado.
//
// Coordenadas: casillas del plano {zona, x, y} (la casilla entera; las vistas suman 0,5 para el centro).
// La barra se sirve por taburetes: cada taburete es un puesto independiente con su cliente solo y su ciclo.
// Fuera del local se usan valores de y fuera de la zona (por ejemplo la acera, delante de la fachada).
import { dimensiones, reservadas } from '../sim/plano.js';

// Tiempos en segundos reales [mínimo, máximo].
export const TIEMPOS = {
  carta: [4, 7], // leer la carta
  tomarNota: [1.6, 2.4],
  cocinar: [5, 9], // por comanda
  comer: [18, 30],
  limpiar: [2, 3],
  entreGrupos: [0.8, 2.2], // pausa entre la llegada de un grupo y el siguiente
  entregar: [0.6, 0.9], // dejar los platos en la mesa
};
export const VEL_CLIENTE = 2.1; // casillas por segundo
export const VEL_CAMARERO = 3; // casillas por segundo
const PASO_PUERTA = 0.3; // distancia que se cuenta al cruzar de la sala a la terraza

// Taburetes de la barra (mismos que construirObjeto de interior3d/modelos.js): posición local respecto al
// centro del mueble, con el frente hacia +z. El camarero y los clientes se colocan delante de cada taburete.
export const TABURETES_BARRA = [{ x: -0.6, z: 0.25 }, { x: 0, z: 0.25 }, { x: 0.6, z: 0.25 }];
const DELANTE_TABURETE = 0.75; // distancia del taburete al sitio de pie

/** Posición continua (en casillas, sin el 0,5 de centrado) de un taburete y de su sitio de pie delante. */
function geometriaTaburete(objeto, asiento) {
  const t = TABURETES_BARRA[asiento];
  if (!t) return null;
  const { w, h } = dimensiones(objeto.tipo, objeto.rot);
  const giro = objeto.rot ? 1 : 0; // rot 1 = un cuarto de vuelta
  const dx = giro ? t.z : t.x, dy = giro ? -t.x : t.z; // desplazamiento girado
  const fx = giro ? 1 : 0, fy = giro ? 0 : 1; // hacia dónde mira el taburete
  const sx = objeto.x + w / 2 + dx, sy = objeto.y + h / 2 + dy;
  const px = sx + fx * DELANTE_TABURETE, py = sy + fy * DELANTE_TABURETE;
  return { asiento: { x: sx - 0.5, y: sy - 0.5 }, celda: [Math.floor(px), Math.floor(py)], dePie: { x: px - 0.5, y: py - 0.5 } };
}

const entre = (aleatorio, [a, b]) => a + aleatorio() * (b - a);

// ---------- Caminos ----------

/** Casillas libres (sin objetos) de una zona. */
function mapaLibre(local, zonas, zona) {
  const { ancho, alto } = zonas[zona];
  const libre = new Array(ancho * alto).fill(true);
  for (const o of local.plano.objetos) {
    if (o.zona !== zona) continue;
    const { w, h } = dimensiones(o.tipo, o.rot);
    for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) {
      const x = o.x + dx, y = o.y + dy;
      if (x >= 0 && y >= 0 && x < ancho && y < alto) libre[y * ancho + x] = false;
    }
  }
  return libre;
}

/** Casillas libres junto a un objeto (lados, sin esquinas). */
function junto(objeto, ancho, alto, libre) {
  const { w, h } = dimensiones(objeto.tipo, objeto.rot);
  const res = new Set();
  for (let dy = -1; dy <= h; dy++) {
    for (let dx = -1; dx <= w; dx++) {
      if ((dy === -1 || dy === h) === (dx === -1 || dx === w)) continue;
      const x = objeto.x + dx, y = objeto.y + dy;
      if (x >= 0 && y >= 0 && x < ancho && y < alto && libre[y * ancho + x]) res.add(y * ancho + x);
    }
  }
  return res;
}

/** Recorrido en anchura de una casilla a la primera de un conjunto. Devuelve [[x, y], …] o null. */
function buscar(libre, ancho, alto, [x0, y0], objetivo) {
  const inicio = y0 * ancho + x0;
  const padre = new Map([[inicio, -1]]);
  const cola = [inicio];
  for (let i = 0; i < cola.length; i++) {
    const c = cola[i];
    if (objetivo.has(c)) {
      const camino = [];
      for (let k = c; k !== -1; k = padre.get(k)) camino.unshift([k % ancho, Math.floor(k / ancho)]);
      return camino;
    }
    const x = c % ancho, y = Math.floor(c / ancho);
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      const n = ny * ancho + nx;
      if (nx < 0 || ny < 0 || nx >= ancho || ny >= alto || !libre[n] || padre.has(n)) continue;
      padre.set(n, c);
      cola.push(n);
    }
  }
  return null;
}

/**
 * Calcula los caminos de un plano. Devuelve funciones que dan listas de puntos {zona, x, y}:
 * del pase a una mesa, de la calle a una mesa, y las casillas de espera de los camareros junto al pase.
 */
export function crearCaminos(local, zonas) {
  const res = reservadas(zonas);
  const pase = res.sala.find((r) => r.tipo === 'pase');
  const puerta = res.sala.find((r) => r.tipo === 'puerta');
  const entrada = res.terraza.find((r) => r.tipo === 'entrada');
  const libres = { sala: mapaLibre(local, zonas, 'sala') };
  if (entrada) libres.terraza = mapaLibre(local, zonas, 'terraza');
  const S = zonas.sala, T = zonas.terraza;
  const p = (zona, x, y) => ({ zona, x, y });
  const aPuntos = (zona, camino) => camino.map(([x, y]) => p(zona, x, y));

  // Umbral entre la sala y la terraza (o la acera si no hay terraza).
  const cruce = entrada
    ? [p('sala', puerta.x, S.alto - 0.5), p('terraza', entrada.x, -0.5)]
    : [p('sala', puerta.x, S.alto - 0.5)];

  /** Camino dentro de una zona hasta junto a un objeto; si no hay, en línea recta. */
  function hastaObjeto(zona, desde, objeto, asiento = null) {
    const { ancho, alto } = zonas[zona];
    const g = asiento !== null && objeto.tipo === 'barra' ? geometriaTaburete(objeto, asiento) : null;
    if (g) { // delante del taburete, o lo más cerca posible si ese sitio está ocupado
      const [cx, cy] = g.celda;
      if (cx >= 0 && cy >= 0 && cx < ancho && cy < alto && libres[zona][cy * ancho + cx]) {
        const c = buscar(libres[zona], ancho, alto, desde, new Set([cy * ancho + cx]));
        if (c) {
          const pts = aPuntos(zona, c);
          pts[pts.length - 1] = p(zona, g.dePie.x, g.dePie.y);
          return pts;
        }
      }
    }
    const c = buscar(libres[zona], ancho, alto, desde, junto(objeto, ancho, alto, libres[zona]));
    if (c) return aPuntos(zona, c);
    return [p(zona, desde[0], desde[1]), p(zona, objeto.x, objeto.y)];
  }
  function hastaCasilla(zona, desde, [x, y]) {
    const { ancho, alto } = zonas[zona];
    const c = buscar(libres[zona], ancho, alto, desde, new Set([y * ancho + x]));
    return c ? aPuntos(zona, c) : [p(zona, desde[0], desde[1]), p(zona, x, y)];
  }

  /** Del pase a la mesa (por la sala; a la terraza sale por la puerta). */
  function paseAMesa(mesa, asiento = null) {
    if (mesa.zona === 'sala' || !entrada) return hastaObjeto('sala', [pase.x, pase.y], mesa, asiento);
    return [
      ...hastaCasilla('sala', [pase.x, pase.y], [puerta.x, puerta.y]),
      ...cruce,
      ...hastaObjeto('terraza', [entrada.x, entrada.y], mesa, asiento),
    ];
  }

  /** De la calle a la mesa. lado: −1 o 1, por dónde llega por la acera. */
  function calleAMesa(mesa, lado, asiento = null) {
    if (!entrada) {
      const acera = S.alto + 0.4;
      return [
        p('sala', Math.max(-0.5, Math.min(S.ancho - 0.5, puerta.x + lado * 3)), acera),
        p('sala', puerta.x, acera),
        ...cruce.slice().reverse(),
        ...hastaObjeto('sala', [puerta.x, puerta.y], mesa, asiento),
      ];
    }
    // Con terraza se entra por la acera, al final de la terraza.
    const acera = T.alto + 0.4;
    const fila = T.alto - 1;
    let x0 = entrada.x;
    for (let d = 0; d < T.ancho; d++) {
      const a = entrada.x + d, b = entrada.x - d;
      if (a < T.ancho && libres.terraza[fila * T.ancho + a]) { x0 = a; break; }
      if (b >= 0 && libres.terraza[fila * T.ancho + b]) { x0 = b; break; }
    }
    const inicio = [
      p('terraza', Math.max(-0.5, Math.min(T.ancho - 0.5, x0 + lado * 3)), acera),
      p('terraza', x0, acera),
    ];
    if (mesa.zona === 'terraza') return [...inicio, ...hastaObjeto('terraza', [x0, fila], mesa, asiento)];
    return [
      ...inicio,
      ...hastaCasilla('terraza', [x0, fila], [entrada.x, entrada.y]),
      ...cruce.slice().reverse(),
      ...hastaObjeto('sala', [puerta.x, puerta.y], mesa, asiento),
    ];
  }

  /** Casillas libres más cercanas al pase, donde esperan los camareros (la primera es el pase). */
  function esperas(n) {
    const { ancho, alto } = S;
    const libre = libres.sala.slice();
    libre[puerta.y * ancho + puerta.x] = false; // no esperan en la puerta
    const vistas = new Set([pase.y * ancho + pase.x]);
    const cola = [pase.y * ancho + pase.x];
    for (let i = 0; i < cola.length && cola.length < n + 8; i++) {
      const x = cola[i] % ancho, y = Math.floor(cola[i] / ancho);
      for (const [nx, ny] of [[x + 1, y], [x, y + 1], [x - 1, y], [x, y - 1]]) {
        const c = ny * ancho + nx;
        if (nx < 0 || ny < 0 || nx >= ancho || ny >= alto || !libre[c] || vistas.has(c)) continue;
        vistas.add(c);
        cola.push(c);
      }
    }
    return Array.from({ length: n }, (_, i) => {
      const c = cola[Math.min(i, cola.length - 1)];
      return p('sala', c % ancho, Math.floor(c / ancho));
    });
  }

  return { paseAMesa, calleAMesa, esperas, pase: p('sala', pase.x, pase.y) };
}

// ---------- Andar ----------

function distancia(a, b) {
  if (a.zona !== b.zona) return PASO_PUERTA;
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/** Pone a andar a alguien por un camino (lista de puntos). */
function echarAAndar(a, camino) {
  a.camino = camino;
  a.i = 0;
  if (camino.length) { a.zona = camino[0].zona; a.x = camino[0].x; a.y = camino[0].y; }
}

/** Avanza por el camino. Devuelve true al llegar al final. */
function andar(a, velocidad, dt) {
  if (!a.camino) return true;
  let paso = velocidad * dt;
  while (a.i < a.camino.length) {
    const o = a.camino[a.i];
    if (o.zona !== a.zona) { // cruza la puerta de golpe
      paso -= PASO_PUERTA;
      a.zona = o.zona; a.x = o.x; a.y = o.y; a.i++;
      continue;
    }
    const dx = o.x - a.x, dy = o.y - a.y;
    const d = Math.hypot(dx, dy);
    if (d > 0.001) { a.dx = dx / d; a.dy = dy / d; }
    if (d <= paso) { a.x = o.x; a.y = o.y; a.i++; paso -= d; continue; }
    a.x += (dx / d) * paso; a.y += (dy / d) * paso;
    return false;
  }
  a.camino = null;
  return true;
}

/** Mira hacia un objeto (para cuando trabaja en la mesa). */
function mirarA(a, objeto, punto = null) {
  const { w, h } = dimensiones(objeto.tipo, objeto.rot);
  const dx = (punto ? punto.x : objeto.x + (w - 1) / 2) - a.x, dy = (punto ? punto.y : objeto.y + (h - 1) / 2) - a.y;
  const d = Math.hypot(dx, dy);
  if (d > 0.001 && objeto.zona === a.zona) { a.dx = dx / d; a.dy = dy / d; }
}

// ---------- Servicio ----------

/**
 * Crea el servicio. aleatorio: función que da números en [0, 1) (Math.random por defecto; los tests pasan
 * una con semilla).
 *
 * actualizar(entrada, dt) con entrada = { local, zonas, analisis, ocupacion, camareros, cocineros,
 * maxComensales } devuelve el estado para dibujar:
 *  - mesas: Map clave → { uid, asiento, estado, sentados, platos, sucia, aviso }. Cada mesa es un puesto con
 *    clave = uid (asiento null); cada taburete de una barra es un puesto propio con clave `${uid}:${asiento}`.
 *    estado ∈ libre | llegando | carta | llamando | pidiendo | esperando | comiendo | sucia.
 *    aviso: 'carta' | 'llamando' | 'esperando' | null.
 *  - clientes: [{ id, semilla, zona, x, y, dx, dy, andando, mesa (uid del mueble), asiento, sentado }]
 *  - camareros: [{ zona, x, y, dx, dy, andando, bandeja, trabajando, visible }]
 *  - eventos: sucesos de este fotograma, { tipo: 'entra' | 'pago', uid, asiento, comensales } (cobro y campanilla).
 *  - cocinando: comandas que se están preparando ahora; platosEnPase: platos listos esperando al camarero.
 */
export function crearServicio({ aleatorio = Math.random } = {}) {
  let firma = '';
  let caminos = null;
  let mesas = new Map(); // clave del puesto (uid, o `${uid}:${asiento}` en la barra) → puesto
  let clientes = [];
  let camareros = [];
  let comandas = []; // { clave, falta }
  let listos = []; // claves de los puestos con los platos en el pase
  let espera = 0; // hasta la llegada del siguiente grupo
  let siguienteId = 1;
  // Al abrir la vista el local ya está en marcha: en los primeros segundos (la ocupación puede tardar un
  // fotograma en llegar) se reparte gente ya sentada.
  let arranque = 2;
  let eventos = []; // sucesos de este fotograma para los efectos: { tipo: 'entra' | 'pago', uid, asiento, comensales }
  let precalentando = false;

  function reiniciar(local, zonas, analisis) {
    caminos = crearCaminos(local, zonas);
    mesas = new Map();
    for (const m of analisis.mesas) {
      if (!m.usable || m.plazas <= 0) continue;
      const objeto = local.plano.objetos.find((o) => o.uid === m.uid);
      if (!objeto || objeto.zona === 'cocina') continue;
      if (objeto.tipo === 'barra') { // un puesto por taburete, cada uno con su cliente solo
        for (let a = 0; a < Math.min(m.plazas, TABURETES_BARRA.length); a++) {
          const clave = `${m.uid}:${a}`;
          const punto = geometriaTaburete(objeto, a).asiento;
          mesas.set(clave, { clave, uid: m.uid, asiento: a, punto, objeto, plazas: 1, estado: 'libre', grupo: [], reloj: 0, camarero: null });
        }
        continue;
      }
      mesas.set(m.uid, { clave: m.uid, uid: m.uid, asiento: null, punto: null, objeto, plazas: m.plazas, estado: 'libre', grupo: [], reloj: 0, camarero: null });
    }
    clientes = [];
    camareros = [];
    comandas = [];
    listos = [];
    espera = 0;
    arranque = 2;
    eventos = [];
  }

  /** Al empezar, sienta grupos en fases variadas del servicio hasta la ocupación que toca. */
  function precalentar(objetivo) {
    let dentro = 0;
    const libres = [...mesas.values()];
    while (dentro < objetivo && libres.length) {
      const mesa = libres.splice(Math.floor(aleatorio() * libres.length), 1)[0];
      const tope = Math.min(mesa.plazas, objetivo - dentro, 4);
      precalentando = true;
      llegaGrupo(mesa, 1 + Math.floor(aleatorio() * tope));
      precalentando = false;
      for (const c of mesa.grupo) {
        const fin = c.camino.at(-1);
        c.zona = fin.zona; c.x = fin.x; c.y = fin.y; c.camino = null; c.retraso = 0; c.sentado = true;
      }
      dentro += mesa.grupo.length;
      const r = aleatorio();
      if (r < 0.2) { mesa.estado = 'carta'; mesa.reloj = entre(aleatorio, TIEMPOS.carta); }
      else if (r < 0.35) { mesa.estado = 'llamando'; mesa.reloj = 0; }
      else if (r < 0.55) {
        mesa.estado = 'esperando';
        comandas.push({ clave: mesa.clave, falta: entre(aleatorio, TIEMPOS.cocinar) });
      } else { mesa.estado = 'comiendo'; mesa.reloj = entre(aleatorio, TIEMPOS.comer) * (0.2 + aleatorio() * 0.8); }
    }
  }

  /** Llega un grupo nuevo a una mesa libre. */
  function llegaGrupo(mesa, tam) {
    const lado = aleatorio() < 0.5 ? -1 : 1;
    const camino = caminos.calleAMesa(mesa.objeto, lado, mesa.asiento);
    mesa.estado = 'llegando';
    mesa.grupo = [];
    for (let i = 0; i < tam; i++) {
      const id = siguienteId++;
      const c = { id, semilla: mesa.uid * 13 + i + id * 101, mesa: mesa.uid, asiento: mesa.asiento ?? i, sentado: false,
        zona: 'sala', x: 0, y: 0, dx: 0, dy: -1, camino: null, i: 0, retraso: i * 0.45, saliendo: false };
      // Cada uno sale un poco detrás del anterior, en fila.
      echarAAndar(c, camino.map((q) => ({ ...q })));
      clientes.push(c);
      mesa.grupo.push(c);
    }
    if (!precalentando) eventos.push({ tipo: 'entra', uid: mesa.uid, asiento: mesa.asiento, comensales: tam });
  }

  function terminaGrupo(mesa) {
    const lado = aleatorio() < 0.5 ? -1 : 1;
    const camino = caminos.calleAMesa(mesa.objeto, lado, mesa.asiento).slice().reverse();
    eventos.push({ tipo: 'pago', uid: mesa.uid, asiento: mesa.asiento, comensales: mesa.grupo.length }); // pagan y se van
    mesa.grupo.forEach((c, i) => {
      c.sentado = false;
      c.saliendo = true;
      c.retraso = i * 0.35;
      echarAAndar(c, camino.map((q) => ({ ...q })));
    });
    mesa.grupo = [];
    mesa.estado = 'sucia';
  }

  /** Tareas pendientes para los camareros, por prioridad: servir, tomar nota, limpiar. */
  function siguienteTarea() {
    for (const clave of listos) {
      const m = mesas.get(clave);
      if (m && !m.camarero) return { tipo: 'servir', mesa: m };
    }
    let mejor = null;
    for (const m of mesas.values()) {
      if (m.camarero) continue;
      if (m.estado === 'llamando' && (!mejor || mejor.tipo !== 'nota' || m.reloj > mejor.mesa.reloj)) mejor = { tipo: 'nota', mesa: m };
    }
    if (mejor) return mejor;
    for (const m of mesas.values()) if (!m.camarero && m.estado === 'sucia') return { tipo: 'limpiar', mesa: m };
    return null;
  }

  function actualizarCamarero(c, i, dt, esperas) {
    switch (c.fase) {
      case 'libre': {
        const tarea = siguienteTarea();
        if (tarea) {
          c.tarea = tarea;
          tarea.mesa.camarero = c;
          if (tarea.tipo === 'servir') listos.splice(listos.indexOf(tarea.mesa.clave), 1);
          // Desde su sitio de espera vuelve al pase y de allí a la mesa.
          const ida = caminos.paseAMesa(tarea.mesa.objeto, tarea.mesa.asiento);
          const desdeEspera = { zona: c.zona, x: c.x, y: c.y };
          echarAAndar(c, [desdeEspera, ...ida]);
          c.bandeja = tarea.tipo === 'servir';
          c.vuelta = ida;
          c.fase = 'ida';
        } else {
          // Espera quieto junto al pase, mirando a la sala.
          const sitio = esperas[i];
          if (Math.abs(c.x - sitio.x) + Math.abs(c.y - sitio.y) > 0.01 || c.zona !== sitio.zona) {
            if (!c.camino) echarAAndar(c, [{ zona: c.zona, x: c.x, y: c.y }, sitio]);
            andar(c, VEL_CAMARERO, dt);
          } else { c.dx = 0.3; c.dy = 1; c.camino = null; }
        }
        break;
      }
      case 'ida':
        if (andar(c, VEL_CAMARERO, dt)) {
          const m = c.tarea.mesa;
          mirarA(c, m.objeto, m.punto);
          c.fase = 'trabajo';
          c.reloj = entre(aleatorio, c.tarea.tipo === 'servir' ? TIEMPOS.entregar
            : c.tarea.tipo === 'nota' ? TIEMPOS.tomarNota : TIEMPOS.limpiar);
          if (c.tarea.tipo === 'nota') m.estado = 'pidiendo';
        }
        break;
      case 'trabajo': {
        c.reloj -= dt;
        if (c.reloj > 0) break;
        const { tipo, mesa: m } = c.tarea;
        if (tipo === 'servir') {
          m.estado = 'comiendo';
          m.reloj = entre(aleatorio, TIEMPOS.comer);
          c.bandeja = false;
        } else if (tipo === 'limpiar') {
          c.bandeja = true; // se lleva los platos sucios
        }
        echarAAndar(c, c.vuelta.slice().reverse());
        c.fase = 'vuelta';
        break;
      }
      case 'vuelta':
        if (andar(c, VEL_CAMARERO, dt)) {
          const { tipo, mesa: m } = c.tarea;
          if (tipo === 'nota') {
            m.estado = 'esperando';
            comandas.push({ clave: m.clave, falta: entre(aleatorio, TIEMPOS.cocinar) });
          } else if (tipo === 'limpiar') {
            m.estado = 'libre';
          }
          m.camarero = null;
          c.tarea = null;
          c.bandeja = false;
          c.fase = 'libre';
        }
        break;
      default:
        c.fase = 'libre';
    }
  }

  function actualizar(entrada, dt) {
    const { local, zonas, analisis } = entrada;
    dt = Math.min(dt, 0.25); // si la pestaña estuvo en segundo plano no se salta medio servicio
    const nuevaFirma = JSON.stringify(local.plano.objetos) + zonas.sala.ancho + zonas.sala.alto + zonas.terraza.alto;
    if (nuevaFirma !== firma) { firma = nuevaFirma; reiniciar(local, zonas, analisis); }

    // Camareros: tantos como diga el juego; los nuevos empiezan en el pase.
    const numCamareros = mesas.size ? entrada.camareros : 0;
    const esperas = caminos.esperas(Math.max(1, numCamareros));
    while (camareros.length < numCamareros) {
      const { zona, x, y } = caminos.pase;
      camareros.push({ zona, x, y, dx: 0, dy: 1, camino: null, i: 0, fase: 'libre', tarea: null, bandeja: false, reloj: 0 });
    }
    // Si sobran, se quitan los que están libres; los ocupados acaban lo que hacían.
    for (let k = camareros.length - 1; k >= 0 && camareros.length > numCamareros; k--) {
      if (camareros[k].fase === 'libre') camareros.splice(k, 1);
    }
    camareros.forEach((c, i) => actualizarCamarero(c, i, dt, esperas));

    // Llegadas: mientras haya menos gente de la que marca la ocupación, entran grupos a mesas libres.
    const plazas = [...mesas.values()].reduce((s, m) => s + m.plazas, 0);
    const objetivo = Math.min(entrada.maxComensales ?? Infinity, Math.round(plazas * entrada.ocupacion));
    if (arranque > 0) {
      arranque -= dt;
      if (numCamareros > 0 && objetivo > 0) { arranque = 0; precalentar(objetivo); }
    }
    let dentro = 0;
    for (const m of mesas.values()) dentro += m.grupo.length;
    espera -= dt;
    if (espera <= 0 && dentro < objetivo && numCamareros > 0) {
      const libres = [...mesas.values()].filter((m) => m.estado === 'libre');
      if (libres.length) {
        const mesa = libres[Math.floor(aleatorio() * libres.length)];
        const max = Math.min(mesa.plazas, objetivo - dentro);
        // Grupos de 1 a 4 (cada taburete de la barra tiene plazas = 1, así que allí viene uno solo).
        const tope = Math.min(max, 4);
        llegaGrupo(mesa, 1 + Math.floor(aleatorio() * tope));
        espera = entre(aleatorio, TIEMPOS.entreGrupos);
      }
    }

    // Clientes.
    for (let k = clientes.length - 1; k >= 0; k--) {
      const c = clientes[k];
      if (c.retraso > 0) { c.retraso -= dt; continue; }
      if (c.sentado) continue;
      if (andar(c, VEL_CLIENTE, dt)) {
        if (c.saliendo) { clientes.splice(k, 1); continue; }
        c.sentado = true;
      }
    }

    // Mesas.
    for (const m of mesas.values()) {
      if (m.estado === 'llegando' && m.grupo.every((c) => c.sentado)) {
        m.estado = 'carta';
        m.reloj = entre(aleatorio, TIEMPOS.carta);
      } else if (m.estado === 'carta') {
        m.reloj -= dt;
        if (m.reloj <= 0) { m.estado = 'llamando'; m.reloj = 0; }
      } else if (m.estado === 'llamando') {
        m.reloj += dt; // cuánto llevan esperando (los que más, primero)
      } else if (m.estado === 'comiendo') {
        m.reloj -= dt;
        if (m.reloj <= 0) terminaGrupo(m);
      }
    }

    // Cocina: cada cocinero prepara una comanda a la vez.
    const fogones = Math.max(1, entrada.cocineros ?? 1);
    let cocinando = 0;
    for (let k = 0; k < comandas.length && cocinando < fogones; k++, cocinando++) {
      comandas[k].falta -= dt;
    }
    for (let k = comandas.length - 1; k >= 0; k--) {
      if (comandas[k].falta > 0) continue;
      listos.push(comandas[k].clave);
      comandas.splice(k, 1);
    }

    return estado(cocinando);
  }

  const AVISOS = { carta: 'carta', llamando: 'llamando', pidiendo: 'llamando', esperando: 'esperando' };

  function estado(cocinando) {
    const vistaMesas = new Map();
    for (const m of mesas.values()) {
      vistaMesas.set(m.clave, {
        uid: m.uid,
        asiento: m.asiento,
        estado: m.estado,
        sentados: m.grupo.filter((c) => c.sentado).length,
        platos: m.estado === 'comiendo' ? m.grupo.length : 0,
        sucia: m.estado === 'sucia',
        aviso: AVISOS[m.estado] ?? null,
      });
    }
    const sucesos = eventos;
    eventos = [];
    return {
      eventos: sucesos,
      mesas: vistaMesas,
      clientes: clientes.filter((c) => c.retraso <= 0).map((c) => ({
        id: c.id, semilla: c.semilla, zona: c.zona, x: c.x, y: c.y, dx: c.dx, dy: c.dy,
        andando: !c.sentado, mesa: c.mesa, asiento: c.asiento, sentado: c.sentado,
      })),
      camareros: camareros.map((c) => ({
        zona: c.zona, x: c.x, y: c.y, dx: c.dx, dy: c.dy, visible: true,
        andando: Boolean(c.camino), bandeja: c.bandeja, trabajando: c.fase === 'trabajo',
        tarea: c.tarea?.tipo ?? null,
      })),
      cocinando,
      platosEnPase: listos.length,
    };
  }

  return { actualizar };
}
