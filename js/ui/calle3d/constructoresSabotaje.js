// Constructores de lo que los sabotajes dejan ver en la fachada de la calle en 3D (docs/sabotaje.md, 6.5): las manchas de
// pintura, la basura de la acera, la cámara de seguridad con su piloto rojo, la alarma con su luz y el vigilante.
// (Los otros ocho sabotajes están en constructoresSabotajeCatalogo.js; comparten el `kit` y el contrato de aquí.)
//
// Cada constructor devuelve un objeto { obj, fijarOpacidad(o), actualizar(t), dispose() }:
//   obj: el THREE.Object3D (en coordenadas de mundo de la calle: la fachada está en z = 0 y la acera llega hasta z = ACERA)
//   fijarOpacidad(o): de 0 a 1, para aparecer y desaparecer con fundido (las manchas se «desvanecen» al limpiarlas)
//   actualizar(t): animación (piloto, luz, vaho), t en segundos
//   dispose(): libera lo que creó ese objeto (los materiales y las geometrías propias, no lo compartido del `kit`)
// Todo lo que se repite (geometrías, texturas) sale del `kit` que crea `crearKit` y que libera su dueño.
//
// Lo que se ve depende solo de la semilla del sabotaje (../sabotajeVisual.js), así que cada pantalla ve lo mismo.
import * as THREE from 'three';
import { manchasDeSemilla, basuraDeSemilla, COLORES_BOLSA } from '../sabotajeVisual.js';
import { crearTexturasSabotaje, TAMANO_TEXTURA } from './texturasSabotaje.js';
import { crearPersonaje, animarQuieto } from '../interior3d/personajes.js';

const Z_PINTURA = 0.062; // justo delante del zócalo y los pilares (z ≈ 0,05)
const Y_TOPE_PINTURA = 1.4; // la pintura no sube al rótulo (que empieza hacia 1,46)

export const limitar = (v, a, b) => Math.min(b, Math.max(a, v));
const suave = (o) => o * o * (3 - 2 * o);

/** Geometrías y texturas compartidas por todos los objetos de una capa. */
export function crearKit(calidad = 'media') {
  const texturas = crearTexturasSabotaje();
  const geo = {
    plano: new THREE.PlaneGeometry(1, 1),
    esfera: new THREE.SphereGeometry(0.5, 10, 8),
    esferaBaja: new THREE.SphereGeometry(0.5, 7, 5), // moscas y palomas: muchas copias, poco detalle
    cono: new THREE.ConeGeometry(0.5, 1, 10),
    prisma: new THREE.CylinderGeometry(0.5, 0.5, 1, 3), // el triángulo de aviso
    nudo: new THREE.ConeGeometry(0.1, 0.22, 6),
    caja: new THREE.BoxGeometry(1, 1, 1),
    cilindro: new THREE.CylinderGeometry(0.5, 0.5, 1, 12),
  };
  return {
    calidad,
    texturas,
    geo,
    tamTextura: TAMANO_TEXTURA[calidad] ?? TAMANO_TEXTURA.media,
    dispose() {
      texturas.dispose();
      for (const g of Object.values(geo)) g.dispose();
    },
  };
}

/** Un material propio (se libera con el objeto que lo usa). */
export const material = (opciones) => new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0, ...opciones });

// ---------- Pintada ----------
/**
 * Los cuatro sitios de la fachada donde cae una mancha (en el mismo orden que SITIOS_FACHADA del minijuego):
 * { cx, cy, tam } en mundo. `tam` es el lado del cuadrado de la textura; el cuerpo de la mancha mide 0,6 de ese lado.
 */
export function sitiosDePintada(f) {
  const hueco = f.xPuerta - 0.45 - f.xVentana1;
  const derecha = f.x0 + f.ancho - (f.xPuerta + 0.45);
  const sitios = [
    { cx: f.x0 + 0.42, cy: 0.78, tam: 1.05 }, // pilar izquierdo y esquina del escaparate
    { cx: (f.xVentana0 + f.xVentana1) / 2, cy: 0.72, tam: limitar((f.xVentana1 - f.xVentana0) * 0.85, 1.1, 1.7) }, // escaparate
    { cx: f.xVentana1 + hueco / 2, cy: 0.8, tam: limitar(hueco * 1.5, 0.75, 1.05) }, // entre el escaparate y la puerta
    { cx: f.xPuerta + 0.45 + derecha / 2, cy: 0.74, tam: limitar(derecha * 1.6, 0.8, 1.0) }, // pilar derecho
  ];
  for (const s of sitios) s.cy = Math.min(s.cy, Y_TOPE_PINTURA - 0.455 * s.tam); // 0,455 = lo que sube la mancha sobre el centro de su cuadrado
  return sitios;
}

export function construirPintada(kit, f, semilla) {
  const grupo = new THREE.Group();
  grupo.name = 'pintada';
  const sitios = sitiosDePintada(f);
  const materiales = [];
  manchasDeSemilla(semilla).forEach((m, k) => {
    const s = sitios[m.sitio] ?? sitios[k];
    const tam = s.tam * m.escala;
    const mat = material({
      map: kit.texturas.pintada(m.forma, m.color, kit.tamTextura),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      roughness: 0.35, // la pintura fresca brilla un poco
    });
    materiales.push(mat);
    const malla = new THREE.Mesh(kit.geo.plano, mat);
    malla.scale.set(tam, tam, 1);
    // El centro de la mancha queda 0,08 del cuadrado por encima del centro del cuadrado (ver CENTRO_PINTADA).
    malla.position.set(s.cx + m.dx * s.tam, s.cy + m.dy * s.tam * 0.5, Z_PINTURA + k * 0.0008);
    malla.rotation.z = m.giro;
    malla.renderOrder = 2;
    grupo.add(malla);
  });
  return {
    obj: grupo,
    fijarOpacidad(o) { for (const mat of materiales) mat.opacity = o; },
    actualizar() {},
    dispose() { for (const mat of materiales) mat.dispose(); },
  };
}

// ---------- Basura ----------
/**
 * Bolsas, papeles y una caja en la acera, delante de la puerta. `sitio` cambia dónde cae todo (la vista de dentro lo reparte por
 * la acera de delante del local): { centro, ancho, minX, maxX, z0, fondo }; por defecto, 2,8 de ancho centrado en la puerta y
 * desde 0,45 hasta 1,95 de la fachada.
 */
export function construirBasura(kit, f, semilla, sitio = {}) {
  const datos = basuraDeSemilla(semilla);
  const grupo = new THREE.Group();
  grupo.name = 'basura';
  const { centro = f.xPuerta, ancho = 2.8, minX = f.x0 + 0.3, maxX = f.x0 + f.ancho - 0.3, z0 = 0.45, fondo = 1.5 } = sitio;
  const aMundo = (u, v) => ({ x: limitar(centro - ancho / 2 + u * ancho, minX, maxX), z: z0 + v * fondo });
  const propios = [];

  const nBolsas = datos.bolsas.length;
  const matBolsa = material({ color: '#ffffff', roughness: 0.45 });
  const bolsas = new THREE.InstancedMesh(kit.geo.esfera, matBolsa, nBolsas);
  const nudos = new THREE.InstancedMesh(kit.geo.nudo, matBolsa, nBolsas);
  datos.bolsas.forEach((b, i) => {
    const c = new THREE.Color(COLORES_BOLSA[b.color % COLORES_BOLSA.length]);
    bolsas.setColorAt(i, c);
    nudos.setColorAt(i, c);
  });
  bolsas.castShadow = true;
  nudos.castShadow = true;
  grupo.add(bolsas, nudos);
  propios.push(matBolsa, bolsas, nudos);

  const nPapeles = kit.calidad === 'baja' ? Math.ceil(datos.papeles.length / 2) : datos.papeles.length;
  const matPapel = material({ color: '#f4efe0', side: THREE.DoubleSide, roughness: 0.9 });
  const papeles = new THREE.InstancedMesh(kit.geo.plano, matPapel, nPapeles);
  grupo.add(papeles);
  propios.push(matPapel, papeles);

  const matCaja = material({ color: '#b88a54', roughness: 0.85 });
  const caja = new THREE.Mesh(kit.geo.caja, matCaja);
  caja.castShadow = true;
  grupo.add(caja);
  propios.push(matCaja);

  // Vaho verdoso sobre las bolsas (la mitad en calidad baja).
  const matVaho = [];
  const vahos = [];
  const nVahos = kit.calidad === 'baja' ? 3 : Math.min(6, nBolsas);
  for (let i = 0; i < nVahos; i++) {
    const m = new THREE.SpriteMaterial({ map: kit.texturas.halo(), color: '#9ccf5a', transparent: true, depthWrite: false, opacity: 0 });
    const s = new THREE.Sprite(m);
    const p = aMundo(datos.bolsas[i].u, datos.bolsas[i].v);
    s.userData = { x: p.x, z: p.z, fase: i * 0.37 };
    grupo.add(s);
    matVaho.push(m);
    vahos.push(s);
  }
  propios.push(...matVaho);

  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const pos = new THREE.Vector3();
  const esc = new THREE.Vector3();
  let ultimaO = -1;

  function colocar(o) {
    const k = suave(o);
    const hundido = (1 - k) * 0.1;
    datos.bolsas.forEach((b, i) => {
      const p = aMundo(b.u, b.v);
      const s = b.escala * k;
      q.setFromEuler(e.set(0, b.giro, 0));
      bolsas.setMatrixAt(i, m4.compose(pos.set(p.x, 0.13 * b.escala * k + 0.0 - hundido, p.z), q, esc.set(0.36 * s, 0.31 * s, 0.33 * s)));
      nudos.setMatrixAt(i, m4.compose(pos.set(p.x, 0.27 * b.escala * k - hundido, p.z), q, esc.set(s, s, s)));
    });
    for (let i = 0; i < nPapeles; i++) {
      const p = datos.papeles[i];
      const w = aMundo(p.u, p.v);
      q.setFromEuler(e.set(-Math.PI / 2, 0, p.giro, 'YXZ'));
      papeles.setMatrixAt(i, m4.compose(pos.set(w.x, 0.012 + i * 0.0004, w.z), q, esc.set(0.17 * k, 0.12 * k, 1)));
    }
    const c = aMundo(datos.caja.u, datos.caja.v);
    caja.position.set(c.x, 0.11 * k, c.z);
    caja.rotation.set(0, datos.caja.giro, 0);
    caja.scale.set(0.42 * k, 0.22 * k, 0.3 * k);
    for (const m of [bolsas, nudos, papeles]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }
  colocar(1);
  ultimaO = 1;

  let opacidad = 1;
  return {
    obj: grupo,
    fijarOpacidad(o) {
      opacidad = o;
      if (Math.abs(o - ultimaO) > 0.004 || o === 0 || o === 1) { colocar(o); ultimaO = o; }
    },
    actualizar(t) {
      for (const s of vahos) {
        const { x, z, fase } = s.userData;
        const ciclo = (t * 0.35 + fase) % 1;
        s.position.set(x + Math.sin((t + fase * 9) * 1.3) * 0.04, 0.3 + ciclo * 0.55, z);
        const tam = 0.22 + ciclo * 0.22;
        s.scale.set(tam, tam, 1);
        s.material.opacity = Math.sin(ciclo * Math.PI) * 0.34 * opacidad;
      }
    },
    dispose() {
      for (const x of propios) x.dispose?.();
    },
  };
}

// ---------- Defensas ----------
/** Cámara de seguridad junto a la puerta, con un piloto rojo que parpadea. */
export function construirCamara(kit, f) {
  const grupo = new THREE.Group();
  grupo.name = 'camara';
  const cuerpo = material({ color: '#d6d9dc', roughness: 0.45, metalness: 0.2 });
  const oscuro = material({ color: '#2a2d31', roughness: 0.6 });
  const piloto = new THREE.MeshBasicMaterial({ color: '#ff2a2a' });
  const soporte = new THREE.Mesh(kit.geo.caja, oscuro);
  soporte.scale.set(0.05, 0.05, 0.2);
  soporte.position.set(0, 0, 0.1);
  const caja = new THREE.Mesh(kit.geo.caja, cuerpo);
  caja.scale.set(0.16, 0.11, 0.26);
  caja.position.set(0, -0.02, 0.26);
  caja.rotation.x = 0.28; // mira un poco hacia la acera
  const lente = new THREE.Mesh(kit.geo.cilindro, oscuro);
  lente.scale.set(0.07, 0.03, 0.07);
  lente.rotation.x = Math.PI / 2 + 0.28;
  lente.position.set(0, -0.045, 0.4);
  const luz = new THREE.Mesh(kit.geo.esfera, piloto);
  luz.scale.set(0.035, 0.035, 0.035);
  luz.position.set(0.05, 0.045, 0.34);
  grupo.add(soporte, caja, lente, luz);
  grupo.position.set(f.xPuerta - 0.62, 1.28, 0.02);
  const halo = new THREE.SpriteMaterial({ map: kit.texturas.halo(), color: '#ff3030', transparent: true, depthWrite: false, opacity: 0 });
  const brillo = new THREE.Sprite(halo);
  brillo.scale.set(0.2, 0.2, 1);
  brillo.position.copy(luz.position);
  grupo.add(brillo);
  return {
    obj: grupo,
    fijarOpacidad() {},
    actualizar(t) {
      const encendido = (t % 1.6) < 0.8;
      luz.visible = encendido;
      halo.opacity = encendido ? 0.8 : 0;
    },
    dispose() { cuerpo.dispose(); oscuro.dispose(); piloto.dispose(); halo.dispose(); },
  };
}

/** Caja de la alarma en el pilar izquierdo, con una luz que destella. */
export function construirAlarma(kit, f) {
  const grupo = new THREE.Group();
  grupo.name = 'alarma';
  const caja = material({ color: '#b32626', roughness: 0.5 });
  const rejilla = material({ color: '#2a2d31', roughness: 0.6 });
  const baliza = new THREE.MeshBasicMaterial({ color: '#ffb02e' });
  const cuerpo = new THREE.Mesh(kit.geo.caja, caja);
  cuerpo.scale.set(0.2, 0.14, 0.09);
  cuerpo.position.set(0, 0, 0.045);
  const altavoz = new THREE.Mesh(kit.geo.cilindro, rejilla);
  altavoz.scale.set(0.07, 0.02, 0.07);
  altavoz.rotation.x = Math.PI / 2;
  altavoz.position.set(0, 0, 0.1);
  const luz = new THREE.Mesh(kit.geo.esfera, baliza);
  luz.scale.set(0.07, 0.07, 0.07);
  luz.position.set(0, 0.11, 0.05);
  grupo.add(cuerpo, altavoz, luz);
  grupo.position.set(f.x0 + 0.17, 1.12, 0.03);
  const halo = new THREE.SpriteMaterial({ map: kit.texturas.halo(), color: '#ff7a2e', transparent: true, depthWrite: false, opacity: 0 });
  const brillo = new THREE.Sprite(halo);
  brillo.scale.set(0.45, 0.45, 1);
  brillo.position.copy(luz.position);
  grupo.add(brillo);
  return {
    obj: grupo,
    fijarOpacidad() {},
    actualizar(t) {
      const encendido = (t % 1.2) < 0.45;
      luz.visible = encendido;
      halo.opacity = encendido ? 0.85 : 0.1;
    },
    dispose() { caja.dispose(); rejilla.dispose(); baliza.dispose(); halo.dispose(); },
  };
}

/** Vigilante de uniforme azul con gorra, de pie junto a la puerta mirando a la calle. */
export function construirVigilante(kit, f, semilla = 0, z = 0.62) {
  const grupo = new THREE.Group();
  grupo.name = 'vigilante';
  const p = crearPersonaje('camarero', Math.abs(Math.floor(semilla)) % 997 + 3, '#1d2b4f');
  p.scale.setScalar(1.3);
  p.position.set(f.xPuerta - 0.85, 0, z);
  p.rotation.y = 0.15;
  const gorra = material({ color: '#17233f', roughness: 0.7 });
  const visera = material({ color: '#0f1830', roughness: 0.5 });
  const copa = new THREE.Mesh(kit.geo.cilindro, gorra);
  copa.scale.set(0.24, 0.07, 0.24);
  copa.position.set(0, 0.14, 0);
  const alero = new THREE.Mesh(kit.geo.caja, visera);
  alero.scale.set(0.2, 0.012, 0.1);
  alero.position.set(0, 0.125, 0.15);
  const cabeza = p.userData.cabeza ?? p;
  cabeza.add(copa, alero);
  grupo.add(p);
  return {
    obj: grupo,
    fijarOpacidad() {},
    actualizar(t) { animarQuieto(p, t); },
    dispose() { gorra.dispose(); visera.dispose(); },
  };
}
