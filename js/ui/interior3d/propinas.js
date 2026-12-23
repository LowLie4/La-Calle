// Propinas que vuelan (0.40.5): al cobrar, unas monedas saltan del cliente a la barra o a la caja y un «+X» sube y se desvanece
// (con la propina aparte cuando la hay; si es alta, con destello). Sustituye al «+X» y a las monedas que salían de la mesa:
// el cobro se dibuja una sola vez. Las monedas son UNA malla instanciada; los textos, una piscina de sprites con lienzo.
// Es solo visual: el importe y la propina vienen de lo que ya sabe la interfaz (graficosLocal.js, desglosePago).
import * as THREE from 'three';
import { desglosePago, esPropinaAlta, textoMas, monedasDelCobro } from './graficosLocal.js';

const VIDA_TEXTO = 1.5;
const VUELO = 0.75; // segundos que tarda una moneda en llegar
const RETRASO = 0.1; // entre una moneda y la siguiente del mismo cobro

/**
 * capa: grupo de three; particulas: { destellos, chispas } de particulas.js (pueden estar a tope 0).
 * Devuelve { cobro, actualizar, fijar, vaciar, info, dispose }.
 */
export function crearPropinas(capa, particulas, { maxMonedas = 18, maxTextos = 8 } = {}) {
  // ----- Monedas: una malla instanciada -----
  const geo = new THREE.CylinderGeometry(0.075, 0.075, 0.025, 12);
  geo.rotateX(Math.PI / 2); // de canto, mirando hacia +z: al girar sobre y destella
  const mat = new THREE.MeshBasicMaterial({ color: '#ffc928' });
  const malla = new THREE.InstancedMesh(geo, mat, maxMonedas);
  malla.frustumCulled = false;
  malla.renderOrder = 7;
  malla.count = 0;
  capa.add(malla);
  const monedas = Array.from({ length: maxMonedas }, () => ({
    activa: false, espera: 0, t: 0, desde: new THREE.Vector3(), hasta: new THREE.Vector3(), arco: 0.6, giro: 0, alta: false,
  }));
  let topeMonedas = maxMonedas;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
  let monedasVivas = 0;

  // ----- Textos: sprites con su lienzo -----
  const textos = Array.from({ length: maxTextos }, () => {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 96;
    const tx = new THREE.CanvasTexture(c);
    tx.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, transparent: true, depthTest: false }));
    sp.renderOrder = 12;
    sp.scale.set(1.1, 0.41, 1);
    sp.visible = false;
    sp.userData = { vida: 0, y0: 0, canvas: c, textura: tx, alta: false };
    capa.add(sp);
    return sp;
  });
  let topeTextos = maxTextos;
  let movimiento = true;

  function pintarTexto(sp, total, propina, alta) {
    const g = sp.userData.canvas.getContext('2d');
    g.clearRect(0, 0, 256, 96);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.font = `700 ${alta ? 48 : 44}px "Fredoka Variable", system-ui, sans-serif`;
    g.lineWidth = 9; g.strokeStyle = '#3a2a1e';
    const y = propina > 0 ? 34 : 48;
    g.strokeText(textoMas(total), 128, y);
    g.fillStyle = alta ? '#ffe066' : '#ffd23f';
    g.fillText(textoMas(total), 128, y);
    if (propina > 0) { // la propina, aparte y más pequeña
      const t = `🪙 ${textoMas(propina)}`;
      g.font = '700 28px "Fredoka Variable", system-ui, sans-serif';
      g.lineWidth = 7;
      g.strokeText(t, 128, 74);
      g.fillStyle = '#9ff0c8';
      g.fillText(t, 128, 74);
    }
    sp.userData.textura.needsUpdate = true;
  }

  function sacarTexto(x, y, z, total, propina, alta) {
    let usados = 0;
    let libre = null;
    for (const sp of textos) { if (sp.visible) usados += 1; else libre ??= sp; }
    if (!libre || usados >= topeTextos) return;
    pintarTexto(libre, total, propina, alta);
    libre.userData.vida = VIDA_TEXTO;
    libre.userData.y0 = y;
    libre.userData.alta = alta;
    libre.position.set(x, y, z);
    libre.material.opacity = 0;
    libre.visible = true;
  }

  /**
   * Un cobro. desde / hasta: { x, y, z } del cliente y de la barra o la caja. pago: lo cobrado en céntimos (propina incluida);
   * factor: el multiplicador de propina del local; personas: comensales o artículos (más monedas).
   */
  function cobro({ desde, hasta, pago, factor = 1, personas = 1 }) {
    const d = desglosePago(pago, factor);
    const alta = esPropinaAlta(d.propina, d.total);
    if (d.total > 0) sacarTexto(desde.x, desde.y + 0.55, desde.z, d.total, d.propina, alta);
    if (alta && movimiento) destello(desde.x, desde.y + 0.4, desde.z, 8);
    if (topeMonedas <= 0 || !movimiento) return;
    const n = monedasDelCobro(personas, alta);
    let lanzadas = 0;
    for (const m of monedas) {
      if (lanzadas >= n) break;
      if (m.activa) continue;
      if (monedasVivas + lanzadas >= topeMonedas) break;
      m.activa = true;
      m.t = 0;
      m.espera = lanzadas * RETRASO;
      m.desde.set(desde.x + (Math.random() - 0.5) * 0.2, desde.y + 0.25, desde.z + (Math.random() - 0.5) * 0.2);
      m.hasta.set(hasta.x + (Math.random() - 0.5) * 0.18, hasta.y, hasta.z + (Math.random() - 0.5) * 0.18);
      m.arco = 0.5 + Math.random() * 0.4;
      m.giro = 10 + Math.random() * 8;
      m.alta = alta;
      lanzadas += 1;
    }
  }

  function destello(x, y, z, n) {
    const ds = particulas?.destellos;
    if (!ds) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 0.5 + Math.random() * 0.7;
      ds.emitir({ x, y, z, vx: Math.cos(a) * v, vy: 0.5 + Math.random() * 0.8, vz: Math.sin(a) * v, vida: 0.5 + Math.random() * 0.4, r: 1, g: 0.85, b: 0.3, a: 1 });
    }
  }

  function actualizar(dt) {
    let n = 0;
    for (const m of monedas) {
      if (!m.activa) continue;
      if (m.espera > 0) { m.espera -= dt; continue; }
      m.t += dt;
      const u = Math.min(1, m.t / VUELO);
      if (u >= 1) { // llegó: un destello pequeño
        m.activa = false;
        if (m.alta) destello(m.hasta.x, m.hasta.y + 0.1, m.hasta.z, 3);
        continue;
      }
      const k = u * u * (3 - 2 * u);
      p.set(
        m.desde.x + (m.hasta.x - m.desde.x) * k,
        m.desde.y + (m.hasta.y - m.desde.y) * k + Math.sin(u * Math.PI) * m.arco,
        m.desde.z + (m.hasta.z - m.desde.z) * k,
      );
      e.set(0, m.t * m.giro, 0);
      q.setFromEuler(e);
      const tam = u > 0.85 ? (1 - u) / 0.15 : 1; // se encoge al llegar
      s.setScalar(Math.max(0.05, tam));
      m4.compose(p, q, s);
      malla.setMatrixAt(n++, m4);
    }
    monedasVivas = n;
    for (const m of monedas) if (m.activa && m.espera > 0) monedasVivas += 1;
    malla.count = n;
    malla.instanceMatrix.needsUpdate = n > 0 || malla.userData.sucia === true;
    malla.userData.sucia = n > 0;
    malla.visible = n > 0;

    for (const sp of textos) {
      if (!sp.visible) continue;
      const u = sp.userData;
      u.vida -= dt;
      if (u.vida <= 0) { sp.visible = false; continue; }
      const k = 1 - u.vida / VIDA_TEXTO; // 0 → 1
      sp.position.y = u.y0 + (movimiento ? Math.min(1, k * 1.4) * 0.6 : 0);
      sp.material.opacity = Math.min(1, k * 10) * Math.min(1, u.vida * 2.2);
      const pop = movimiento && k < 0.18 ? 1 + 0.25 * Math.sin((k / 0.18) * Math.PI) : 1;
      sp.scale.set(1.1 * pop * (u.alta ? 1.15 : 1), 0.41 * pop * (u.alta ? 1.15 : 1), 1);
    }
  }

  return {
    cobro,
    actualizar,
    fijar({ monedas: nm, textos: nt, movimiento: mov }) {
      topeMonedas = Math.max(0, Math.min(maxMonedas, nm));
      topeTextos = Math.max(0, Math.min(maxTextos, nt));
      movimiento = mov;
      if (topeMonedas === 0) for (const m of monedas) m.activa = false;
      let vistos = 0;
      for (const sp of textos) if (sp.visible && ++vistos > topeTextos) sp.visible = false;
    },
    vaciar() {
      for (const m of monedas) m.activa = false;
      for (const sp of textos) sp.visible = false;
      malla.count = 0;
      malla.visible = false;
    },
    info: () => ({ monedas: monedasVivas, textos: textos.filter((t) => t.visible).length }),
    dispose() {
      capa.remove(malla);
      malla.dispose();
      geo.dispose();
      mat.dispose();
      for (const sp of textos) { capa.remove(sp); sp.material.dispose(); sp.userData.textura.dispose(); }
    },
  };
}
