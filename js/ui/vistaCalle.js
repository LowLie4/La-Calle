// Vista 2D esquemática de la calle (provisional hasta el diorama 3D de la fase 3).
// Es solo decorado: los peatones dibujados no deciden nada; los números vienen de la simulación.
import { formatearMonedas } from '../formato.js';

const ANCHO = 1600;
const ALTO = 900;
const ACERA = 640;   // y donde empieza la acera
const CALZADA = 725; // y donde empieza la calzada
const LOCAL_X = 450;
const LOCAL_ANCHO = 700;
const PUERTA_X = 1060;
const FAROLAS = [230, 1370];
const PB_Y = ACERA - 240; // planta baja del restaurante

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

export function crearVistaCalle(canvas) {
  const ctx = canvas.getContext('2d');
  let peatones = [];
  let popups = [];
  let entrantesPendientes = 0;
  let ultimo = 0;
  let escena = null;

  function ajustarTamano() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(canvas.clientWidth * dpr);
    const h = Math.round(canvas.clientHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    ctx.setTransform(w / ANCHO, 0, 0, h / ALTO, 0, 0);
  }

  function nuevoPeaton(haciaPuerta = false) {
    const izquierda = Math.random() < 0.5;
    return {
      x: izquierda ? -30 : ANCHO + 30,
      y: ACERA + 20 + Math.random() * (CALZADA - ACERA - 30),
      v: (izquierda ? 1 : -1) * (40 + Math.random() * 35),
      color: COLORES_PEATON[Math.floor(Math.random() * COLORES_PEATON.length)],
      alto: 0.85 + Math.random() * 0.3,
      haciaPuerta,
      fase: Math.random() * 6,
    };
  }

  function actualizarPeatones(dt) {
    const objetivo = escena ? Math.round(2 + 26 * escena.afluencia) : 0;
    if (peatones.filter((p) => !p.haciaPuerta).length < objetivo && Math.random() < dt * 2) peatones.push(nuevoPeaton());
    // Los clientes que entran: reutilizamos un paseante cercano o creamos uno nuevo.
    while (entrantesPendientes >= 1) {
      entrantesPendientes -= 1;
      const libre = peatones.find((p) => !p.haciaPuerta && Math.abs(p.x - PUERTA_X) < 500);
      if (libre) libre.haciaPuerta = true;
      else peatones.push(nuevoPeaton(true));
    }
    for (const p of peatones) {
      p.fase += dt * 8;
      if (p.haciaPuerta) {
        const dx = PUERTA_X - p.x;
        const dy = ACERA + 8 - p.y;
        const d = Math.hypot(dx, dy);
        if (d < 8) { p.dentro = true; continue; }
        const vel = 90;
        p.x += (dx / d) * vel * dt;
        p.y += (dy / d) * vel * dt;
      } else {
        p.x += p.v * dt;
      }
    }
    peatones = peatones.filter((p) => !p.dentro && p.x > -60 && p.x < ANCHO + 60);
    for (const t of popups) { t.vida -= dt; t.y -= 30 * dt; }
    popups = popups.filter((t) => t.vida > 0);
  }

  function dibujarEdificio(x, ancho, alto, pared, luz, semilla) {
    const y = ACERA - alto;
    ctx.fillStyle = pared;
    ctx.fillRect(x, y, ancho, alto);
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(x, y, ancho, 14); // cornisa
    const columnas = Math.max(2, Math.floor(ancho / 130));
    const paso = ancho / columnas;
    for (let fila = 0; fila < Math.floor((alto - 180) / 120); fila++) {
      for (let c = 0; c < columnas; c++) {
        const vx = x + c * paso + paso / 2 - 28;
        const vy = y + 50 + fila * 120;
        const encendida = luz < 0.5 && ((semilla + fila * 7 + c * 13) % 3 === 0);
        ctx.fillStyle = encendida ? '#ffd98a' : '#3b4a5a';
        ctx.fillRect(vx, vy, 56, 76);
        ctx.fillStyle = '#5a6b3a';
        ctx.fillRect(vx - 14, vy + 4, 12, 72); // persianas
        ctx.fillRect(vx + 58, vy + 4, 12, 72);
        ctx.strokeStyle = '#2b2b2b';
        ctx.lineWidth = 3;
        ctx.beginPath(); // balcón de forja
        ctx.moveTo(vx - 10, vy + 76); ctx.lineTo(vx + 66, vy + 76);
        for (let k = 0; k <= 6; k++) { ctx.moveTo(vx - 10 + k * 12.7, vy + 76); ctx.lineTo(vx - 10 + k * 12.7, vy + 100); }
        ctx.moveTo(vx - 10, vy + 100); ctx.lineTo(vx + 66, vy + 100);
        ctx.stroke();
      }
    }
    // Planta baja: portal cerrado.
    ctx.fillStyle = '#6a5040';
    ctx.fillRect(x + ancho / 2 - 40, ACERA - 130, 80, 130);
  }

  function dibujarLocal(e, luz) {
    const est = ESTILOS[e.estilo] ?? ESTILOS.taberna;
    const n = e.niveles;
    const x = LOCAL_X;
    const alto = 500;
    dibujarEdificio(x, LOCAL_ANCHO, alto, est.pared, luz, 3);

    // Planta baja del restaurante.
    const pbY = PB_Y;
    ctx.fillStyle = est.pared;
    ctx.fillRect(x, pbY, LOCAL_ANCHO, 240);
    ctx.fillStyle = est.madera;
    ctx.fillRect(x, pbY, LOCAL_ANCHO, 10);

    // Escaparate con el interior.
    const vx = x + 30, vy = pbY + 70, vw = 540, vh = 160;
    ctx.fillStyle = luz < 0.6 ? '#ffcf86' : '#f1dcb4';
    ctx.fillRect(vx, vy, vw, vh);
    ctx.fillStyle = 'rgba(120,80,40,0.25)';
    ctx.fillRect(vx, vy + vh - 40, vw, 40); // suelo
    const mesas = Math.min(e.mesas, 12);
    const ocupadas = Math.round(mesas * 2 * e.ocupacion);
    let sentado = 0;
    for (let i = 0; i < mesas; i++) {
      const fila = i < 6 ? 0 : 1;
      const col = i % 6;
      const mx = vx + 30 + col * (vw - 60) / 6 + (fila ? 40 : 0);
      const my = vy + vh - 50 - fila * 45;
      for (const lado of [-1, 1]) {
        if (sentado < ocupadas) {
          ctx.fillStyle = COLORES_PEATON[(i * 2 + (lado > 0 ? 1 : 0)) % COLORES_PEATON.length];
          ctx.beginPath(); ctx.arc(mx + 20 + lado * 26, my - 22, 9, 0, Math.PI * 2); ctx.fill();
          ctx.fillRect(mx + 12 + lado * 26, my - 13, 16, 18);
          sentado++;
        }
      }
      ctx.fillStyle = n.manteles > 0 ? '#ffffff' : '#8a5a34';
      ctx.fillRect(mx, my, 40, 8);
      ctx.fillStyle = '#5a3a20';
      ctx.fillRect(mx + 17, my + 8, 6, 22);
    }
    ctx.strokeStyle = est.madera;
    ctx.lineWidth = 8;
    ctx.strokeRect(vx, vy, vw, vh);
    ctx.beginPath(); ctx.moveTo(vx + vw / 2, vy); ctx.lineTo(vx + vw / 2, vy + vh); ctx.stroke();

    // Puerta.
    ctx.fillStyle = est.madera;
    ctx.fillRect(PUERTA_X - 40, pbY + 60, 80, 180);
    ctx.fillStyle = luz < 0.6 ? '#ffcf86' : '#c9b48a';
    ctx.fillRect(PUERTA_X - 28, pbY + 74, 56, 70);
    if (e.estilo === 'japones') { // cortina noren
      ctx.fillStyle = '#2d3b6a';
      for (let k = 0; k < 3; k++) ctx.fillRect(PUERTA_X - 38 + k * 26, pbY + 62, 24, 50);
    }

    // Rótulo con el nombre.
    const brillo = Math.min(1, n.rotulo / 8);
    ctx.fillStyle = est.rotulo;
    ctx.fillRect(x + 40, pbY + 14, LOCAL_ANCHO - 80, 48);
    if (n.rotulo > 0) { ctx.strokeStyle = '#d9b25a'; ctx.lineWidth = 2 + n.rotulo; ctx.strokeRect(x + 40, pbY + 14, LOCAL_ANCHO - 80, 48); }
    ctx.fillStyle = n.rotulo > 0 ? `rgb(255,${Math.round(230 + 25 * brillo)},${Math.round(180 + 60 * brillo)})` : '#e8dcc4';
    ctx.font = `bold ${30 + n.rotulo}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(e.nombre, x + LOCAL_ANCHO / 2, pbY + 39, LOCAL_ANCHO - 110);
    if (n.rotulo > 0 && luz < 0.6) {
      ctx.shadowColor = '#ffd98a'; ctx.shadowBlur = 10 + n.rotulo * 3;
      ctx.fillText(e.nombre, x + LOCAL_ANCHO / 2, pbY + 39, LOCAL_ANCHO - 110);
      ctx.shadowBlur = 0;
    }

    // Toldo.
    if (n.toldo > 0) {
      const [c1, c2] = COLORES_TOLDO[Math.min(n.toldo, COLORES_TOLDO.length) - 1];
      const tx = vx - 15, tw = vw + 30, ty = pbY + 64, salida = 48;
      const rayas = 12;
      for (let k = 0; k < rayas; k++) {
        ctx.fillStyle = k % 2 ? c2 : c1;
        ctx.beginPath();
        ctx.moveTo(tx + (tw / rayas) * k, ty);
        ctx.lineTo(tx + (tw / rayas) * (k + 1), ty);
        ctx.lineTo(tx + (tw / rayas) * (k + 1) + 8, ty + salida);
        ctx.lineTo(tx + (tw / rayas) * k + 8, ty + salida);
        ctx.fill();
      }
      for (let k = 0; k < rayas; k++) { // festón
        ctx.fillStyle = k % 2 ? c2 : c1;
        ctx.beginPath(); ctx.arc(tx + 8 + (tw / rayas) * (k + 0.5), ty + salida, tw / rayas / 2, 0, Math.PI); ctx.fill();
      }
    }

    // Luces de guirnalda.
    if (n.luces > 0) {
      const bombillas = 10 + n.luces * 4;
      for (let k = 0; k <= bombillas; k++) {
        const bx = x + 10 + (LOCAL_ANCHO - 20) * (k / bombillas);
        const by = pbY + 4 + Math.sin((k / bombillas) * Math.PI * 4) * 6 + 10;
        ctx.fillStyle = luz < 0.6 ? '#ffe9a8' : '#d8c890';
        if (luz < 0.6) { ctx.shadowColor = '#ffd27a'; ctx.shadowBlur = 12; }
        ctx.beginPath(); ctx.arc(bx, by, 5, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur = 0;
      }
    }

    // Pizarra del escaparate en la acera.
    if (n.escaparate > 0) {
      ctx.fillStyle = '#3a2a1e';
      ctx.fillRect(PUERTA_X + 55, ACERA + 2, 46, 60);
      ctx.fillStyle = '#2a3a2e';
      ctx.fillRect(PUERTA_X + 59, ACERA + 6, 38, 40);
      ctx.fillStyle = '#f2f2e8';
      ctx.font = '10px sans-serif';
      ctx.fillText('MENÚ', PUERTA_X + 78, ACERA + 18);
      ctx.fillText('DEL DÍA', PUERTA_X + 78, ACERA + 32);
    }

    // Terraza.
    for (let k = 0; k < Math.min(e.terrazaMesas, 4); k++) {
      const tx = vx + 40 + k * 130;
      ctx.fillStyle = '#7a5a3a';
      ctx.fillRect(tx + 28, ACERA + 4, 4, 52);
      ctx.fillStyle = k % 2 ? '#f3ead8' : '#c0583a';
      ctx.beginPath(); ctx.moveTo(tx - 10, ACERA + 6); ctx.lineTo(tx + 30, ACERA - 22); ctx.lineTo(tx + 70, ACERA + 6); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(tx + 6, ACERA + 40, 48, 6);
    }
  }

  /** Pasada de luz por encima de la oscuridad: escaparate, puerta, farolas y guirnaldas. */
  function dibujarLucesNocturnas(e, k) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(255,160,70,${0.3 * k})`;
    ctx.fillRect(LOCAL_X + 30, PB_Y + 70, 540, 160);
    ctx.fillRect(PUERTA_X - 28, PB_Y + 74, 56, 70);
    const charco = ctx.createRadialGradient(LOCAL_X + 300, ACERA + 10, 10, LOCAL_X + 300, ACERA + 10, 320);
    charco.addColorStop(0, `rgba(255,170,80,${0.3 * k})`);
    charco.addColorStop(1, 'rgba(255,170,80,0)');
    ctx.fillStyle = charco;
    ctx.fillRect(LOCAL_X - 40, ACERA - 40, 680, 140);
    for (const fx of FAROLAS) {
      const g = ctx.createRadialGradient(fx, ACERA - 205, 4, fx, ACERA - 120, 230);
      g.addColorStop(0, `rgba(255,214,140,${0.6 * k})`);
      g.addColorStop(1, 'rgba(255,214,140,0)');
      ctx.fillStyle = g;
      ctx.fillRect(fx - 230, ACERA - 240, 460, 420);
    }
    ctx.globalCompositeOperation = 'source-over';
    if (e.niveles.luces > 0) {
      const bombillas = 10 + e.niveles.luces * 4;
      ctx.fillStyle = '#fff1c0';
      ctx.shadowColor = '#ffd27a';
      ctx.shadowBlur = 14;
      for (let i = 0; i <= bombillas; i++) {
        const bx = LOCAL_X + 10 + (LOCAL_ANCHO - 20) * (i / bombillas);
        const by = PB_Y + 14 + Math.sin((i / bombillas) * Math.PI * 4) * 6;
        ctx.beginPath(); ctx.arc(bx, by, 5, 0, Math.PI * 2); ctx.fill();
      }
      ctx.shadowBlur = 0;
    }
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

  function dibujar(ahoraMs, nuevaEscena) {
    escena = nuevaEscena;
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

    dibujarEdificio(-20, 470, 520, '#e9d9bb', luz, 1);
    dibujarEdificio(1150, 470, 560, '#d8b59a', luz, 2);
    dibujarLocal(escena, luz);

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
    // Farolas.
    for (const fx of FAROLAS) {
      ctx.fillStyle = '#2b2b2b';
      ctx.fillRect(fx - 4, ACERA - 210, 8, 240);
      ctx.fillRect(fx - 16, ACERA - 222, 32, 18);
    }

    const ordenados = [...peatones].sort((a, b) => a.y - b.y);
    for (const p of ordenados) dibujarPeaton(p);

    // Oscuridad nocturna general.
    if (luz < 1) {
      ctx.fillStyle = `rgba(10,15,40,${0.45 * (1 - luz)})`;
      ctx.fillRect(0, 0, ANCHO, ALTO);
      dibujarLucesNocturnas(escena, 1 - luz);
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

  /** Llamado cuando la simulación avanza un intervalo en directo. */
  function alIntervalo({ clientes, ingresos }) {
    entrantesPendientes = Math.min(entrantesPendientes + clientes, 12);
    if (ingresos >= 1) {
      popups.push({ texto: `+${formatearMonedas(ingresos)}`, x: LOCAL_X + 300 + Math.random() * 200, y: ACERA - 260, vida: 2.2 });
    }
  }

  return { dibujar, alIntervalo };
}
