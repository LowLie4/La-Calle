// Minijuego de arreglo «Limpieza» (docs/sabotaje.md, 6.4): limpiar la pintada de la fachada (variante `mancha`) o recoger la
// basura de la puerta (variante `basura`). No paga dinero: es solo el arreglo gratuito de un sabotaje, así que no tiene
// bolita, cupo ni recompensa, y no se puede fallar ni se acaba el tiempo. Lo abre `controlador.abrirArreglo(...)`.
//
// Ratón o dedo: arrastrar (frotar, o llevar la bolsa al contenedor). Teclado: las flechas (o WASD) mueven la herramienta y
// frotan al moverse; Espacio da un restregón fuerte, o coge y suelta la bolsa. Cerrar a medias guarda el avance (`guardar`).
// La lógica (celdas, fases, perfecto, guardado) está en limpiezaLogica.js, sin DOM y con tests.
import { T } from '../../../textos.js';
import { el, bucle, crearBarra, crearFrotador, crearTeclas, limitar } from '../ayudas.js';
import { crearJuego, DIFICULTAD as D } from './limpiezaLogica.js';
import { dibujarPintada } from '../../sabotajeLienzo.js';
import { COLORES_PINTADA, COLORES_BOLSA, manchasDeSemilla } from '../../sabotajeVisual.js';

const tx = T.sabotaje.limpieza;
const PARED = '#dcc6a0';
const TOLDO = ['#c0583a', '#f3ead8'];

// ---------- Fondo (se dibuja una sola vez) ----------
function rectRedondeado(g, x, y, w, h, r) {
  g.beginPath();
  if (typeof g.roundRect === 'function') g.roundRect(x, y, w, h, r);
  else g.rect(x, y, w, h);
}

function recortar(g, texto, ancho) {
  if (g.measureText(texto).width <= ancho) return texto;
  let t = texto;
  while (t.length > 1 && g.measureText(`${t}…`).width > ancho) t = t.slice(0, -1);
  return `${t}…`;
}

/** El cartel del local, que no hay que mojar (mojarlo quita el «perfecto»). */
function dibujarRotulo(g, nombre) {
  const r = D.rotulo;
  g.fillStyle = '#4f3320';
  rectRedondeado(g, r.x - 5, r.y - 5, r.ancho + 10, r.alto + 10, 6);
  g.fill();
  g.fillStyle = '#7a4a24';
  rectRedondeado(g, r.x, r.y, r.ancho, r.alto, 4);
  g.fill();
  g.fillStyle = 'rgba(0,0,0,0.18)';
  for (let i = 0; i < 4; i++) g.fillRect(r.x, r.y + 5 + i * 9, r.ancho, 1.5);
  g.font = 'bold 22px Georgia, "Times New Roman", serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#f0e2c4';
  g.fillText(recortar(g, nombre, r.ancho - 24), r.x + r.ancho / 2, r.y + r.alto / 2 + 1);
}

function fondoPared(g, { pared, nombre }) {
  g.fillStyle = pared;
  g.fillRect(0, 0, D.ancho, D.alto);
  g.fillStyle = 'rgba(0,0,0,0.05)';
  for (let y = 58; y < D.alto; y += 16) g.fillRect(0, y, D.ancho, 1);
  dibujarRotulo(g, nombre);
}

function fondoFachada(g, opciones) {
  const [c1, c2] = opciones.toldo ?? TOLDO;
  fondoPared(g, opciones);
  // escaparate
  g.fillStyle = '#5a3a22';
  g.fillRect(30, 80, 164, 120);
  g.fillStyle = '#bcd6e6';
  g.fillRect(36, 86, 152, 108);
  g.fillStyle = 'rgba(255,255,255,0.35)';
  g.beginPath(); g.moveTo(52, 86); g.lineTo(80, 86); g.lineTo(52, 150); g.closePath(); g.fill();
  // toldo sobre el escaparate
  for (let x = 28, k = 0; x < 196; x += 14, k++) {
    g.fillStyle = k % 2 ? c2 : c1;
    g.fillRect(x, 54, 14, 22);
    g.beginPath(); g.arc(x + 7, 76, 7, 0, Math.PI); g.fill();
  }
  // puerta
  g.fillStyle = '#5a3a22';
  g.fillRect(232, 78, 58, 146);
  g.fillStyle = '#7a4f2e';
  g.fillRect(238, 84, 46, 140);
  g.fillStyle = '#d9b25a';
  g.beginPath(); g.arc(276, 156, 3.5, 0, Math.PI * 2); g.fill();
  // zócalo
  g.fillStyle = 'rgba(70,45,25,0.55)';
  g.fillRect(0, 214, D.ancho, 26);
}

function fondoAcera(g, opciones) {
  fondoPared(g, opciones);
  // puerta y ventana en la parte de pared que se ve
  g.fillStyle = '#5a3a22';
  g.fillRect(34, 58, 52, 62);
  g.fillStyle = '#7a4f2e';
  g.fillRect(40, 64, 40, 56);
  g.fillStyle = '#5a3a22';
  g.fillRect(104, 62, 112, 46);
  g.fillStyle = '#bcd6e6';
  g.fillRect(109, 67, 102, 36);
  // acera de baldosas y bordillo
  const t = 22;
  for (let y = 116; y < D.alto; y += t) {
    for (let x = 0; x < D.ancho; x += t) {
      g.fillStyle = ((x / t + (y - 116) / t) & 1) ? '#b9b3a6' : '#c6c0b3';
      g.fillRect(x, y, t, t);
    }
  }
  g.fillStyle = '#8f897c';
  g.fillRect(0, 116, D.ancho, 3);
  g.fillStyle = '#6f6a60';
  g.fillRect(0, 232, D.ancho, 8);
  // contenedor (el cuerpo; la tapa se dibuja delante de las bolsas)
  const c = D.contenedor;
  g.fillStyle = '#2f6a45';
  rectRedondeado(g, c.x, c.y + 18, c.ancho, c.alto - 18, 5);
  g.fill();
  g.fillStyle = 'rgba(0,0,0,0.18)';
  for (let k = 1; k < 4; k++) g.fillRect(c.x + k * (c.ancho / 4), c.y + 24, 2, c.alto - 34);
  g.fillStyle = '#222';
  g.beginPath(); g.arc(c.x + 12, c.y + c.alto + 1, 6, 0, Math.PI * 2); g.arc(c.x + c.ancho - 12, c.y + c.alto + 1, 6, 0, Math.PI * 2); g.fill();
}

// ---------- Herramientas ----------
function dibujarEsponja(g, x, y, activa) {
  g.save();
  g.translate(x, y);
  g.rotate(-0.25);
  g.fillStyle = activa ? '#f2d13a' : '#f7dc57';
  rectRedondeado(g, -22, -13, 44, 26, 7);
  g.fill();
  g.strokeStyle = '#b89a1c';
  g.lineWidth = 2;
  g.stroke();
  g.fillStyle = 'rgba(160,120,10,0.45)';
  for (const [px, py] of [[-12, -4], [-2, 4], [8, -6], [14, 5], [-8, 6]]) { g.beginPath(); g.arc(px, py, 2.2, 0, Math.PI * 2); g.fill(); }
  g.fillStyle = '#4d9d52';
  rectRedondeado(g, -22, 6, 44, 7, 3);
  g.fill();
  g.restore();
}

function dibujarCepillo(g, x, y, activa) {
  g.save();
  g.translate(x, y);
  g.rotate(-0.2);
  g.fillStyle = '#9a6a3a';
  rectRedondeado(g, -24, -14, 48, 14, 5);
  g.fill();
  g.strokeStyle = '#6b4524';
  g.lineWidth = 2;
  g.stroke();
  g.strokeStyle = activa ? '#e8e0cc' : '#d8cfb8';
  g.lineWidth = 2.5;
  for (let i = -20; i <= 20; i += 5) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + (activa ? 1 : 0), 10); g.stroke(); }
  g.restore();
}

function dibujarEscoba(g, x, y) {
  g.save();
  g.translate(x, y);
  g.strokeStyle = '#8a5a3b';
  g.lineWidth = 5;
  g.lineCap = 'round';
  g.beginPath(); g.moveTo(24, -64); g.lineTo(4, -8); g.stroke();
  g.fillStyle = '#d9b25a';
  g.beginPath(); g.moveTo(-3, -10); g.lineTo(13, -10); g.lineTo(24, 12); g.lineTo(-14, 12); g.closePath(); g.fill();
  g.strokeStyle = '#a8801f';
  g.lineWidth = 1.5;
  for (let i = -10; i <= 18; i += 5) { g.beginPath(); g.moveTo(i * 0.4 + 3, -8); g.lineTo(i, 12); g.stroke(); }
  g.restore();
}

function dibujarManguera(g, x, y, activa) {
  g.save();
  g.strokeStyle = '#2f6fa8';
  g.lineWidth = 7;
  g.lineCap = 'round';
  g.beginPath(); g.moveTo(x + 70, y - 90); g.quadraticCurveTo(x + 30, y - 70, x + 20, y - 34); g.stroke();
  g.fillStyle = '#555c66';
  g.save();
  g.translate(x + 18, y - 30);
  g.rotate(0.4);
  rectRedondeado(g, -6, -10, 12, 22, 3);
  g.fill();
  g.restore();
  if (activa) {
    g.strokeStyle = 'rgba(130,200,255,0.75)';
    g.lineWidth = 4;
    for (let i = 0; i < 5; i++) {
      const a = (Math.random() - 0.5) * 0.9;
      g.beginPath();
      g.moveTo(x + 14, y - 20);
      g.lineTo(x + Math.sin(a) * 18 + (Math.random() - 0.5) * 8, y + 6 + Math.random() * 8);
      g.stroke();
    }
    g.fillStyle = 'rgba(190,230,255,0.8)';
    for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(x + (Math.random() - 0.5) * 36, y + (Math.random() - 0.5) * 16, 1.5 + Math.random() * 2, 0, Math.PI * 2); g.fill(); }
  }
  g.restore();
}

function dibujarMano(g, x, y, llevando) {
  g.save();
  g.lineWidth = 3;
  g.strokeStyle = llevando ? '#f2c230' : 'rgba(40,30,20,0.55)';
  g.fillStyle = llevando ? 'rgba(242,194,48,0.25)' : 'rgba(255,255,255,0.25)';
  g.beginPath(); g.arc(x, y, llevando ? 11 : 15, 0, Math.PI * 2); g.fill(); g.stroke();
  g.restore();
}

// ---------- Bolsas, papeles y espuma ----------
function dibujarBolsa(g, b, resaltada) {
  const e = b.escala;
  g.save();
  g.translate(b.x, b.y);
  g.rotate(b.giro * 0.15);
  g.fillStyle = 'rgba(0,0,0,0.22)';
  g.beginPath(); g.ellipse(2, 11 * e, 15 * e, 5 * e, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = COLORES_BOLSA[b.color % COLORES_BOLSA.length];
  g.beginPath(); g.ellipse(0, 0, 15 * e, 13 * e, 0, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.moveTo(-5 * e, -10 * e); g.lineTo(0, -19 * e); g.lineTo(5 * e, -10 * e); g.closePath(); g.fill(); // el nudo
  g.fillStyle = 'rgba(255,255,255,0.22)';
  g.beginPath(); g.ellipse(-5 * e, -4 * e, 4 * e, 6 * e, 0.5, 0, Math.PI * 2); g.fill();
  if (resaltada) {
    g.strokeStyle = '#f2c230';
    g.lineWidth = 3;
    g.beginPath(); g.ellipse(0, 0, 19 * e, 17 * e, 0, 0, Math.PI * 2); g.stroke();
  }
  g.restore();
}

function dibujarPapel(g, p) {
  g.save();
  g.translate(p.x, p.y);
  g.rotate(p.giro);
  g.fillStyle = '#f6f1e2';
  g.strokeStyle = '#a9a28c';
  g.lineWidth = 1;
  g.fillRect(-7, -5, 14, 10);
  g.strokeRect(-7, -5, 14, 10);
  g.fillStyle = '#b9b29c';
  g.fillRect(-4, -2, 8, 1.4);
  g.fillRect(-4, 1, 6, 1.4);
  g.restore();
}

/** Espuma: dos burbujas por celda, repartidas de forma fija según el número de la celda. */
function dibujarEspuma(g, i) {
  const x = ((i % D.columnas) + 0.5) * D.celda + (((i * 37) % 7) - 3) * 0.7;
  const y = (Math.floor(i / D.columnas) + 0.5) * D.celda + (((i * 53) % 7) - 3) * 0.7;
  g.fillStyle = 'rgba(255,255,255,0.86)';
  g.beginPath(); g.arc(x, y, 7, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.arc(x + 4, y - 3, 4.2, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(150,190,230,0.85)';
  g.lineWidth = 1;
  g.beginPath(); g.arc(x, y, 7, 0, Math.PI * 2); g.stroke();
}

function dibujarAguaSucia(g, i) {
  const x = ((i % D.columnas) + 0.5) * D.celda;
  const y = (Math.floor(i / D.columnas) + 0.5) * D.celda;
  g.fillStyle = 'rgba(62,54,34,0.82)';
  g.beginPath(); g.arc(x, y, 8.2, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(190,200,190,0.28)';
  g.beginPath(); g.arc(x - 2, y - 2, 2.6, 0, Math.PI * 2); g.fill();
}

// ---------- El minijuego ----------
export default {
  id: 'limpieza',
  nombre: 'Limpieza',
  icono: '🧽',
  titulo: tx.titulo.mancha,
  instrucciones: tx.instrucciones.mancha,
  instruccionesTactil: tx.instruccionesTactil.mancha,
  variantes: {
    mancha: { icono: '🧽', titulo: tx.titulo.mancha, instrucciones: tx.instrucciones.mancha, instruccionesTactil: tx.instruccionesTactil.mancha },
    basura: { icono: '🗑️', titulo: tx.titulo.basura, instrucciones: tx.instrucciones.basura, instruccionesTactil: tx.instruccionesTactil.basura },
  },

  /**
   * contenedor: el área del diálogo. opciones: { terminar('bien' | 'perfecto'), tactil, variante, semilla, antigrafiti,
   * progreso (lo guardado), sonido, pared, toldo: [c1, c2], nombre (el del local) }.
   * Devuelve { destruir(), guardar() → avance o null }.
   */
  iniciar(contenedor, {
    terminar, tactil = false, variante = 'mancha', semilla = 0, antigrafiti = false, progreso = null, sonido = null,
    pared = PARED, toldo = TOLDO, nombre = '',
  } = {}) {
    const juego = crearJuego({ variante, semilla, antigrafiti, tactil, progreso });
    const basura = juego.variante === 'basura';
    const caja = el('div', 'mj-limpieza');
    const pasos = el('ol', 'mj-fases');
    pasos.setAttribute('aria-label', tx.pasos);
    const pastillas = juego.fases.map((id, k) => {
      const li = el('li', 'mj-fase', `${k + 1}. ${tx.fases[id].nombre}`);
      pasos.append(li);
      return li;
    });
    const barra = crearBarra();
    const lienzo = el('canvas', 'mj-lienzo mj-lienzo-limpieza');
    lienzo.width = D.ancho;
    lienzo.height = D.alto;
    lienzo.setAttribute('aria-label', basura ? tx.lienzo.basura : tx.lienzo.mancha);
    const estado = el('p', 'mj-estado');
    estado.setAttribute('role', 'status');
    caja.append(pasos, barra.el, lienzo, estado);
    contenedor.append(caja);
    const g = lienzo.getContext('2d');

    // Fondo y capa de pintura (la pintada se borra por celdas: se rehace solo cuando cambia).
    const fondo = el('canvas');
    fondo.width = D.ancho;
    fondo.height = D.alto;
    (basura ? fondoAcera : fondoFachada)(fondo.getContext('2d'), { pared, toldo, nombre: nombre || tx.nombreSinDefinir });
    const pintura = el('canvas');
    pintura.width = D.ancho;
    pintura.height = D.alto;
    const gp = pintura.getContext('2d');
    const colorPintada = COLORES_PINTADA[manchasDeSemilla(semilla)[0].color];
    let sumaPintada = -1;

    function rehacerPintura() {
      let suma = 0;
      for (const i of juego.celdasSucias) suma += juego.pasadas[i];
      if (suma === sumaPintada) return;
      sumaPintada = suma;
      gp.clearRect(0, 0, D.ancho, D.alto);
      gp.globalCompositeOperation = 'source-over';
      for (const m of juego.manchas) dibujarPintada(gp, m.forma, colorPintada, m.cx, m.cy, m.radio, { alfa: 0.94 });
      gp.globalCompositeOperation = 'destination-out';
      gp.fillStyle = '#000';
      for (const i of juego.celdasSucias) {
        const p = juego.pasadas[i];
        if (p <= 0) continue;
        gp.globalAlpha = Math.min(1, p / 3);
        gp.fillRect((i % D.columnas) * D.celda, Math.floor(i / D.columnas) * D.celda, D.celda, D.celda);
      }
      gp.globalAlpha = 1;
      gp.globalCompositeOperation = 'source-over';
    }

    let acabado = false;
    let fase = juego.fase;
    let ultimoRuido = -1;

    // ----- Texto y barra de pasos -----
    function textoEstado(inicio = false) {
      const f = tx.fases[fase];
      if (!f) return;
      const base = tx.paso(juego.indiceFase + 1, juego.fases.length, f.nombre);
      estado.textContent = `${inicio && juego.retomado ? `${tx.seguimos} ` : ''}${base}. ${f.ayuda}`;
    }
    function pintarPasos() {
      pastillas.forEach((li, k) => {
        li.classList.toggle('actual', k === juego.indiceFase && !juego.terminado);
        li.classList.toggle('hecha', k < juego.indiceFase || juego.terminado);
        if (k === juego.indiceFase && !juego.terminado) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
      });
    }
    pintarPasos();
    textoEstado(true);

    // ----- Entrada: ratón, dedo y teclado -----
    const ruido = (cambios) => {
      if (cambios > 0 && juego.segundos - ultimoRuido > 0.2) {
        ultimoRuido = juego.segundos;
        sonido?.efecto('frotar');
      }
    };
    const frotador = crearFrotador({
      lienzo, ancho: D.ancho, alto: D.alto, velocidadTeclas: 170,
      alFrotar(x, y) {
        if (acabado) return;
        if (juego.fase === 'bolsas') juego.arrastrar(x, y);
        else ruido(juego.tocar(x, y));
      },
    });
    frotador.pos.visible = !tactil; // con teclado o ratón se ve la herramienta desde el principio
    const aLienzo = (ev) => {
      const r = lienzo.getBoundingClientRect();
      return { x: limitar(((ev.clientX - r.left) * D.ancho) / Math.max(1, r.width), 0, D.ancho), y: limitar(((ev.clientY - r.top) * D.alto) / Math.max(1, r.height), 0, D.alto) };
    };
    const soltarBolsa = () => {
      if (juego.llevando < 0) return;
      const r = juego.soltar(frotador.pos.x, frotador.pos.y);
      if (r?.dentro) sonido?.efecto('bolsa');
    };
    lienzo.addEventListener('pointerdown', (ev) => {
      if (acabado) return;
      const p = aLienzo(ev);
      if (juego.fase === 'bolsas') { if (juego.agarrar(p.x, p.y)) sonido?.efecto('clic'); } else ruido(juego.tocar(p.x, p.y)); // un toque también frota
    });
    lienzo.addEventListener('pointerup', soltarBolsa);
    lienzo.addEventListener('pointercancel', soltarBolsa);
    const teclas = crearTeclas((k) => {
      if (acabado || (k !== ' ' && k !== 'Enter')) return;
      const { x, y } = frotador.pos;
      if (juego.fase === 'bolsas') {
        if (juego.llevando >= 0) soltarBolsa();
        else if (juego.agarrar(x, y, D.teclado)) sonido?.efecto('clic');
      } else ruido(juego.tocar(x, y, D.golpe));
    });

    // ----- Dibujo -----
    function slotContenedor(orden) {
      const c = D.contenedor;
      return { x: c.x + 16 + (orden % 3) * 22, y: c.y + 40 - Math.floor(orden / 3) * 15 };
    }

    function dibujar() {
      g.drawImage(fondo, 0, 0);
      if (basura) {
        for (const i of juego.celdasSucias) if (juego.espuma[i]) dibujarAguaSucia(g, i);
        for (const p of juego.papeles) if (!p.quitado) dibujarPapel(g, p);
        const dentro = juego.bolsas.filter((b) => b.dentro).sort((a, b) => a.ordenDentro - b.ordenDentro);
        for (const b of dentro) { const s = slotContenedor(b.ordenDentro); dibujarBolsa(g, { ...b, x: s.x, y: s.y, giro: 0 }, false); }
        const c = D.contenedor; // la tapa, delante de las bolsas de dentro
        g.fillStyle = '#26583a';
        rectRedondeado(g, c.x - 4, c.y + 4, c.ancho + 8, 16, 4);
        g.fill();
        if (juego.llevando >= 0 && juego.enContenedor(juego.bolsas[juego.llevando].x, juego.bolsas[juego.llevando].y)) {
          g.strokeStyle = '#f2c230';
          g.lineWidth = 3;
          rectRedondeado(g, c.x - 4, c.y + 2, c.ancho + 8, c.alto + 2, 6);
          g.stroke();
        }
      } else {
        rehacerPintura();
        g.drawImage(pintura, 0, 0);
        const f = juego.fase;
        for (const i of juego.celdasSucias) {
          if (juego.espuma[i] || ((f === 'enjabonar' || f === 'frotar') && juego.jabon[i] && juego.pasadas[i] < 3)) dibujarEspuma(g, i);
        }
      }
      const p = frotador.pos;
      if (basura && juego.fase === 'bolsas') {
        let mejor = -1;
        let mejorD = D.bolsas.radio * (tactil ? D.tactil : 1);
        if (juego.llevando < 0 && p.visible) {
          juego.bolsas.forEach((b, k) => {
            const d = Math.hypot(b.x - p.x, b.y - p.y);
            if (!b.dentro && d <= mejorD) { mejor = k; mejorD = d; }
          });
        }
        juego.bolsas.forEach((b, k) => { if (!b.dentro) dibujarBolsa(g, b, k === mejor || k === juego.llevando); });
      } else if (basura) {
        for (const b of juego.bolsas) if (!b.dentro) dibujarBolsa(g, b, false);
      }
      if (p.visible && !acabado) {
        const h = juego.herramienta;
        if (h === 'esponja') dibujarEsponja(g, p.x, p.y, p.activa);
        else if (h === 'cepillo') dibujarCepillo(g, p.x, p.y, p.activa);
        else if (h === 'manguera') dibujarManguera(g, p.x, p.y, p.activa);
        else if (h === 'escoba') dibujarEscoba(g, p.x, p.y);
        else dibujarMano(g, p.x, p.y, juego.llevando >= 0);
      }
    }

    // ----- Bucle -----
    const parar = bucle((dt) => {
      if (acabado) return;
      frotador.actualizar(dt);
      juego.avanzar(dt);
      if (juego.fase !== fase) {
        fase = juego.fase;
        pintarPasos();
        if (fase !== 'fin') { textoEstado(); sonido?.efecto('clic'); }
      }
      if (juego.terminado) {
        acabado = true;
        barra.fijar(1);
        estado.textContent = tx.listo;
        dibujar();
        terminar(juego.resultado());
        return;
      }
      barra.fijar(juego.fraccion());
      dibujar();
    });

    return {
      destruir() {
        acabado = true;
        parar();
        frotador.quitar();
        teclas.quitar();
      },
      /** El avance, para retomarlo si se cierra a medias (null si todavía no has empezado). */
      guardar: () => juego.guardar(),
    };
  },
};
