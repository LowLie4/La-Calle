// Caminos de un plano: casillas libres, recorrido en anchura y andar por una lista de puntos {zona, x, y}. Los usan
// el servicio del restaurante (servicio.js) y el de la tienda (servicioTienda.js); las coordenadas son casillas del
// plano (la casilla entera; las vistas suman 0,5 para el centro). Fuera del local se usan valores de y fuera de la
// zona (por ejemplo la acera, delante de la fachada).
import { dimensiones, reservadas } from '../sim/plano.js';

export const PASO_PUERTA = 0.3; // distancia que se cuenta al cruzar de la sala a la terraza

// Taburetes de la barra (mismos que construirObjeto de interior3d/modelos.js): posición local respecto al
// centro del mueble, con el frente hacia +z. El camarero y los clientes se colocan delante de cada taburete.
export const TABURETES_BARRA = [{ x: -0.6, z: 0.25 }, { x: 0, z: 0.25 }, { x: 0.6, z: 0.25 }];
const DELANTE_TABURETE = 0.75; // distancia del taburete al sitio de pie

/** Posición continua (en casillas, sin el 0,5 de centrado) de un taburete y de su sitio de pie delante. */
export function geometriaTaburete(objeto, asiento) {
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

/** Casillas libres (sin objetos) de una zona. */
export function mapaLibre(local, zonas, zona) {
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
export function junto(objeto, ancho, alto, libre) {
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
export function buscar(libre, ancho, alto, [x0, y0], objetivo) {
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

  /**
   * De donde está alguien (`desde`: {zona, x, y}) a otra mesa de su misma zona, sin volver al pase. Empieza en el punto exacto
   * en que está; null si la mesa está en otra zona o no se llega andando.
   */
  function entreMesas(desde, mesa, asiento = null) {
    if (desde.zona !== mesa.zona || !libres[mesa.zona]) return null;
    const { ancho, alto } = zonas[mesa.zona];
    const salida = celda(mesa.zona, desde);
    if (!buscar(libres[mesa.zona], ancho, alto, salida, junto(mesa, ancho, alto, libres[mesa.zona]))) return null;
    return [p(desde.zona, desde.x, desde.y), ...hastaObjeto(mesa.zona, salida, mesa, asiento)];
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

  // ---- Para la tienda (servicioTienda.js): ir de un punto cualquiera a un mueble y salir a la calle ----
  const celda = (zona, punto) => {
    const { ancho, alto } = zonas[zona];
    return [Math.max(0, Math.min(ancho - 1, Math.round(punto.x))), Math.max(0, Math.min(alto - 1, Math.round(punto.y)))];
  };

  /** Casilla libre de la última fila de la terraza más cercana a la entrada (por donde se llega de la acera). */
  function columnaAcera() {
    const fila = T.alto - 1;
    for (let d = 0; d < T.ancho; d++) {
      const a = entrada.x + d, b = entrada.x - d;
      if (a < T.ancho && libres.terraza[fila * T.ancho + a]) return a;
      if (b >= 0 && libres.terraza[fila * T.ancho + b]) return b;
    }
    return entrada.x;
  }

  /** De donde se esté (un punto {zona, x, y}) hasta junto a un mueble, cruzando la puerta si cambia de zona. */
  function desdeHasta(desde, objeto) {
    const zona = objeto.zona;
    if (zona === 'cocina' || !libres[zona] || !libres[desde.zona]) return [p(desde.zona, desde.x, desde.y), p(zona, objeto.x, objeto.y)];
    if (desde.zona === zona) return hastaObjeto(zona, celda(zona, desde), objeto);
    if (zona === 'terraza') {
      return [...hastaCasilla('sala', celda('sala', desde), [puerta.x, puerta.y]), ...cruce, ...hastaObjeto('terraza', [entrada.x, entrada.y], objeto)];
    }
    return [...hastaCasilla('terraza', celda('terraza', desde), [entrada.x, entrada.y]), ...cruce.slice().reverse(), ...hastaObjeto('sala', [puerta.x, puerta.y], objeto)];
  }

  /** De donde se esté hasta la acera, saliendo por la puerta. lado: −1 o 1, hacia dónde se aleja por la acera. */
  function haciaCalle(desde, lado) {
    if (!entrada) {
      const acera = S.alto + 0.4;
      return [
        ...hastaCasilla('sala', celda('sala', desde), [puerta.x, puerta.y]),
        ...cruce,
        p('sala', puerta.x, acera),
        p('sala', Math.max(-0.5, Math.min(S.ancho - 0.5, puerta.x + lado * 3)), acera),
      ];
    }
    const acera = T.alto + 0.4;
    const x0 = columnaAcera();
    const hasta = desde.zona === 'sala'
      ? [...hastaCasilla('sala', celda('sala', desde), [puerta.x, puerta.y]), ...cruce, ...hastaCasilla('terraza', [entrada.x, entrada.y], [x0, T.alto - 1])]
      : hastaCasilla('terraza', celda('terraza', desde), [x0, T.alto - 1]);
    return [...hasta, p('terraza', x0, acera), p('terraza', Math.max(-0.5, Math.min(T.ancho - 0.5, x0 + lado * 3)), acera)];
  }

  /** De la acera a la puerta de la tienda: el principio del camino de un cliente que llega (lo contrario de haciaCalle). */
  function desdeCalle(lado) {
    if (!entrada) {
      const acera = S.alto + 0.4;
      return [
        p('sala', Math.max(-0.5, Math.min(S.ancho - 0.5, puerta.x + lado * 3)), acera),
        p('sala', puerta.x, acera),
        ...cruce.slice().reverse(),
        p('sala', puerta.x, puerta.y),
      ];
    }
    const acera = T.alto + 0.4;
    const x0 = columnaAcera();
    return [
      p('terraza', Math.max(-0.5, Math.min(T.ancho - 0.5, x0 + lado * 3)), acera),
      p('terraza', x0, acera),
      ...hastaCasilla('terraza', [x0, T.alto - 1], [entrada.x, entrada.y]),
      ...cruce.slice().reverse(),
      p('sala', puerta.x, puerta.y),
    ];
  }

  /** De donde se esté de vuelta al pase (por la puerta si está en la acera). */
  function alPase(desde) {
    if (desde.zona === 'sala' || !entrada) return hastaCasilla('sala', celda('sala', desde), [pase.x, pase.y]);
    return [
      ...hastaCasilla('terraza', celda('terraza', desde), [entrada.x, entrada.y]),
      ...cruce.slice().reverse(),
      ...hastaCasilla('sala', [puerta.x, puerta.y], [pase.x, pase.y]),
    ];
  }

  return {
    paseAMesa, calleAMesa, entreMesas, esperas, pase: p('sala', pase.x, pase.y),
    // tienda
    desdeHasta, haciaCalle, desdeCalle, alPase, hastaObjeto, hastaCasilla, celda, libres, puerta: p('sala', puerta.x, puerta.y),
  };
}

// ---------- Andar ----------

/** Pone a andar a alguien por un camino (lista de puntos). */
export function echarAAndar(a, camino) {
  a.camino = camino;
  a.i = 0;
  if (camino.length) { a.zona = camino[0].zona; a.x = camino[0].x; a.y = camino[0].y; }
}

/** Avanza por el camino. Devuelve true al llegar al final. */
export function andar(a, velocidad, dt) {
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
export function mirarA(a, objeto, punto = null) {
  const { w, h } = dimensiones(objeto.tipo, objeto.rot);
  const dx = (punto ? punto.x : objeto.x + (w - 1) / 2) - a.x, dy = (punto ? punto.y : objeto.y + (h - 1) / 2) - a.y;
  const d = Math.hypot(dx, dy);
  if (d > 0.001 && objeto.zona === a.zona) { a.dx = dx / d; a.dy = dy / d; }
}
