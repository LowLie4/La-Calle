// Minijuego «Lavaplatos»: frotar con la esponja dos platos llenos de suciedad antes de que se acabe el tiempo.
// Ratón o dedo: arrastrar sobre el plato. Teclado: flechas (o WASD) para mover la esponja, que frota al moverse.
import { el, azar, bucle, crearBarra, crearFrotador } from './ayudas.js';

const ANCHO = 320;
const ALTO = 220;
const CX = 160;
const CY = 112;
const R = 92; // radio del plato
const CELDA = 11.5;
const TIEMPO = 24; // segundos para los dos platos
const PERFECTO_CON = 9; // «perfecto» si al terminar sobran al menos tantos segundos
const PLATOS = 2;

/** Celdas de suciedad de un plato: manchas redondas repartidas al azar dentro del plato. */
function nuevoPlato() {
  const manchas = Array.from({ length: 6 }, () => {
    const a = azar(0, Math.PI * 2);
    const d = azar(0, R * 0.6);
    return { x: CX + Math.cos(a) * d, y: CY + Math.sin(a) * d, r: azar(22, 40) };
  });
  const celdas = [];
  for (let y = CY - R; y <= CY + R; y += CELDA) {
    for (let x = CX - R; x <= CX + R; x += CELDA) {
      const px = x + CELDA / 2;
      const py = y + CELDA / 2;
      if (Math.hypot(px - CX, py - CY) > R - 5) continue;
      const sucia = manchas.some((m) => Math.hypot(px - m.x, py - m.y) < m.r);
      celdas.push({ x: px + azar(-2, 2), y: py + azar(-2, 2), r: azar(5.5, 8), s: sucia ? 1 : 0 });
    }
  }
  const total = celdas.reduce((t, c) => t + c.s, 0);
  return { celdas, total: Math.max(1, total) };
}

export default {
  id: 'lavaplatos',
  nombre: 'Lavaplatos',
  icono: '🧽',
  titulo: 'El friegaplatos necesita ayuda',
  aviso: 'El friegaplatos necesita ayuda',
  ayudaste: 'Ayudaste al friegaplatos',
  instrucciones: 'Frota los platos con la esponja hasta que queden relucientes: arrastra con el ratón o las flechas.',
  instruccionesTactil: 'Frota los platos con la esponja hasta que queden relucientes: arrastra el dedo sobre ellos.',
  ancla: 'fregadero',

  iniciar(contenedor, { terminar }) {
    const caja = el('div', 'mj-lavaplatos');
    const barra = crearBarra();
    const estado = el('p', 'mj-estado', 'Plato 1 de 2');
    const lienzo = el('canvas', 'mj-lienzo');
    lienzo.width = ANCHO;
    lienzo.height = ALTO;
    lienzo.setAttribute('aria-label', 'Plato sucio: frótalo con la esponja');
    caja.append(barra.el, lienzo, estado);
    contenedor.append(caja);
    const g = lienzo.getContext('2d');

    let plato = nuevoPlato();
    let numero = 1;
    let tiempo = TIEMPO;
    let empezado = false;
    let brillo = 0; // segundos de destello entre un plato y el siguiente
    let acabado = false;
    const burbujas = []; // { x, y, r, vida }

    const frotador = crearFrotador({
      lienzo, ancho: ANCHO, alto: ALTO,
      alFrotar(x, y, paso) {
        if (acabado || brillo > 0) return;
        empezado = true;
        for (const c of plato.celdas) {
          if (c.s <= 0) continue;
          if (Math.hypot(c.x - x, c.y - y) < 24) c.s = Math.max(0, c.s - paso * 0.032);
        }
        if (burbujas.length < 70 && Math.random() < 0.55) burbujas.push({ x: x + azar(-14, 14), y: y + azar(-10, 10), r: azar(3, 8), vida: azar(0.5, 1) });
      },
    });

    const restante = () => plato.celdas.reduce((t, c) => t + c.s, 0);

    function dibujar() {
      g.clearRect(0, 0, ANCHO, ALTO);
      // fregadero con agua
      g.fillStyle = '#bcd8e3';
      g.fillRect(0, 0, ANCHO, ALTO);
      g.fillStyle = 'rgba(255,255,255,0.35)';
      for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(30 + i * 56, 24 + (i % 2) * 150, 14 + (i % 3) * 5, 0, Math.PI * 2); g.fill(); }
      // plato
      g.fillStyle = '#fbfbf7';
      g.strokeStyle = '#9fb0ba';
      g.lineWidth = 4;
      g.beginPath(); g.arc(CX, CY, R, 0, Math.PI * 2); g.fill(); g.stroke();
      g.fillStyle = '#eef3f5';
      g.lineWidth = 2;
      g.beginPath(); g.arc(CX, CY, R * 0.68, 0, Math.PI * 2); g.fill(); g.stroke();
      // suciedad
      for (const c of plato.celdas) {
        if (c.s <= 0.02) continue;
        g.fillStyle = `rgba(112, 72, 30, ${0.3 + 0.62 * c.s})`;
        g.beginPath(); g.arc(c.x, c.y, c.r * (0.55 + 0.45 * c.s), 0, Math.PI * 2); g.fill();
      }
      // destello al terminar un plato
      if (brillo > 0) {
        g.fillStyle = `rgba(255,255,255,${Math.min(0.7, brillo)})`;
        g.beginPath(); g.arc(CX, CY, R, 0, Math.PI * 2); g.fill();
        g.font = '44px system-ui, "Apple Color Emoji", "Noto Color Emoji", sans-serif';
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText('✨', CX - 40, CY - 30); g.fillText('✨', CX + 44, CY + 20);
      }
      // burbujas
      for (const b of burbujas) {
        g.fillStyle = `rgba(255,255,255,${Math.min(0.85, b.vida)})`;
        g.strokeStyle = 'rgba(120,170,200,0.7)';
        g.lineWidth = 1;
        g.beginPath(); g.arc(b.x, b.y, b.r, 0, Math.PI * 2); g.fill(); g.stroke();
      }
      // esponja
      const p = frotador.pos;
      if (p.visible) {
        g.save();
        g.translate(p.x, p.y);
        g.rotate(-0.25);
        g.fillStyle = '#f2c230';
        g.strokeStyle = '#a77f12';
        g.lineWidth = 2;
        g.beginPath(); g.roundRect(-26, -16, 52, 32, 8); g.fill(); g.stroke();
        g.fillStyle = '#3f9d5a';
        g.beginPath(); g.roundRect(-26, 6, 52, 10, [0, 0, 8, 8]); g.fill();
        g.fillStyle = 'rgba(167,127,18,0.55)';
        for (const [x, y] of [[-14, -6], [2, -9], [14, -2], [-4, 0], [10, -11]]) { g.beginPath(); g.arc(x, y, 2.4, 0, Math.PI * 2); g.fill(); }
        g.restore();
      }
    }

    const parar = bucle((dt) => {
      if (acabado) return;
      frotador.actualizar(dt);
      for (let i = burbujas.length - 1; i >= 0; i--) {
        burbujas[i].vida -= dt;
        burbujas[i].y -= 14 * dt;
        if (burbujas[i].vida <= 0) burbujas.splice(i, 1);
      }
      if (brillo > 0) {
        brillo -= dt;
        if (brillo <= 0) { plato = nuevoPlato(); estado.textContent = `Plato ${numero} de ${PLATOS}`; }
      } else {
        if (empezado) tiempo -= dt;
        if (restante() <= plato.total * 0.04) { // plato limpio
          if (numero >= PLATOS) {
            acabado = true;
            dibujar();
            terminar(tiempo >= PERFECTO_CON ? 'perfecto' : 'bien');
            return;
          }
          numero += 1;
          brillo = 0.7;
          estado.textContent = '¡Reluciente!';
        } else if (tiempo <= 0) {
          acabado = true;
          dibujar();
          terminar('fallo');
          return;
        }
      }
      barra.fijar(tiempo / TIEMPO);
      dibujar();
    });

    return { destruir() { parar(); frotador.quitar(); } };
  },
};
