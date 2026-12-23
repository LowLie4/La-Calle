// Ambiente del interior de un comercio según su categoría (docs/comercio.md, C4). Solo decoración, hecha con muy pocas piezas:
//   0 tienda de barrio   zócalo de madera, felpudo en la puerta y suelo de baldosa
//   1 mercadillo         al aire libre: lonas de rayas en los laterales, banderines cruzando la sala y suelo de adoquín
//   2 tienda grande      carriles de luz en el techo (sin techo, para que se vea dentro) y suelo de baldosa grande
//   3 supermercado       suelo pulido, carteles colgados de cada sección y un arco de entrada con rótulo
// Recibe el contexto de vista3d.js (el grupo de la escena, la lista de desechables y la fábrica de materiales) para no
// duplicar cómo se libera lo que se crea.
import * as THREE from 'three';
import { texturaRayas, texturaCartelSeccion } from './texturas.js';
import { SECCIONES } from '../../sim/datos/comercio/productos.js';

/** Suelo (id de textura) y nombre corto de cada categoría, para el suelo de la sala y para el modo desarrollador. */
export const AMBIENTES_TIENDA = [
  { id: 'tienda', nombre: 'Tienda de barrio', suelo: 'baldosa' },
  { id: 'mercadillo', nombre: 'Mercadillo', suelo: 'adoquin' },
  { id: 'grande', nombre: 'Tienda grande', suelo: 'baldosa' },
  { id: 'super', nombre: 'Supermercado', suelo: 'pulido' },
];

const COLOR_SECCION = {
  basicos: '#b8742a', bebidas: '#2f7fb8', frescos: '#3a9a4a', congelados: '#4aa8c8', hogar: '#8a5ab0', bazar: '#d0503a',
};

/**
 * Añade el ambiente de la categoría `cat` a ctx.grupo.
 * ctx: { grupo, desechables, mat, W, zSala0, zSala1, xPuerta, cortada: { izq, der, fre }, altoMuro, altoCorte, calidad,
 *        secciones: [{ seccion, x, z }] (donde está cada mueble de venta, para los carteles) }
 */
export function construirAmbienteComercio(cat, ctx) {
  const { grupo, desechables, mat, W, zSala0, zSala1, xPuerta, cortada, altoMuro, altoCorte, calidad } = ctx;
  const largo = zSala1 - zSala0;
  const barato = calidad === 'baja';
  const bloque = (ancho, alto, fondo, color, x, y, z, extra = {}) => {
    const g = new THREE.BoxGeometry(ancho, alto, fondo);
    desechables.push(g);
    const m = new THREE.Mesh(g, mat({ color, ...extra }));
    m.position.set(x, y, z);
    m.receiveShadow = true;
    grupo.add(m);
    return m;
  };
  const hz = (c) => (c ? Math.min(0.3, altoCorte) : 0.3);

  // Zócalo de madera en las tres paredes de la sala (la de la calle, con el hueco de la puerta): común a tienda y súper.
  if (cat === 0 || cat === 3) {
    const color = cat === 3 ? '#cfd2d6' : '#7a5a3a';
    const zocalos = [
      [0.05, hz(cortada.izq), largo, 0.025, zSala0 + largo / 2],
      [0.05, hz(cortada.der), largo, W - 0.025, zSala0 + largo / 2],
      [xPuerta - 0.05, hz(cortada.fre), 0.05, (xPuerta - 0.05) / 2, zSala1 - 0.025],
      [W - xPuerta - 1.05, hz(cortada.fre), 0.05, xPuerta + 1.05 + (W - xPuerta - 1.05) / 2, zSala1 - 0.025],
    ];
    for (const [a, h, f, x, z] of zocalos) if (a > 0.01) bloque(a, h, f, color, x, h / 2, z);
  }

  if (cat === 0) { // felpudo y un cestillo de periódicos junto a la puerta
    bloque(0.7, 0.012, 0.4, '#6a4a2a', xPuerta + 0.5, 0.006, zSala1 - 0.3);
    bloque(0.5, 0.012, 0.06, '#d9c9a0', xPuerta + 0.5, 0.013, zSala1 - 0.3);
  }

  if (cat === 1) {
    // Lonas laterales: dos toldos de rayas inclinados desde lo alto de cada pared (los que no tapan la vista).
    const lona = mat({ map: texturaRayas('#d9602f', '#f4ead6'), side: THREE.DoubleSide, roughness: 0.9 });
    for (const [lado, oculto] of [[-1, cortada.izq], [1, cortada.der]]) {
      if (oculto) continue;
      const g = new THREE.BoxGeometry(0.6, 0.02, largo - 0.1);
      desechables.push(g);
      const m = new THREE.Mesh(g, lona);
      m.position.set(lado < 0 ? 0.28 : W - 0.28, altoMuro - 0.14, zSala0 + largo / 2);
      m.rotation.z = lado * -0.4;
      grupo.add(m);
    }
    // Banderines: dos cuerdas a lo ancho de la sala con triángulos de colores (una sola malla, con color por vértice).
    const colores = ['#e0502a', '#f2c230', '#3a9a5a', '#2f7fb8', '#c0407a'].map((c) => new THREE.Color(c));
    const pos = [], col = [];
    const cuerdas = barato ? 1 : 2;
    for (let k = 0; k < cuerdas; k++) {
      const z = zSala0 + (largo * (k + 1)) / (cuerdas + 1);
      const n = Math.max(6, Math.round(W * 1.6));
      for (let i = 0; i < n; i++) {
        const x = ((i + 0.5) / n) * W;
        const y = altoMuro - 0.12 - Math.sin((i / (n - 1)) * Math.PI) * 0.1;
        const c = colores[(i + k * 2) % colores.length];
        pos.push(x - 0.09, y, z, x + 0.09, y, z, x, y - 0.2, z);
        for (let v = 0; v < 3; v++) col.push(c.r, c.g, c.b);
      }
      bloque(W, 0.012, 0.012, '#3a2a1e', W / 2, altoMuro - 0.12 - 0.05, z);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    desechables.push(geo);
    grupo.add(new THREE.Mesh(geo, mat({ vertexColors: true, side: THREE.DoubleSide })));
  }

  if (cat === 2) { // carriles de luz en el techo: barras oscuras con una tira luminosa
    const filas = Math.max(2, Math.floor(largo / 1.6));
    for (let i = 0; i < (barato ? Math.ceil(filas / 2) : filas); i++) {
      const z = zSala0 + (largo / filas) * (i + 0.5) * (barato ? 2 : 1);
      if (z > zSala1 - 0.2) break;
      bloque(W - 0.2, 0.04, 0.07, '#3a3d44', W / 2, altoMuro - 0.05, z);
      bloque(W * 0.7, 0.018, 0.12, '#fff6dc', W / 2, altoMuro - 0.085, z, { emissive: '#fff0c0', emissiveIntensity: 1.5 });
    }
  }

  if (cat === 3) {
    // Arco de entrada: dos postes y un dintel con el rótulo luminoso.
    const x0 = xPuerta + 0.02, x1 = xPuerta + 0.98;
    const z = zSala1 - 0.22;
    for (const x of [x0, x1]) bloque(0.07, 1.2, 0.07, '#cfd2d6', x, 0.6, z);
    bloque(1.02, 0.12, 0.1, '#c8402e', xPuerta + 0.5, 1.26, z, { emissive: '#c8402e', emissiveIntensity: 0.5 });
    bloque(0.7, 0.04, 0.02, '#fff6dc', xPuerta + 0.5, 1.26, z + 0.06, { emissive: '#fff6dc', emissiveIntensity: 1.2 });
    // Carteles colgados sobre la primera estantería de cada sección (billboards: se leen desde cualquier giro).
    const hechas = new Set();
    for (const s of ctx.secciones ?? []) {
      if (hechas.has(s.seccion) || !SECCIONES[s.seccion]) continue;
      hechas.add(s.seccion);
      const info = SECCIONES[s.seccion];
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: texturaCartelSeccion(info.nombre, info.icono, COLOR_SECCION[s.seccion] ?? '#666666'), transparent: true }));
      desechables.push(sp.material);
      sp.scale.set(0.95, 0.356, 1);
      sp.position.set(s.x, 1.32, s.z);
      grupo.add(sp);
      bloque(0.01, 0.26, 0.01, '#222222', s.x - 0.35, 1.62, s.z);
      bloque(0.01, 0.26, 0.01, '#222222', s.x + 0.35, 1.62, s.z);
    }
  }
}
