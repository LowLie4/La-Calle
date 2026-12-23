// Minijuego de arreglo «Espantar» (docs/sabotaje.md, 6.4): espantar las moscas del bote (variante `moscas`) o las palomas que
// se han comido el pan de la terraza (variante `palomas`). No paga dinero, no tiene límite de tiempo y no se puede fallar:
// lo abre `controlador.abrirArreglo(...)` desde el aviso de la broma.
//
// Ratón o dedo: tocar las moscas (matamoscas); con las palomas, arrastrar la escoba junto a ellas. Teclado: las flechas (o WASD)
// mueven el útil y Espacio o Intro dan un manotazo (o un escobazo fuerte). Cerrar a medias guarda el avance (`guardar`).
// La lógica (bichos, tiempo, perfecto, guardado) está en espantarLogica.js, sin DOM y con tests.
import { T } from '../../../textos.js';
import { el, bucle, crearBarra, crearFrotador, crearTeclas, limitar } from '../ayudas.js';
import { crearJuego, DIFICULTAD as D } from './espantarLogica.js';

const tx = T.sabotaje.espantar;

// ---------- Fondos (se dibujan una sola vez) ----------
function fondoMoscas(g) {
  g.fillStyle = '#ead9b9';
  g.fillRect(0, 0, D.ancho, D.alto);
  g.fillStyle = '#b98d5c'; // suelo de madera
  g.fillRect(0, 84, D.ancho, D.alto - 84);
  g.fillStyle = 'rgba(0,0,0,0.08)';
  for (let x = 0; x < D.ancho; x += 26) g.fillRect(x, 84, 2, D.alto - 84);
  g.fillStyle = 'rgba(0,0,0,0.12)';
  g.fillRect(0, 82, D.ancho, 4);
  // ventana
  g.fillStyle = '#7a4f2e';
  g.fillRect(250, 14, 78, 54);
  g.fillStyle = '#bcd6e6';
  g.fillRect(255, 19, 68, 44);
  g.fillStyle = '#7a4f2e';
  g.fillRect(287, 19, 4, 44);
  // mesa con mantel de cuadros
  g.fillStyle = '#f7f1e4';
  g.fillRect(46, 86, 268, 120);
  g.fillStyle = 'rgba(200,70,60,0.28)';
  for (let y = 86; y < 206; y += 20) for (let x = 46; x < 314; x += 20) if (((x - 46) / 20 + (y - 86) / 20) % 2 === 0) g.fillRect(x, y, 20, 20);
  g.fillStyle = 'rgba(0,0,0,0.18)';
  g.fillRect(46, 206, 268, 6);
  // platos, comida y vaso
  for (const [x, y] of [[112, 142], [248, 150], [180, 114]]) {
    g.fillStyle = '#ffffff';
    g.beginPath(); g.ellipse(x, y, 30, 17, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#d6cdb8';
    g.lineWidth = 2;
    g.stroke();
    g.fillStyle = '#e8c06a';
    g.beginPath(); g.ellipse(x, y - 2, 14, 8, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#b6532e';
    g.beginPath(); g.arc(x + 6, y - 5, 4, 0, Math.PI * 2); g.fill();
  }
  g.fillStyle = 'rgba(150,200,230,0.7)';
  g.fillRect(190, 160, 14, 24);
  g.strokeStyle = '#6f95ad';
  g.lineWidth = 2;
  g.strokeRect(190, 160, 14, 24);
}

function fondoTerraza(g) {
  g.fillStyle = '#bdb7a8';
  g.fillRect(0, 0, D.ancho, D.alto);
  const t = 30; // baldosas
  for (let y = 0; y < D.alto; y += t) {
    for (let x = 0; x < D.ancho; x += t) {
      g.fillStyle = ((x / t + y / t) & 1) ? '#b3ad9e' : '#c4beb0';
      g.fillRect(x, y, t, t);
    }
  }
  // la fachada del local, arriba
  g.fillStyle = '#dcc6a0';
  g.fillRect(0, 0, D.ancho, 48);
  g.fillStyle = '#5a3a22';
  g.fillRect(0, 44, D.ancho, 8);
  g.fillStyle = '#bcd6e6';
  g.fillRect(24, 10, 120, 30);
  g.fillRect(216, 10, 120, 30);
  // sombrillas vistas desde arriba (sombra) y mesas
  for (const [x, y] of [[70, 108], [180, 96], [290, 112]]) {
    g.fillStyle = 'rgba(0,0,0,0.10)';
    g.beginPath(); g.arc(x, y, 38, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#e8dfc9';
    g.beginPath(); g.arc(x, y, 14, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#8a6a44';
    g.lineWidth = 3;
    g.stroke();
  }
  // el pan que han tirado
  g.fillStyle = '#e1c58a';
  for (let i = 0; i < 26; i++) {
    const x = 20 + ((i * 97) % 320);
    const y = 70 + ((i * 53) % 150);
    g.beginPath(); g.arc(x, y, 1.8 + (i % 3) * 0.6, 0, Math.PI * 2); g.fill();
  }
}

// ---------- Bichos ----------
function dibujarMosca(g, b, t) {
  g.save();
  g.translate(b.x, b.y);
  g.rotate(b.ang);
  const aleteo = b.posada > 0 ? 0.35 : 0.55 + 0.45 * Math.sin(t * 70 + b.fase);
  g.fillStyle = `rgba(210,225,235,${aleteo.toFixed(2)})`;
  g.beginPath(); g.ellipse(-1, -4.5, 5.5, 2.6, -0.5, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(-1, 4.5, 5.5, 2.6, 0.5, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#242424';
  g.beginPath(); g.ellipse(0, 0, 6.5, 3.8, 0, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.arc(6, 0, 3, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#c0392b';
  g.beginPath(); g.arc(7.6, -1.4, 1, 0, Math.PI * 2); g.arc(7.6, 1.4, 1, 0, Math.PI * 2); g.fill();
  g.restore();
}

function dibujarPaloma(g, b, t) {
  const v = b.vuelo / D.palomas.vuelo; // 0..1 mientras se va volando
  const vuelo = b.vuela ? Math.min(1, v) : 0;
  g.save();
  g.globalAlpha = 1 - vuelo * 0.85;
  const x = b.x + Math.cos(b.ang) * vuelo * 70;
  const y = b.y - vuelo * 70 + Math.sin(b.ang) * vuelo * 30;
  g.translate(x, y);
  g.scale(b.mira * (1 + vuelo * 0.5), 1 + vuelo * 0.5);
  g.fillStyle = 'rgba(0,0,0,0.16)';
  g.beginPath(); g.ellipse(0, 11 + vuelo * 40, 12, 4, 0, 0, Math.PI * 2); g.fill();
  const pico = !b.vuela && b.anda <= 0 ? Math.max(0, Math.sin(t * 9 + b.k * 2)) * 4 : 0; // picotea cuando está parada
  g.fillStyle = '#8c929c'; // cuerpo
  g.beginPath(); g.ellipse(0, 2, 13, 8.5, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#6c727c'; // ala
  if (b.vuela) {
    const a = Math.sin(t * 30 + b.k) * 7;
    g.beginPath(); g.ellipse(-2, -6 - a, 9, 4.5, -0.6, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(-2, 9 + a, 9, 4.5, 0.6, 0, Math.PI * 2); g.fill();
  } else {
    g.beginPath(); g.ellipse(-3, 2, 8, 5, 0, 0, Math.PI * 2); g.fill();
  }
  g.fillStyle = '#4f7f78'; // cuello verdoso
  g.beginPath(); g.ellipse(9, -3 + pico, 4.5, 5, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#8c929c'; // cabeza
  g.beginPath(); g.arc(11.5, -7 + pico, 4.6, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#e0952a'; // pico
  g.beginPath(); g.moveTo(15.5, -8 + pico); g.lineTo(20, -6.5 + pico); g.lineTo(15.5, -5.5 + pico); g.closePath(); g.fill();
  g.fillStyle = '#111';
  g.beginPath(); g.arc(12.8, -8.2 + pico, 1, 0, Math.PI * 2); g.fill();
  g.restore();
}

// ---------- Útiles ----------
function dibujarMatamoscas(g, x, y, activa) {
  g.save();
  g.translate(x, y);
  g.rotate(-0.6);
  g.strokeStyle = '#7a4a24';
  g.lineWidth = 5;
  g.lineCap = 'round';
  g.beginPath(); g.moveTo(0, 14); g.lineTo(0, 54); g.stroke();
  g.fillStyle = activa ? '#e4572e' : '#f08a5d';
  g.strokeStyle = '#8a3a1c';
  g.lineWidth = 2;
  g.beginPath(); g.rect(-14, -15, 28, 30); g.fill(); g.stroke();
  g.fillStyle = 'rgba(0,0,0,0.18)';
  for (let i = -10; i <= 10; i += 5) for (let j = -11; j <= 11; j += 5) g.fillRect(i, j, 2, 2);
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

// ---------- El minijuego ----------
export default {
  id: 'espantar',
  nombre: 'Espantar',
  icono: '🪰',
  titulo: tx.titulo.moscas,
  instrucciones: tx.instrucciones.moscas,
  instruccionesTactil: tx.instruccionesTactil.moscas,
  variantes: {
    moscas: { icono: '🪰', titulo: tx.titulo.moscas, instrucciones: tx.instrucciones.moscas, instruccionesTactil: tx.instruccionesTactil.moscas },
    palomas: { icono: '🐦', titulo: tx.titulo.palomas, instrucciones: tx.instrucciones.palomas, instruccionesTactil: tx.instruccionesTactil.palomas },
  },

  /**
   * contenedor: el área del diálogo. opciones: { terminar('bien' | 'perfecto'), tactil, variante, semilla, progreso (lo guardado),
   * sonido }. Devuelve { destruir(), guardar() → avance o null }.
   */
  iniciar(contenedor, { terminar, tactil = false, variante = 'moscas', semilla = 0, progreso = null, sonido = null } = {}) {
    const juego = crearJuego({ variante, semilla, tactil, progreso });
    const palomas = juego.variante === 'palomas';
    const caja = el('div', 'mj-espantar');
    const barra = crearBarra();
    const lienzo = el('canvas', 'mj-lienzo mj-lienzo-espantar');
    lienzo.width = D.ancho;
    lienzo.height = D.alto;
    lienzo.setAttribute('aria-label', palomas ? tx.lienzo.palomas : tx.lienzo.moscas);
    const estado = el('p', 'mj-estado');
    estado.setAttribute('role', 'status');
    caja.append(barra.el, lienzo, estado);
    contenedor.append(caja);
    const g = lienzo.getContext('2d');

    const fondo = el('canvas');
    fondo.width = D.ancho;
    fondo.height = D.alto;
    (palomas ? fondoTerraza : fondoMoscas)(fondo.getContext('2d'));

    let acabado = false;
    let restantes = -1;
    let reloj = 0; // segundos de animación (no del juego)
    const marcas = []; // manchitas de las moscas aplastadas y plumas: { x, y, vida }

    function textoEstado(inicio = false) {
      const n = juego.quedan;
      restantes = n;
      estado.textContent = `${inicio && juego.retomado ? `${tx.seguimos} ` : ''}${palomas ? tx.quedanPalomas(n) : tx.quedanMoscas(n)} ${tx.ayuda[juego.variante]}`.trim();
    }
    textoEstado(true);
    if (!palomas) sonido?.efecto('zumbido');

    // ----- Entrada: ratón, dedo y teclado -----
    const frotador = crearFrotador({
      lienzo, ancho: D.ancho, alto: D.alto, velocidadTeclas: 180,
      alFrotar(x, y, paso) {
        if (acabado || !palomas) return;
        if (juego.barrer(x, y, paso) > 0) sonido?.efecto('aleteo');
      },
    });
    frotador.pos.visible = !tactil; // con teclado o ratón se ve el útil desde el principio
    const aLienzo = (ev) => {
      const r = lienzo.getBoundingClientRect();
      return { x: limitar(((ev.clientX - r.left) * D.ancho) / Math.max(1, r.width), 0, D.ancho), y: limitar(((ev.clientY - r.top) * D.alto) / Math.max(1, r.height), 0, D.alto) };
    };
    function manotazo(x, y, escala = 1) {
      const muertas = juego.golpear(x, y, escala);
      sonido?.efecto('manotazo');
      marcas.push({ x, y, vida: 0.5, mancha: muertas > 0 });
    }
    function escobazo(x, y, escala) {
      if (juego.asustar(x, y, D.palomas.golpe * (escala === 1 ? 0.6 : 1), escala) > 0) sonido?.efecto('aleteo'); else sonido?.efecto('papel');
    }
    lienzo.addEventListener('pointerdown', (ev) => {
      if (acabado) return;
      const p = aLienzo(ev);
      if (palomas) escobazo(p.x, p.y, 1); else manotazo(p.x, p.y);
    });
    const teclas = crearTeclas((k) => {
      if (acabado || (k !== ' ' && k !== 'Enter')) return;
      const { x, y } = frotador.pos;
      if (palomas) escobazo(x, y, D.golpe); else manotazo(x, y, D.golpe);
    });

    // ----- Dibujo -----
    function dibujar() {
      g.drawImage(fondo, 0, 0);
      for (const m of marcas) {
        if (!m.mancha) {
          g.strokeStyle = `rgba(80,60,40,${(m.vida * 1.4).toFixed(2)})`;
          g.lineWidth = 2;
          g.beginPath(); g.arc(m.x, m.y, 10 + (0.5 - m.vida) * 14, 0, Math.PI * 2); g.stroke();
        } else {
          g.fillStyle = `rgba(36,36,36,${Math.min(0.55, m.vida).toFixed(2)})`;
          g.beginPath(); g.ellipse(m.x, m.y, 7, 4.5, 0.4, 0, Math.PI * 2); g.fill();
        }
      }
      if (palomas) {
        for (const b of [...juego.bichos].sort((a, c) => a.y - c.y)) if (!b.vuela || b.vuelo < D.palomas.vuelo) dibujarPaloma(g, b, reloj);
      } else {
        for (const b of juego.bichos) if (b.viva) dibujarMosca(g, b, reloj);
      }
      const p = frotador.pos;
      if (p.visible && !acabado) {
        if (palomas) dibujarEscoba(g, p.x, p.y); else dibujarMatamoscas(g, p.x, p.y, p.activa);
      }
    }

    // ----- Bucle -----
    const parar = bucle((dt) => {
      if (acabado) return;
      reloj += dt;
      for (let i = marcas.length - 1; i >= 0; i--) { marcas[i].vida -= dt; if (marcas[i].vida <= 0) marcas.splice(i, 1); }
      frotador.actualizar(dt);
      juego.avanzar(dt);
      if (juego.quedan !== restantes) textoEstado();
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
