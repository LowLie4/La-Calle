// Constructor de «una sola malla con colores por vértice»: se van añadiendo cajas, esferas, conos, toros y triángulos de
// colores y al final salen UNA geometría (una llamada de dibujo) para todo lo que sea. Se usa para la decoración de
// temporada de toda la calle (guirnaldas, calabazas, macetas…), que así cuesta una o dos llamadas de dibujo en vez de miles.
// Los colores son los de siempre en three.js (hexadecimales sRGB) y se guardan como colores de vértice.
import * as THREE from 'three';

/** Crea un constructor. Al acabar: geometria() devuelve la malla (o null si está vacía) y liberar() borra las formas base. */
export function crearConstructorPorColores() {
  const pos = [];
  const nor = [];
  const col = [];
  const base = {
    caja: new THREE.BoxGeometry(1, 1, 1),
    esfera: new THREE.SphereGeometry(0.5, 7, 5),
    octaedro: new THREE.OctahedronGeometry(0.5, 0),
    cono: new THREE.ConeGeometry(0.5, 1, 7),
    cilindro: new THREE.CylinderGeometry(0.5, 0.5, 1, 8),
    toro: new THREE.TorusGeometry(0.5, 0.12, 5, 12),
  };
  // Las formas base indexadas se pasan a «sin índice» una sola vez.
  const plana = {};
  for (const [k, g] of Object.entries(base)) plana[k] = g.index ? g.toNonIndexed() : g;
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  const m = new THREE.Matrix4();
  const nm = new THREE.Matrix3();
  const v = new THREE.Vector3();
  const c = new THREE.Color();

  function volcar(g, matriz, color) {
    const ps = g.attributes.position;
    const ns = g.attributes.normal;
    nm.getNormalMatrix(matriz);
    c.set(color);
    for (let i = 0; i < ps.count; i++) {
      v.fromBufferAttribute(ps, i).applyMatrix4(matriz);
      pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(ns, i).applyMatrix3(nm).normalize();
      nor.push(v.x, v.y, v.z);
      col.push(c.r, c.g, c.b);
    }
  }

  function forma(nombre, x, y, z, sx, sy, sz, color, rx = 0, ry = 0, rz = 0) {
    e.set(rx, ry, rz);
    q.setFromEuler(e);
    m.compose(p.set(x, y, z), q, s.set(sx, sy, sz));
    volcar(plana[nombre], m, color);
  }

  const api = {
    /** Caja centrada en (x, y, z) de lados (sx, sy, sz); rx, ry, rz: giro en radianes. */
    caja: (x, y, z, sx, sy, sz, color, rx, ry, rz) => forma('caja', x, y, z, sx, sy, sz, color, rx, ry, rz),
    /** Esfera (elipsoide) de diámetros (dx, dy, dz). */
    esfera: (x, y, z, dx, dy, dz, color, rx, ry, rz) => forma('esfera', x, y, z, dx, dy, dz, color, rx, ry, rz),
    /** Octaedro (una «bombilla» de ocho caras: barata). */
    octaedro: (x, y, z, dx, dy, dz, color, rx, ry, rz) => forma('octaedro', x, y, z, dx, dy, dz, color, rx, ry, rz),
    /** Cono con la punta hacia +y: diámetro d y alto h. */
    cono: (x, y, z, d, h, color, rx, ry, rz) => forma('cono', x, y, z, d, h, d, color, rx, ry, rz),
    /** Cilindro vertical: diámetro d y alto h. */
    cilindro: (x, y, z, d, h, color, rx, ry, rz) => forma('cilindro', x, y, z, d, h, d, color, rx, ry, rz),
    /** Toro (aro) de diámetro d; por defecto de cara a +z (como una corona en una puerta). */
    toro: (x, y, z, d, color, rx, ry, rz) => forma('toro', x, y, z, d, d, d, color, rx, ry, rz),
    /** Triángulo suelto (a, b, c son [x, y, z]), visible por las dos caras si se añade también con `doble`. */
    triangulo(a, b, cc, color, doble = false) {
      const n = new THREE.Vector3().subVectors(new THREE.Vector3(...cc), new THREE.Vector3(...b))
        .cross(new THREE.Vector3().subVectors(new THREE.Vector3(...a), new THREE.Vector3(...b))).normalize();
      c.set(color);
      for (const pt of [a, b, cc]) { pos.push(...pt); nor.push(n.x, n.y, n.z); col.push(c.r, c.g, c.b); }
      if (doble) for (const pt of [a, cc, b]) { pos.push(...pt); nor.push(-n.x, -n.y, -n.z); col.push(c.r, c.g, c.b); }
    },
    /** Cuadrilátero a-b-d-c (a, b arriba; c, d abajo) por las dos caras. */
    cuadrilatero(a, b, cc, d, color) {
      api.triangulo(a, cc, b, color, true);
      api.triangulo(b, cc, d, color, true);
    },
    cantidad: () => pos.length / 9,
    /** La geometría con todo lo añadido (o null si no hay nada). */
    geometria() {
      if (!pos.length) return null;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.computeBoundingSphere();
      return g;
    },
    liberar() {
      for (const g of Object.values(base)) g.dispose();
      for (const [k, g] of Object.entries(plana)) if (g !== base[k]) g.dispose();
    },
  };
  return api;
}
