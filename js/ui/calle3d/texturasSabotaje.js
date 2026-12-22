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

  return {
    pintada,
    halo,
    info: () => ({ pintadas: pintadas.size, sueltas: sueltas.size }),
    dispose() {
      for (const t of pintadas.values()) t.dispose();
      for (const t of sueltas.values()) t.dispose();
      pintadas.clear();
      sueltas.clear();
    },
  };
}
