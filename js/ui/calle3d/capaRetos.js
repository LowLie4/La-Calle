// Capa 3D de los retos de calle (docs/retos-de-calle.md): la estatua dorada del «Alma de la calle», en el borde de la acera
// delante de su local, con su nombre en la peana. Las guirnaldas del premio las pone ambienteEvento.js.
//
// Como capaSabotajes.js, va fuera de la firma de la calle: ponerla o quitarla no reconstruye nada. Recibe lo que da visualRetos
// (../textosRetos.js): { alma: { indice, nombre } | null }.
import * as THREE from 'three';
import { crearEtiqueta } from './texturasCalle.js';

const SEGUNDOS_EN_SALIR = 0.7;
const Z_ESTATUA = 2.42; // en una acera de 2,6: más allá de los peatones y de las mesas de la terraza
const ALTO_PEANA = 0.42;

/** Una estrella de cinco puntas con algo de grosor. */
function geometriaEstrella(radio) {
  const forma = new THREE.Shape();
  for (let k = 0; k < 10; k++) {
    const r = k % 2 === 0 ? radio : radio * 0.45;
    const a = Math.PI / 2 + (k * Math.PI) / 5;
    forma[k === 0 ? 'moveTo' : 'lineTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  forma.closePath();
  const g = new THREE.ExtrudeGeometry(forma, { depth: 0.04, bevelEnabled: false });
  g.translate(0, 0, -0.02);
  return g;
}

/** La estatua: una figura con delantal y gorro que levanta una estrella, sobre una peana de piedra con el nombre. */
export function construirEstatua(nombre) {
  const obj = new THREE.Group();
  obj.name = 'estatua-alma';
  const propios = [];
  const guardar = (x) => { propios.push(x); return x; };
  const oro = guardar(new THREE.MeshStandardMaterial({ color: '#e3b23c', metalness: 0.65, roughness: 0.3, emissive: '#7a4a00', emissiveIntensity: 0.35 }));
  const piedra = guardar(new THREE.MeshStandardMaterial({ color: '#d5ccbd', roughness: 0.9 }));
  const poner = (geometria, material, x, y, z) => {
    const m = new THREE.Mesh(guardar(geometria), material);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    obj.add(m);
    return m;
  };
  poner(new THREE.BoxGeometry(0.36, 0.06, 0.34), piedra, 0, 0.03, 0);
  poner(new THREE.BoxGeometry(0.28, ALTO_PEANA - 0.06, 0.26), piedra, 0, 0.06 + (ALTO_PEANA - 0.06) / 2, 0);
  const y = ALTO_PEANA;
  poner(new THREE.CylinderGeometry(0.065, 0.12, 0.34, 12), oro, 0, y + 0.17, 0); // cuerpo
  poner(new THREE.SphereGeometry(0.075, 12, 10), oro, 0, y + 0.41, 0); // cabeza
  poner(new THREE.CylinderGeometry(0.085, 0.065, 0.1, 12), oro, 0, y + 0.51, 0); // gorro
  const brazo = new THREE.CylinderGeometry(0.022, 0.026, 0.26, 8);
  poner(brazo, oro, 0.13, y + 0.42, 0).rotation.z = -0.55; // el que levanta la estrella
  poner(new THREE.CylinderGeometry(0.022, 0.026, 0.2, 8), oro, -0.105, y + 0.22, 0).rotation.z = -0.35;
  const estrella = poner(geometriaEstrella(0.11), oro, 0.215, y + 0.63, 0);

  // La placa: el nombre en una tira dorada delante de la peana, con el ancho que pida hasta un tope.
  const { textura, aspecto } = crearEtiqueta(`✨ ${nombre}`, '#4a3426', '#ffe08a');
  guardar(textura);
  const ancho = Math.min(0.9, 0.15 * aspecto);
  const placa = poner(
    new THREE.PlaneGeometry(ancho, ancho / aspecto),
    guardar(new THREE.MeshBasicMaterial({ map: textura, transparent: true })), 0, 0.27, 0.145,
  );
  placa.castShadow = false;
  return {
    obj,
    actualizar(t) { estrella.rotation.y = t * 0.8; },
    dispose() { for (const p of propios) p.dispose(); },
  };
}

/** Devuelve { actualizar(edificios, retos, t, dt), info(), dispose() }. */
export function crearCapaRetos(escena) {
  let estatua = null; // { indice, nombre, item, escala }
  let anclaje = null; // el arreglo `edificios` con el que se colocó

  function quitar() {
    if (!estatua) return;
    escena.remove(estatua.item.obj);
    estatua.item.dispose();
    estatua = null;
  }

  function actualizar(edificios, retos, t, dt) {
    const alma = retos?.alma ?? null;
    const ed = alma && Array.isArray(edificios) ? edificios.find((x) => x.indice === alma.indice) : null;
    if (!ed) { quitar(); return; }
    if (estatua && (estatua.indice !== alma.indice || estatua.nombre !== alma.nombre)) quitar();
    const recolocar = edificios !== anclaje;
    if (!estatua) {
      const item = construirEstatua(alma.nombre);
      escena.add(item.obj);
      // Con la calle recién dibujada ya está puesta; si llega mientras se mira, crece hasta su tamaño.
      estatua = { indice: alma.indice, nombre: alma.nombre, item, escala: recolocar ? 1 : 0 };
    }
    anclaje = edificios;
    const { item } = estatua;
    item.obj.position.set(ed.x0 + ed.ancho * 0.6, 0, Z_ESTATUA);
    if (estatua.escala < 1) estatua.escala = Math.min(1, estatua.escala + Math.min(0.1, Math.max(0, dt)) / SEGUNDOS_EN_SALIR);
    item.obj.scale.setScalar(Math.max(0.01, estatua.escala));
    item.actualizar(t);
  }

  return { actualizar, info: () => ({ estatua: estatua ? estatua.indice : null }), dispose: quitar };
}
