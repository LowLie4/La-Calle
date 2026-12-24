// Globos con un emoji sobre los clientes (0.40.5): 😋 contento, ❤️ encantado, 😐 y 😠 si algo ha ido mal. Una piscina de sprites
// con tamaño fijo: aparecen con un «pop», suben un poco y se desvanecen. Qué reacción toca lo decide graficosLocal.js a
// partir de lo que ya sabe la interfaz (la reseña o la valoración de la simulación); aquí solo se dibuja.
import * as THREE from 'three';
import { texturaBurbujaIcono } from './texturas.js';
import { EMOJIS_REACCION, formaDelGlobo } from './graficosLocal.js';

const VIDA = 1.9; // segundos que dura un globo
const TAMANO = 0.46;

/**
 * capa: el grupo de three donde se cuelgan los sprites. Devuelve { mostrar, actualizar, fijar, vaciar, info, dispose }.
 * mostrar(tipo, x, y, z): saca un globo (tipo ∈ EMOJIS_REACCION) o false si la piscina está llena o el tope es 0.
 */
export function crearReacciones(capa, maximo = 8) {
  const globos = Array.from({ length: maximo }, () => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false }));
    sp.renderOrder = 11;
    sp.visible = false;
    sp.userData = { vida: 0, x: 0, y: 0, z: 0 };
    capa.add(sp);
    return sp;
  });
  let tope = maximo;
  let movimiento = true;

  function mostrar(tipo, x, y, z) {
    const emoji = EMOJIS_REACCION[tipo];
    if (!emoji || tope <= 0) return false;
    let usados = 0;
    let libre = null;
    for (const g of globos) { if (g.visible) usados += 1; else libre ??= g; }
    if (!libre || usados >= tope) return false;
    libre.material.map = texturaBurbujaIcono(emoji); // memoizada: no se libera aquí
    libre.material.needsUpdate = true;
    libre.userData.vida = VIDA;
    libre.userData.x = x; libre.userData.y = y; libre.userData.z = z;
    libre.scale.set(0.001, 0.001, 1);
    libre.position.set(x, y, z);
    libre.material.opacity = 1;
    libre.visible = true;
    return true;
  }

  function actualizar(dt) {
    for (const g of globos) {
      if (!g.visible) continue;
      const u = g.userData;
      u.vida -= dt;
      if (u.vida <= 0) { g.visible = false; continue; }
      const f = formaDelGlobo(1 - u.vida / VIDA, movimiento);
      g.scale.set(TAMANO * f.escala, TAMANO * f.escala, 1);
      g.position.y = u.y + f.subida;
      g.material.opacity = f.opacidad;
    }
  }

  return {
    mostrar,
    actualizar,
    /** Cuántos globos a la vez como mucho y si saltan (sin «pop» ni subida con movimiento reducido). */
    fijar(nuevoTope, conMovimiento) {
      tope = Math.max(0, Math.min(maximo, nuevoTope));
      movimiento = conMovimiento;
      let vistos = 0;
      for (const g of globos) if (g.visible && ++vistos > tope) g.visible = false;
    },
    vaciar() { for (const g of globos) g.visible = false; },
    info: () => ({ visibles: globos.filter((g) => g.visible).length, tope }),
    dispose() {
      for (const g of globos) { capa.remove(g); g.material.dispose(); }
    },
  };
}
