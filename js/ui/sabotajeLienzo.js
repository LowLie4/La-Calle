// Dibujo 2D de una mancha de pintada (lóbulos y chorretones de formaPintada), compartido por el minijuego de limpieza
// y por las texturas 3D de la fachada. Solo necesita un contexto 2D de lienzo: no importa three.
import { formaPintada } from './sabotajeVisual.js';

/**
 * Dibuja la mancha `forma` con el color CSS `color`, centrada en (cx, cy) y con `radio` píxeles de radio de cuerpo.
 * brillo: añade un reflejo (la pintura fresca brilla). alfa: transparencia de todo el dibujo.
 */
export function dibujarPintada(g, forma, color, cx, cy, radio, { alfa = 1, brillo = true, chorretones = true } = {}) {
  const f = formaPintada(forma);
  g.save();
  g.globalAlpha = alfa;
  g.fillStyle = color;
  if (chorretones) {
    for (const c of f.chorretones) {
      const x = cx + c.x * radio;
      const y0 = cy + c.y0 * radio;
      const alto = c.largo * radio;
      const ancho = c.ancho * radio * 2;
      g.fillRect(x - ancho / 2, y0, ancho, alto);
      g.beginPath();
      g.arc(x, y0 + alto, ancho * 0.8, 0, Math.PI * 2); // la gota del final
      g.fill();
    }
  }
  for (const l of f.lobulos) {
    g.beginPath();
    g.arc(cx + l.x * radio, cy + l.y * radio, l.r * radio, 0, Math.PI * 2);
    g.fill();
  }
  if (brillo) {
    g.globalAlpha = alfa * 0.28;
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(cx - 0.22 * radio, cy - 0.26 * radio, 0.2 * radio, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

/** ¿Cae el punto (x, y) dentro de la mancha? (misma geometría que dibujarPintada: la usa el minijuego para saber qué celdas ensucia) */
export function dentroDePintada(forma, cx, cy, radio, x, y, { chorretones = true } = {}) {
  const f = formaPintada(forma);
  for (const l of f.lobulos) {
    const dx = x - (cx + l.x * radio);
    const dy = y - (cy + l.y * radio);
    if (dx * dx + dy * dy <= l.r * radio * (l.r * radio)) return true;
  }
  if (chorretones) {
    for (const c of f.chorretones) {
      if (Math.abs(x - (cx + c.x * radio)) <= c.ancho * radio && y >= cy + c.y0 * radio && y <= cy + (c.y0 + c.largo) * radio) return true;
    }
  }
  return false;
}
