// Vista 2D de la calle con todos los locales: el tuyo en el centro (más ancho) y los vecinos a los lados.
// Es solo decorado: los peatones dibujados no deciden nada; los números vienen de la simulación.
import { formatearMonedas } from '../formato.js';

const ANCHO = 1600;
const ALTO = 900;
const ACERA = 640;   // y donde empieza la acera
const CALZADA = 725; // y donde empieza la calzada
const PB_Y = ACERA - 240; // planta baja de los locales
const ANCHO_JUGADOR = 380;
const MARGEN = 20;

const CIELO = [
  [0, '#0b1633'], [300, '#0b1633'], [390, '#f4a259'], [480, '#8fc1e3'],
  [1080, '#8fc1e3'], [1200, '#f08a4b'], [1290, '#2a2350'], [1440, '#0b1633'],
];
const LUZ = [[0, 0], [330, 0], [450, 1], [1110, 1], [1260, 0], [1440, 0]];

const ESTILOS = {
  taberna: { pared: '#dcc6a0', madera: '#6b3f22', rotulo: '#7a4a24' },
  moderno: { pared: '#e6e7e3', madera: '#2f3a40', rotulo: '#2f3a40' },
  rustico: { pared: '#c8a27a', madera: '#5a4030', rotulo: '#4f3b2a' },
  japones: { pared: '#efe6d8', madera: '#8a2f2a', rotulo: '#8a2f2a' },
};
const PAREDES_ALTAS = ['#e9d9bb', '#d8b59a', '#e4cfa8', '#cdb79a', '#eadfca', '#d9c2a2', '#e2c9b0'];
const COLORES_TOLDO = [['#c0583a', '#f3ead8'], ['#3f6e4e', '#f3ead8'], ['#d9a23a', '#f3ead8'], ['#2f5d8a', '#f3ead8'], ['#8a2f5a', '#f6e6ee'], ['#1f1f1f', '#d9b25a']];
const COLORES_PEATON = ['#4a6fa5', '#c0583a', '#6b7a3a', '#8a5a9a', '#d9a23a', '#3a8a8a', '#7a4a24', '#a53a4a'];

function hexARgb(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function interpolar(tabla, x) {
  for (let i = 0; i < tabla.length - 1; i++) {
    const [x0, a] = tabla[i];
    const [x1, b] = tabla[i + 1];
    if (x >= x0 && x <= x1) {
      const t = x1 === x0 ? 0 : (x - x0) / (x1 - x0);
      if (typeof a === 'number') return a + (b - a) * t;
      const ca = hexARgb(a), cb = hexARgb(b);
      return `rgb(${ca.map((v, k) => Math.round(v + (cb[k] - v) * t)).join(',')})`;
    }
  }
  return tabla[tabla.length - 1][1];
}

/**
 * Orden en pantalla: el jugador en el centro y los vecinos repartidos a los lados.
 * Devuelve [{ indice, x, ancho }] de izquierda a derecha (indice = posición en estado.locales).
 */
export function disposicionCalle(numLocales, jugador) {
  const otros = [];
  for (let k = 0; k < numLocales; k++) if (k !== jugador) otros.push(k);
  const izquierda = Math.floor(otros.length / 2);
  const orden = [...otros.slice(0, izquierda), jugador, ...otros.slice(izquierda)];
  const anchoVecino = otros.length ? Math.min(330, (ANCHO - 2 * MARGEN - ANCHO_JUGADOR) / otros.length) : 0;
  const total = ANCHO_JUGADOR + anchoVecino * otros.length;
  let x = (ANCHO - total) / 2;
  return orden.map((indice) => {
    const ancho = indice === jugador ? ANCHO_JUGADOR : anchoVecino;
    const r = { indice, x, ancho, puerta: x + ancho * 0.82 };
    x += ancho;
    return r;
  });
}

export function crearVistaCalle(canvas) {
  const ctx = canvas.getContext('2d');
  let peatones = [];
  let popups = [];
  let pendientes = new Map(); // índice de local → clientes por hacer entrar
  let ultimo = 0;
  let escena = null;
  let huecos = [];

  function ajustarTamano() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(canvas.clientWidth * dpr);
    const h = Math.round(canvas.clientHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    ctx.setTransform(w / ANCHO, 0, 0, h / ALTO, 0, 0);
  }

  /** Índice (en estado.locales) del local bajo el ratón, o null. */
  function localEn(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    const lx = ((clientX - r.left) / r.width) * ANCHO;
    const ly = ((clientY - r.top) / r.height) * ALTO;
    if (ly < 60 || ly > ACERA + 40) return null;
    const h = huecos.find((p) => lx >= p.x && lx < p.x + p.ancho);
    return h ? h.indice : null;
  }

  function nuevoPeaton(destino = null) {
    const izquierda = Math.random() < 0.5;
    return {
      x: izquierda ? -30 : ANCHO + 30,
      y: ACERA + 20 + Math.random() * (CALZADA - ACERA - 30),
      v: (izquierda ? 1 : -1) * (40 + Math.random() * 35),
      color: COLORES_PEATON[Math.floor(Math.random() * COLORES_PEATON.length)],
      alto: 0.85 + Math.random() * 0.3,
      destino, // x de la puerta a la que va, o null si solo pasea
      fase: Math.random() * 6,
    };
  }

  function actualizarPeatones(dt) {
    const objetivo = escena ? Math.round(3 + 30 * escena.afluencia) : 0;
    if (peatones.filter((p) => p.destino === null).length < objetivo && Math.random() < dt * 3) peatones.push(nuevoPeaton());
    // Los clientes que entran: reutilizamos un paseante cercano o creamos uno nuevo.
    for (const [indice, n] of pendientes) {
      const hueco = huecos.find((h) => h.indice === indice);
      if (!hueco || n < 1) continue;
      pendientes.set(indice, n - 1);
      const libre = peatones.find((p) => p.destino === null && Math.abs(p.x - hueco.puerta) < 400);
      if (libre) libre.destino = hueco.puerta;
      else peatones.push(nuevoPeaton(hueco.puerta));
    }
    for (const p of peatones) {
      p.fase += dt * 8;
      if (p.destino !== null) {
        const dx = p.destino - p.x;
        const dy = ACERA + 8 - p.y;
        const d = Math.hypot(dx, dy);
        if (d < 8) { p.dentro = true; continue; }
        p.x += (dx / d) * 90 * dt;
        p.y += (dy / d) * 90 * dt;
      } else {
        p.x += p.v * dt;
      }
    }
    peatones = peatones.filter((p) => !p.dentro && p.x > -60 && p.x < ANCHO + 60);
    for (const t of popups) { t.vida -= dt; t.y -= 30 * dt; }
    popups = popups.filter((t) => t.vida > 0);
  }

  function dibujarPisos(x, ancho, alto, pared, luz, semilla) {
    const y = ACERA - alto;
    ctx.fillStyle = pared;
    ctx.fillRect(x, y, ancho, alto);
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(x, y, ancho, 14); // cornisa
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    ctx.fillRect(x, y, 3, alto); // separación entre edificios
    const columnas = Math.max(1, Math.floor(ancho / 120));
    const paso = ancho / columnas;
    for (let fila = 0; fila < Math.floor((alto - 260) / 115); fila++) {
      for (let c = 0; c < columnas; c++) {
        const vx = x + c * paso + paso / 2 - 26;
        const vy = y + 44 + fila * 115;
        const encendida = luz < 0.5 && ((semilla + fila * 7 + c * 13) % 3 === 0);
        ctx.fillStyle = encendida ? '#ffd98a' : '#3b4a5a';
        ctx.fillRect(vx, vy, 52, 70);
        ctx.fillStyle = ['#5a6b3a', '#2f5d8a', '#7a4a24', '#3f6e4e'][semilla % 4];
        ctx.fillRect(vx - 13, vy + 4, 11, 66); // persianas
        ctx.fillRect(vx + 54, vy + 4, 11, 66);
        ctx.strokeStyle = '#2b2b2b';
        ctx.lineWidth = 3;
        ctx.beginPath(); // balcón de forja
        ctx.moveTo(vx - 9, vy + 70); ctx.lineTo(vx + 61, vy + 70);
        for (let k = 0; k <= 6; k++) { ctx.moveTo(vx - 9 + k * 11.7, vy + 70); ctx.lineTo(vx - 9 + k * 11.7, vy + 92); }
        ctx.moveTo(vx - 9, vy + 92); ctx.lineTo(vx + 61, vy + 92);
        ctx.stroke();
      }
    }
  }

  function dibujarLocal(e, h, luz) {
    const est = ESTILOS[e.estilo] ?? ESTILOS.taberna;
    const n = e.niveles;
    const { x, ancho: w } = h;
    const alto = 460 + ((h.indice * 37) % 4) * 30;
    dibujarPisos(x, w, alto, PAREDES_ALTAS[h.indice % PAREDES_ALTAS.length], luz, h.indice + 1);

    // Planta baja del restaurante.
    ctx.fillStyle = est.pared;
    ctx.fillRect(x, PB_Y, w, 240);
    ctx.fillStyle = est.madera;
    ctx.fillRect(x, PB_Y, w, 10);

    // Escaparate con gente comiendo.
    const vx = x + 14, vy = PB_Y + 70, vw = w * 0.66 - 14, vh = 160;
    ctx.fillStyle = luz < 0.6 ? '#ffcf86' : '#f1dcb4';
    ctx.fillRect(vx, vy, vw, vh);
    ctx.fillStyle = 'rgba(120,80,40,0.25)';
    ctx.fillRect(vx, vy + vh - 40, vw, 40);
    const porFila = Math.max(1, Math.floor((vw - 20) / 80));
    const mesas = Math.min(e.mesas, porFila * 2);
    const ocupadas = Math.round(mesas * 2 * e.ocupacion);
    let sentado = 0;
    for (let i = 0; i < mesas; i++) {
      const fila = i < porFila ? 0 : 1;
      const col = i % porFila;
      const mx = vx + 22 + (col * (vw - 44)) / porFila + (fila ? 22 : 0);
      const my = vy + vh - 50 - fila * 45;
      for (const lado of [-1, 1]) {
        if (sentado < ocupadas) {
          ctx.fillStyle = COLORES_PEATON[(i * 2 + h.indice + (lado > 0 ? 1 : 0)) % COLORES_PEATON.length];
          ctx.beginPath(); ctx.arc(mx + 18 + lado * 22, my - 22, 8, 0, Math.PI * 2); ctx.fill();
          ctx.fillRect(mx + 11 + lado * 22, my - 13, 14, 18);
          sentado++;
        }
      }
      ctx.fillStyle = n.manteles > 0 ? '#ffffff' : '#8a5a34';
      ctx.fillRect(mx, my, 36, 8);
      ctx.fillStyle = '#5a3a20';
      ctx.fillRect(mx + 15, my + 8, 6, 22);
    }
    ctx.strokeStyle = est.madera;
    ctx.lineWidth = 7;
    ctx.strokeRect(vx, vy, vw, vh);

    // Puerta.
    const px = h.puerta;
    ctx.fillStyle = est.madera;
    ctx.fillRect(px - 34, PB_Y + 64, 68, 176);
    ctx.fillStyle = luz < 0.6 ? '#ffcf86' : '#c9b48a';
    ctx.fillRect(px - 24, PB_Y + 78, 48, 66);
    if (e.estilo === 'japones') { // cortina noren
      ctx.fillStyle = '#2d3b6a';
      for (let k = 0; k < 3; k++) ctx.fillRect(px - 32 + k * 22, PB_Y + 66, 20, 46);
    }

    // Rótulo con el nombre.
    const brillo = Math.min(1, n.rotulo / 8);
    ctx.fillStyle = est.rotulo;
    ctx.fillRect(x + 14, PB_Y + 16, w - 28, 44);
    if (n.rotulo > 0) { ctx.strokeStyle = '#d9b25a'; ctx.lineWidth = 2 + n.rotulo / 2; ctx.strokeRect(x + 14, PB_Y + 16, w - 28, 44); }
    ctx.fillStyle = n.rotulo > 0 ? `rgb(255,${Math.round(230 + 25 * brillo)},${Math.round(180 + 60 * brillo)})` : '#e8dcc4';
    ctx.font = `bold ${Math.min(30, 20 + n.rotulo + (w > 300 ? 6 : 0))}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(e.nombre, x + w / 2, PB_Y + 39, w - 44);
    if (n.rotulo > 0 && luz < 0.6) {
      ctx.shadowColor = '#ffd98a'; ctx.shadowBlur = 8 + n.rotulo * 3;
      ctx.fillText(e.nombre, x + w / 2, PB_Y + 39, w - 44);
      ctx.shadowBlur = 0;
    }

    // Toldo.
    if (n.toldo > 0) {
      const [c1, c2] = COLORES_TOLDO[(Math.min(n.toldo, COLORES_TOLDO.length) - 1 + h.indice) % COLORES_TOLDO.length];
      const tx = vx - 8, tw = vw + 16, ty = PB_Y + 64, salida = 44;
      const rayas = Math.max(4, Math.round(tw / 45));
      for (let k = 0; k < rayas; k++) {
        ctx.fillStyle = k % 2 ? c2 : c1;
        ctx.beginPath();
        ctx.moveTo(tx + (tw / rayas) * k, ty);
        ctx.lineTo(tx + (tw / rayas) * (k + 1), ty);
        ctx.lineTo(tx + (tw / rayas) * (k + 1) + 7, ty + salida);
        ctx.lineTo(tx + (tw / rayas) * k + 7, ty + salida);
        ctx.fill();
      }
      for (let k = 0; k < rayas; k++) { // festón
        ctx.fillStyle = k % 2 ? c2 : c1;
        ctx.beginPath(); ctx.arc(tx + 7 + (tw / rayas) * (k + 0.5), ty + salida, tw / rayas / 2, 0, Math.PI); ctx.fill();
      }
    }

    // Guirnalda de luces.
    if (n.luces > 0) {
      const bombillas = Math.round((w / 700) * (10 + n.luces * 4)) + 3;
      for (let k = 0; k <= bombillas; k++) {
        const bx = x + 8 + (w - 16) * (k / bombillas);
        const by = PB_Y + 14 + Math.sin((k / bombillas) * Math.PI * 4) * 5;
        ctx.fillStyle = luz < 0.6 ? '#ffe9a8' : '#d8c890';
        if (luz < 0.6) { ctx.shadowColor = '#ffd27a'; ctx.shadowBlur = 12; }
        ctx.beginPath(); ctx.arc(bx, by, 4.5, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur = 0;
      }
    }

    // Pizarra del menú en la acera.
    if (n.escaparate > 0) {
      const bx = Math.min(x + w - 44, px + 38);
      ctx.fillStyle = '#3a2a1e';
      ctx.fillRect(bx, ACERA + 2, 40, 54);
      ctx.fillStyle = '#2a3a2e';
      ctx.fillRect(bx + 4, ACERA + 6, 32, 34);
      ctx.fillStyle = '#f2f2e8';
      ctx.font = '9px sans-serif';
      ctx.fillText('MENÚ', bx + 20, ACERA + 16);
      ctx.fillText('DEL DÍA', bx + 20, ACERA + 29);
    }

    // Terraza con sombrillas.
    const sombrillas = Math.min(e.terrazaMesas, Math.max(1, Math.floor(vw / 110)));
    for (let k = 0; k < sombrillas; k++) {
      const tx = vx + 20 + k * 110;
      ctx.fillStyle = '#7a5a3a';
      ctx.fillRect(tx + 28, ACERA + 4, 4, 52);
      ctx.fillStyle = k % 2 ? '#f3ead8' : '#c0583a';
      ctx.beginPath(); ctx.moveTo(tx - 8, ACERA + 6); ctx.lineTo(tx + 30, ACERA - 20); ctx.lineTo(tx + 68, ACERA + 6); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(tx + 7, ACERA + 40, 46, 6);
    }

    // Marca del local del jugador y del local elegido.
    const techo = ACERA - alto;
    if (e.esJugador) {
      ctx.fillStyle = '#c0583a';
      ctx.beginPath(); ctx.roundRect(x + w / 2 - 70, techo - 46, 140, 34, 17); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x + w / 2 - 10, techo - 13); ctx.lineTo(x + w / 2 + 10, techo - 13); ctx.lineTo(x + w / 2, techo - 2); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 18px system-ui, sans-serif';
      ctx.fillText('★ Tu local', x + w / 2, techo - 29);
    }
    if (escena.elegido === h.indice || escena.encima === h.indice) {
      ctx.strokeStyle = escena.elegido === h.indice ? '#ffd54a' : 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 5;
      ctx.strokeRect(x + 3, techo + 3, w - 6, alto - 6);
    }
  }

  /** Pasada de luz por encima de la oscuridad: escaparates, puertas, farolas y guirnaldas. */
  function dibujarLucesNocturnas(k, farolas) {
    ctx.globalCompositeOperation = 'lighter';
    for (const h of huecos) {
      const e = escena.locales[h.indice];
      const vw = h.ancho * 0.66 - 14;
      ctx.fillStyle = `rgba(255,160,70,${0.3 * k})`;
      ctx.fillRect(h.x + 14, PB_Y + 70, vw, 160);
      ctx.fillRect(h.puerta - 24, PB_Y + 78, 48, 66);
      const cx = h.x + h.ancho / 2;
      const charco = ctx.createRadialGradient(cx, ACERA + 10, 10, cx, ACERA + 10, h.ancho * 0.5);
      charco.addColorStop(0, `rgba(255,170,80,${(0.2 + 0.1 * e.ocupacion) * k})`);
      charco.addColorStop(1, 'rgba(255,170,80,0)');
      ctx.fillStyle = charco;
      ctx.fillRect(h.x - 40, ACERA - 40, h.ancho + 80, 140);
    }
    for (const fx of farolas) {
      const g = ctx.createRadialGradient(fx, ACERA - 205, 4, fx, ACERA - 120, 210);
      g.addColorStop(0, `rgba(255,214,140,${0.55 * k})`);
      g.addColorStop(1, 'rgba(255,214,140,0)');
      ctx.fillStyle = g;
      ctx.fillRect(fx - 210, ACERA - 240, 420, 420);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#fff1c0';
    ctx.shadowColor = '#ffd27a';
    ctx.shadowBlur = 14;
    for (const h of huecos) {
      const n = escena.locales[h.indice].niveles;
      if (n.luces === 0) continue;
      const bombillas = Math.round((h.ancho / 700) * (10 + n.luces * 4)) + 3;
      for (let i = 0; i <= bombillas; i++) {
        const bx = h.x + 8 + (h.ancho - 16) * (i / bombillas);
        const by = PB_Y + 14 + Math.sin((i / bombillas) * Math.PI * 4) * 5;
        ctx.beginPath(); ctx.arc(bx, by, 4.5, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.shadowBlur = 0;
  }

  function dibujarPeaton(p) {
    const s = p.alto;
    const balanceo = Math.sin(p.fase) * 3;
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y + 2, 12 * s, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3a3530';
    ctx.fillRect(p.x - 6 * s + balanceo, p.y - 22 * s, 5 * s, 22 * s);
    ctx.fillRect(p.x + 1 * s - balanceo, p.y - 22 * s, 5 * s, 22 * s);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - 9 * s, p.y - 52 * s, 18 * s, 32 * s);
    ctx.fillStyle = '#e8c4a0';
    ctx.beginPath(); ctx.arc(p.x, p.y - 61 * s, 9 * s, 0, Math.PI * 2); ctx.fill();
  }

  /**
   * escena: { minuto, afluencia, jugador, elegido, encima,
   *           locales: [{ nombre, niveles, estilo, mesas, terrazaMesas, ocupacion, esJugador }] }
   */
  function dibujar(ahoraMs, nuevaEscena) {
    escena = nuevaEscena;
    huecos = disposicionCalle(escena.locales.length, escena.jugador);
    const dt = ultimo ? Math.min(0.1, (ahoraMs - ultimo) / 1000) : 0;
    ultimo = ahoraMs;
    actualizarPeatones(dt);
    ajustarTamano();

    const min = escena.minuto;
    const luz = interpolar(LUZ, min);
    const cielo = ctx.createLinearGradient(0, 0, 0, ACERA);
    cielo.addColorStop(0, interpolar(CIELO, min));
    cielo.addColorStop(1, luz > 0.5 ? '#f6e7c8' : interpolar(CIELO, Math.max(0, min - 60)));
    ctx.fillStyle = cielo;
    ctx.fillRect(0, 0, ANCHO, ALTO);

    // Edificios de las esquinas (sin restaurante) y los locales.
    const primero = huecos[0], ultimoHueco = huecos[huecos.length - 1];
    dibujarPisos(-10, primero.x + 10, 520, '#e1cfb0', luz, 9);
    dibujarPisos(ultimoHueco.x + ultimoHueco.ancho, ANCHO - ultimoHueco.x - ultimoHueco.ancho + 10, 540, '#d4b89c', luz, 10);
    for (const h of huecos) dibujarLocal(escena.locales[h.indice], h, luz);

    // Acera y calzada de adoquines.
    ctx.fillStyle = '#cfc3ad';
    ctx.fillRect(0, ACERA, ANCHO, CALZADA - ACERA);
    ctx.fillStyle = '#a89c86';
    ctx.fillRect(0, CALZADA - 6, ANCHO, 6);
    ctx.fillStyle = '#8b8378';
    ctx.fillRect(0, CALZADA, ANCHO, ALTO - CALZADA);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    for (let fy = CALZADA + 6; fy < ALTO; fy += 22) {
      for (let fx = ((fy / 22) % 2) * 18; fx < ANCHO; fx += 36) ctx.fillRect(fx, fy, 32, 18);
    }
    // Una farola en cada medianera, pero no delante del tuyo.
    const farolas = huecos.slice(1).map((h) => h.x).filter((fx, k) => k % 2 === 0 || huecos.length < 4);
    for (const fx of farolas) {
      ctx.fillStyle = '#2b2b2b';
      ctx.fillRect(fx - 4, ACERA - 210, 8, 240);
      ctx.fillRect(fx - 16, ACERA - 222, 32, 18);
    }

    // Re-dibujar la terraza y la pizarra por encima de la acera.
    for (const h of huecos) {
      const e = escena.locales[h.indice];
      if (!e.terrazaMesas && !e.niveles.escaparate) continue;
      ctx.save();
      ctx.beginPath(); ctx.rect(h.x, ACERA - 30, h.ancho, 100); ctx.clip();
      dibujarLocal(e, h, luz);
      ctx.restore();
    }

    const ordenados = [...peatones].sort((a, b) => a.y - b.y);
    for (const p of ordenados) dibujarPeaton(p);

    // Oscuridad nocturna general.
    if (luz < 1) {
      ctx.fillStyle = `rgba(10,15,40,${0.45 * (1 - luz)})`;
      ctx.fillRect(0, 0, ANCHO, ALTO);
      dibujarLucesNocturnas(1 - luz, farolas);
    }

    for (const t of popups) {
      ctx.globalAlpha = Math.min(1, t.vida);
      ctx.font = 'bold 30px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#2f2620';
      ctx.fillText(t.texto, t.x + 2, t.y + 2);
      ctx.fillStyle = '#ffd54a';
      ctx.fillText(t.texto, t.x, t.y);
      ctx.globalAlpha = 1;
    }
  }

  /**
   * Llamado cuando la simulación avanza en directo: clientesPorLocal[k] son los clientes que han entrado
   * en el local k; ingresos, lo que has cobrado tú.
   */
  function alIntervalo({ clientesPorLocal, ingresos, jugador }) {
    clientesPorLocal.forEach((c, k) => pendientes.set(k, Math.min((pendientes.get(k) ?? 0) + c, 8)));
    const h = huecos.find((x) => x.indice === jugador);
    if (ingresos >= 1 && h) {
      popups.push({ texto: `+${formatearMonedas(ingresos)}`, x: h.x + h.ancho * 0.3 + Math.random() * h.ancho * 0.4, y: ACERA - 290, vida: 2.2 });
    }
  }

  return { dibujar, alIntervalo, localEn };
}
