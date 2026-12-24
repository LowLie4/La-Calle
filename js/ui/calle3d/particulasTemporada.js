// Hojas que caen en otoño y pétalos que flotan en primavera (calle en 3D). Una sola InstancedMesh con un tope fijo según
// la calidad (presupuesto.js: hojas y petalos; 0 = no se crea nada), que se reutiliza: lo que llega al suelo descansa unos
// segundos y vuelve a caer desde arriba. Con movimiento reducido (prefers-reduced-motion) nada cae: las hojas se quedan
// posadas en el suelo. Es parte visual: puede usar Math.random.
import * as THREE from 'three';

const CAJA = { ancho: 34, alto: 8, z0: -0.5, z1: 8.2 }; // volumen alrededor del centro de la vista
const TIPOS = {
  otono: { clave: 'hojas', tam: [0.13, 0.09], colores: ['#c8702a', '#d9a23a', '#a4452a', '#8f7a2a', '#e0b84a'], caida: [0.55, 1.0] },
  primavera: { clave: 'petalos', tam: [0.075, 0.055], colores: ['#ffc2d6', '#ffffff', '#ffd9e6'], caida: [0.3, 0.6] },
};

const mod = (a, n) => ((a % n) + n) % n;

export function crearParticulasTemporada(escena, { presupuesto }) {
  let r = null; // { tipo, malla, geo, mat, n, x, y, z, vel, fas, descanso, mx }
  const falso = new THREE.Object3D();
  let ultimoCx = null;

  function liberar() {
    if (!r) return;
    escena.remove(r.malla);
    r.malla.dispose();
    r.geo.dispose();
    r.mat.dispose();
    r = null;
  }

  function crear(temporada, n) {
    const tipo = TIPOS[temporada];
    const geo = new THREE.PlaneGeometry(tipo.tam[0], tipo.tam[1]);
    const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, opacity: 0.95, depthWrite: false });
    const malla = new THREE.InstancedMesh(geo, mat, n);
    malla.frustumCulled = false; // se mueven por todo el volumen
    malla.renderOrder = 3;
    const color = new THREE.Color();
    for (let i = 0; i < n; i++) malla.setColorAt(i, color.set(tipo.colores[i % tipo.colores.length]));
    malla.instanceColor.needsUpdate = true;
    escena.add(malla);
    r = {
      temporada, malla, geo, mat, n, tipo,
      u: Float32Array.from({ length: n }, () => Math.random()), // posición en x respecto al volumen (0–1)
      y: new Float32Array(n), z: new Float32Array(n), vel: new Float32Array(n), fas: new Float32Array(n), descanso: new Float32Array(n),
      x: new Float32Array(n),
    };
    for (let i = 0; i < n; i++) reaparecer(i, true);
  }

  function reaparecer(i, alAzar = false) {
    r.y[i] = alAzar ? Math.random() * CAJA.alto : CAJA.alto * (0.75 + 0.25 * Math.random());
    r.z[i] = CAJA.z0 + Math.random() * (CAJA.z1 - CAJA.z0);
    r.vel[i] = r.tipo.caida[0] + Math.random() * (r.tipo.caida[1] - r.tipo.caida[0]);
    r.fas[i] = Math.random() * Math.PI * 2;
    r.descanso[i] = 0;
    r.u[i] = Math.random();
    r.x[i] = 0;
  }

  /**
   * temporada: la que se dibuja ('otono' | 'primavera' | otra: nada); cx: centro de la vista; lejania: factorLejania;
   * reducido: prefers-reduced-motion; noche: 0–1 (de noche, más oscuras).
   */
  function actualizar(dt, temporada, cx, lejania = 1, reducido = false, noche = 0) {
    const tipo = TIPOS[temporada];
    const n = tipo ? presupuesto()[tipo.clave] : 0;
    if (!tipo || !(n > 0)) { liberar(); return; }
    if (!r || r.temporada !== temporada || r.n !== n) { liberar(); crear(temporada, n); ultimoCx = null; }
    const ancho = CAJA.ancho * lejania;
    r.mat.color.setScalar(0.45 + 0.55 * (1 - noche));
    if (reducido && ultimoCx !== null && Math.abs(cx - ultimoCx) < 0.05) return; // posadas: solo se recolocan si se mueve la cámara
    ultimoCx = cx;
    const t = performance.now() / 1000;
    for (let i = 0; i < r.n; i++) {
      // x fija en el mundo: se reparte por el volumen y da la vuelta al salir de él (no hace falta reaparecer al mover la cámara).
      const x = cx - ancho / 2 + mod(r.u[i] * ancho - cx + r.x[i], ancho);
      if (reducido) {
        // Posadas en el suelo, sin movimiento.
        falso.position.set(x, 0.025, r.z[i]);
        falso.rotation.set(-Math.PI / 2, 0, r.fas[i]);
      } else {
        if (r.descanso[i] > 0) {
          r.descanso[i] -= dt;
          if (r.descanso[i] <= 0) reaparecer(i);
        } else {
          r.y[i] -= r.vel[i] * dt;
          r.x[i] += (Math.sin(t * 1.3 + r.fas[i]) * 0.5 + 0.3) * dt; // vaivén y viento
          r.z[i] += Math.cos(t * 0.9 + r.fas[i] * 1.7) * 0.2 * dt;
          if (r.y[i] <= 0.025) { r.y[i] = 0.025; r.descanso[i] = 3 + Math.random() * 6; }
        }
        const caida = r.descanso[i] > 0 ? 0 : 1;
        falso.position.set(x, r.y[i], r.z[i]);
        falso.rotation.set(-Math.PI / 2 + caida * Math.sin(t * 2.2 + r.fas[i]) * 0.9, caida * Math.sin(t * 1.7 + r.fas[i]) * 0.7, r.fas[i] + caida * t * 0.8);
      }
      falso.updateMatrix();
      r.malla.setMatrixAt(i, falso.matrix);
    }
    r.malla.instanceMatrix.needsUpdate = true;
  }

  return { actualizar, liberar, info: () => ({ particulas: r ? r.n : 0, tipo: r?.temporada ?? null }) };
}
