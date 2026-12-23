// Página auxiliar de herramientas/miniaturas.mjs: monta cada objeto del catálogo con los mismos modelos del
// interior (construirObjeto) y lo fotografía en un lienzo cuadrado con fondo transparente.
import * as THREE from 'three';
import { cargarModelos, construirObjeto } from '../js/ui/interior3d/modelos.js';

const lienzo = document.getElementById('lienzo');
const renderer = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(512, 512, false);
renderer.setClearColor(0x000000, 0);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
renderer.shadowMap.enabled = true;

const escena = new THREE.Scene();
escena.add(new THREE.HemisphereLight('#fff4e0', '#6a5444', 1.5));
const sol = new THREE.DirectionalLight('#fff1d6', 2.4);
sol.position.set(3, 6, 4);
sol.castShadow = true;
sol.shadow.mapSize.set(1024, 1024);
sol.shadow.radius = 3;
escena.add(sol);
// Suelo invisible que solo recibe la sombra.
const suelo = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.ShadowMaterial({ opacity: 0.22 }));
suelo.rotation.x = -Math.PI / 2;
suelo.receiveShadow = true;
escena.add(suelo);

const camara = new THREE.PerspectiveCamera(30, 1, 0.05, 100);
let actual = null;

window.listo = cargarModelos('/').then((n) => n);
window.fotografiar = (tipo) => {
  if (actual) escena.remove(actual);
  const { grupo } = construirObjeto(tipo, { estilo: 'taberna', manteles: false, llenado: 1 });
  grupo.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  actual = grupo;
  escena.add(grupo);
  // Encuadre: vista de tres cuartos desde arriba, ajustada a la esfera que envuelve el objeto.
  const caja = new THREE.Box3().setFromObject(grupo);
  const esfera = caja.getBoundingSphere(new THREE.Sphere());
  const dir = new THREE.Vector3(0.75, 0.72, 1).normalize();
  const distancia = (esfera.radius * 1.12) / Math.sin(THREE.MathUtils.degToRad(camara.fov / 2));
  camara.position.copy(esfera.center).addScaledVector(dir, distancia);
  camara.lookAt(esfera.center);
  sol.target.position.copy(esfera.center);
  sol.target.updateMatrixWorld();
  sol.shadow.camera.left = sol.shadow.camera.bottom = -esfera.radius * 2;
  sol.shadow.camera.right = sol.shadow.camera.top = esfera.radius * 2;
  sol.shadow.camera.updateProjectionMatrix();
  renderer.render(escena, camara);
  // Se renderiza a 512 px y se reduce a 256 px: bordes más suaves y archivos ligeros.
  const pequeno = document.createElement('canvas');
  pequeno.width = pequeno.height = 256;
  const ctx = pequeno.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(lienzo, 0, 0, 256, 256);
  return pequeno.toDataURL('image/png');
};
