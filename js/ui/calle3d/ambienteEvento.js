// Ambiente de la calle en 3D según el evento de calle del día (js/sim/eventos.js). Es decorado barato:
//  - lluvia: un único LineSegments con un número fijo de gotas (pool) que se recolocan reescribiendo el mismo
//    búfer cada fotograma, y la luz y el cielo más grises;
//  - fiesta del barrio y partido de fútbol: guirnaldas de banderines cruzando la calle (una geometría por juego de
//    colores, hecha una sola vez y compartida por todas las guirnaldas, que solo se mueven con la cámara);
//  - ola de calor: cielo y sol más cálidos.
// También cuelga guirnaldas (doradas) mientras dura el premio de un reto de calle (docs/retos-de-calle.md), haga el día que haga.
// No crea geometría por fotograma. Es parte visual: puede usar Math.random (la simulación de js/sim no lo toca).
import * as THREE from 'three';

const GOTAS = 600;
const LARGO_GOTA = 0.45;
const CAJA = { ancho: 34, alto: 11, z0: -1, z1: 12 }; // volumen con lluvia alrededor del centro de la vista
const SEPARACION_GUIRNALDAS = 7;
const GUIRNALDAS = 5;
const GUIRNALDAS_LEJOS = 2; // más, a los lados, cuando la cámara se aleja más que en una calle de seis locales
const COLORES_BANDERINES = {
  fiesta: ['#e94f37', '#f6c23e', '#3f88c5', '#44bba4', '#f08ac0', '#ffffff'],
  futbol: ['#2e8b57', '#ffffff', '#2e8b57', '#ffffff', '#d9342b', '#ffffff'],
  reto: ['#f2b632', '#fff6dc', '#c0583a', '#f2b632', '#6b7a3a', '#fff6dc'], // no es un evento: el premio de un reto de calle
};
const GRIS_LLUVIA = new THREE.Color('#78838f');
const CALIMA = new THREE.Color('#f2c27e');
const SOL_CALOR = new THREE.Color('#ffb25e');

/**
 * escena: la escena de three.js; zFondo y zFrente: de dónde a dónde cruzan las guirnaldas (las dos aceras).
 * Devuelve { actualizar(evento, dt, centroX, luces), info() }; luces = { hemi, sol, renderer, noche (0–1), lejania (1 o más: factorLejania, disposicion.js),
 * fiesta (¿dura el premio de un reto de calle?) }
 * (tras iluminar()).
 */
export function crearAmbienteEvento(escena, { zFondo = 0.2, zFrente = 8.4, altura = 3.1 } = {}) {
  // ---------- Lluvia ----------
  const posiciones = new Float32Array(GOTAS * 6);
  const velocidad = new Float32Array(GOTAS);
  const geoLluvia = new THREE.BufferGeometry();
  geoLluvia.setAttribute('position', new THREE.BufferAttribute(posiciones, 3));
  const matLluvia = new THREE.LineBasicMaterial({ color: '#d6e6ff', transparent: true, opacity: 0.5, depthWrite: false });
  const lluvia = new THREE.LineSegments(geoLluvia, matLluvia);
  lluvia.frustumCulled = false; // las gotas se mueven por todo el volumen
  lluvia.visible = false;
  lluvia.renderOrder = 2;
  escena.add(lluvia);
  let lluviaLista = false;
  let anchoLluvia = CAJA.ancho;

  function colocarGota(i, cx, y) {
    const x = cx + (Math.random() - 0.5) * anchoLluvia;
    const z = CAJA.z0 + Math.random() * (CAJA.z1 - CAJA.z0);
    const o = i * 6;
    posiciones[o] = x; posiciones[o + 1] = y; posiciones[o + 2] = z;
    posiciones[o + 3] = x + 0.06; posiciones[o + 4] = y + LARGO_GOTA; posiciones[o + 5] = z;
    velocidad[i] = 9 + Math.random() * 4;
  }

  function moverLluvia(dt, cx) {
    if (!lluviaLista) {
      for (let i = 0; i < GOTAS; i++) colocarGota(i, cx, Math.random() * CAJA.alto);
      lluviaLista = true;
    }
    for (let i = 0; i < GOTAS; i++) {
      const o = i * 6;
      const dy = velocidad[i] * dt;
      posiciones[o + 1] -= dy;
      posiciones[o + 4] -= dy;
      posiciones[o] -= dy * 0.12;
      posiciones[o + 3] -= dy * 0.12;
      // Al tocar el suelo o salirse de la vista (la cámara se ha movido), vuelve a caer desde arriba.
      if (posiciones[o + 1] < 0 || Math.abs(posiciones[o] - cx) > anchoLluvia / 2) colocarGota(i, cx, CAJA.alto * (0.6 + 0.4 * Math.random()));
    }
    geoLluvia.attributes.position.needsUpdate = true;
  }

  // ---------- Banderines ----------
  const geometrias = {};
  const matBanderines = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const matCuerda = new THREE.LineBasicMaterial({ color: '#3a2a1e' });
  const guirnaldas = new THREE.Group();
  guirnaldas.visible = false;
  escena.add(guirnaldas);
  let juegoActual = null;

  /** Una guirnalda (en x = 0) con banderines triangulares que cuelgan de una cuerda en catenaria. */
  function geometriaBanderines(colores) {
    const n = 16;
    const pos = [];
    const col = [];
    const c = new THREE.Color();
    const curva = (t) => altura - 0.55 * 4 * t * (1 - t); // la cuerda cuelga en el centro
    for (let k = 0; k < n; k++) {
      const t0 = (k + 0.15) / n, t1 = (k + 0.85) / n, tm = (k + 0.5) / n;
      const z0 = zFondo + (zFrente - zFondo) * t0, z1 = zFondo + (zFrente - zFondo) * t1, zm = zFondo + (zFrente - zFondo) * tm;
      pos.push(0, curva(t0), z0, 0, curva(t1), z1, 0, curva(tm) - 0.38, zm);
      c.set(colores[k % colores.length]);
      for (let v = 0; v < 3; v++) col.push(c.r, c.g, c.b);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const cuerda = [];
    for (let k = 0; k <= 20; k++) { const t = k / 20; cuerda.push(0, curva(t), zFondo + (zFrente - zFondo) * t); }
    const gc = new THREE.BufferGeometry();
    gc.setAttribute('position', new THREE.Float32BufferAttribute(cuerda, 3));
    return { banderines: g, cuerda: gc };
  }

  function prepararGuirnaldas(juego) {
    if (juegoActual === juego) return;
    juegoActual = juego;
    geometrias[juego] ??= geometriaBanderines(COLORES_BANDERINES[juego]);
    guirnaldas.clear();
    for (let k = 0; k < GUIRNALDAS + GUIRNALDAS_LEJOS; k++) {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(geometrias[juego].banderines, matBanderines), new THREE.Line(geometrias[juego].cuerda, matCuerda));
      guirnaldas.add(g);
    }
  }

  function colocarGuirnaldas(cx, lejania) {
    const base = Math.round(cx / SEPARACION_GUIRNALDAS) * SEPARACION_GUIRNALDAS;
    guirnaldas.children.forEach((g, k) => {
      const lado = (GUIRNALDAS + 1) / 2; // las dos de más van a los extremos
      const sitio = k < GUIRNALDAS ? k - (GUIRNALDAS - 1) / 2 : k === GUIRNALDAS ? -lado : lado;
      g.position.x = base + sitio * SEPARACION_GUIRNALDAS + 1.3;
      g.visible = k < GUIRNALDAS || lejania > 1;
    });
  }

  // ---------- Cada fotograma ----------
  let eventoActual = null;
  function actualizar(evento, dt, centroX, { hemi, sol, renderer, noche = 0, lejania = 1, fiesta = false } = {}) {
    eventoActual = evento ?? null;
    const llueve = evento === 'lluvia';
    lluvia.visible = llueve;
    anchoLluvia = CAJA.ancho * lejania;
    if (llueve) moverLluvia(dt, centroX);
    const juego = COLORES_BANDERINES[evento] ? evento : fiesta ? 'reto' : null; // las del evento mandan
    guirnaldas.visible = Boolean(juego);
    if (juego) { prepararGuirnaldas(juego); colocarGuirnaldas(centroX, lejania); }

    // Luz y cielo (después de iluminar(), que los pone cada fotograma según la hora).
    if (llueve) {
      const gris = 0.1 + 0.45 * (1 - noche); // de noche el cielo no se aclara
      escena.background.lerp(GRIS_LLUVIA, gris);
      escena.fog.color.lerp(GRIS_LLUVIA, gris);
      if (hemi) hemi.intensity *= 0.75;
      if (sol) sol.intensity *= 0.4;
    } else if (evento === 'calor' && noche < 0.5) {
      escena.background.lerp(CALIMA, 0.3);
      escena.fog.color.lerp(CALIMA, 0.3);
      if (sol) sol.color.lerp(SOL_CALOR, 0.35);
      if (renderer) renderer.toneMappingExposure += 0.06;
    }
  }

  function info() {
    return { evento: eventoActual, lluvia: lluvia.visible ? GOTAS : 0, guirnaldas: guirnaldas.visible ? guirnaldas.children.filter((g) => g.visible).length : 0 };
  }

  return { actualizar, info };
}
