// Clima visible en el suelo y los tejados de la calle en 3D (las reglas, en climaReglas.js; la lluvia que cae y los copos,
// en ambienteEvento.js y nieve3d.js, que ya existían):
//  - suelo mojado: el asfalto y las aceras se oscurecen y brillan más con la lluvia y se secan despacio después;
//  - charcos que reflejan el cielo, ondas de las gotas al caer y destellos de las farolas y los rótulos sobre el suelo mojado;
//  - nieve que se posa poco a poco en tejados, cornisas, balcones, aceras, calzada, farolas y copas de los árboles, y se
//    derrite con el buen tiempo (los coches y las motos llevan su propia capa: vehiculos.js).
// Todo lo que se crea en construir() cuelga del grupo de la calle y se libera con ella (registrar); lo que cambia cada
// fotograma es la humedad y la nieve (viven aquí, así que reconstruir la calle no las reinicia). Sin movimiento
// (prefers-reduced-motion) no hay ondas ni salpicaduras. Es parte visual: puede usar Math.random.
import * as THREE from 'three';
import { avanzarHumedad, avanzarNieve, aspectoMojado, opacidadDestello, opacidadCharcos, nieveEnMobiliario } from './climaReglas.js';

const mod = (a, n) => ((a % n) + n) % n;
const ANCHO_VENTANA = 44; // los charcos se reparten por una ventana de este ancho alrededor de la cámara y dan la vuelta

function lienzo(ancho, alto) {
  const c = document.createElement('canvas');
  c.width = ancho;
  c.height = alto;
  return c;
}

/** Ruido suave para las manchas de nieve: una cuadrícula pequeña de grises al azar, ampliada con suavizado. */
function texturaRuido() {
  const c = lienzo(128, 128);
  const g = c.getContext('2d');
  const pequeno = lienzo(12, 12);
  const gp = pequeno.getContext('2d');
  const datos = gp.createImageData(12, 12);
  for (let i = 0; i < 144; i++) { const v = Math.floor(Math.random() * 256); datos.data.set([v, v, v, 255], i * 4); }
  gp.putImageData(datos, 0, 0);
  g.imageSmoothingEnabled = true;
  g.drawImage(pequeno, 0, 0, 128, 128);
  const medio = lienzo(40, 40);
  const gm = medio.getContext('2d');
  const d2 = gm.createImageData(40, 40);
  for (let i = 0; i < 1600; i++) { const v = Math.floor(Math.random() * 256); d2.data.set([v, v, v, 255], i * 4); }
  gm.putImageData(d2, 0, 0);
  g.globalAlpha = 0.45;
  g.drawImage(medio, 0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** El reflejo alargado de una luz sobre el suelo mojado: claro junto a la luz (arriba de la imagen) y se apaga hacia la cámara. */
function texturaDestello() {
  const c = lienzo(32, 128);
  const g = c.getContext('2d');
  const d = g.createImageData(32, 128);
  for (let y = 0; y < 128; y++) {
    const v = 1 - y / 127; // 1 arriba (junto a la luz)
    for (let x = 0; x < 32; x++) {
      const u = (x - 15.5) / 15.5;
      const a = Math.pow(v, 1.6) * Math.exp(-(u * u) / 0.18);
      d.data.set([255, 255, 255, Math.round(255 * a)], (y * 32 + x) * 4);
    }
  }
  g.putImageData(d, 0, 0);
  return new THREE.CanvasTexture(c);
}

/** Material blanco de nieve para el suelo, con manchas: la cobertura (0–1) decide qué parte del suelo queda cubierta. */
function materialNieveSuelo(ruido, repX, repY, opacidad) {
  const textura = ruido.clone();
  textura.repeat.set(repX, repY);
  textura.needsUpdate = true;
  const cobertura = { value: 0 };
  const mat = new THREE.MeshStandardMaterial({
    color: '#f4f8ff', roughness: 0.92, transparent: true, opacity: opacidad, alphaMap: textura, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.cobertura = cobertura;
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform float cobertura;\nvoid main() {')
      .replace('#include <alphamap_fragment>', `
        #ifdef USE_ALPHAMAP
          float ruidoNieve = texture2D( alphaMap, vAlphaMapUv ).g;
          diffuseColor.a *= smoothstep( 1.0 - cobertura - 0.1, 1.0 - cobertura + 0.1, ruidoNieve );
        #endif`);
  };
  mat.customProgramCacheKey = () => 'nieveSuelo';
  return { mat, textura, cobertura };
}

/**
 * opciones: { presupuesto: () => presupuestoCalle(calidad) }.
 * Devuelve { construir, actualizar, fijarNieve, fijarHumedad, info, liberar }.
 */
export function crearClimaCalle({ presupuesto }) {
  let humedad = 0;
  let nieve = 0;
  let derritiendo = 0;
  let ultimaHumedadAplicada = -1;
  let ultimaNieveAplicada = -1;
  let r = null; // lo que se creó en construir()
  const color = new THREE.Color();
  const m4 = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const esc = new THREE.Vector3();
  const identidad = new THREE.Quaternion();

  function construir(grupo, registrar, info) {
    const p = presupuesto();
    const { geom } = info;
    const ruido = texturaRuido();
    registrar(ruido);
    r = { superficies: [], charcos: null, ondas: null, destellos: null, cajasNieve: null, copasNieve: null, items: [], copas: [], suelos: [] };

    // ----- Suelo mojado: guarda cómo era cada material para volver a él al secarse -----
    for (const m of info.superficies) r.superficies.push({ material: m, rugosidad: m.roughness, color: m.color.clone() });

    // ----- Nieve en el suelo (aceras y calzada) -----
    const lonA = info.largo;
    const aceraN = materialNieveSuelo(ruido, lonA / 7, 0.5, 0.96);
    const aceraE = materialNieveSuelo(ruido, lonA / 7, 0.3, 0.96);
    const calzada = materialNieveSuelo(ruido, lonA / 9, 0.5, 0.78);
    for (const x of [aceraN, aceraE, calzada]) { registrar(x.mat); registrar(x.textura); }
    const tramos = [
      [aceraN, -0.02, geom.ACERA + 0.02, 0.012],
      [calzada, geom.ACERA, geom.ACERA + geom.CALZADA, 0.004],
      [aceraE, geom.ACERA + geom.CALZADA, geom.ACERA + geom.CALZADA + geom.ACERA_ENFRENTE, 0.012],
    ];
    for (const [{ mat, cobertura }, z0, z1, y] of tramos) {
      const g = new THREE.PlaneGeometry(lonA, z1 - z0);
      g.rotateX(-Math.PI / 2);
      registrar(g);
      const m = new THREE.Mesh(g, mat);
      m.position.set(info.xa + lonA / 2, y, (z0 + z1) / 2);
      m.receiveShadow = true;
      m.renderOrder = 1;
      m.visible = false;
      grupo.add(m);
      r.suelos.push({ malla: m, cobertura, factor: mat === calzada.mat ? 0.75 : 1 });
    }

    // ----- Nieve en tejados, cornisas, balcones y farolas (cajas) y en las copas (esferas) -----
    const items = r.items;
    for (const t of info.techos) {
      items.push({ x: t.x0 + t.ancho / 2, y: t.techo, z: -2.05, sx: t.ancho - 0.02, sz: 3.85, alto: 0.17, mobiliario: false });
      items.push({ x: t.x0 + t.ancho / 2, y: t.techo + 0.14, z: 0.02, sx: t.ancho + 0.1, sz: 0.36, alto: 0.05, mobiliario: false });
    }
    if (p.nieveEnMobiliario) {
      for (const b of info.balcones) items.push({ x: b.x, y: b.y, z: 0.17, sx: 0.9, sz: 0.36, alto: 0.05, mobiliario: true });
      for (const f of info.farolas) items.push({ x: f.x, y: f.yTop, z: f.zTop, sx: 0.26, sz: 0.26, alto: 0.05, mobiliario: true });
    }
    if (items.length) {
      const g = new THREE.BoxGeometry(1, 1, 1);
      const m = new THREE.MeshStandardMaterial({ color: '#f4f8ff', roughness: 0.9 });
      registrar(g); registrar(m);
      const cajas = new THREE.InstancedMesh(g, m, items.length);
      cajas.frustumCulled = false;
      cajas.receiveShadow = true;
      cajas.visible = false;
      grupo.add(cajas);
      r.cajasNieve = cajas;
    }
    if (p.nieveEnMobiliario && info.arboles.length) {
      const g = new THREE.SphereGeometry(1, 8, 5);
      const m = new THREE.MeshStandardMaterial({ color: '#f4f8ff', roughness: 0.9 });
      registrar(g); registrar(m);
      const copas = new THREE.InstancedMesh(g, m, info.arboles.length);
      copas.frustumCulled = false;
      copas.visible = false;
      grupo.add(copas);
      r.copasNieve = copas;
      r.copas = info.arboles;
    }

    // ----- Charcos, ondas y destellos (media y alta) -----
    if (p.charcos > 0) {
      const g = new THREE.CircleGeometry(0.5, 14);
      g.rotateX(-Math.PI / 2);
      const m = new THREE.MeshBasicMaterial({
        color: '#9fb4c8', transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
      });
      registrar(g); registrar(m);
      const malla = new THREE.InstancedMesh(g, m, p.charcos);
      malla.frustumCulled = false;
      malla.visible = false;
      malla.renderOrder = 2;
      grupo.add(malla);
      const total = geom.ACERA + geom.CALZADA + geom.ACERA_ENFRENTE;
      r.charcos = {
        malla, mat: m, n: p.charcos,
        u: Array.from({ length: p.charcos }, (_, i) => (i + Math.random() * 0.9) / p.charcos),
        z: Array.from({ length: p.charcos }, () => 0.5 + Math.random() * (total - 0.9)),
        sx: Array.from({ length: p.charcos }, () => 0.9 + Math.random() * 1.5),
        sz: Array.from({ length: p.charcos }, () => 0.5 + Math.random() * 0.7),
      };
    }
    if (p.ondas > 0) {
      const g = new THREE.RingGeometry(0.78, 1, 18);
      g.rotateX(-Math.PI / 2);
      const m = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
      registrar(g); registrar(m);
      const malla = new THREE.InstancedMesh(g, m, p.ondas);
      malla.frustumCulled = false;
      malla.visible = false;
      malla.renderOrder = 3;
      for (let i = 0; i < p.ondas; i++) malla.setColorAt(i, color.setScalar(0));
      malla.instanceColor.needsUpdate = true;
      grupo.add(malla);
      r.ondas = {
        malla, n: p.ondas,
        x: new Float32Array(p.ondas), z: new Float32Array(p.ondas), t: Float32Array.from({ length: p.ondas }, () => Math.random()), vida: new Float32Array(p.ondas).fill(0.9),
        total: geom.ACERA + geom.CALZADA + geom.ACERA_ENFRENTE,
      };
    }
    if (p.destellos && (info.farolas.length || info.rotulos.length)) {
      const tex = texturaDestello();
      const g = new THREE.PlaneGeometry(1, 1);
      g.rotateX(-Math.PI / 2);
      const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
      registrar(tex); registrar(g); registrar(m);
      const n = info.farolas.length + info.rotulos.length;
      const malla = new THREE.InstancedMesh(g, m, n);
      malla.frustumCulled = false;
      malla.visible = false;
      malla.renderOrder = 3;
      let k = 0;
      for (const f of info.farolas) { // bajo cada farola: un reflejo ancho que baja hacia la calzada
        pos.set(f.x, 0.02, f.zTop + 1.4);
        esc.set(0.7, 1, 3.2);
        malla.setMatrixAt(k, m4.compose(pos, identidad, esc));
        malla.setColorAt(k, color.set('#ffcf8a'));
        k++;
      }
      for (const s of info.rotulos) { // bajo cada rótulo
        pos.set(s.x, 0.02, 1.4);
        esc.set(Math.max(0.6, s.ancho * 0.8), 1, 2.6);
        malla.setMatrixAt(k, m4.compose(pos, identidad, esc));
        malla.setColorAt(k, color.set(s.color ?? '#ffe3b8'));
        k++;
      }
      malla.instanceMatrix.needsUpdate = true;
      malla.instanceColor.needsUpdate = true;
      grupo.add(malla);
      r.destellos = { malla, mat: m };
    }
    ultimaHumedadAplicada = -1;
    ultimaNieveAplicada = -1;
  }

  function aplicarHumedad() {
    if (!r) return;
    const a = aspectoMojado(humedad);
    for (const s of r.superficies) {
      s.material.roughness = s.rugosidad * a.rugosidad;
      s.material.color.copy(s.color).multiplyScalar(a.oscuro);
    }
    ultimaHumedadAplicada = humedad;
  }

  function aplicarNieve() {
    if (!r) return;
    const fm = nieveEnMobiliario(nieve);
    for (const s of r.suelos) {
      s.cobertura.value = nieve * s.factor;
      s.malla.visible = nieve > 0.01;
    }
    if (r.cajasNieve) {
      let hay = false;
      r.items.forEach((it, i) => {
        const f = it.mobiliario ? fm : nieve;
        const alto = Math.max(0.0001, it.alto * f);
        if (f > 0.01) hay = true;
        m4.compose(pos.set(it.x, it.y + alto / 2, it.z), identidad, esc.set(f > 0.01 ? it.sx : 0.0001, alto, f > 0.01 ? it.sz : 0.0001));
        r.cajasNieve.setMatrixAt(i, m4);
      });
      r.cajasNieve.instanceMatrix.needsUpdate = true;
      r.cajasNieve.visible = hay;
    }
    if (r.copasNieve) {
      r.copas.forEach((a, i) => {
        const f = fm;
        m4.compose(pos.set(a.x, a.y + a.radio * 0.6, a.z), identidad, esc.set(f > 0.01 ? a.radio * 0.85 * f : 0.0001, a.radio * 0.4 * f + 0.0001, f > 0.01 ? a.radio * 0.85 * f : 0.0001));
        r.copasNieve.setMatrixAt(i, m4);
      });
      r.copasNieve.instanceMatrix.needsUpdate = true;
      r.copasNieve.visible = fm > 0.01;
    }
    ultimaNieveAplicada = nieve;
  }

  /**
   * lluvia: ¿llueve (evento de calle)?; nevando: intensidad de la nevada 0–1 (nieve3d); calor: ¿ola de calor?;
   * noche 0–1; cx: centro de la vista; lejania: factorLejania; reducido: prefers-reduced-motion; cielo: color del cielo (THREE.Color).
   * Devuelve { humedad, nieve, nieveMobiliario }.
   */
  function actualizar(dt, { lluvia = false, nevando = 0, calor = false, noche = 0, cx = 0, lejania = 1, reducido = false, cielo = null } = {}) {
    const n = avanzarNieve(nieve, { nevando, lluvia, calor }, dt);
    nieve = n.nieve;
    derritiendo = n.derritiendo;
    humedad = avanzarHumedad(humedad, { lluvia: lluvia ? 1 : 0, derritiendo }, dt);
    if (!r) return { humedad, nieve, nieveMobiliario: nieveEnMobiliario(nieve) };
    if (Math.abs(humedad - ultimaHumedadAplicada) > 0.004 || (humedad === 0) !== (ultimaHumedadAplicada === 0)) aplicarHumedad();
    if (Math.abs(nieve - ultimaNieveAplicada) > 0.004 || (nieve === 0) !== (ultimaNieveAplicada === 0)) aplicarNieve();

    const velo = 1 - nieve; // la nieve tapa los charcos y los destellos
    if (r.charcos) {
      const c = r.charcos;
      const op = opacidadCharcos(humedad) * velo;
      c.malla.visible = op > 0.01;
      if (c.malla.visible) {
        c.mat.opacity = op;
        if (cielo) c.mat.color.copy(cielo).multiplyScalar(0.8 + 0.2 * (1 - noche));
        const ancho = ANCHO_VENTANA * lejania;
        for (let i = 0; i < c.n; i++) {
          const x = cx - ancho / 2 + mod(c.u[i] * ancho - cx, ancho);
          c.malla.setMatrixAt(i, m4.compose(pos.set(x, 0.014, c.z[i]), identidad, esc.set(c.sx[i], 1, c.sz[i])));
        }
        c.malla.instanceMatrix.needsUpdate = true;
      }
    }
    if (r.ondas) {
      const o = r.ondas;
      const activa = lluvia && humedad > 0.4 && !reducido;
      o.malla.visible = activa;
      if (activa) {
        const ancho = ANCHO_VENTANA * lejania * 0.8;
        for (let i = 0; i < o.n; i++) {
          o.t[i] += dt / o.vida[i];
          if (o.t[i] >= 1) {
            o.t[i] = 0;
            o.vida[i] = 0.6 + Math.random() * 0.6;
            o.x[i] = cx + (Math.random() - 0.5) * ancho;
            o.z[i] = 0.4 + Math.random() * (o.total - 0.7);
          }
          const k = o.t[i];
          const radio = 0.05 + 0.32 * k;
          o.malla.setMatrixAt(i, m4.compose(pos.set(o.x[i], 0.02, o.z[i]), identidad, esc.set(radio, 1, radio)));
          o.malla.setColorAt(i, color.setScalar((1 - k) * (1 - k) * 0.5 * (0.4 + 0.6 * (1 - noche * 0.6))));
        }
        o.malla.instanceMatrix.needsUpdate = true;
        o.malla.instanceColor.needsUpdate = true;
      }
    }
    if (r.destellos) {
      const op = opacidadDestello(humedad, noche) * velo * 0.85;
      r.destellos.malla.visible = op > 0.01;
      r.destellos.mat.opacity = op;
    }
    return { humedad, nieve, nieveMobiliario: nieveEnMobiliario(nieve) };
  }

  return {
    construir,
    actualizar,
    /** Para el modo desarrollador: deja la nieve acumulada (0–1) o la humedad (0–1) de golpe. */
    fijarNieve(v) { nieve = Math.min(1, Math.max(0, Number(v) || 0)); ultimaNieveAplicada = -1; },
    fijarHumedad(v) { humedad = Math.min(1, Math.max(0, Number(v) || 0)); ultimaHumedadAplicada = -1; },
    liberar() { r = null; },
    info: () => ({ humedad: Number(humedad.toFixed(2)), nieve: Number(nieve.toFixed(2)), charcos: r?.charcos?.malla.visible ? r.charcos.n : 0, ondas: r?.ondas?.malla.visible ? r.ondas.n : 0 }),
  };
}
