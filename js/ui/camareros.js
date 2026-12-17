// Camareros que van y vienen del pase a las mesas por las casillas libres de la sala.
// Es solo decoración: lo comparten la vista 2D del interior y la 3D. Usa Math.random porque no
// forma parte de la simulación.
import { dimensiones } from '../sim/plano.js';

/** Camino (lista de casillas [x, y]) por casillas libres de la sala, del origen a la casilla libre más cercana a un objeto. */
export function ruta(local, zonas, origen, destino) {
  const { ancho, alto } = zonas.sala;
  const libre = new Array(ancho * alto).fill(true);
  for (const o of local.plano.objetos) {
    if (o.zona !== 'sala') continue;
    const { w, h } = dimensiones(o.tipo, o.rot);
    for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) libre[(o.y + dy) * ancho + o.x + dx] = false;
  }
  const { w, h } = dimensiones(destino.tipo, destino.rot);
  const objetivo = new Set();
  for (let dy = -1; dy <= h; dy++) {
    for (let dx = -1; dx <= w; dx++) {
      if ((dy === -1 || dy === h) === (dx === -1 || dx === w)) continue;
      const x = destino.x + dx, y = destino.y + dy;
      if (x >= 0 && y >= 0 && x < ancho && y < alto && libre[y * ancho + x]) objetivo.add(y * ancho + x);
    }
  }
  const inicio = origen.y * ancho + origen.x;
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
 * Crea el grupo de camareros. Cada camarero tiene x, y (casillas de la sala, con decimales),
 * dx, dy (dirección de la marcha), visible y llevaBandeja.
 */
export function crearCamareros() {
  let lista = [];
  let firmaPlano = '';

  function actualizar(local, zonas, analisis, numCamareros, dt) {
    const firma = JSON.stringify(local.plano.objetos) + zonas.sala.ancho + zonas.sala.alto;
    if (firma !== firmaPlano) { firmaPlano = firma; lista = []; }
    const usables = analisis.mesas.filter((m) => m.usable && m.distancia >= 0)
      .map((m) => local.plano.objetos.find((o) => o.uid === m.uid))
      .filter((o) => o && o.zona === 'sala');
    while (lista.length < numCamareros) {
      lista.push({ camino: null, i: 0, x: 0, y: 0, dx: 0, dy: 1, pausa: Math.random() * 2, vuelta: false, visible: false, llevaBandeja: false });
    }
    lista.length = numCamareros;
    for (const c of lista) {
      c.visible = Boolean(c.camino) || c.pausa <= 0;
      if (c.pausa > 0) { c.pausa -= dt; continue; }
      if (!c.camino) {
        if (!usables.length) { c.visible = false; continue; }
        const destino = usables[Math.floor(Math.random() * usables.length)];
        const camino = ruta(local, zonas, { x: 0, y: 0 }, destino);
        if (!camino) { c.visible = false; continue; }
        c.camino = camino; c.i = 0; c.vuelta = false; c.x = camino[0][0]; c.y = camino[0][1];
        c.destino = destino;
        c.visible = true;
      }
      c.llevaBandeja = !c.vuelta;
      const objetivo = c.camino[c.vuelta ? c.camino.length - 1 - c.i : c.i];
      const dx = objetivo[0] - c.x, dy = objetivo[1] - c.y;
      const d = Math.hypot(dx, dy);
      const paso = dt * 3.2; // casillas por segundo
      if (d > 0.001) { c.dx = dx / d; c.dy = dy / d; }
      if (d <= paso) {
        c.x = objetivo[0]; c.y = objetivo[1];
        c.i++;
        if (c.i >= c.camino.length) {
          // Al llegar a la mesa, pausa y vuelta al pase; un camino de una sola casilla no tiene vuelta.
          if (c.vuelta || c.camino.length < 2) { c.camino = null; c.pausa = 0.5 + Math.random(); } else { c.vuelta = true; c.i = 1; c.pausa = 0.8; }
        }
      } else {
        c.x += c.dx * paso; c.y += c.dy * paso;
      }
    }
    return lista;
  }

  return { actualizar };
}
