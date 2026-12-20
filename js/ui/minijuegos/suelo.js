// Minijuego «Suelo»: pasar la fregona por encima de las manchas hasta dejarlas limpias, antes de que se acabe el tiempo.
// Ratón o dedo: arrastrar. Teclado: flechas (o WASD) para mover la fregona.
import { el, azar, bucle, crearBarra, crearFrotador } from './ayudas.js';

const ANCHO = 320;
const ALTO = 220;
const TIEMPO = 22;
const PERFECTO_CON = 9;

/** Entre 4 y 5 manchas separadas entre sí. */
function nuevasManchas() {
  const n = Math.random() < 0.5 ? 4 : 5;
  const manchas = [];
  for (let intento = 0; manchas.length < n && intento < 400; intento++) {
    const r = azar(24, 32);
    const x = azar(r + 14, ANCHO - r - 14);
    const y = azar(r + 14, ALTO - r - 14);
    if (manchas.some((m) => Math.hypot(m.x - x, m.y - y) < m.r + r + 8)) continue;
    // lóbulos para que la mancha no sea un círculo perfecto
    const lobulos = Array.from({ length: 6 }, (_, i) => ({ a: (i / 6) * Math.PI * 2 + azar(-0.3, 0.3), d: azar(0.35, 0.7) * r, r: azar(0.45, 0.7) * r }));
    manchas.push({ x, y, r, s: 1, lobulos });
  }
  return manchas;
}

export default {
  id: 'suelo',
  nombre: 'Suelo',
  icono: '🧹',
  titulo: 'Hay que fregar el suelo',
  aviso: 'Hay una mancha en el suelo',
  ayudaste: 'Dejaste el suelo reluciente',
  instrucciones: 'Pasa la fregona por encima de las manchas hasta que desaparezcan: arrastra con el ratón o usa las flechas.',
  instruccionesTactil: 'Pasa la fregona por encima de las manchas hasta que desaparezcan: arrastra el dedo.',
  ancla: 'suelo',

  iniciar(contenedor, { terminar }) {
    const caja = el('div', 'mj-suelo');
    const barra = crearBarra();
    const estado = el('p', 'mj-estado');
    const lienzo = el('canvas', 'mj-lienzo');
    lienzo.width = ANCHO;
    lienzo.height = ALTO;
    lienzo.setAttribute('aria-label', 'Suelo con manchas: pasa la fregona');
    caja.append(barra.el, lienzo, estado);
    contenedor.append(caja);
    const g = lienzo.getContext('2d');

    const manchas = nuevasManchas();
    const rastro = []; // marcas de fregona mojada { x, y, vida }
    let tiempo = TIEMPO;
    let empezado = false;
    let acabado = false;
    const faltan = () => manchas.filter((m) => m.s > 0).length;
    estado.textContent = `Manchas: ${faltan()}`;

    const frotador = crearFrotador({
      lienzo, ancho: ANCHO, alto: ALTO,
      alFrotar(x, y, paso) {
        if (acabado) return;
        empezado = true;
        if (rastro.length < 120 && Math.random() < 0.5) rastro.push({ x, y, vida: 1.2 });
        for (const m of manchas) {
          if (m.s <= 0) continue;
          if (Math.hypot(m.x - x, m.y - y) < m.r + 12) m.s = Math.max(0, m.s - paso * 0.02);
        }
      },
    });

    function dibujar() {
      // suelo de baldosas
      const t = 40;
      for (let y = 0; y < ALTO; y += t) {
        for (let x = 0; x < ANCHO; x += t) {
          g.fillStyle = ((x / t + y / t) & 1) ? '#d9c9a8' : '#e6d8ba';
          g.fillRect(x, y, t, t);
        }
      }
      // manchas
      for (const m of manchas) {
        if (m.s <= 0) continue;
        g.fillStyle = `rgba(92, 60, 28, ${0.25 + 0.6 * m.s})`;
        for (const l of m.lobulos) {
          g.beginPath();
          g.arc(m.x + Math.cos(l.a) * l.d * m.s, m.y + Math.sin(l.a) * l.d * m.s, l.r * (0.5 + 0.5 * m.s), 0, Math.PI * 2);
          g.fill();
        }
        g.beginPath(); g.arc(m.x, m.y, m.r * 0.6 * (0.4 + 0.6 * m.s), 0, Math.PI * 2); g.fill();
      }
      // huella mojada
      for (const r of rastro) {
        g.fillStyle = `rgba(150, 200, 230, ${Math.min(0.45, r.vida * 0.4)})`;
        g.beginPath(); g.arc(r.x, r.y, 10, 0, Math.PI * 2); g.fill();
      }
      // fregona
      const p = frotador.pos;
      if (p.visible) {
        g.save();
        g.translate(p.x, p.y);
        g.strokeStyle = '#8a5a3b';
        g.lineWidth = 5;
        g.lineCap = 'round';
        g.beginPath(); g.moveTo(26, -70); g.lineTo(2, -4); g.stroke();
        g.fillStyle = '#e8e8e2';
        g.strokeStyle = '#9a9a92';
        g.lineWidth = 1.5;
        for (let i = -18; i <= 18; i += 6) { g.beginPath(); g.roundRect(i - 3, -3, 6, 20 + ((i / 6) & 1) * 3, 3); g.fill(); g.stroke(); }
        g.fillStyle = '#5b8fb9';
        g.beginPath(); g.roundRect(-22, -8, 44, 8, 3); g.fill();
        g.restore();
      }
    }

    const parar = bucle((dt) => {
      if (acabado) return;
      frotador.actualizar(dt);
      for (let i = rastro.length - 1; i >= 0; i--) { rastro[i].vida -= dt; if (rastro[i].vida <= 0) rastro.splice(i, 1); }
      if (empezado) tiempo -= dt;
      estado.textContent = `Manchas: ${faltan()}`;
      if (faltan() === 0) {
        acabado = true;
        estado.textContent = '¡Suelo reluciente! ✨';
        dibujar();
        terminar(tiempo >= PERFECTO_CON ? 'perfecto' : 'bien');
        return;
      }
      if (tiempo <= 0) {
        acabado = true;
        dibujar();
        terminar('fallo');
        return;
      }
      barra.fijar(tiempo / TIEMPO);
      dibujar();
    });

    return { destruir() { parar(); frotador.quitar(); } };
  },
};
