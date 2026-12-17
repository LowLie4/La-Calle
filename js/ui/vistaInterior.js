// Planta del interior vista desde arriba (provisional hasta el 3D de la fase 3) y editor del plano.
// Dibuja la cocina, la sala y la terraza, los objetos, los clientes sentados, los camareros y la vista
// previa al colocar. También traduce el ratón a casillas.
import { OBJETOS } from '../sim/datos/objetos.js';
import { zonasDelLocal, reservadas, dimensiones } from '../sim/plano.js';

const ANCHO = 1600;
const ALTO = 900;
const SEP = 26; // separación entre zonas (muros)

const SUELOS = {
  taberna: ['#b07a4a', '#a06c3e'],
  moderno: ['#d9d6cf', '#cfccc4'],
  rustico: ['#c47a55', '#b86d48'],
  japones: ['#d8c98f', '#cdbd82'],
};
const ROPA = ['#4a6fa5', '#c0583a', '#6b7a3a', '#8a5a9a', '#d9a23a', '#3a8a8a', '#7a4a24', '#a53a4a'];

export function geometria(zonas) {
  const filas = zonas.cocina.alto + zonas.sala.alto + Math.max(zonas.terraza.alto, 1);
  const t = Math.floor(Math.min((ANCHO - 140) / zonas.sala.ancho, (ALTO - 90 - SEP * 2) / filas));
  const anchoPx = zonas.sala.ancho * t;
  const x0 = Math.round((ANCHO - anchoPx) / 2);
  const y0 = Math.round((ALTO - (filas * t + SEP * 2)) / 2);
  return {
    t, x0, anchoPx,
    cocina: y0,
    sala: y0 + zonas.cocina.alto * t + SEP,
    terraza: y0 + (zonas.cocina.alto + zonas.sala.alto) * t + 2 * SEP,
  };
}

/** Objeto que ocupa una casilla, o null. */
export function objetoEn(local, zona, x, y) {
  for (const o of local.plano.objetos) {
    if (o.zona !== zona) continue;
    const { w, h } = dimensiones(o.tipo, o.rot);
    if (x >= o.x && x < o.x + w && y >= o.y && y < o.y + h) return o;
  }
  return null;
}

/** Camino (lista de casillas [x, y]) por casillas libres de la sala, del origen a la casilla libre más cercana a un objeto. */
function ruta(local, zonas, origen, destino) {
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

export function crearVistaInterior(canvas) {
  const ctx = canvas.getContext('2d');
  let camareros = [];
  let ultimo = 0;
  let firmaPlano = '';

  function ajustarTamano() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(canvas.clientWidth * dpr);
    const h = Math.round(canvas.clientHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    ctx.setTransform(w / ANCHO, 0, 0, h / ALTO, 0, 0);
  }

  /** Casilla bajo el ratón (coordenadas de cliente) o null. */
  function casillaEn(local, clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    const lx = ((clientX - r.left) / r.width) * ANCHO;
    const ly = ((clientY - r.top) / r.height) * ALTO;
    const zonas = zonasDelLocal(local);
    const g = geometria(zonas);
    for (const zona of ['cocina', 'sala', 'terraza']) {
      const z = zonas[zona];
      if (z.alto === 0) continue;
      const x = Math.floor((lx - g.x0) / g.t);
      const y = Math.floor((ly - g[zona]) / g.t);
      if (x >= 0 && y >= 0 && x < z.ancho && y < z.alto) return { zona, x, y };
    }
    return null;
  }

  // ---------- Dibujo de objetos ----------
  function silla(x, y, s) {
    ctx.fillStyle = '#6b4226';
    ctx.beginPath(); ctx.roundRect(x - s / 2, y - s / 2, s, s, s * 0.25); ctx.fill();
  }
  function comensal(x, y, s, color) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(x, y, s * 0.42, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e8c4a0';
    ctx.beginPath(); ctx.arc(x, y, s * 0.22, 0, Math.PI * 2); ctx.fill();
  }

  /** Posiciones de las sillas de una mesa (en píxeles) repartidas por sus lados largos. */
  function sillasDe(tipo, px, py, wPx, hPx, t) {
    const plazas = OBJETOS[tipo].efectos.plazas ?? 0;
    const horizontal = wPx >= hPx;
    const res = [];
    const porLado = Math.ceil(plazas / 2);
    for (let i = 0; i < plazas; i++) {
      const lado = i % 2;
      const k = Math.floor(i / 2);
      if (horizontal) {
        const x = px + (wPx / porLado) * (k + 0.5);
        res.push([x, lado ? py + hPx - t * 0.13 : py + t * 0.13]);
      } else {
        const y = py + (hPx / porLado) * (k + 0.5);
        res.push([lado ? px + wPx - t * 0.13 : px + t * 0.13, y]);
      }
    }
    return res;
  }

  function dibujarObjeto(o, px, py, t, opciones) {
    const def = OBJETOS[o.tipo];
    const { w, h } = dimensiones(o.tipo, o.rot);
    const wPx = w * t, hPx = h * t;
    const m = t * 0.12; // margen
    ctx.save();
    if (opciones.alfa) ctx.globalAlpha = opciones.alfa;
    switch (o.tipo) {
      case 'mesa_2': case 'mesa_4': case 'mesa_6': case 'mesa_terraza': {
        const sillas = sillasDe(o.tipo, px, py, wPx, hPx, t);
        for (const [sx, sy] of sillas) silla(sx, sy, t * 0.26);
        const horizontal = wPx >= hPx;
        const insetX = horizontal ? m : t * 0.27;
        const insetY = horizontal ? t * 0.27 : m;
        ctx.fillStyle = opciones.manteles ? '#fbfaf6' : '#9a6a42';
        ctx.strokeStyle = 'rgba(0,0,0,0.25)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect(px + insetX, py + insetY, wPx - 2 * insetX, hPx - 2 * insetY, t * 0.08); ctx.fill(); ctx.stroke();
        if (o.tipo === 'mesa_terraza') {
          ctx.fillStyle = 'rgba(192,88,58,0.55)';
          ctx.beginPath(); ctx.arc(px + wPx / 2, py + hPx / 2, Math.min(wPx, hPx) * 0.62, 0, Math.PI * 2); ctx.fill();
        }
        if (opciones.ocupadas) {
          sillas.slice(0, opciones.ocupadas).forEach(([sx, sy], i) => comensal(sx, sy, t * 0.34, ROPA[(o.uid * 3 + i) % ROPA.length]));
        }
        break;
      }
      case 'barra': {
        const horizontal = wPx >= hPx;
        ctx.fillStyle = '#5a3620';
        if (horizontal) ctx.fillRect(px + 2, py + m, wPx - 4, hPx * 0.45);
        else ctx.fillRect(px + m, py + 2, wPx * 0.45, hPx - 4);
        for (let i = 0; i < 3; i++) {
          const sx = horizontal ? px + (wPx / 3) * (i + 0.5) : px + wPx * 0.75;
          const sy = horizontal ? py + hPx * 0.75 : py + (hPx / 3) * (i + 0.5);
          ctx.fillStyle = '#2f2620';
          ctx.beginPath(); ctx.arc(sx, sy, t * 0.12, 0, Math.PI * 2); ctx.fill();
          if (opciones.ocupadas > i) comensal(sx, sy, t * 0.3, ROPA[(o.uid + i) % ROPA.length]);
        }
        break;
      }
      case 'planta': case 'maceta': {
        ctx.fillStyle = '#8a4a2a';
        ctx.beginPath(); ctx.arc(px + wPx / 2, py + hPx / 2, t * 0.22, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = o.tipo === 'maceta' ? '#d04a5a' : '#3f7a3a';
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          ctx.beginPath(); ctx.arc(px + wPx / 2 + Math.cos(a) * t * 0.18, py + hPx / 2 + Math.sin(a) * t * 0.18, t * 0.14, 0, Math.PI * 2); ctx.fill();
        }
        if (o.tipo === 'maceta') { ctx.fillStyle = '#3f7a3a'; ctx.beginPath(); ctx.arc(px + wPx / 2, py + hPx / 2, t * 0.1, 0, Math.PI * 2); ctx.fill(); }
        break;
      }
      case 'lampara': {
        const g = ctx.createRadialGradient(px + wPx / 2, py + hPx / 2, 2, px + wPx / 2, py + hPx / 2, t * 0.9);
        g.addColorStop(0, 'rgba(255,220,140,0.55)'); g.addColorStop(1, 'rgba(255,220,140,0)');
        ctx.fillStyle = g; ctx.fillRect(px - t * 0.5, py - t * 0.5, wPx + t, hPx + t);
        ctx.fillStyle = '#f4e2b0';
        ctx.beginPath(); ctx.arc(px + wPx / 2, py + hPx / 2, t * 0.26, 0, Math.PI * 2); ctx.fill();
        break;
      }
      case 'vitrina': {
        ctx.fillStyle = '#cfe6ea'; ctx.fillRect(px + m, py + m, wPx - 2 * m, hPx - 2 * m);
        ctx.strokeStyle = '#7a9aa0'; ctx.lineWidth = 2; ctx.strokeRect(px + m, py + m, wPx - 2 * m, hPx - 2 * m);
        const n = Math.max(w, h) * 2;
        for (let i = 0; i < n; i++) {
          ctx.fillStyle = ['#e8b0c0', '#f2d08a', '#8a5a3a'][i % 3];
          const cx = wPx >= hPx ? px + (wPx / n) * (i + 0.5) : px + wPx / 2;
          const cy = wPx >= hPx ? py + hPx / 2 : py + (hPx / n) * (i + 0.5);
          ctx.beginPath(); ctx.arc(cx, cy, t * 0.13, 0, Math.PI * 2); ctx.fill();
        }
        break;
      }
      case 'rincon_musica': {
        ctx.fillStyle = '#1f1a17'; ctx.beginPath(); ctx.roundRect(px + m, py + m, wPx * 0.7, hPx * 0.55, t * 0.2); ctx.fill();
        ctx.fillStyle = '#f2f2ea'; ctx.fillRect(px + m, py + m + hPx * 0.55, wPx * 0.7, t * 0.18);
        ctx.fillStyle = '#7a4a24'; ctx.beginPath(); ctx.arc(px + wPx * 0.82, py + hPx * 0.78, t * 0.28, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(px + wPx * 0.82, py + hPx * 0.78, t * 0.2, 0, Math.PI * 2); ctx.fill();
        break;
      }
      case 'fogon': case 'paellera': {
        ctx.fillStyle = '#3a3a3e'; ctx.fillRect(px + m / 2, py + m / 2, wPx - m, hPx - m);
        const fuegos = o.tipo === 'paellera' ? 1 : 4;
        for (let i = 0; i < fuegos; i++) {
          const cx = o.tipo === 'paellera' ? px + wPx / 2 : px + wPx * (i % 2 ? 0.7 : 0.3);
          const cy = o.tipo === 'paellera' ? py + hPx / 2 : py + hPx * (i < 2 ? 0.3 : 0.7);
          const r = o.tipo === 'paellera' ? Math.min(wPx, hPx) * 0.38 : t * 0.14;
          ctx.strokeStyle = opciones.encendido ? `rgba(255,${120 + Math.round(60 * Math.sin(opciones.tiempo * 9 + i))},40,0.9)` : '#666';
          ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
          if (o.tipo === 'paellera') { ctx.fillStyle = '#e0a83a'; ctx.beginPath(); ctx.arc(cx, cy, r * 0.8, 0, Math.PI * 2); ctx.fill(); }
        }
        break;
      }
      case 'fregadero': {
        ctx.fillStyle = '#b8c0c6'; ctx.fillRect(px + m / 2, py + m / 2, wPx - m, hPx - m);
        ctx.fillStyle = '#8fa8b8'; ctx.beginPath(); ctx.roundRect(px + m * 1.5, py + m * 1.5, wPx - 3 * m, hPx - 3 * m, t * 0.1); ctx.fill();
        break;
      }
      case 'freidora': {
        ctx.fillStyle = '#9aa0a6'; ctx.fillRect(px + m / 2, py + m / 2, wPx - m, hPx - m);
        ctx.fillStyle = '#d9a23a'; ctx.fillRect(px + m * 1.5, py + m * 1.5, wPx - 3 * m, hPx - 3 * m);
        ctx.strokeStyle = '#555'; ctx.lineWidth = 2;
        for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(px + m * 1.5, py + (hPx / 4) * i); ctx.lineTo(px + wPx - m * 1.5, py + (hPx / 4) * i); ctx.stroke(); }
        break;
      }
      case 'horno': {
        ctx.fillStyle = '#4a4a50'; ctx.fillRect(px + m / 2, py + m / 2, wPx - m, hPx - m);
        ctx.fillStyle = opciones.encendido ? '#e07a3a' : '#2a2a2e';
        ctx.fillRect(px + m * 1.6, py + m * 2, wPx - 3.2 * m, hPx * 0.5);
        break;
      }
      case 'camara': {
        ctx.fillStyle = '#d6dde2'; ctx.fillRect(px + m / 2, py + m / 2, wPx - m, hPx - m);
        ctx.strokeStyle = '#8a959c'; ctx.lineWidth = 2; ctx.strokeRect(px + m / 2, py + m / 2, wPx - m, hPx - m);
        ctx.fillStyle = '#8a959c'; ctx.fillRect(px + wPx - m * 2, py + hPx * 0.35, m * 0.6, hPx * 0.3);
        break;
      }
      default: {
        ctx.fillStyle = '#999'; ctx.fillRect(px + m, py + m, wPx - 2 * m, hPx - 2 * m);
      }
    }
    if (opciones.sinAcceso) {
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(200,40,40,0.35)';
      ctx.fillRect(px, py, wPx, hPx);
      ctx.strokeStyle = '#c62828'; ctx.lineWidth = 3; ctx.strokeRect(px + 1.5, py + 1.5, wPx - 3, hPx - 3);
      ctx.fillStyle = '#fff'; ctx.font = `bold ${Math.round(t * 0.4)}px system-ui, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('!', px + wPx / 2, py + hPx / 2);
    }
    ctx.restore();
    void def;
  }

  // ---------- Camareros ----------
  function actualizarCamareros(local, zonas, analisis, numCamareros, dt, t) {
    const firma = JSON.stringify(local.plano.objetos) + zonas.sala.ancho + zonas.sala.alto;
    if (firma !== firmaPlano) { firmaPlano = firma; camareros = []; }
    const usables = analisis.mesas.filter((m) => m.usable && m.distancia >= 0)
      .map((m) => local.plano.objetos.find((o) => o.uid === m.uid))
      .filter((o) => o && o.zona === 'sala');
    while (camareros.length < numCamareros) camareros.push({ camino: null, i: 0, x: 0, y: 0, pausa: Math.random() * 2, vuelta: false });
    camareros.length = numCamareros;
    for (const c of camareros) {
      if (c.pausa > 0) { c.pausa -= dt; continue; }
      if (!c.camino) {
        if (!usables.length) continue;
        const destino = usables[Math.floor(Math.random() * usables.length)];
        const camino = ruta(local, zonas, { x: 0, y: 0 }, destino);
        if (!camino) continue;
        c.camino = camino; c.i = 0; c.vuelta = false; c.x = camino[0][0]; c.y = camino[0][1];
      }
      const objetivo = c.camino[c.vuelta ? c.camino.length - 1 - c.i : c.i];
      const dx = objetivo[0] - c.x, dy = objetivo[1] - c.y;
      const d = Math.hypot(dx, dy);
      const paso = dt * 3.2; // casillas por segundo
      if (d <= paso) {
        c.x = objetivo[0]; c.y = objetivo[1];
        c.i++;
        if (c.i >= c.camino.length) {
          // Al llegar a la mesa, pausa y vuelta al pase; un camino de una sola casilla no tiene vuelta.
          if (c.vuelta || c.camino.length < 2) { c.camino = null; c.pausa = 0.5 + Math.random(); } else { c.vuelta = true; c.i = 1; c.pausa = 0.8; }
        }
      } else {
        c.x += (dx / d) * paso; c.y += (dy / d) * paso;
      }
    }
    void t;
  }

  // ---------- Dibujo general ----------
  function dibujar(ahoraMs, d) {
    const dt = ultimo ? Math.min(0.1, (ahoraMs - ultimo) / 1000) : 0;
    ultimo = ahoraMs;
    const tiempo = ahoraMs / 1000;
    ajustarTamano();
    const { local, analisis } = d;
    const zonas = zonasDelLocal(local);
    const res = reservadas(zonas);
    const g = geometria(zonas);
    const t = g.t;

    ctx.fillStyle = '#3b2f28';
    ctx.fillRect(0, 0, ANCHO, ALTO);

    // Suelos.
    const [s1, s2] = SUELOS[local.estilo] ?? SUELOS.taberna;
    for (let y = 0; y < zonas.cocina.alto; y++) {
      for (let x = 0; x < zonas.cocina.ancho; x++) {
        ctx.fillStyle = (x + y) % 2 ? '#e9e6df' : '#d6d2c8';
        ctx.fillRect(g.x0 + x * t, g.cocina + y * t, t, t);
      }
    }
    for (let y = 0; y < zonas.sala.alto; y++) {
      for (let x = 0; x < zonas.sala.ancho; x++) {
        ctx.fillStyle = (x + y) % 2 ? s1 : s2;
        ctx.fillRect(g.x0 + x * t, g.sala + y * t, t, t);
      }
    }
    // Acera (siempre) y terraza.
    const altoAcera = Math.max(zonas.terraza.alto, 1) * t + SEP;
    ctx.fillStyle = '#bfb39c';
    ctx.fillRect(0, g.terraza - SEP, ANCHO, altoAcera + SEP);
    if (zonas.terraza.alto > 0) {
      for (let y = 0; y < zonas.terraza.alto; y++) {
        for (let x = 0; x < zonas.terraza.ancho; x++) {
          ctx.fillStyle = (x + y) % 2 ? '#cfc3ad' : '#c6b9a1';
          ctx.fillRect(g.x0 + x * t, g.terraza + y * t, t, t);
        }
      }
    }

    // Muros: alrededor de cocina + sala, con el pase y la puerta abiertos.
    ctx.fillStyle = '#5a4a3e';
    const izq = g.x0 - 12, der = g.x0 + g.anchoPx;
    ctx.fillRect(izq, g.cocina - 12, g.anchoPx + 24, 12); // arriba
    ctx.fillRect(izq, g.cocina - 12, 12, g.sala + zonas.sala.alto * t - g.cocina + 24); // izquierda
    ctx.fillRect(der, g.cocina - 12, 12, g.sala + zonas.sala.alto * t - g.cocina + 24); // derecha
    // Muro cocina/sala con el hueco del pase en la columna 0.
    ctx.fillRect(g.x0 + t, g.sala - SEP + 6, g.anchoPx - t, SEP - 12);
    ctx.fillStyle = '#8a6a4a';
    ctx.fillRect(g.x0, g.sala - SEP + 6, t, SEP - 12); // mostrador del pase
    // Fachada inferior con la puerta.
    const puerta = res.sala.find((r) => r.tipo === 'puerta');
    const yFachada = g.sala + zonas.sala.alto * t;
    ctx.fillStyle = '#5a4a3e';
    ctx.fillRect(izq, yFachada, puerta.x * t + 12, 12);
    ctx.fillRect(g.x0 + (puerta.x + 1) * t, yFachada, (zonas.sala.ancho - puerta.x - 1) * t + 12, 12);

    // Rótulos de zona.
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = `600 ${Math.max(13, Math.round(t * 0.2))}px system-ui, sans-serif`;
    ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
    ctx.fillText('COCINA', g.x0, g.cocina - 16);
    ctx.textBaseline = 'top';
    ctx.fillStyle = 'rgba(60,45,35,0.8)';
    ctx.fillText(zonas.terraza.alto > 0 ? 'TERRAZA' : 'ACERA', g.x0, g.terraza - SEP + 6 + (zonas.terraza.alto > 0 ? 0 : 0));

    // Casillas reservadas.
    for (const zona of ['sala', 'terraza']) {
      for (const r of res[zona]) {
        const px = g.x0 + r.x * t, py = g[zona] + r.y * t;
        ctx.setLineDash([6, 5]); ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 2;
        ctx.strokeRect(px + 4, py + 4, t - 8, t - 8); ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.font = `600 ${Math.max(11, Math.round(t * 0.16))}px system-ui, sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(r.tipo === 'pase' ? 'PASE' : 'ENTRADA', px + t / 2, py + t / 2);
      }
    }

    // Reparto de comensales: las plazas ocupadas se llenan en orden por las mesas usables.
    let porSentar = Math.round(analisis.plazas * d.ocupacion);
    const sinAcceso = new Set(analisis.mesas.filter((m) => !m.usable).map((m) => m.uid));
    const usables = new Set(analisis.mesas.filter((m) => m.usable).map((m) => m.uid));
    const fogonesActivos = Math.min(analisis.fogones, d.cocineros * 2);
    let fogonesDibujados = 0;

    for (const o of local.plano.objetos) {
      if (d.modo?.uid === o.uid) continue; // el que se está moviendo se dibuja como vista previa
      const px = g.x0 + o.x * t, py = g[o.zona] + o.y * t;
      let ocupadas = 0;
      if (usables.has(o.uid) && porSentar > 0) {
        ocupadas = Math.min(OBJETOS[o.tipo].efectos.plazas, porSentar);
        porSentar -= ocupadas;
      }
      const esFuego = o.tipo === 'fogon' || o.tipo === 'paellera' || o.tipo === 'horno';
      const encendido = esFuego && d.ocupacion > 0 && fogonesDibujados++ < Math.ceil(fogonesActivos);
      dibujarObjeto(o, px, py, t, {
        manteles: d.manteles, ocupadas, sinAcceso: sinAcceso.has(o.uid), encendido, tiempo,
      });
      if (d.seleccion === o.uid) {
        const { w, h } = dimensiones(o.tipo, o.rot);
        ctx.strokeStyle = '#ffd54a'; ctx.lineWidth = 4;
        ctx.strokeRect(px + 2, py + 2, w * t - 4, h * t - 4);
      }
    }

    // Cocineros junto a los fogones.
    const fogones = local.plano.objetos.filter((o) => o.tipo === 'fogon' || o.tipo === 'paellera');
    for (let i = 0; i < Math.min(d.cocineros, fogones.length); i++) {
      const f = fogones[i];
      const px = g.x0 + (f.x + 0.5) * t;
      const py = g.cocina + (f.y + 1) * t - t * 0.05 + Math.sin(tiempo * 4 + i) * 2;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(px, Math.min(py, g.cocina + zonas.cocina.alto * t - t * 0.2), t * 0.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e8c4a0';
      ctx.beginPath(); ctx.arc(px, Math.min(py, g.cocina + zonas.cocina.alto * t - t * 0.2), t * 0.1, 0, Math.PI * 2); ctx.fill();
    }

    // Camareros.
    actualizarCamareros(local, zonas, analisis, d.camareros, dt, t);
    for (const c of camareros) {
      if (!c.camino && c.pausa <= 0) continue;
      const px = g.x0 + (c.x + 0.5) * t, py = g.sala + (c.y + 0.5) * t;
      ctx.fillStyle = '#1f1f1f';
      ctx.beginPath(); ctx.arc(px, py, t * 0.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(px - t * 0.08, py - t * 0.2, t * 0.16, t * 0.1);
      ctx.fillStyle = '#e8c4a0';
      ctx.beginPath(); ctx.arc(px, py, t * 0.1, 0, Math.PI * 2); ctx.fill();
    }

    // Vista previa al colocar o mover.
    if (d.modo && d.raton) {
      const { zona, x, y } = d.raton;
      const { w, h } = dimensiones(d.modo.objeto, d.modo.rot);
      const px = g.x0 + x * t, py = g[zona] + y * t;
      dibujarObjeto({ uid: 0, tipo: d.modo.objeto, rot: d.modo.rot }, px, py, t, { alfa: 0.7, manteles: d.manteles, tiempo });
      ctx.fillStyle = d.motivo ? 'rgba(200,40,40,0.3)' : 'rgba(60,160,80,0.3)';
      ctx.fillRect(px, py, w * t, h * t);
      ctx.strokeStyle = d.motivo ? '#c62828' : '#2e7d32'; ctx.lineWidth = 3;
      ctx.strokeRect(px + 1.5, py + 1.5, w * t - 3, h * t - 3);
    } else if (d.raton) {
      const { zona, x, y } = d.raton;
      ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 2;
      ctx.strokeRect(g.x0 + x * t + 1, g[zona] + y * t + 1, t - 2, t - 2);
    }

    // Oscurecer un poco de noche (el interior tiene su propia luz).
    if (d.oscuridad > 0) {
      ctx.fillStyle = `rgba(20,20,50,${0.18 * d.oscuridad})`;
      ctx.fillRect(0, 0, ANCHO, ALTO);
    }
  }

  return { dibujar, casillaEn };
}
