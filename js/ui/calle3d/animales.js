// Animales de la calle en 3D (decorado): palomas que picotean en la acera y salen volando si pasa gente o un coche, perros que
// pasean con su dueño y un gato en un tejado. Todo con geometrías compartidas y un tope fijo según la calidad
// (presupuesto.js: palomas, perros, gato; en baja no hay ninguno). Las palomas son tres InstancedMesh para todas (cuerpo y
// una ala a cada lado); no se crea nada por fotograma. Con movimiento reducido las palomas no vuelan ni picotean (si pasa
// alguien, desaparecen y vuelven a posarse más tarde). Es parte visual: puede usar Math.random.
import * as THREE from 'three';
import { crearConstructorPorColores } from './geometriaPorColores.js';
import { amenazaCercana, esperaAleatoria, sitioDelGato, seguirDueno } from './trafico.js';

const RADIOS = [1.15, 2.0]; // a qué distancia se asustan de un peatón y de un vehículo
const ACERA_Z = [0.8, 2.15]; // por dónde pueden andar las palomas de la acera
const COLORES_PERRO = ['#c89458', '#4a3a2e', '#e8dcc4', '#8a8a8e', '#d9a23a'];
const COLORES_GATO = ['#e0862e', '#6a6a70', '#2a2a2e'];

function construirPaloma() {
  const b = crearConstructorPorColores();
  b.esfera(0, 0.09, 0, 0.2, 0.14, 0.12, '#8a93a0');
  b.esfera(0.055, 0.1, 0, 0.12, 0.11, 0.1, '#7d6f9c'); // pecho irisado
  b.esfera(0.12, 0.17, 0, 0.085, 0.085, 0.085, '#6f7886');
  b.caja(0.17, 0.165, 0, 0.04, 0.02, 0.02, '#d9a23a');
  b.caja(-0.13, 0.09, 0, 0.1, 0.02, 0.07, '#5f6772', 0, 0, 0.2);
  for (const z of [-0.025, 0.025]) b.cilindro(0.0, 0.03, z, 0.012, 0.06, '#d9806a');
  const g = b.geometria();
  b.liberar();
  return g;
}

/** Una ala con la bisagra en el origen y extendida hacia +z (lado = 1) o -z (lado = -1). */
function construirAla(lado) {
  const b = crearConstructorPorColores();
  b.caja(0, 0, lado * 0.065, 0.15, 0.012, 0.13, '#76808d'); // la bisagra, en el borde de dentro
  const g = b.geometria();
  b.liberar();
  return g;
}

function construirPerro() {
  const pelo = crearConstructorPorColores();
  const det = crearConstructorPorColores();
  const B = '#ffffff';
  pelo.caja(0, 0.2, 0, 0.34, 0.16, 0.14, B);
  pelo.caja(0.22, 0.28, 0, 0.14, 0.13, 0.12, B);
  pelo.caja(0.31, 0.25, 0, 0.08, 0.06, 0.08, B);
  for (const z of [-0.05, 0.05]) pelo.caja(0.2, 0.37, z, 0.05, 0.08, 0.03, B);
  for (const x of [-0.12, 0.12]) for (const z of [-0.05, 0.05]) pelo.caja(x, 0.07, z, 0.05, 0.14, 0.05, B);
  det.caja(0.355, 0.265, 0, 0.025, 0.025, 0.03, '#222222');
  for (const z of [-0.04, 0.04]) det.caja(0.285, 0.31, z, 0.015, 0.02, 0.015, '#111111');
  det.caja(0.14, 0.25, 0, 0.04, 0.17, 0.15, '#d8402a');
  const cola = crearConstructorPorColores();
  cola.caja(-0.05, 0.04, 0, 0.12, 0.035, 0.035, B, 0, 0, 0.7);
  const r = { pelo: pelo.geometria(), detalle: det.geometria(), cola: cola.geometria() };
  pelo.liberar(); det.liberar(); cola.liberar();
  return r;
}

function construirGato() {
  const cuerpo = crearConstructorPorColores();
  cuerpo.esfera(0, 0.1, 0, 0.2, 0.22, 0.17, '#ffffff');
  cuerpo.esfera(-0.04, 0.06, 0, 0.18, 0.13, 0.2, '#ffffff'); // las ancas
  const cabeza = crearConstructorPorColores();
  cabeza.esfera(0, 0, 0, 0.14, 0.13, 0.13, '#ffffff');
  for (const z of [-0.04, 0.04]) cabeza.cono(0.0, 0.085, z, 0.05, 0.07, '#ffffff');
  const ojos = crearConstructorPorColores();
  for (const z of [-0.035, 0.035]) ojos.caja(0.065, 0.02, z, 0.015, 0.025, 0.02, '#9ae04a');
  ojos.caja(0.07, -0.01, 0, 0.012, 0.015, 0.02, '#e88a9a');
  const cola = crearConstructorPorColores();
  cola.caja(-0.08, 0.02, 0, 0.18, 0.035, 0.035, '#ffffff', 0, 0, 0.5);
  const r = { cuerpo: cuerpo.geometria(), cabeza: cabeza.geometria(), ojos: ojos.geometria(), cola: cola.geometria() };
  for (const c of [cuerpo, cabeza, ojos, cola]) c.liberar();
  return r;
}

/**
 * opciones: { escena, presupuesto (() => presupuestoCalle), alSonido (nombre) => void }.
 * Devuelve { actualizar, colocarGato, nuevoPerro, moverPerro, quitarPerro, info, liberar }.
 */
export function crearAnimales({ escena, presupuesto, alSonido = () => {} }) {
  const raiz = new THREE.Group();
  escena.add(raiz);
  const falso = new THREE.Object3D();
  const mCuerpo = new THREE.Matrix4();
  const mAla = new THREE.Matrix4();
  const qCuerpo = new THREE.Quaternion();
  const qAla = new THREE.Quaternion();
  const eCuerpo = new THREE.Euler();
  const vPos = new THREE.Vector3();
  const vEsc = new THREE.Vector3();
  const vUno = new THREE.Vector3(1, 1, 1);

  // ---------- Palomas ----------
  const geoPaloma = construirPaloma();
  const geoAlaD = construirAla(1);
  const geoAlaI = construirAla(-1);
  const matPaloma = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  const matAla = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
  let palomas = []; // { x, y, z, rumbo, estado: 'pica' | 'vuela' | 'ausente' | 'baja', t, espera, fase, vx, vy, dirHuida }
  let mallas = null; // { cuerpo, alaD, alaI, n }
  let ultimoAleteo = -99;

  function crearMallas(n) {
    const cuerpo = new THREE.InstancedMesh(geoPaloma, matPaloma, n);
    const alaD = new THREE.InstancedMesh(geoAlaD, matAla, n);
    const alaI = new THREE.InstancedMesh(geoAlaI, matAla, n);
    for (const m of [cuerpo, alaD, alaI]) { m.frustumCulled = false; m.castShadow = true; raiz.add(m); }
    mallas = { cuerpo, alaD, alaI, n };
    palomas = Array.from({ length: n }, (_, i) => ({
      x: 0, y: 0, z: 1.5, rumbo: 0, estado: 'ausente', t: 0, espera: Math.random() * 2 + i * 0.7, fase: Math.random() * 6.28, vx: 0, vy: 0, picoHasta: 0,
    }));
  }

  function liberarMallas() {
    if (!mallas) return;
    for (const m of [mallas.cuerpo, mallas.alaD, mallas.alaI]) { raiz.remove(m); m.dispose(); }
    mallas = null;
    palomas = [];
  }

  /** La matriz de un ala (la del cuerpo, ya en mCuerpo, por la del giro de la bisagra). */
  function ponerAla(malla, i, lado, angulo) {
    eCuerpo.set(lado * angulo, 0, 0);
    qAla.setFromEuler(eCuerpo);
    mAla.compose(vPos.set(0, 0, lado * 0.05), qAla, vUno);
    malla.setMatrixAt(i, mAla.premultiply(mCuerpo));
  }

  function posarPaloma(p, cx, vista) {
    p.x = cx + (Math.random() * 2 - 1) * vista * 0.6;
    p.z = ACERA_Z[0] + Math.random() * (ACERA_Z[1] - ACERA_Z[0]);
    p.y = 0;
    p.rumbo = Math.random() < 0.5 ? 0 : Math.PI;
    p.estado = 'pica';
    p.t = 0;
    p.picoHasta = 0;
  }

  function actualizarPalomas(dt, t, { cx, vista, noche, amenazas, reducido }) {
    const n = Math.min(presupuesto().palomas, 99);
    if (!(n > 0)) { liberarMallas(); return; }
    if (!mallas || mallas.n !== n) { liberarMallas(); crearMallas(n); }
    const dia = noche < 0.6;
    for (let i = 0; i < n; i++) {
      const p = palomas[i];
      if (!dia && p.estado !== 'ausente') { p.estado = 'ausente'; p.espera = 5 + Math.random() * 5; }
      if (p.estado === 'ausente') {
        p.espera -= dt;
        if (p.espera <= 0 && dia) {
          posarPaloma(p, cx, vista);
          if (!reducido) { p.estado = 'baja'; p.y = 3.5 + Math.random() * 2; p.t = 0; }
        }
      } else if (p.estado === 'baja') { // aterriza aleteando
        p.y -= 2.6 * dt;
        p.fase += dt * 22;
        if (p.y <= 0) { p.y = 0; p.estado = 'pica'; }
      } else if (p.estado === 'pica') {
        let amenaza = null;
        for (let k = 0; k < amenazas.length; k++) { amenaza = amenazaCercana(p, amenazas[k], RADIOS[k] ?? 1.15); if (amenaza) break; }
        if (amenaza) {
          if (reducido) { p.estado = 'ausente'; p.espera = 12 + Math.random() * 10; }
          else {
            p.estado = 'vuela';
            p.t = 0;
            const lado = amenaza.x > p.x ? -1 : 1; // se van hacia el lado contrario
            p.vx = lado * (1.8 + Math.random() * 1.5);
            p.vy = 2.6 + Math.random() * 1.4;
            p.rumbo = lado > 0 ? 0 : Math.PI;
            if (t - ultimoAleteo > 4) { ultimoAleteo = t; alSonido('aleteo'); }
          }
        } else if (!reducido) {
          // Picotea a ráfagas y de vez en cuando da unos pasos.
          p.t += dt;
          if (p.t > p.picoHasta) { p.picoHasta = p.t + esperaAleatoria(Math.random, 1.5, 4); p.fase = Math.random() * 6; }
          const camina = Math.sin(p.fase * 3.1 + p.t * 0.7) > 0.8;
          if (camina) {
            p.x += Math.cos(p.rumbo) * 0.18 * dt;
            if (Math.random() < dt * 0.4) p.rumbo = Math.random() < 0.5 ? 0 : Math.PI;
          }
        }
        if (Math.abs(p.x - cx) > vista + 4) { p.estado = 'ausente'; p.espera = 2 + Math.random() * 4; }
      } else if (p.estado === 'vuela') {
        p.t += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 0.4 * dt;
        p.fase += dt * 24;
        if (p.t > 2.6 || p.y > 6) { p.estado = 'ausente'; p.espera = 10 + Math.random() * 20; }
      }
      // Matrices (con objetos de trabajo reutilizados: nada se crea por fotograma).
      const visible = p.estado !== 'ausente';
      const vuela = visible && (p.estado === 'vuela' || p.estado === 'baja');
      if (!visible) {
        mCuerpo.makeScale(0.0001, 0.0001, 0.0001);
        mallas.cuerpo.setMatrixAt(i, mCuerpo);
        mallas.alaD.setMatrixAt(i, mCuerpo);
        mallas.alaI.setMatrixAt(i, mCuerpo);
        continue;
      }
      const picando = p.estado === 'pica' && !reducido && p.t < p.picoHasta && p.t > p.picoHasta - 0.9;
      eCuerpo.set(0, -p.rumbo, vuela ? 0.5 : picando ? -0.5 * Math.abs(Math.sin(t * 9 + i)) : 0);
      qCuerpo.setFromEuler(eCuerpo);
      mCuerpo.compose(vPos.set(p.x, p.y, p.z), qCuerpo, vEsc.set(1.15, 1.15, 1.15));
      mallas.cuerpo.setMatrixAt(i, mCuerpo);
      // Alas: plegadas junto al cuerpo posado, abiertas y batiendo al volar (la bisagra, a la altura del lomo).
      const aleteo = vuela ? Math.sin(p.fase) * 0.8 + 0.1 : 1.45; // plegada: colgando junto al cuerpo
      mCuerpo.compose(vPos.set(p.x, p.y + 0.11 * 1.15, p.z), qCuerpo, vEsc.set(1.15, 1.15, 1.15));
      ponerAla(mallas.alaD, i, 1, aleteo);
      ponerAla(mallas.alaI, i, -1, aleteo);
    }
    mallas.cuerpo.instanceMatrix.needsUpdate = true;
    mallas.alaD.instanceMatrix.needsUpdate = true;
    mallas.alaI.instanceMatrix.needsUpdate = true;
  }

  // ---------- Perros ----------
  const geoPerro = construirPerro();
  const matsPelo = COLORES_PERRO.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 }));
  const matDetallePerro = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  const matCorrea = new THREE.LineBasicMaterial({ color: '#3a2a1e' });
  const librePerros = [];
  let perrosVivos = 0;
  let proximoLadrido = esperaAleatoria(Math.random, 25, 70);

  function nuevoPerro(dueno, semilla = 0) {
    if (perrosVivos >= presupuesto().perros) return null;
    let e = librePerros.pop();
    if (!e) {
      const g = new THREE.Group();
      const pelo = new THREE.Mesh(geoPerro.pelo, matsPelo[0]);
      const det = new THREE.Mesh(geoPerro.detalle, matDetallePerro);
      const cola = new THREE.Group();
      cola.position.set(-0.17, 0.27, 0);
      cola.add(new THREE.Mesh(geoPerro.cola, matsPelo[0]));
      pelo.castShadow = true;
      g.add(pelo, det, cola);
      const gl = new THREE.BufferGeometry();
      gl.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
      const correa = new THREE.Line(gl, matCorrea);
      correa.frustumCulled = false;
      e = { g, pelo, cola, correa, gl, x: 0, z: 0, rumbo: 0, fase: Math.random() * 6, ladra: 0 };
    }
    const mat = matsPelo[Math.abs(Math.floor(semilla)) % matsPelo.length];
    e.pelo.material = mat;
    e.cola.children[0].material = mat;
    e.x = dueno.x + dueno.sentido * 0.62;
    e.z = dueno.z + 0.28;
    e.g.visible = true;
    e.correa.visible = true;
    raiz.add(e.g, e.correa);
    perrosVivos++;
    return e;
  }

  function moverPerro(e, dueno, dt, t) {
    const n = seguirDueno(e, dueno, dt);
    e.x = n.x; e.z = n.z;
    const corre = 1;
    e.ladra = Math.max(0, e.ladra - dt);
    const salto = e.ladra > 0 ? 0.07 * Math.abs(Math.sin(t * 22)) : 0;
    e.g.position.set(e.x, Math.abs(Math.sin(t * 9 + e.fase)) * 0.025 * corre + salto, e.z);
    e.g.rotation.y = dueno.sentido > 0 ? 0 : Math.PI;
    e.cola.rotation.y = Math.sin(t * 14 + e.fase) * 0.5;
    // Correa: del cuello del perro a la mano del dueño.
    const p = e.gl.attributes.position;
    const sx = dueno.sentido > 0 ? 1 : -1;
    p.setXYZ(0, e.x + sx * 0.14, 0.28, e.z);
    p.setXYZ(1, dueno.x + sx * 0.1, 0.5, dueno.z + 0.1);
    p.needsUpdate = true;
  }

  function quitarPerro(e) {
    if (!e) return;
    raiz.remove(e.g, e.correa);
    e.g.visible = false;
    librePerros.push(e);
    perrosVivos = Math.max(0, perrosVivos - 1);
  }

  /** Algún ladrido de vez en cuando (si hay un perro paseando): devuelve el perro que ladra, para que dé un saltito. */
  function ladridos(dt, perros) {
    proximoLadrido -= dt;
    if (proximoLadrido > 0) return;
    proximoLadrido = esperaAleatoria(Math.random, 35, 90);
    if (!perros.length) return;
    const e = perros[Math.floor(Math.random() * perros.length)];
    e.ladra = 0.5;
    alSonido('ladrido');
  }

  // ---------- Gato ----------
  const geoGato = construirGato();
  const matsGato = COLORES_GATO.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 }));
  const matOjos = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
  let gato = null; // { g, cuerpo, cabeza, cola, x, y, z, dormido }
  let sitioGato = -1;
  let semillaGato = Math.floor(Math.random() * 1000);

  function crearGato() {
    const g = new THREE.Group();
    const mat = matsGato[semillaGato % matsGato.length];
    const cuerpo = new THREE.Mesh(geoGato.cuerpo, mat);
    const cabeza = new THREE.Group();
    cabeza.position.set(0.06, 0.25, 0);
    cabeza.add(new THREE.Mesh(geoGato.cabeza, mat), new THREE.Mesh(geoGato.ojos, matOjos));
    const cola = new THREE.Group();
    cola.position.set(-0.1, 0.04, 0);
    cola.add(new THREE.Mesh(geoGato.cola, mat));
    g.add(cuerpo, cabeza, cola);
    g.scale.setScalar(1.35);
    g.rotation.y = -Math.PI / 2; // mira a la calle (+z)
    raiz.add(g);
    gato = { g, cuerpo, cabeza, cola, dormido: 0, giro: 0, proxGiro: 3 };
  }

  function liberarGato() {
    if (!gato) return;
    raiz.remove(gato.g);
    gato = null;
    sitioGato = -1;
  }

  /** Pone el gato en uno de los tejados (techos: [{ x0, ancho, techo }]); sin presupuesto o sin tejados, lo quita. */
  function colocarGato(techos) {
    if (!presupuesto().gato || !techos.length) { liberarGato(); return; }
    const i = sitioDelGato(techos.length, semillaGato);
    if (!gato) crearGato();
    sitioGato = i;
    const t = techos[i];
    gato.x = t.x0 + t.ancho * 0.3;
    gato.y = t.techo + 0.14;
    gato.z = 0.04;
    gato.g.position.set(gato.x, gato.y, gato.z);
  }

  function actualizarGato(dt, t, { noche, lluvia, nieveTecho, reducido }) {
    if (!gato) return;
    gato.g.visible = !lluvia; // con lluvia se mete en casa
    if (!gato.g.visible) return;
    gato.g.position.y = gato.y + 0.05 * nieveTecho;
    const objetivo = noche > 0.6 ? 1 : 0; // de noche duerme hecho una bola
    gato.dormido += (objetivo - gato.dormido) * Math.min(1, dt * 1.5);
    gato.cuerpo.scale.y = 1 - 0.35 * gato.dormido;
    gato.cabeza.position.y = 0.25 - 0.1 * gato.dormido;
    gato.cabeza.position.x = 0.06 - 0.02 * gato.dormido;
    if (reducido) { gato.cola.rotation.z = 0; gato.cabeza.rotation.y = 0; return; }
    gato.cola.rotation.y = Math.sin(t * 1.6) * 0.5 * (1 - 0.7 * gato.dormido);
    gato.proxGiro -= dt;
    if (gato.proxGiro <= 0) { gato.proxGiro = esperaAleatoria(Math.random, 3, 9); gato.giro = (Math.random() - 0.5) * 1.6; }
    gato.cabeza.rotation.y += (gato.giro * (1 - gato.dormido) - gato.cabeza.rotation.y) * Math.min(1, dt * 3);
  }

  /**
   * amenazas: [peatones, vehiculos] (listas con x y z); perros: los estados que devuelve nuevoPerro de los que pasean;
   * noche 0–1; lluvia: ¿llueve?; nieveTecho 0–1.
   */
  function actualizar(dt, t, { cx, vista, noche, amenazas, reducido, lluvia = false, nieveTecho = 0, perros = [] }) {
    actualizarPalomas(dt, t, { cx, vista, noche, amenazas, reducido });
    actualizarGato(dt, t, { noche, lluvia, nieveTecho, reducido });
    ladridos(dt, perros);
  }

  function liberar() {
    liberarMallas();
    liberarGato();
    for (const e of librePerros) e.gl.dispose();
    librePerros.length = 0;
    escena.remove(raiz);
    for (const g of [geoPaloma, geoAlaD, geoAlaI, ...Object.values(geoPerro), ...Object.values(geoGato)]) g?.dispose();
    for (const m of [matPaloma, matAla, matDetallePerro, matCorrea, matOjos, ...matsPelo, ...matsGato]) m.dispose();
  }

  return {
    actualizar, colocarGato, nuevoPerro, moverPerro, quitarPerro, liberar,
    info: () => ({ palomas: palomas.filter((p) => p.estado !== 'ausente').length, perros: perrosVivos, gato: Boolean(gato && gato.g.visible), volando: palomas.filter((p) => p.estado === 'vuela').length }),
  };
}

