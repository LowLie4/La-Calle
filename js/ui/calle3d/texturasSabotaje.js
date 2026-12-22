// Texturas de lienzo de los sabotajes en 3D (pintadas y vaho de la basura). Se dibujan por código con la misma forma que
// el minijuego de limpieza (../sabotajeLienzo.js), así que la mancha de la calle y la del minijuego coinciden. Se guardan
// en una caché por forma, color y tamaño y se liberan juntas (`dispose`).
import * as THREE from 'three';
import { COLORES_PINTADA, NUM_FORMAS } from '../sabotajeVisual.js';
import { dibujarPintada } from '../sabotajeLienzo.js';

/** Lado en píxeles de cada textura de pintada según la calidad de la calle. */
export const TAMANO_TEXTURA = Object.freeze({ baja: 128, media: 256, alta: 256 });

/** La mancha ocupa el centro de la textura: centro en (0,5; 0,42) y radio 0,30 (con chorretones, llega a ~0,87 de alto). */
export const CENTRO_PINTADA = Object.freeze({ x: 0.5, y: 0.42, radio: 0.3 });

function lienzo(n) {
  const c = document.createElement('canvas');
  c.width = n;
  c.height = n;
  return c;
}

function comoTextura(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function crearTexturasSabotaje() {
  const pintadas = new Map();
  const sueltas = new Map();

  /** Textura de una pintada: forma (0..NUM_FORMAS-1), color (índice de COLORES_PINTADA) y lado en píxeles. */
  function pintada(forma, color, tam = 256) {
    const f = ((Math.floor(Number(forma)) || 0) % NUM_FORMAS + NUM_FORMAS) % NUM_FORMAS;
    const k = Math.min(COLORES_PINTADA.length - 1, Math.max(0, Math.floor(Number(color)) || 0));
    const clave = `${f}|${k}|${tam}`;
    let t = pintadas.get(clave);
    if (!t) {
      const c = lienzo(tam);
      dibujarPintada(c.getContext('2d'), f, COLORES_PINTADA[k], CENTRO_PINTADA.x * tam, CENTRO_PINTADA.y * tam, CENTRO_PINTADA.radio * tam);
      t = comoTextura(c);
      pintadas.set(clave, t);
    }
    return t;
  }

  /** Círculo difuso blanco (se tiñe con el color del material): el vaho de la basura y el halo de la alarma. */
  function halo() {
    let t = sueltas.get('halo');
    if (!t) {
      const n = 64;
      const c = lienzo(n);
      const g = c.getContext('2d');
      const r = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
      r.addColorStop(0, 'rgba(255,255,255,1)');
      r.addColorStop(0.45, 'rgba(255,255,255,0.45)');
      r.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = r;
      g.fillRect(0, 0, n, n);
      t = comoTextura(c);
      sueltas.set('halo', t);
    }
    return t;
  }

  /**
   * Un cartel de letras: `texto` (con saltos de línea) sobre `fondo`, con `borde` opcional. Se guarda por todos sus datos, así que
   * pedir el mismo cartel dos veces da la misma textura. `escala` baja la resolución en calidad baja.
   */
  function cartel(texto, { fondo = '#fff8e0', tinta = '#222222', borde = null, ancho = 256, alto = 128, escala = 1, redondeo = 14 } = {}) {
    const w = Math.max(16, Math.round(ancho * escala));
    const h = Math.max(16, Math.round(alto * escala));
    const clave = `cartel|${texto}|${fondo}|${tinta}|${borde}|${w}|${h}|${redondeo}`;
    let t = sueltas.get(clave);
    if (!t) {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const g = c.getContext('2d');
      const r = Math.min(redondeo * escala, h / 3);
      g.fillStyle = fondo;
      g.beginPath();
      if (typeof g.roundRect === 'function') g.roundRect(2, 2, w - 4, h - 4, r); else g.rect(2, 2, w - 4, h - 4);
      g.fill();
      if (borde) { g.lineWidth = Math.max(2, 6 * escala); g.strokeStyle = borde; g.stroke(); }
      const lineas = String(texto).split('\n');
      const tam = Math.floor(Math.min((h * 0.7) / lineas.length, (w * 0.9) / Math.max(4, ...lineas.map((l) => l.length)) * 1.7));
      g.fillStyle = tinta;
      g.font = `bold ${tam}px sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      lineas.forEach((l, i) => g.fillText(l, w / 2, h / 2 + (i - (lineas.length - 1) / 2) * tam * 1.15));
      t = comoTextura(c);
      sueltas.set(clave, t);
    }
    return t;
  }

  /** Un símbolo suelto (una nota, un fantasma) sobre fondo transparente: en blanco, para teñirlo con el color del sprite. */
  function simbolo(caracter, tam = 64) {
    const clave = `simbolo|${caracter}|${tam}`;
    let t = sueltas.get(clave);
    if (!t) {
      const c = lienzo(tam);
      const g = c.getContext('2d');
      g.fillStyle = '#ffffff';
      g.font = `${Math.floor(tam * 0.8)}px sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(caracter, tam / 2, tam / 2);
      t = comoTextura(c);
      sueltas.set(clave, t);
    }
    return t;
  }

  /** Cinta de «no pasar»: rayas en diagonal rojas y blancas (se estira a lo largo de la cinta). */
  function cinta() {
    let t = sueltas.get('cinta');
    if (!t) {
      const w = 256, h = 16;
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const g = c.getContext('2d');
      g.fillStyle = '#f4f0e6';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#d8323a';
      for (let x = -h; x < w; x += 32) {
        g.beginPath();
        g.moveTo(x, h); g.lineTo(x + 16, h); g.lineTo(x + 16 + h, 0); g.lineTo(x + h, 0);
        g.closePath();
        g.fill();
      }
      t = comoTextura(c);
      sueltas.set('cinta', t);
    }
    return t;
  }

  return {
    pintada,
    halo,
    cartel,
    simbolo,
    cinta,
    info: () => ({ pintadas: pintadas.size, sueltas: sueltas.size }),
    dispose() {
      for (const t of pintadas.values()) t.dispose();
      for (const t of sueltas.values()) t.dispose();
      pintadas.clear();
      sueltas.clear();
    },
  };
}
