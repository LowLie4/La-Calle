// Minijuego de arreglo «Rueda» (docs/sabotaje.md, 6.4): la furgoneta del proveedor tiene una rueda pinchada. Se cambia en cuatro
// pasos: aflojar las cuatro tuercas en cruz, sacar la rueda pinchada, poner la de repuesto y apretar las tuercas otra vez en cruz.
// No paga dinero, no tiene límite de tiempo y no se puede fallar: lo abre `controlador.abrirArreglo(...)`.
//
// Ratón o dedo: mantener pulsada la tuerca marcada, o arrastrar las ruedas. Teclado: las flechas (o WASD) mueven la mano; Espacio o
// Intro: mantener sobre la tuerca marcada, o coger y soltar una rueda. Cerrar a medias guarda el avance (`guardar`).
// La lógica (fases, tuercas en cruz, ruedas, perfecto, guardado) está en ruedaLogica.js, sin DOM y con tests.
import { T } from '../../../textos.js';
import { el, bucle, crearBarra, crearTeclas, limitar } from '../ayudas.js';
import { crearJuego, DIFICULTAD as D } from './ruedaLogica.js';

const tx = T.sabotaje.rueda;
const TAU = Math.PI * 2;

// ---------- Fondo (se dibuja una sola vez) ----------
function fondo(g) {
  g.fillStyle = '#cfe3ea';
  g.fillRect(0, 0, D.ancho, D.alto);
  // el costado de la furgoneta
  g.fillStyle = '#f2f2ee';
  g.beginPath();
  if (typeof g.roundRect === 'function') g.roundRect(14, 14, 332, 166, 14); else g.rect(14, 14, 332, 166);
  g.fill();
  g.strokeStyle = '#c9c9c2';
  g.lineWidth = 3;
  g.stroke();
  g.fillStyle = '#2f6fa8';
  g.fillRect(14, 150, 332, 12);
  g.fillStyle = '#2f6fa8';
  g.font = 'bold 15px Georgia, serif';
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.fillText('PROVEEDOR · FRESCO A DIARIO', 28, 30);
  g.fillStyle = 'rgba(0,0,0,0.12)';
  g.fillRect(250, 40, 80, 6);
  g.fillRect(250, 52, 60, 6);
  // el hueco de la rueda
  g.fillStyle = '#26282c';
  g.beginPath(); g.arc(D.cubo.x, D.cubo.y, D.cubo.radio + 12, Math.PI, 0); g.lineTo(D.cubo.x + D.cubo.radio + 12, 180); g.lineTo(D.cubo.x - D.cubo.radio - 12, 180); g.closePath(); g.fill();
  // el suelo
  g.fillStyle = '#7b7f86';
  g.fillRect(0, 180, D.ancho, D.alto - 180);
  g.fillStyle = '#9a9ea5';
  g.fillRect(0, 180, D.ancho, 4);
  g.fillStyle = 'rgba(255,255,255,0.35)';
  for (let x = 10; x < D.ancho; x += 54) g.fillRect(x, 228, 26, 3);
}

// ---------- Ruedas y tuercas ----------
/** Una rueda de cara: neumático, llanta y los agujeros de las tuercas. `aplastada`: la pinchada, más ancha que alta y caída. */
function dibujarRueda(g, x, y, r, { aplastada = false, tuercas = false } = {}) {
  g.save();
  g.translate(x, y);
  if (aplastada) { g.translate(0, r * 0.13); g.scale(1.05, 0.82); }
  g.fillStyle = 'rgba(0,0,0,0.25)';
  g.beginPath(); g.ellipse(4, r * 0.95, r * 0.95, r * 0.2, 0, 0, TAU); g.fill();
  g.fillStyle = '#1d1e21';
  g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
  g.strokeStyle = '#33353a';
  g.lineWidth = 3;
  for (let a = 0; a < TAU; a += TAU / 16) { g.beginPath(); g.moveTo(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); g.stroke(); }
  g.fillStyle = '#b9bdc4';
  g.beginPath(); g.arc(0, 0, r * 0.62, 0, TAU); g.fill();
  g.fillStyle = '#9ea3ab';
  g.beginPath(); g.arc(0, 0, r * 0.4, 0, TAU); g.fill();
  g.fillStyle = '#d6d9de';
  g.beginPath(); g.arc(0, 0, r * 0.16, 0, TAU); g.fill();
  if (tuercas) {
    g.fillStyle = '#51555c';
    for (const n of D.tuercas) { g.beginPath(); g.arc((n.x - D.cubo.x) / D.cubo.radio * r, (n.y - D.cubo.y) / D.cubo.radio * r, r * 0.07, 0, TAU); g.fill(); }
  }
  g.restore();
}

function dibujarHexagono(g, x, y, r, giro) {
  g.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = giro + (i * TAU) / 6;
    g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  g.closePath();
}

/** Una tuerca: `suelta` de 0 (apretada) a 1 (suelta, algo salida y más clara). */
function dibujarTuerca(g, n, suelta, hecha) {
  const salida = suelta * 3;
  g.fillStyle = 'rgba(0,0,0,0.35)';
  dibujarHexagono(g, n.x + 1.5 + salida, n.y + 2 + salida, 10.5, 0.3);
  g.fill();
  g.fillStyle = hecha ? '#e8d27a' : suelta > 0.02 ? '#cdd1d7' : '#8f949c';
  dibujarHexagono(g, n.x - salida * 0.4, n.y - salida * 0.4, 10, suelta * TAU * 0.9 + 0.3);
  g.fill();
  g.strokeStyle = '#4a4e55';
  g.lineWidth = 1.6;
  g.stroke();
  g.fillStyle = '#3d4046';
  g.beginPath(); g.arc(n.x - salida * 0.4, n.y - salida * 0.4, 3.6, 0, TAU); g.fill();
}

function dibujarMano(g, x, y, activa, agarrando) {
  g.save();
  g.lineWidth = 3;
  g.strokeStyle = activa || agarrando ? '#f2c230' : 'rgba(40,30,20,0.6)';
  g.fillStyle = activa || agarrando ? 'rgba(242,194,48,0.28)' : 'rgba(255,255,255,0.3)';
  g.beginPath(); g.arc(x, y, agarrando ? 10 : 14, 0, TAU); g.fill(); g.stroke();
  g.restore();
}

// ---------- El minijuego ----------
export default {
  id: 'rueda',
  nombre: 'Rueda',
  icono: '🛞',
  titulo: tx.titulo,
  instrucciones: tx.instrucciones,
  instruccionesTactil: tx.instruccionesTactil,
  variantes: {
    proveedor: { icono: '🛞', titulo: tx.titulo, instrucciones: tx.instrucciones, instruccionesTactil: tx.instruccionesTactil },
  },

  /**
   * contenedor: el área del diálogo. opciones: { terminar('bien' | 'perfecto'), tactil, semilla, progreso (lo guardado), sonido }.
   * Devuelve { destruir(), guardar() → avance o null }.
   */
  iniciar(contenedor, { terminar, tactil = false, semilla = 0, progreso = null, sonido = null } = {}) {
    const juego = crearJuego({ semilla, tactil, progreso });
    const caja = el('div', 'mj-rueda');
    const pasos = el('ol', 'mj-fases');
    pasos.setAttribute('aria-label', tx.pasos);
    const pastillas = juego.fases.map((id, k) => {
      const li = el('li', 'mj-fase', `${k + 1}. ${tx.fases[id].nombre}`);
      pasos.append(li);
      return li;
    });
    const barra = crearBarra();
    const lienzo = el('canvas', 'mj-lienzo mj-lienzo-rueda');
    lienzo.width = D.ancho;
    lienzo.height = D.alto;
    lienzo.setAttribute('aria-label', tx.lienzo);
    lienzo.style.touchAction = 'none';
    const estado = el('p', 'mj-estado');
    estado.setAttribute('role', 'status');
    caja.append(pasos, barra.el, lienzo, estado);
    contenedor.append(caja);
    const g = lienzo.getContext('2d');
    const bg = el('canvas');
    bg.width = D.ancho;
    bg.height = D.alto;
    fondo(bg.getContext('2d'));

    let acabado = false;
    let fase = juego.fase;
    let reloj = 0;
    let ultimoSonido = -1;
    const pos = { x: D.cubo.x + 40, y: D.cubo.y + 70, visible: !tactil };
    let puntero = null; // id del puntero que mantiene pulsado
    let teclaPulsada = false; // Espacio o Intro mantenidos

    function textoEstado(inicio = false) {
      const f = tx.fases[fase];
      if (!f) return;
      estado.textContent = `${inicio && juego.retomado ? `${tx.seguimos} ` : ''}${tx.paso(juego.indiceFase + 1, juego.fases.length, f.nombre)}. ${f.ayuda}`;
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

    // ----- Entrada -----
    const aLienzo = (ev) => {
      const r = lienzo.getBoundingClientRect();
      return { x: limitar(((ev.clientX - r.left) * D.ancho) / Math.max(1, r.width), 0, D.ancho), y: limitar(((ev.clientY - r.top) * D.alto) / Math.max(1, r.height), 0, D.alto) };
    };
    function avisarAccion(r) {
      if (r === 'coger') sonido?.efecto('clic');
      else if (r === 'quitada' || r === 'puesta') sonido?.efecto('bolsa');
      else if (r === 'orden') { sonido?.efecto('clic'); estado.textContent = tx.enCruz; }
    }
    lienzo.addEventListener('pointerdown', (ev) => {
      if (acabado || puntero !== null) return;
      puntero = ev.pointerId;
      try { lienzo.setPointerCapture(ev.pointerId); } catch { /* puntero ya liberado */ }
      const p = aLienzo(ev);
      pos.x = p.x; pos.y = p.y; pos.visible = true;
      avisarAccion(juego.presionar(p.x, p.y));
      ev.preventDefault();
    });
    lienzo.addEventListener('pointermove', (ev) => {
      const p = aLienzo(ev);
      if (puntero === null) { if (ev.pointerType === 'mouse') { pos.x = p.x; pos.y = p.y; pos.visible = true; } return; }
      if (ev.pointerId !== puntero) return;
      pos.x = p.x; pos.y = p.y;
      juego.mover(p.x, p.y);
    });
    const soltar = (ev) => {
      if (ev.pointerId !== puntero) return;
      puntero = null;
      avisarAccion(juego.soltar(pos.x, pos.y));
    };
    lienzo.addEventListener('pointerup', soltar);
    lienzo.addEventListener('pointercancel', soltar);
    const teclas = crearTeclas();

    // ----- Dibujo -----
    const deTuercas = () => fase === 'aflojar' || fase === 'apretar';

    /** Cuánto de sueltas están las tuercas, de 0 (apretadas) a 1 (sueltas): sale del progreso de la fase. */
    function sueltaDe(k) {
      const pos0 = juego.cruz.indexOf(k);
      const hecha = pos0 < juego.hechas;
      const parcial = pos0 === juego.hechas ? juego.giro[k] : 0;
      const avance = hecha ? 1 : parcial;
      return fase === 'aflojar' ? avance : fase === 'apretar' ? 1 - avance : 0;
    }

    function dibujar() {
      g.drawImage(bg, 0, 0);
      const c = D.cubo;
      // el cubo con los espárragos, siempre
      g.fillStyle = '#6e737b';
      g.beginPath(); g.arc(c.x, c.y, 30, 0, TAU); g.fill();
      g.fillStyle = '#51555c';
      for (const n of D.tuercas) { g.beginPath(); g.arc(n.x, n.y, 3, 0, TAU); g.fill(); }
      // rueda pinchada
      if (!juego.pinchada.fuera) {
        const p = juego.pinchada;
        dibujarRueda(g, p.x, p.y, c.radio, { aplastada: true, tuercas: true });
      } else {
        dibujarRueda(g, juego.pinchada.x, juego.pinchada.y, D.radioRueda * 0.85, { aplastada: true });
      }
      // rueda de repuesto
      const rp = juego.repuesto;
      if (rp.puesto) dibujarRueda(g, c.x, c.y, c.radio, { tuercas: true });
      else dibujarRueda(g, rp.x, rp.y, juego.llevando === 'repuesto' ? 52 : D.radioRueda);
      // tuercas
      if (deTuercas()) {
        D.tuercas.forEach((n, k) => dibujarTuerca(g, n, sueltaDe(k), juego.cruz.indexOf(k) < juego.hechas));
        const actual = juego.actual;
        D.tuercas.forEach((n, k) => {
          const orden = juego.cruz.indexOf(k) + 1;
          const hecha = orden <= juego.hechas;
          if (hecha) return;
          const esActual = k === actual;
          g.fillStyle = esActual ? '#f2c230' : 'rgba(255,255,255,0.85)';
          g.strokeStyle = esActual ? '#8a6a00' : '#555';
          g.lineWidth = 1.5;
          g.beginPath(); g.arc(n.x, n.y - 21, 7.5, 0, TAU); g.fill(); g.stroke();
          g.fillStyle = '#222';
          g.font = 'bold 10px sans-serif';
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText(String(orden), n.x, n.y - 20.5);
          if (esActual) {
            g.strokeStyle = `rgba(242,194,48,${(0.65 + 0.35 * Math.sin(reloj * 6)).toFixed(2)})`;
            g.lineWidth = 3;
            g.beginPath(); g.arc(n.x, n.y, 17 + Math.sin(reloj * 6) * 1.5, 0, TAU); g.stroke();
            if (juego.giro[k] > 0) {
              g.strokeStyle = '#3aa655';
              g.lineWidth = 4;
              g.beginPath(); g.arc(n.x, n.y, 22, -Math.PI / 2, -Math.PI / 2 + TAU * juego.giro[k]); g.stroke();
            }
          }
        });
      } else if (fase === 'quitar' && !juego.pinchada.fuera) {
        // una flecha que enseña hacia dónde llevar la rueda
        g.strokeStyle = 'rgba(242,194,48,0.9)';
        g.lineWidth = 4;
        g.setLineDash([8, 6]);
        g.beginPath(); g.moveTo(c.x - c.radio - 4, c.y + 6); g.lineTo(D.suelo.x + 30, D.suelo.y - 20); g.stroke();
        g.setLineDash([]);
      } else if (fase === 'poner' && !rp.puesto) {
        g.strokeStyle = 'rgba(242,194,48,0.9)';
        g.lineWidth = 4;
        g.setLineDash([8, 6]);
        g.beginPath(); g.moveTo(D.repuesto.x - 36, D.repuesto.y - 24); g.lineTo(c.x + c.radio * 0.7, c.y + 40); g.stroke();
        g.setLineDash([]);
        g.beginPath(); g.arc(c.x, c.y, D.distanciaPoner, 0, TAU); g.stroke();
      }
      if (pos.visible && !acabado) dibujarMano(g, pos.x, pos.y, juego.sosteniendo, juego.llevando !== null);
    }

    // ----- Bucle -----
    const parar = bucle((dt) => {
      if (acabado) return;
      reloj += dt;
      // teclado: mover la mano con las flechas y pulsar con Espacio o Intro
      const dx = (teclas.pulsada('ArrowRight', 'd') ? 1 : 0) - (teclas.pulsada('ArrowLeft', 'a') ? 1 : 0);
      const dy = (teclas.pulsada('ArrowDown', 's') ? 1 : 0) - (teclas.pulsada('ArrowUp', 'w') ? 1 : 0);
      if (dx !== 0 || dy !== 0) {
        const n = Math.hypot(dx, dy);
        pos.visible = true;
        pos.x = limitar(pos.x + (dx / n) * 170 * dt, 0, D.ancho);
        pos.y = limitar(pos.y + (dy / n) * 170 * dt, 0, D.alto);
        if (juego.llevando) juego.mover(pos.x, pos.y);
      }
      const pulsando = teclas.pulsada(' ', 'Enter');
      if (pulsando && !teclaPulsada) {
        teclaPulsada = true;
        pos.visible = true;
        if (juego.llevando) avisarAccion(juego.soltar(pos.x, pos.y));
        else avisarAccion(juego.presionar(pos.x, pos.y, D.teclado));
      } else if (!pulsando && teclaPulsada) {
        teclaPulsada = false;
        if (deTuercas()) avisarAccion(juego.soltar(pos.x, pos.y));
      }
      if (puntero !== null || teclaPulsada) {
        if (juego.mantener(pos.x, pos.y, dt, puntero !== null ? 1 : D.teclado) && reloj - ultimoSonido > 0.3) {
          ultimoSonido = reloj;
          sonido?.efecto('tuerca');
        }
      }
      juego.avanzar(dt);
      if (juego.fase !== fase) {
        fase = juego.fase;
        pintarPasos();
        if (fase !== 'fin') { textoEstado(); sonido?.efecto('enchufe'); }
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
        teclas.quitar();
      },
      /** El avance, para retomarlo si se cierra a medias (null si todavía no has empezado). */
      guardar: () => juego.guardar(),
    };
  },
};
