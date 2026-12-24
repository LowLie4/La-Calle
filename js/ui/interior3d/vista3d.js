// Interior del local en 3D: diorama isométrico con paredes en corte, muebles (KayKit CC0 o hechos por
// código), personajes chibi y el editor del plano (fantasma verde/rojo, selección y avisos).
// Una casilla del plano = 1 unidad. x crece hacia la derecha; z hacia la calle (cocina → sala → terraza).
import * as THREE from 'three';
import { OBJETOS, nivelObjeto } from '../../sim/datos/objetos.js';
import { zonasDelLocal, reservadas, dimensiones } from '../../sim/plano.js';
import { crearServicio } from '../servicio.js';
import { crearServicioTienda } from '../servicioTienda.js';
import { cargarModelos, construirObjeto, platoServido } from './modelos.js';
import { crearPersonaje, sentar, animarAndar, animarQuieto, animarComensal, animarPose } from './personajes.js';
import { crearCarro, crearCesta, crearBolsa } from './modelosComercio.js';
import { construirAmbienteComercio, AMBIENTES_TIENDA } from './ambienteComercio.js';
import { cargarPersonajes, crearPersonajeModelo } from './personajesModelo.js';
import { crearEspecial, sentarEspecial } from './personajesEspeciales.js';
import { caraDe } from '../especialesVista.js';
import { ESPECIALES } from '../../sim/datos/especiales.js';
import { aparienciaVisible } from '../aspecto.js';
import { lineaDe, nivelPrestigio, LINEA_COMERCIO } from '../../sim/datos/prestigio.js';
import { crearCapaSabotajeInterior } from './capaSabotajeInterior.js';
import {
  presupuestoDe, TOPES_MAXIMOS, reaccionDePago, reaccionDeEspera, puedeReaccionar,
} from './graficosLocal.js';
import { crearParticulasLocal } from './particulas.js';
import { crearReacciones } from './reaccionesCliente.js';
import { crearPropinas } from './propinas.js';
import { crearCocinaViva } from './cocinaViva.js';
import { crearCelebracion } from './celebracionLocal.js';
import { capturarFoto } from '../fotoLocal.js';
import { opcionDe } from '../../sim/datos/apariencia.js';
import {
  texturaSuelo, texturaCocina, texturaTerraza, texturaAcera, texturaAsfalto, texturaPared, texturaLadrillo,
  texturaAzulejoCocina, texturaRotulo, texturaAviso, cargarTexturasPBR, texturasPBRListas, superficiePBR,
  texturaBaldosaTienda, texturaAdoquin, texturaPulido, texturaBurbujaIcono,
} from './texturas.js';

const MURO = 0.25; // grosor de los muros
const ALTO_MURO = 1.5;
const ALTO_CORTE = 0.16; // muros recortados (los que quedan entre la cámara y el local)
const ALTO_TABIQUE = 0.75; // tabique entre cocina y sala
const ELEVACION = (36 * Math.PI) / 180;
const ZOOM_MIN = 0.8;
const ZOOM_MAX = 3;

export const CALIDADES = {
  // comensales: cuántos clientes sentados se dibujan como mucho (un chibi de código son unas 17 piezas; uno
  // con modelo, 2 mallas con esqueleto). clientesTienda: lo mismo en un comercio (C4: 12 / 28 / 48). sombrasPersonajes: si los personajes con modelo dan sombra.
  // fotos: texturas de ambientCG (0 = solo las hechas por código, 1 = color + rugosidad, 2 = además relieve).
  baja: { pixeles: 1, sombras: false, mapa: 0, luces: 0, comensales: 30, clientesTienda: 12, sombrasPersonajes: false, fotos: 0, nombre: 'Baja' },
  media: { pixeles: 1.5, sombras: true, mapa: 1024, luces: 2, comensales: 90, clientesTienda: 28, sombrasPersonajes: false, fotos: 1, nombre: 'Media' },
  alta: { pixeles: 2, sombras: true, mapa: 2048, luces: 4, comensales: 400, clientesTienda: 48, sombrasPersonajes: true, fotos: 2, nombre: 'Alta' },
};

/** Coordenada z donde empieza cada zona. */
export function origenesZonas(zonas) {
  const sala = zonas.cocina.alto + MURO;
  return { cocina: 0, sala, terraza: sala + zonas.sala.alto + MURO };
}

/** Lanza un error si el navegador no puede crear un contexto WebGL. */
export function crearVista3D(canvas, { base = './', calidad = 'media', alEvento = null, efectos = true, zoomCelebracion = true } = {}) {
  const ajustes = () => CALIDADES[calidad] ?? CALIDADES.media;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: calidad !== 'baja', powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const escena = new THREE.Scene();
  escena.background = new THREE.Color('#2a221d');

  // ---------- Luces ----------
  const hemi = new THREE.HemisphereLight('#fff4e0', '#6a5444', 1.4);
  escena.add(hemi);
  const sol = new THREE.DirectionalLight('#fff1d6', 2.2);
  sol.shadow.bias = -0.0005;
  sol.shadow.normalBias = 0.02;
  escena.add(sol);
  escena.add(sol.target);
  let lucesLampara = [];

  function aplicarCalidad() {
    const a = ajustes();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, a.pixeles));
    renderer.shadowMap.enabled = a.sombras;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    sol.castShadow = a.sombras;
    if (a.sombras) {
      sol.shadow.mapSize.set(a.mapa, a.mapa);
      sol.shadow.radius = a.mapa >= 2048 ? 3 : 1.5;
      sol.shadow.map?.dispose();
      sol.shadow.map = null;
    }
    if (a.fotos) cargarTexturasPBR(base); // al terminar cambia texturasPBRListas() y la escena se reconstruye
    for (const l of lucesLampara) escena.remove(l);
    lucesLampara = [];
    for (let i = 0; i < a.luces; i++) {
      const l = new THREE.PointLight('#ffc878', 0, 3.2, 1.6);
      escena.add(l);
      lucesLampara.push(l);
    }
    escena.traverse((o) => {
      if (!o.isMesh) return;
      for (const m of [o.material].flat()) m.needsUpdate = true;
    });
    firma = ''; // fuerza la reconstrucción
  }

  // ---------- Cámara ----------
  const camara = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  let giro = 0; // 0..3, en pasos de 90°
  let zoom = 1;
  const objetivo = new THREE.Vector3();
  const centro = new THREE.Vector3();
  let zoomExtra = 1; // plano de cámara de la celebración (celebracionLocal.js): multiplica el zoom y acerca al centro del local
  let centrarExtra = 0;
  const objetivoVisto = new THREE.Vector3();
  let medio = { ancho: 1, alto: 1 }; // medio tamaño del encuadre con zoom 1
  let limites = { x0: 0, x1: 1, z0: 0, z1: 1 };

  function direccion() {
    const a = Math.PI / 4 + giro * (Math.PI / 2);
    return new THREE.Vector3(Math.sin(a) * Math.cos(ELEVACION), Math.sin(ELEVACION), Math.cos(a) * Math.cos(ELEVACION));
  }

  function colocarCamara() {
    const d = direccion();
    const vista = centrarExtra > 0 ? objetivoVisto.copy(objetivo).lerp(centro, centrarExtra) : objetivo;
    camara.position.copy(vista).addScaledVector(d, 40);
    camara.up.set(0, 1, 0);
    camara.lookAt(vista);
    const aspecto = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    let h = medio.alto, w = medio.ancho;
    if (w / h > aspecto) h = w / aspecto; else w = h * aspecto;
    camara.left = -w; camara.right = w; camara.top = h; camara.bottom = -h;
    camara.zoom = zoom * zoomExtra;
    camara.updateProjectionMatrix();
    camara.updateMatrixWorld();
  }

  /** Ajusta el encuadre para que quepa todo el local (con zoom 1). */
  function encuadrar() {
    objetivo.copy(centro);
    camara.zoom = 1;
    camara.left = -1; camara.right = 1; camara.top = 1; camara.bottom = -1;
    const d = direccion();
    camara.position.copy(objetivo).addScaledVector(d, 40);
    camara.lookAt(objetivo);
    camara.updateMatrixWorld();
    const inv = camara.matrixWorldInverse;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const x of [limites.x0, limites.x1]) for (const z of [limites.z0, limites.z1]) for (const y of [0, ALTO_MURO]) {
      const p = new THREE.Vector3(x, y, z).applyMatrix4(inv);
      x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
    }
    medio = { ancho: ((x1 - x0) / 2) * 1.04, alto: ((y1 - y0) / 2) * 1.08 };
    // centrar el encuadre en la caja proyectada
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const derecha = new THREE.Vector3().setFromMatrixColumn(camara.matrixWorld, 0);
    const arriba = new THREE.Vector3().setFromMatrixColumn(camara.matrixWorld, 1);
    centro.addScaledVector(derecha, cx).addScaledVector(arriba, cy);
    objetivo.copy(centro);
    colocarCamara();
  }

  // ---------- Construcción de la escena ----------
  let grupo = new THREE.Group();
  escena.add(grupo);
  let desechables = [];
  let firma = '';
  let platosPase = []; // platos listos en el mostrador del pase
  let objetos3d = new Map(); // uid → { grupo, asientos (mundo), alturaMesa, llamas, luz }
  let modelosListos = false;
  let origen = { cocina: 0, sala: 0, terraza: 0 };
  // Sabotajes y defensas a ras de suelo en la acera de delante (S3, docs/sabotaje.md 6.5): capa propia, fuera de la firma.
  const sabotajes3d = crearCapaSabotajeInterior(escena);
  let zonasActuales = null;

  cargarModelos(base).then((n) => { modelosListos = n > 0; firma = ''; });

  // Distintivo de los muebles mejorados: estrellas flotantes (una textura y un material por nivel, creados una
  // vez y compartidos por todos los muebles; no se desechan al reconstruir). El mueble crece un 3 % por nivel.
  const ESCALA_POR_NIVEL = 0.03;
  const materialesNivel = [2, 3].map((nivel) => {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 48;
    const g = c.getContext('2d');
    g.font = '700 38px system-ui, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 6; g.strokeStyle = '#3a2a1e'; g.lineJoin = 'round';
    const texto = '★'.repeat(nivel);
    g.strokeText(texto, 64, 26);
    g.fillStyle = nivel === 3 ? '#ffb02e' : '#ffd23f';
    g.fillText(texto, 64, 26);
    const tx = new THREE.CanvasTexture(c);
    tx.colorSpace = THREE.SRGBColorSpace;
    return new THREE.SpriteMaterial({ map: tx, transparent: true, depthWrite: false });
  });
  let estrellasVisibles = 0;
  const caja = new THREE.Box3();

  function textura(fabrica, rx, ry, ox = 0) {
    const t = fabrica.clone();
    t.repeat.set(rx, ry);
    t.offset.set(ox, 0);
    t.needsUpdate = true;
    desechables.push(t);
    return t;
  }
  /**
   * Material de una superficie de ancho × alto unidades: la foto de ambientCG (nombre) si está cargada y la
   * calidad la usa; si no, la textura hecha por código (fabrica) con su repeat (rx, ry).
   */
  function superficie(nombre, ancho, alto, fabrica, rx = ancho, ry = alto, tinte = null) {
    // tinte: color que se multiplica a la textura (suelos del aspecto del local); sin él, la textura tal cual.
    const extra = tinte ? { color: tinte } : {};
    const pbr = superficiePBR(nombre, ancho, alto, ajustes().fotos);
    if (!pbr) return mat({ map: textura(fabrica, rx, ry), ...extra });
    for (const t of [pbr.map, pbr.normalMap, pbr.roughnessMap]) if (t) desechables.push(t);
    return mat({ ...pbr, ...extra });
  }
  function mat(opciones) {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.85, ...opciones });
    desechables.push(m);
    return m;
  }

  function suelo(x0, z0, ancho, fondo, map, y = 0) {
    const g = new THREE.PlaneGeometry(ancho, fondo);
    desechables.push(g);
    const material = typeof map === 'string' ? mat({ color: map }) : map.isMaterial ? map : mat({ map });
    const m = new THREE.Mesh(g, material);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x0 + ancho / 2, y, z0 + fondo / 2);
    m.receiveShadow = true;
    grupo.add(m);
    return m;
  }

  const TAPA = '#3a2a20';
  /**
   * Muro entre (x0, z0) y (x1, z1) (caja alineada con los ejes). interior: cara que da al local
   * ('+x', '-x', '+z', '-z'); texturaInterior: textura de altura completa; exterior: color, textura o 'ladrillo' (foto o código).
   */
  function muro(x0, z0, x1, z1, alto, { interior, texturaInterior, interior2, texturaInterior2, exterior = '#8a7a6a' }) {
    const ancho = x1 - x0, fondo = z1 - z0;
    const largo = Math.max(ancho, fondo);
    const g = new THREE.BoxGeometry(ancho, alto, fondo);
    desechables.push(g);
    const v = alto / ALTO_MURO;
    const exteriorMat = exterior === 'ladrillo' ? superficie('ladrillo', largo, alto, texturaLadrillo(), largo, v)
      : typeof exterior === 'string' ? mat({ color: exterior }) : mat({ map: textura(exterior, largo, v) });
    const caras = { '+x': 0, '-x': 1, '+z': 4, '-z': 5 };
    const materiales = [exteriorMat, exteriorMat, mat({ color: TAPA }), exteriorMat, exteriorMat, exteriorMat];
    if (interior) materiales[caras[interior]] = mat({ map: textura(texturaInterior, largo, v) });
    if (interior2) materiales[caras[interior2]] = mat({ map: textura(texturaInterior2, largo, v) });
    const m = new THREE.Mesh(g, materiales);
    m.position.set(x0 + ancho / 2, alto / 2, z0 + fondo / 2);
    m.castShadow = alto > ALTO_CORTE;
    m.receiveShadow = true;
    grupo.add(m);
  }

  /** ¿La cara exterior con esta normal mira hacia la cámara? Entonces el muro se recorta. */
  function recortado(nx, nz) {
    const d = direccion();
    return nx * d.x + nz * d.z > 0.01;
  }

  function construir(local, d) {
    escena.remove(grupo);
    for (const x of desechables) x.dispose();
    desechables = [];
    grupo = new THREE.Group();
    escena.add(grupo);
    objetos3d = new Map();
    estrellasVisibles = 0;

    const zonas = zonasDelLocal(local);
    zonasActuales = zonas;
    origen = origenesZonas(zonas);
    const W = zonas.sala.ancho;
    const finSala = origen.sala + zonas.sala.alto;
    const finTerraza = origen.terraza + zonas.terraza.alto;
    const estilo = local.estilo ?? 'taberna';
    const esTienda = lineaDe(local) === LINEA_COMERCIO;
    const categoriaVista = forzado.ambiente ?? local.categoria ?? 0;

    // Suelo exterior, acera y calzada.
    suelo(-6, -6, W + 12, finTerraza + 14, '#2f2722', -0.02);
    const altoAcera = zonas.terraza.alto + MURO + 1.2;
    suelo(-3, origen.terraza - MURO, W + 6, altoAcera,
      superficie('acera', W + 6, altoAcera, texturaAcera(), (W + 6) / 2, (zonas.terraza.alto + 1.45) / 2), -0.005);
    suelo(-3, finTerraza + 1.2, W + 6, 3, superficie('asfalto', W + 6, 3, texturaAsfalto(), (W + 6) / 3, 1), -0.01);
    // Suelos del local.
    // Aspecto del local (cosmético): el suelo y las paredes de la sala pueden ser otros que los del estilo.
    const aspecto = aparienciaVisible(local);
    const opSuelo = aspecto.suelo === 'base' ? null : opcionDe('suelo', aspecto.suelo) ?? null;
    const opPared = aspecto.paredes === 'base' ? null : opcionDe('paredes', aspecto.paredes) ?? null;
    const estiloSuelo = opSuelo?.material ?? (['taberna', 'moderno', 'rustico', 'japones'].includes(estilo) ? estilo : 'taberna');
    const tinteSuelo = opSuelo?.tinte ?? null;
    suelo(0, origen.cocina, W, zonas.cocina.alto, superficie('cocina', W, zonas.cocina.alto, texturaCocina()));
    if (esTienda) { // el suelo de un comercio lo marca su categoría (baldosa, adoquín, pulido); el aspecto solo lo tiñe
      const suelos = { baldosa: texturaBaldosaTienda, adoquin: texturaAdoquin, pulido: texturaPulido };
      const id = AMBIENTES_TIENDA[Math.min(3, categoriaVista)].suelo;
      const fabrica = suelos[id]();
      suelo(0, origen.sala, W, zonas.sala.alto, superficie(`suelo-tienda-${id}`, W, zonas.sala.alto, fabrica, W / 2, zonas.sala.alto / 2, tinteSuelo));
    } else {
      suelo(0, origen.sala, W, zonas.sala.alto,
        superficie(estiloSuelo, W, zonas.sala.alto, texturaSuelo(opSuelo?.material ?? estilo), W, zonas.sala.alto, tinteSuelo));
    }
    if (zonas.terraza.alto > 0) {
      suelo(0, origen.terraza, W, zonas.terraza.alto,
        superficie('terraza', W, zonas.terraza.alto, texturaTerraza(), W / 2, zonas.terraza.alto / 2), 0.002);
    }
    // Suelo bajo el tabique y bajo la fachada (para que no queden huecos).
    suelo(0, zonas.cocina.alto, W, MURO, superficie('cocina', W, MURO, texturaCocina()), 0.001);

    // Muros.
    const paredSala = texturaPared(estilo, ajustes().fotos > 0, opPared);
    const azulejo = texturaAzulejoCocina();
    const alto = (nx, nz) => (recortado(nx, nz) ? ALTO_CORTE : ALTO_MURO);
    muro(-MURO, -MURO, W + MURO, 0, alto(0, -1), { interior: '+z', texturaInterior: azulejo });
    // izquierda y derecha: tramo de cocina y tramo de sala
    muro(-MURO, 0, 0, zonas.cocina.alto + MURO, alto(-1, 0), { interior: '+x', texturaInterior: azulejo });
    muro(-MURO, origen.sala, 0, finSala + MURO, alto(-1, 0), { interior: '+x', texturaInterior: paredSala });
    muro(W, 0, W + MURO, zonas.cocina.alto + MURO, alto(1, 0), { interior: '-x', texturaInterior: azulejo });
    muro(W, origen.sala, W + MURO, finSala + MURO, alto(1, 0), { interior: '-x', texturaInterior: paredSala });
    // Tabique cocina/sala con el hueco del pase en la columna 0.
    muro(1, zonas.cocina.alto, W, origen.sala, ALTO_TABIQUE, {
      interior: '-z', texturaInterior: azulejo, interior2: '+z', texturaInterior2: paredSala,
    });
    // Fachada con la puerta.
    const res = reservadas(zonas);
    const puerta = res.sala.find((r) => r.tipo === 'puerta');
    const hf = alto(0, 1);
    const ladrillo = 'ladrillo'; // foto de ambientCG o, si no está, la textura hecha por código
    muro(-MURO, finSala, puerta.x, finSala + MURO, hf, { interior: '-z', texturaInterior: paredSala, exterior: ladrillo });
    muro(puerta.x + 1, finSala, W + MURO, finSala + MURO, hf, { interior: '-z', texturaInterior: paredSala, exterior: ladrillo });
    suelo(puerta.x, finSala, 1, MURO, superficie(estiloSuelo, 1, MURO, texturaSuelo(opSuelo?.material ?? estilo), 1, MURO, tinteSuelo), 0.001);

    const cortada = { izq: recortado(-1, 0), der: recortado(1, 0), fre: recortado(0, 1) };
    if (!esTienda) ambienteCategoria(local.categoria ?? 0, W, origen.sala, finSala, puerta.x, cortada);

    // Mostrador del pase con platos listos.
    const pase = new THREE.Group();
    const encimera = new THREE.Mesh(new THREE.BoxGeometry(1, 0.5, MURO + 0.12), mat({ color: '#8a6a4a' }));
    desechables.push(encimera.geometry);
    encimera.position.y = 0.25;
    encimera.castShadow = true; encimera.receiveShadow = true;
    pase.add(encimera);
    platosPase = [];
    for (let i = 0; i < 2; i++) {
      const p = platoServido(i);
      p.position.set(-0.22 + i * 0.44, 0.5, 0);
      p.visible = false; // se ven cuando la cocina tiene platos listos
      pase.add(p);
      platosPase.push(p);
    }
    pase.position.set(0.5, 0, zonas.cocina.alto + MURO / 2);
    grupo.add(pase);

    // Rótulos en el suelo de las casillas reservadas.
    for (const zona of ['sala', 'terraza']) {
      for (const r of res[zona]) {
        if (r.tipo === 'pase') continue; // el pase ya se ve por el mostrador
        const g = new THREE.PlaneGeometry(0.9, 0.9);
        desechables.push(g);
        const m = new THREE.Mesh(g, mat({ map: texturaRotulo('ENTRADA'), transparent: true, depthWrite: false }));
        m.rotation.x = -Math.PI / 2;
        m.position.set(r.x + 0.5, 0.01, origen[zona] + r.y + 0.5);
        grupo.add(m);
      }
    }

    // Objetos.
    const sinAcceso = new Set(d.analisis.mesas.filter((m) => !m.usable).map((m) => m.uid));
    // Un puesto inaccesible de un comercio (venta o caja) también se marca.
    if (esTienda) for (const p of d.analisis.puestos ?? []) if (!p.usable) sinAcceso.add(p.uid);
    const seccionesVisibles = []; // dónde está cada mueble de venta, para los carteles del súper
    for (const o of local.plano.objetos) {
      if (d.modo?.uid === o.uid) continue; // el que se mueve se dibuja como fantasma
      const efectos = esTienda ? OBJETOS[o.tipo]?.efectos : null;
      const llenadoInicial = !efectos ? undefined : forzado.llenado ?? (efectos.seccion ? d.llenado?.[efectos.seccion] : efectos.reservas ? d.reservas : 1) ?? 1;
      const c = construirObjeto(o.tipo, {
        estilo, manteles: d.manteles || (!esTienda && (local.categoria ?? 0) >= 3),
        llenado: llenadoInicial, calidad, uid: o.uid, atendida: false,
      });
      if (c.dispose) desechables.push({ dispose: () => c.dispose() });
      const { w, h } = dimensiones(o.tipo, o.rot);
      const angulo = o.rot ? Math.PI / 2 : 0;
      c.grupo.position.set(o.x + w / 2, 0, origen[o.zona] + o.y + h / 2);
      c.grupo.rotation.y = angulo;
      c.grupo.userData.uid = o.uid;
      const nivel = nivelObjeto(o);
      c.grupo.userData.escala = 1 + ESCALA_POR_NIVEL * (nivel - 1);
      if (nivel > 1) { // mejorado: algo más grande y con sus estrellas encima
        const alto = caja.setFromObject(c.grupo).max.y;
        c.grupo.scale.setScalar(c.grupo.userData.escala);
        const estrellas = new THREE.Sprite(materialesNivel[nivel - 2]);
        estrellas.scale.set(0.52, 0.2, 1);
        estrellas.position.set(0, Math.max(0.5, alto) + 0.22, 0);
        estrellas.renderOrder = 6;
        c.grupo.add(estrellas);
        estrellasVisibles += 1;
      }
      grupo.add(c.grupo);
      const asientos = c.asientos.map((s) => {
        const p = new THREE.Vector3(s.x, 0, s.z).applyAxisAngle(THREE.Object3D.DEFAULT_UP, angulo).add(c.grupo.position);
        const haciaMesa = new THREE.Vector3(-s.x, 0, -s.z).applyAxisAngle(THREE.Object3D.DEFAULT_UP, angulo).setLength(0.24);
        return { posicion: p, angulo: s.angulo + angulo, altura: s.altura, plato: p.clone().add(haciaMesa) };
      });
      const luz = c.luz ? new THREE.Vector3(c.luz.x, c.luz.y, c.luz.z).add(c.grupo.position) : null;
      objetos3d.set(o.uid, { ...c, asientos, luz, objeto: o, visto: llenadoInicial ?? 1 });
      if (sinAcceso.has(o.uid)) marcarSinAcceso(o, w, h);
      if (c.seccion && c.seccion !== 'reservas' && o.zona === 'sala') seccionesVisibles.push({ seccion: c.seccion, x: c.grupo.position.x, z: c.grupo.position.z });
    }
    if (esTienda) {
      construirAmbienteComercio(categoriaVista, {
        grupo, desechables, mat, W, zSala0: origen.sala, zSala1: finSala, xPuerta: puerta.x, cortada,
        altoMuro: ALTO_MURO, altoCorte: ALTO_CORTE, calidad, secciones: seccionesVisibles,
      });
    }

    // Sol: desde arriba a la izquierda, cubriendo todo el local.
    const cx = W / 2, cz = finTerraza / 2;
    sol.position.set(cx - 6, 12, cz - 4);
    sol.target.position.set(cx, 0, cz);
    const r = Math.max(W, finTerraza) * 0.8 + 2;
    Object.assign(sol.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 40 });
    sol.shadow.camera.updateProjectionMatrix();

    limites = { x0: -MURO, x1: W + MURO, z0: -MURO, z1: finTerraza + 0.6 };
    centro.set(W / 2, 0, (finTerraza + 0.6 - MURO) / 2);
  }

  /**
   * Ambiente según la categoría del local (sin tocar el estilo elegido): 1 zócalo de madera, 2 moldura,
   * 3 alfombra desde la puerta (y manteles en todas las mesas), 4 filetes dorados, apliques y alfombra roja.
   */
  function ambienteCategoria(cat, W, zSala0, zSala1, xPuerta, cortada) {
    if (cat < 1) return;
    const largo = zSala1 - zSala0;
    const bloque = (ancho, alto, fondo, color, x, y, z, extra = {}) => {
      const g = new THREE.BoxGeometry(ancho, alto, fondo);
      desechables.push(g);
      const m = new THREE.Mesh(g, mat({ color, ...extra }));
      m.position.set(x, y, z);
      m.receiveShadow = true;
      grupo.add(m);
      return m;
    };
    const dorado = { metalness: 0.7, roughness: 0.3 };
    const zocalo = cat >= 3 ? '#3a2418' : cat === 2 ? '#5a3a24' : '#7a5a3a';
    // Los muros que tapan la vista están recortados: ahí solo se pone lo que cabe (nada flota en el aire).
    const hz = (c) => (c ? Math.min(0.3, ALTO_CORTE) : 0.3);
    // Zócalo en las tres paredes de la sala (la de la calle, con el hueco de la puerta).
    const zocalos = [
      [0.05, hz(cortada.izq), largo, 0.025, zSala0 + largo / 2],
      [0.05, hz(cortada.der), largo, W - 0.025, zSala0 + largo / 2],
      [xPuerta - 0.05, hz(cortada.fre), 0.05, (xPuerta - 0.05) / 2, zSala1 - 0.025],
      [W - xPuerta - 1.05, hz(cortada.fre), 0.05, xPuerta + 1.05 + (W - xPuerta - 1.05) / 2, zSala1 - 0.025],
    ];
    for (const [a, h, f, x, z] of zocalos) if (a > 0.01) bloque(a, h, f, zocalo, x, h / 2, z);
    if (cat >= 2) { // moldura de yeso arriba
      const c = cat >= 4 ? '#f4efe2' : '#e8dcc4';
      if (!cortada.izq) bloque(0.06, 0.07, largo, c, 0.03, ALTO_MURO - 0.06, zSala0 + largo / 2);
      if (!cortada.der) bloque(0.06, 0.07, largo, c, W - 0.03, ALTO_MURO - 0.06, zSala0 + largo / 2);
    }
    if (cat >= 3) { // alfombra del pasillo de la puerta
      const roja = cat >= 4;
      bloque(0.8, 0.004, largo - 0.1, roja ? '#7a1f2b' : '#8a3a2a', xPuerta + 0.5, 0.002, zSala0 + largo / 2);
      bloque(0.8, 0.006, 0.05, roja ? '#e0b84a' : '#d9c9a0', xPuerta + 0.5, 0.003, zSala0 + 0.12);
    }
    if (cat >= 4) { // filetes dorados y apliques de pared
      if (!cortada.izq) bloque(0.04, 0.035, largo, '#e0b84a', 0.02, 0.33, zSala0 + largo / 2, dorado);
      if (!cortada.der) bloque(0.04, 0.035, largo, '#e0b84a', W - 0.02, 0.33, zSala0 + largo / 2, dorado);
      const n = Math.max(2, Math.floor(largo / 3));
      for (let i = 0; i < n; i++) {
        const z = zSala0 + (largo / n) * (i + 0.5);
        for (const [x, oculto] of [[0.07, cortada.izq], [W - 0.07, cortada.der]]) {
          if (oculto) continue;
          const g = new THREE.SphereGeometry(0.07, 10, 8);
          desechables.push(g);
          const m = new THREE.Mesh(g, mat({ color: '#fff1c0', emissive: '#ffd27a', emissiveIntensity: 1.4 }));
          m.position.set(x, 1.0, z);
          grupo.add(m);
        }
      }
    }
  }

  function marcarSinAcceso(o, w, h) {
    const g = new THREE.PlaneGeometry(w - 0.06, h - 0.06);
    desechables.push(g);
    const m = new THREE.Mesh(g, mat({ color: '#c62828', transparent: true, opacity: 0.45, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(o.x + w / 2, 0.012, origen[o.zona] + o.y + h / 2);
    grupo.add(m);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: texturaAviso(), depthTest: false }));
    desechables.push(s.material);
    s.scale.setScalar(0.42);
    s.position.set(o.x + w / 2, 1.0, origen[o.zona] + o.y + h / 2);
    s.renderOrder = 10;
    grupo.add(s);
  }

  // ---------- Fantasma, selección y casilla bajo el ratón ----------
  const matFantasmaBien = new THREE.MeshStandardMaterial({ color: '#4caf50', transparent: true, opacity: 0.55, depthWrite: false });
  const matFantasmaMal = new THREE.MeshStandardMaterial({ color: '#e53935', transparent: true, opacity: 0.55, depthWrite: false });
  let fantasma = null;
  let claveFantasma = '';
  const huella = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#4caf50', transparent: true, opacity: 0.35, depthWrite: false }));
  huella.rotation.x = -Math.PI / 2;
  huella.renderOrder = 5;
  escena.add(huella);
  const marcoSeleccion = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#ffd54a', transparent: true, opacity: 0.5, depthWrite: false }));
  marcoSeleccion.rotation.x = -Math.PI / 2;
  marcoSeleccion.renderOrder = 5;
  escena.add(marcoSeleccion);
  const cursor = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.96), new THREE.MeshBasicMaterial({ map: texturaRotulo(''), transparent: true, depthWrite: false }));
  cursor.rotation.x = -Math.PI / 2;
  cursor.renderOrder = 6;
  escena.add(cursor);

  function actualizarFantasma(local, d) {
    huella.visible = false;
    cursor.visible = false;
    if (!d.modo || !d.raton) {
      if (fantasma) fantasma.visible = false;
      if (d.raton) {
        cursor.visible = true;
        cursor.position.set(d.raton.x + 0.5, 0.015, origen[d.raton.zona] + d.raton.y + 0.5);
      }
      return;
    }
    const clave = `${d.modo.objeto}|${local.estilo}|${modelosListos}|${d.manteles}|${local.categoria ?? 0}`;
    if (clave !== claveFantasma) {
      if (fantasma) escena.remove(fantasma);
      fantasma = construirObjeto(d.modo.objeto, { estilo: local.estilo, manteles: d.manteles || (local.categoria ?? 0) >= 3 }).grupo;
      escena.add(fantasma);
      claveFantasma = clave;
    }
    const matF = d.motivo ? matFantasmaMal : matFantasmaBien;
    fantasma.traverse((o) => { if (o.isMesh) { o.material = matF; o.castShadow = false; } });
    fantasma.visible = true;
    const { w, h } = dimensiones(d.modo.objeto, d.modo.rot);
    const { x, y, zona } = d.raton;
    fantasma.position.set(x + w / 2, 0.02, origen[zona] + y + h / 2);
    fantasma.rotation.y = d.modo.rot ? Math.PI / 2 : 0;
    huella.visible = true;
    huella.material.color.set(d.motivo ? '#e53935' : '#4caf50');
    huella.scale.set(w, h, 1);
    huella.position.set(x + w / 2, 0.014, origen[zona] + y + h / 2);
  }

  function actualizarSeleccion(local, d, t) {
    const o = d.seleccion !== null ? local.plano.objetos.find((x) => x.uid === d.seleccion) : null;
    marcoSeleccion.visible = Boolean(o) && !d.modo;
    if (!marcoSeleccion.visible) return;
    const { w, h } = dimensiones(o.tipo, o.rot);
    marcoSeleccion.scale.set(w + 0.06, h + 0.06, 1);
    marcoSeleccion.position.set(o.x + w / 2, 0.013, origen[o.zona] + o.y + h / 2);
    marcoSeleccion.material.opacity = 0.35 + Math.sin(t * 5) * 0.15;
  }

  // ---------- Personajes ----------
  // El ciclo de servicio (servicio.js) decide quién entra, quién está sentado y qué hace cada camarero;
  // aquí solo se dibuja.
  const mallasClientes = new Map(); // id del cliente → personaje
  const platos = new Map(); // `${uid}:${asiento}` → plato
  const bocadillos = new Map(); // clave del puesto (uid de la mesa, o `${uid}:${taburete}`) → sprite con el aviso
  const cocineros = [];
  const camarerosMallas = [];
  const servicio = crearServicio();
  const servicioT = crearServicioTienda(); // el del comercio (C4): clientes con cesta, cajeros y reponedores
  const cajerosMallas = [], reponedoresMallas = [];
  const avisosTienda = new Map(); // uid del mueble → sprite «📦» (le queda poco género)
  const avisosCliente = new Map(); // id del cliente → sprite «❓» (no encontró lo que buscaba)
  const iconosEspeciales = new Map(); // «personaje|icono» → sprite sobre un cliente especial
  let lineaVista = null; // línea del local que se está dibujando: al cambiar se vacían los personajes de la otra
  let repartoPrevio = null; // turno del último reparto visto (para oír llegar el camión)
  let resumenTienda = null;
  const forzado = { llenado: null, ambiente: null }; // modo desarrollador: llenado fijo (0..1) y categoría de ambiente a la fuerza
  let resumenServicio = null; // para las pruebas automáticas (info())
  const capaPersonajes = new THREE.Group();
  escena.add(capaPersonajes);

  // Personajes con modelo y animaciones (personajesModelo.js): mientras cargan, si fallan o con calidad
  // «baja» se usan los chibi de código. Al cambiar algo de esto se rehacen los personajes.
  let personajesConModelo = false;
  cargarPersonajes(base).then((ok) => { personajesConModelo = ok; });
  // Colores de uniforme del aspecto del local que se ve ('' = el de siempre). Camareros y cocineros se rehacen si cambian.
  let uniformes = { sala: '', cocina: '' };
  const colorUniforme = (tipo) => (tipo === 'camarero' || tipo === 'cajero' || tipo === 'reponedor' ? uniformes.sala : tipo === 'cocinero' ? uniformes.cocina : '');
  let gorroDeOro = false; // «Equipo de oro» del árbol de prestigio: gorro dorado en la cocina (con el uniforme de siempre)
  const claveDePersonajes = (tipo) => `${personajesConModelo && calidad !== 'baja'}|${ajustes().sombrasPersonajes}|${colorUniforme(tipo)}${tipo === 'cocinero' && gorroDeOro ? '|oro' : ''}`;

  function nuevoPersonaje(tipo, semilla) {
    const conModelo = personajesConModelo && calidad !== 'baja';
    const color = colorUniforme(tipo) || null;
    const p = conModelo ? crearPersonajeModelo(tipo, semilla, color, null, gorroDeOro) : crearPersonaje(tipo, semilla, color, gorroDeOro);
    if (conModelo) p.traverse((o) => { if (o.isMesh) o.castShadow = ajustes().sombrasPersonajes; });
    p.userData.semilla = semilla;
    p.userData.clave = claveDePersonajes(tipo);
    capaPersonajes.add(p);
    return p;
  }

  /** Un cliente especial (personajesEspeciales.js) donde iría un cliente cualquiera: mismas animaciones, su propio aspecto. */
  function nuevoEspecial(c) {
    const conModelo = personajesConModelo && calidad !== 'baja';
    const p = crearEspecial(c.especial, c.miembro ?? 0, conModelo);
    p.traverse((o) => { if (o.isMesh && o !== p.userData.aro) o.castShadow = ajustes().sombrasPersonajes; });
    p.userData.aro.castShadow = false;
    p.userData.clave = claveDePersonajes('cliente');
    capaPersonajes.add(p);
    return p;
  }

  /** El icono del personaje sobre su cabeza (solo el primero del grupo) y, al irse, la cara con la que se va. */
  function ponerIconoEspecial(c, p, d, t, vistos) {
    if (c.miembro > 0) return;
    const estrellas = c.saliendo ? d.estrellasAlSalir?.(c.especial) ?? null : null;
    const icono = estrellas === null ? ESPECIALES[c.especial].icono : caraDe(estrellas);
    const clave = `${c.especial}|${icono}`;
    const sp = spriteIcono(iconosEspeciales, clave, icono, 0.52);
    sp.position.set(p.position.x, 1.12 + Math.abs(Math.sin(t * (estrellas === null ? 1.8 : 5))) * 0.06, p.position.z);
    sp.visible = true;
    vistos.add(clave);
  }
  const ocultarIconosEspeciales = (vistos) => { for (const [clave, sp] of iconosEspeciales) if (!vistos.has(clave)) sp.visible = false; };

  function personajeDe(lista, i, tipo, semilla) {
    if (!lista[i] || lista[i].userData.semilla !== semilla || lista[i].userData.clave !== claveDePersonajes(tipo)) {
      if (lista[i]) capaPersonajes.remove(lista[i]);
      lista[i] = nuevoPersonaje(tipo, semilla);
    }
    return lista[i];
  }

  // Bocadillos sobre las mesas: leyendo la carta, llamando al camarero y esperando la comida.
  const texturasBocadillo = {};
  function texturaBocadillo(tipo) {
    if (texturasBocadillo[tipo]) return texturasBocadillo[tipo];
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = tipo === 'llamando' ? '#ffd23f' : '#ffffff';
    g.strokeStyle = '#3a2a1e'; g.lineWidth = 6;
    g.beginPath(); g.arc(64, 58, 46, 0, Math.PI * 2); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(50, 100); g.lineTo(64, 124); g.lineTo(78, 100); g.closePath(); g.fill();
    g.fillStyle = '#3a2a1e'; g.strokeStyle = '#3a2a1e';
    if (tipo === 'llamando') {
      g.fillRect(57, 26, 14, 40); g.beginPath(); g.arc(64, 80, 8, 0, Math.PI * 2); g.fill();
    } else if (tipo === 'carta') {
      g.fillStyle = '#c0392b'; g.fillRect(40, 28, 48, 60);
      g.fillStyle = '#fff4e0'; for (let i = 0; i < 4; i++) g.fillRect(48, 38 + i * 12, 32, 5);
    } else { // esperando: un reloj
      g.lineWidth = 5; g.beginPath(); g.arc(64, 58, 26, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.moveTo(64, 58); g.lineTo(64, 40); g.moveTo(64, 58); g.lineTo(78, 64); g.stroke();
    }
    const tx = new THREE.CanvasTexture(c);
    tx.colorSpace = THREE.SRGBColorSpace;
    texturasBocadillo[tipo] = tx;
    return tx;
  }

  /** Posición en el mundo de un punto {zona, x, y} del servicio. */
  const enMundo = (p, v) => v.set(p.x + 0.5, 0, origen[p.zona] + p.y + 0.5);

  // ---------- Comercio (C4) ----------
  // servicioTienda.js decide quién entra, qué mira cada cliente y dónde está cada cajero y reponedor; aquí solo se dibuja.
  function ponerProp(p, nombre) {
    const u = p.userData;
    if (u.propNombre === nombre) return;
    if (u.prop) p.remove(u.prop);
    u.prop = null;
    u.propNombre = nombre;
    if (!nombre) return;
    const prop = nombre === 'carro' ? crearCarro() : nombre === 'cesta' ? crearCesta() : crearBolsa();
    if (nombre === 'carro') prop.position.set(0, 0, 0.42); // delante, empujado con las dos manos
    else if (nombre === 'cesta') prop.position.set(-0.17, 0.2, 0.1); // colgada de la mano
    else prop.position.set(-0.17, 0.04, 0.05);
    p.add(prop);
    u.prop = prop;
  }

  function spriteIcono(mapa, clave, icono, escalaSprite) {
    let sp = mapa.get(clave);
    if (!sp) {
      sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: texturaBurbujaIcono(icono), depthTest: false, transparent: true }));
      sp.renderOrder = 10;
      sp.scale.set(escalaSprite, escalaSprite, 1);
      capaPersonajes.add(sp);
      mapa.set(clave, sp);
    }
    return sp;
  }

  function vaciarPersonajes() {
    for (const sp of [...bocadillos.values(), ...avisosTienda.values(), ...avisosCliente.values(), ...iconosEspeciales.values()]) sp.material.dispose();
    for (const hijo of [...capaPersonajes.children]) if (hijo !== spriteBolita) capaPersonajes.remove(hijo); // la bolita de los minijuegos se queda
    mallasClientes.clear(); platos.clear(); bocadillos.clear(); avisosTienda.clear(); avisosCliente.clear(); iconosEspeciales.clear();
    esperas.clear(); platosPrevios = null; reacciones.vaciar();
    cocineros.length = 0; camarerosMallas.length = 0; cajerosMallas.length = 0; reponedoresMallas.length = 0;
    servicioT.reiniciar();
  }

  /** Lo llena que se ve cada mueble de venta: el de su sección (o la trastienda), o el valor fijado en el modo desarrollador. */
  const llenadoDeMueble = (tipo, d) => {
    if (forzado.llenado !== null) return forzado.llenado;
    const e = OBJETOS[tipo]?.efectos ?? {};
    return (e.seccion ? d.llenado?.[e.seccion] : e.reservas ? d.reservas : 1) ?? 1;
  };

  function actualizarTienda(local, d, t, dt) {
    const aspecto = aparienciaVisible(local);
    uniformes = { sala: aspecto.uniformeSala === 'base' ? '' : opcionDe('uniformeSala', aspecto.uniformeSala)?.color ?? '', cocina: '' };
    const llenado = forzado.llenado === null ? d.llenado : Object.fromEntries(Object.keys(d.llenado ?? {}).map((k) => [k, forzado.llenado]));
    const est = servicioT.actualizar({
      local, zonas: zonasActuales, analisis: d.analisis, ocupacion: d.ocupacion, cajeros: d.cajeros ?? 0, reponedores: d.reponedores ?? 0,
      maxClientes: ajustes().clientesTienda, llenado, especiales: d.especiales,
    }, dt);
    for (const e of est.eventos) sucesoTienda(e, d);
    // El camión de reparto: cuando cambia el turno del último reparto (la simulación lo apunta en local.reparto).
    if (repartoPrevio !== null && (local.reparto ?? 0) > repartoPrevio) alEvento?.('camion');
    repartoPrevio = local.reparto ?? 0;

    // Muebles: el género sube y baja suavemente con las existencias, y las cajas dicen si hay quien cobre.
    for (const o of objetos3d.values()) {
      if (!o.fijarLlenado) continue;
      const meta = llenadoDeMueble(o.objeto.tipo, d);
      o.visto += (meta - o.visto) * Math.min(1, dt * 1.2);
      if (Math.abs(meta - o.visto) < 0.004) o.visto = meta;
      o.fijarLlenado(o.visto);
      if (o.esCaja) o.fijarAtendida(est.cajas.get(o.objeto.uid)?.atendida ?? false);
    }
    const conAviso = new Set();
    for (const a of est.avisos) { // «📦» sobre el mueble al que le queda poco
      const o = objetos3d.get(a.uid);
      if (!o) continue;
      const { w, h } = dimensiones(o.objeto.tipo, o.objeto.rot);
      const sp = spriteIcono(avisosTienda, a.uid, '📦', 0.4);
      sp.position.set(o.objeto.x + w / 2, 1.15 + Math.abs(Math.sin(t * 3 + a.uid)) * 0.05, origen[o.objeto.zona] + o.objeto.y + h / 2);
      sp.visible = true;
      conAviso.add(a.uid);
    }
    for (const [uid, sp] of avisosTienda) if (!conAviso.has(uid)) sp.visible = false;

    // Clientes: andando (con su cesta o su carro), mirando el género con el brazo estirado, en la cola o pagando.
    const vivos = new Set(), especialesVistos = new Set();
    for (const c of est.clientes) {
      vivos.add(c.id);
      let p = mallasClientes.get(c.id);
      if (!p || p.userData.clave !== claveDePersonajes('cliente')) {
        if (p) capaPersonajes.remove(p);
        p = c.especial ? nuevoEspecial(c) : nuevoPersonaje('cliente', c.semilla);
        mallasClientes.set(c.id, p);
      }
      p.visible = true;
      enMundo(c, p.position);
      p.rotation.y = Math.atan2(c.dx, c.dy);
      ponerProp(p, c.cesta ?? (c.bolsa ? 'bolsa' : null));
      if (c.andando) { if (c.pose === 'empujar') animarPose(p, 'empujar', t); else animarAndar(p, t); }
      else if (c.pose) animarPose(p, c.pose, t);
      else animarQuieto(p, t);
      if (c.especial) ponerIconoEspecial(c, p, d, t, especialesVistos);
      else if (c.aviso) {
        const sp = spriteIcono(avisosCliente, c.id, c.aviso, 0.36);
        sp.position.set(p.position.x, 0.98 + Math.abs(Math.sin(t * 5)) * 0.04, p.position.z);
        sp.visible = true;
      } else if (avisosCliente.has(c.id)) avisosCliente.get(c.id).visible = false;
    }
    for (const [id, p] of mallasClientes) {
      if (vivos.has(id)) continue;
      capaPersonajes.remove(p);
      mallasClientes.delete(id);
      const sp = avisosCliente.get(id);
      if (sp) { capaPersonajes.remove(sp); sp.material.dispose(); avisosCliente.delete(id); }
    }
    ocultarIconosEspeciales(especialesVistos);

    // Cajeros detrás de su caja y reponedores yendo y viniendo con la caja de género.
    const poner = (lista, mallas, tipo, semilla, ponerEstado) => {
      for (let i = 0; i < Math.max(lista.length, mallas.length); i++) {
        const x = lista[i];
        if (!x) { if (mallas[i]) mallas[i].visible = false; continue; }
        const m = personajeDe(mallas, i, tipo, semilla(x, i));
        m.visible = true;
        enMundo(x, m.position);
        m.rotation.y = Math.atan2(x.dx, x.dy);
        ponerEstado(m, x);
      }
    };
    poner(est.cajeros, cajerosMallas, 'cajero', (c) => 2000 + c.uid, (m, c) => (c.pose ? animarPose(m, c.pose, t) : animarQuieto(m, t)));
    poner(est.reponedores, reponedoresMallas, 'reponedor', (r, i) => 3000 + i, (m, r) => {
      if (m.userData.bandeja) m.userData.bandeja.visible = r.bandeja;
      if (r.andando) animarAndar(m, t);
      else if (r.pose) animarPose(m, r.pose, t);
      else animarQuieto(m, t);
    });

    const colas = [...est.cajas.values()].map((k) => k.cola);
    resumenTienda = {
      clientes: est.clientes.length, cajeros: est.cajeros.length, reponedores: est.reponedores.length, colas,
      conAviso: conAviso.size, ambiente: forzado.ambiente ?? local.categoria ?? 0, llenadoForzado: forzado.llenado,
    };
  }

  /** El cliente dibujado más cerca de un punto (a menos de 2,5 casillas), o null: el que está pagando en la caja. */
  function clienteMasCercano(x, z) {
    let mejor = null;
    let dm = 2.5 * 2.5;
    for (const p of mallasClientes.values()) {
      if (!p.visible) continue;
      const dd = (p.position.x - x) ** 2 + (p.position.z - z) ** 2;
      if (dd < dm) { dm = dd; mejor = p; }
    }
    return mejor;
  }

  /** Suceso del servicio de la tienda: cobro en la caja (monedas, «+X» y reseña), cliente que entra o algún sonido suelto. */
  function sucesoTienda(e, d) {
    if (e.tipo === 'pago') {
      const o = objetos3d.get(e.uid);
      if (o) {
        const { w, h } = dimensiones(o.objeto.tipo, o.objeto.rot);
        const x = o.objeto.x + w / 2, z = origen[o.objeto.zona] + o.objeto.y + h / 2, y = 0.85;
        const resena = d.resenaAlSalir?.();
        const datosResena = resena ? d.datosResena?.() ?? null : null;
        if (presupuesto.activo) { // propinas que vuelan del cliente a la caja y cara de quien paga
          const cliente = clienteMasCercano(x + (o.objeto.rot ? 1 : 0), z + (o.objeto.rot ? 0 : 1));
          const desde = cliente ? puntoA.set(cliente.position.x, y, cliente.position.z) : puntoA.set(x, y, z);
          propinas.cobro({
            desde, hasta: puntoB.set(x, y + 0.02, z),
            pago: d.cobro ? d.cobro.porCliente : 0, factor: d.cobro?.factor ?? 1, personas: e.articulos,
          });
          if (cliente) reaccionar(reaccionDelCobro(d, datosResena), cliente.position.x, 1.2, cliente.position.z);
          cocinaViva.bip(x, y + 0.2, z);
        } else {
          lanzarMonedas(x, y, z, Math.min(3, 1 + Math.floor(e.articulos / 2)));
          const texto = d.textoCobro?.(1);
          if (texto) textoFlotante(texto, x, y + 0.35, z);
        }
        if (resena) burbujaResena(resena, x, y + 0.95 + (presupuesto.activo ? 0.35 : 0), z);
      }
      alEvento?.('pago_tienda');
      return;
    }
    if (presupuesto.activo && (e.tipo === 'reponer' || e.tipo === 'escaner')) { // destellos al reponer y «bip» del lector
      const o = objetos3d.get(e.uid);
      if (o) {
        const { w, h } = dimensiones(o.objeto.tipo, o.objeto.rot);
        const x = o.objeto.x + w / 2, z = origen[o.objeto.zona] + o.objeto.y + h / 2;
        if (e.tipo === 'reponer') cocinaViva.reponer(x, 0.8, z); else cocinaViva.bip(x, 1.05, z);
      }
    }
    alEvento?.(e.tipo);
  }

  function actualizarPersonajes(local, d, t, dt) {
    const linea = lineaDe(local);
    if (linea !== lineaVista) { // otro local de la otra línea: fuera la gente del anterior
      vaciarPersonajes();
      lineaVista = linea;
      repartoPrevio = null;
    }
    if (linea === LINEA_COMERCIO) { actualizarTienda(local, d, t, dt); return; }
    const aspecto = aparienciaVisible(local);
    uniformes = {
      sala: aspecto.uniformeSala === 'base' ? '' : opcionDe('uniformeSala', aspecto.uniformeSala)?.color ?? '',
      cocina: aspecto.uniformeCocina === 'base' ? '' : opcionDe('uniformeCocina', aspecto.uniformeCocina)?.color ?? '',
    };
    gorroDeOro = nivelPrestigio(local, 'equipo_de_oro') > 0;
    const est = servicio.actualizar({
      local, zonas: zonasActuales, analisis: d.analisis, ocupacion: d.ocupacion,
      camareros: d.camareros, cocineros: d.cocineros, maxComensales: ajustes().comensales, especiales: d.especiales,
    }, dt);
    for (const e of est.eventos) sucesoDeServicio(e, d);
    const porEstado = {};
    for (const m of est.mesas.values()) porEstado[m.estado] = (porEstado[m.estado] ?? 0) + 1;
    resumenServicio = {
      mesas: porEstado,
      // estado de cada taburete de las barras, uno a uno (para ver clientes sueltos en fases distintas)
      barra: [...est.mesas.values()].filter((m) => m.asiento !== null).map((m) => m.estado),
      sentados: est.clientes.filter((c) => c.sentado).length,
      andando: est.clientes.filter((c) => !c.sentado).length,
      camareros: est.camareros.map((c) => c.tarea ?? (c.andando ? 'andando' : 'esperando')),
      cocinando: est.cocinando,
      platosEnPase: est.platosEnPase,
    };

    // Clientes: andando por la sala o sentados en su asiento.
    const vivos = new Set(), especialesVistos = new Set();
    for (const c of est.clientes) {
      const o = objetos3d.get(c.mesa);
      const s = o?.asientos[c.asiento];
      if (c.sentado && !s) continue;
      vivos.add(c.id);
      let p = mallasClientes.get(c.id);
      if (!p || p.userData.clave !== claveDePersonajes('cliente')) {
        if (p) capaPersonajes.remove(p);
        p = c.especial ? nuevoEspecial(c) : nuevoPersonaje('cliente', c.semilla);
        mallasClientes.set(c.id, p);
      }
      p.visible = true;
      if (c.sentado) {
        p.position.copy(s.posicion);
        p.rotation.y = s.angulo;
        if (c.especial) sentarEspecial(p, s.altura); else sentar(p, s.altura);
        animarComensal(p, t);
      } else {
        enMundo(c, p.position);
        p.rotation.y = Math.atan2(c.dx, c.dy);
        if (c.especial) p.userData.aro.visible = true;
        animarAndar(p, t);
      }
      if (c.especial) ponerIconoEspecial(c, p, d, t, especialesVistos);
    }
    for (const [id, p] of mallasClientes) {
      if (!vivos.has(id)) { capaPersonajes.remove(p); mallasClientes.delete(id); }
    }
    ocultarIconosEspeciales(especialesVistos);

    // Platos en la mesa mientras comen y hasta que el camarero la recoge; bocadillos con el aviso.
    const platosVistos = new Set();
    for (const [uid, m] of est.mesas) {
      const o = objetos3d.get(m.uid);
      if (!o) continue;
      const porTaburete = m.asiento !== null; // en la barra cada taburete es un puesto con un solo plato
      const n = m.sucia ? Math.max(1, Math.min(2, o.asientos.length)) : m.platos;
      if (o.alturaMesa !== null) {
        const primero = porTaburete ? m.asiento : 0;
        const hasta = porTaburete ? m.asiento + Math.min(1, n) : Math.min(n, o.asientos.length);
        for (let i = primero; i < hasta; i++) {
          const clave = `${m.uid}:${i}`;
          let pl = platos.get(clave);
          if (!pl) {
            pl = platoServido(m.uid + i);
            capaPersonajes.add(pl);
            platos.set(clave, pl);
          }
          pl.visible = true;
          pl.position.set(o.asientos[i].plato.x, o.alturaMesa, o.asientos[i].plato.z);
          platosVistos.add(clave);
        }
      }
      let b = bocadillos.get(uid);
      if (m.aviso) {
        if (!b) {
          b = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false, transparent: true }));
          b.renderOrder = 10;
          b.scale.set(0.42, 0.42, 1);
          capaPersonajes.add(b);
          bocadillos.set(uid, b);
        }
        const tx = texturaBocadillo(m.aviso);
        if (b.material.map !== tx) { b.material.map = tx; b.material.needsUpdate = true; }
        const { w, h } = dimensiones(o.objeto.tipo, o.objeto.rot);
        const salto = m.aviso === 'llamando' ? Math.abs(Math.sin(t * 6)) * 0.12 : 0;
        if (porTaburete) { // encima de su taburete, sobre la cabeza del cliente
          const a = o.asientos[m.asiento].posicion;
          b.position.set(a.x, 1.3 + salto, a.z);
        } else b.position.set(o.objeto.x + w / 2, 1.25 + salto, origen[o.objeto.zona] + o.objeto.y + h / 2);
        b.visible = true;
      } else if (b) b.visible = false;
    }
    for (const [clave, pl] of platos) if (!platosVistos.has(clave)) pl.visible = false;
    for (const [uid, b] of bocadillos) if (!est.mesas.has(uid)) b.visible = false;
    platosPase.forEach((p, i) => { p.visible = i < est.platosEnPase; });

    // Cocineros delante de los fuegos: trabajan los que tienen una comanda.
    const fuegos = [...objetos3d.values()].filter((o) => ['fogon', 'paellera', 'horno'].includes(o.objeto.tipo));
    const numCocineros = Math.min(d.cocineros, fuegos.length);
    const altoCocina = zonasActuales.cocina.alto;
    for (let i = 0; i < Math.max(numCocineros, cocineros.length); i++) {
      if (i >= numCocineros) { cocineros[i].visible = false; continue; }
      const c = personajeDe(cocineros, i, 'cocinero', 1000 + i);
      const o = fuegos[i].objeto;
      const { w, h } = dimensiones(o.tipo, o.rot);
      // de pie en la fila libre más cercana, mirando al fuego
      const delante = o.y + h < altoCocina;
      const z = delante ? o.y + h + 0.3 : Math.max(0.3, o.y - 0.3);
      c.visible = true;
      c.position.set(o.x + w / 2, 0, origen.cocina + z);
      c.rotation.y = delante ? Math.PI : 0;
      animarQuieto(c, t, i < est.cocinando);
    }

    // Llamas: solo arden los fuegos con una comanda en marcha.
    let encendidos = 0;
    let fuegoActivo = null; // un fuego en marcha, para las chispas del plato listo
    const conCocinaViva = presupuesto.activo && presupuesto.humo + presupuesto.chispas + presupuesto.destellos > 0;
    for (const o of fuegos) {
      const on = encendidos++ < Math.min(est.cocinando, Math.max(1, numCocineros));
      for (const l of o.llamas) {
        l.visible = on;
        if (on && !l.geometry.parameters.width) l.scale.y = 0.8 + Math.sin(t * 17 + l.id) * 0.3;
      }
      if (on) fuegoActivo = o;
      if (conCocinaViva) cocinaViva.fuego(o, o.objeto.tipo, on, dt); // vapor, chispas y la llama del horno, con la misma señal
    }
    if (conCocinaViva) {
      barrasConGente.clear();
      for (const m of est.mesas.values()) if (m.asiento !== null && (m.estado === 'comiendo' || m.estado === 'esperando')) barrasConGente.add(m.uid);
      for (const o of objetos3d.values()) {
        const tipo = o.objeto.tipo;
        if (tipo === 'freidora') cocinaViva.fuego(o, 'freidora', est.cocinando > 0, dt); // la freidora burbujea mientras se cocina
        else if (tipo === 'barra') cocinaViva.fuego(o, 'barra', barrasConGente.has(o.objeto.uid), dt); // el café de quien está en la barra
      }
      if (platosPrevios !== null && est.platosEnPase > platosPrevios) { // un plato recién hecho: chispas sobre el fuego
        const c = (fuegoActivo ?? fuegos[0])?.grupo.position;
        if (c) cocinaViva.chispasDePlato(c.x, 0.75, c.z);
      }
    }
    platosPrevios = est.platosEnPase;
    if (presupuesto.activo && d.cobro) vigilarEsperas(est, d, dt); // sin dato real del local (de visita, o sin clientes aún) no hay caras

    // Camareros.
    const lista = est.camareros;
    for (let i = 0; i < Math.max(lista.length, camarerosMallas.length); i++) {
      const c = lista[i];
      if (!c) { if (camarerosMallas[i]) camarerosMallas[i].visible = false; continue; }
      const m = personajeDe(camarerosMallas, i, 'camarero', 500 + i);
      m.visible = true;
      enMundo(c, m.position);
      m.rotation.y = Math.atan2(c.dx, c.dy);
      m.userData.bandeja.visible = c.bandeja;
      if (c.andando) animarAndar(m, t);
      else animarQuieto(m, t, c.trabajando && c.tarea !== 'servir');
    }
  }

  // ---------- Bolita de ayuda (minijuegos) ----------
  // Una burbuja con un icono flotando sobre quien pide ayuda (d.bolita = { id, icono, ancla }, la decide
  // minijuegos/controlador.js). La pulsa app.js con bolitaBajo(); si el picking falla, queda el aviso del HUD.
  const texturasBolita = new Map(); // icono → textura
  function texturaBolita(icono) {
    if (texturasBolita.has(icono)) return texturasBolita.get(icono);
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(46, 44, 6, 64, 64, 58);
    gr.addColorStop(0, 'rgba(255,255,255,0.98)');
    gr.addColorStop(0.7, 'rgba(196,232,252,0.94)');
    gr.addColorStop(1, 'rgba(126,192,238,0.96)');
    g.fillStyle = gr; g.strokeStyle = '#3a2a1e'; g.lineWidth = 5;
    g.beginPath(); g.arc(64, 64, 54, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.beginPath(); g.ellipse(40, 36, 11, 6, -0.7, 0, Math.PI * 2); g.fill();
    g.font = '58px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(icono, 64, 70);
    const tx = new THREE.CanvasTexture(c);
    tx.colorSpace = THREE.SRGBColorSpace;
    texturasBolita.set(icono, tx);
    return tx;
  }
  const spriteBolita = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false }));
  spriteBolita.renderOrder = 14;
  spriteBolita.scale.set(0.62, 0.62, 1);
  spriteBolita.visible = false;
  capaPersonajes.add(spriteBolita);
  const puntoBolita = new THREE.Vector3();

  /** Punto (centro, a la altura `y`) del primer mueble de ese tipo; false si no hay ninguno. */
  function puntoDeMueble(tipo, y, v) {
    for (const o of objetos3d.values()) {
      if (o.objeto.tipo !== tipo) continue;
      const { w, h } = dimensiones(o.objeto.tipo, o.objeto.rot);
      v.set(o.objeto.x + w / 2, y, origen[o.objeto.zona] + o.objeto.y + h / 2);
      return true;
    }
    return false;
  }
  const primeroVisible = (lista) => lista.find((m) => m && m.visible) ?? null;

  /** Dónde flota la bolita según a quién (o qué) se refiere; si no está, en medio de la sala. */
  function ponerPuntoBolita(b, v) {
    const sala = zonasActuales.sala;
    switch (b.ancla) {
      case 'cocinero': {
        const c = primeroVisible(cocineros);
        if (c) { v.set(c.position.x, 1.6, c.position.z); return; }
        if (puntoDeMueble('fogon', 1.7, v)) return;
        break;
      }
      case 'camarero': {
        const c = primeroVisible(camarerosMallas);
        if (c) { v.set(c.position.x, 1.6, c.position.z); return; }
        break;
      }
      case 'cliente': {
        const c = primeroVisible([...mallasClientes.values()]);
        if (c) { v.set(c.position.x, 1.6, c.position.z); return; }
        break;
      }
      case 'fregadero':
        if (puntoDeMueble('fregadero', 1.5, v)) return;
        break;
      // Minijuegos propios del comercio (C6b): sobre un mueble de su sección; si no hay, en medio de la sala.
      case 'estanteria':
        if (['estanteria', 'gondola', 'estanteria_hogar', 'mesa_bazar'].some((t) => puntoDeMueble(t, 1.7, v))) return;
        break;
      case 'caja':
        if (['caja', 'caja_rapida', 'caja_auto'].some((t) => puntoDeMueble(t, 1.5, v))) return;
        break;
      case 'frescos':
        if (['expositor_fresco', 'puesto_fruta'].some((t) => puntoDeMueble(t, 1.5, v))) return;
        break;
      case 'entrada': { // carritos (C6b): sobre la puerta de la tienda, donde se aparcan
        const puerta = reservadas(zonasActuales).sala.find((r) => r.tipo === 'puerta');
        if (puerta) { v.set(puerta.x + 0.5, 1.4, origen.sala + sala.alto - 0.4); return; }
        break;
      }
      case 'fogon':
        if (puntoDeMueble('fogon', 1.7, v) || puntoDeMueble('paellera', 1.7, v)) return;
        break;
      case 'suelo': { // una mancha en un punto de la sala distinto en cada bolita
        const k = Math.abs(Math.floor(b.id));
        v.set(0.8 + (((k * 7) % 10) / 10) * Math.max(0.5, sala.ancho - 1.6), 0.55, origen.sala + 0.8 + (((k * 3) % 7) / 7) * Math.max(0.3, sala.alto - 1.6));
        return;
      }
      default: break;
    }
    v.set(sala.ancho / 2, 1.6, origen.sala + sala.alto / 2);
  }

  function actualizarBolita(b, t) {
    if (!b || !zonasActuales) { spriteBolita.visible = false; return; }
    ponerPuntoBolita(b, puntoBolita);
    const tx = texturaBolita(b.icono);
    if (spriteBolita.material.map !== tx) { spriteBolita.material.map = tx; spriteBolita.material.needsUpdate = true; }
    const pulso = 1 + Math.sin(t * 4) * 0.06;
    spriteBolita.scale.set(0.62 * pulso, 0.62 * pulso, 1);
    spriteBolita.position.set(puntoBolita.x, puntoBolita.y + Math.abs(Math.sin(t * 2.4)) * 0.14, puntoBolita.z);
    spriteBolita.visible = true;
  }

  /** Posición de la bolita en coordenadas de cliente (o null si no se ve). */
  function pantallaDeBolita() {
    if (!spriteBolita.visible) return null;
    camara.updateMatrixWorld();
    const p = spriteBolita.position.clone().project(camara);
    const r = canvas.getBoundingClientRect();
    return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height };
  }

  /** ¿Está la bolita bajo ese punto de la pantalla? El blanco es generoso (al menos 26 px de radio) para el dedo. */
  function bolitaBajo(clientX, clientY) {
    const s = pantallaDeBolita();
    if (!s) return false;
    const pxPorUnidad = canvas.clientHeight / ((camara.top - camara.bottom) / camara.zoom);
    const radio = Math.max(26, (0.62 * pxPorUnidad) / 2 + 10);
    return Math.hypot(clientX - s.x, clientY - s.y) <= radio;
  }

  // ---------- Día y noche ----------
  function actualizarLuz(d) {
    const noche = d.oscuridad ?? 0;
    // De noche el local tiene sus luces encendidas: luz cálida dentro y la calle en penumbra azulada.
    // Con un apagón (capa de sabotajes) baja la luz de este local, pero nunca a oscuras del todo: se tiene que poder jugar.
    const apagon = 0.3 + 0.7 * sabotajes3d.luz();
    hemi.intensity = (1.4 - noche * 0.35) * apagon;
    hemi.color.set(noche ? '#ffd9a8' : '#fff4e0');
    hemi.groundColor.set(noche ? '#2a2440' : '#6a5444');
    sol.intensity = (2.2 - noche * 1.4) * apagon;
    sol.color.set(noche ? '#ffcf96' : '#fff1d6');
    escena.background.set(noche ? '#141420' : '#2a221d');
    const lamparas = [...objetos3d.values()].filter((o) => o.luz);
    lucesLampara.forEach((l, i) => {
      const o = lamparas[i];
      l.intensity = o ? (noche ? 2.4 : 0.6) * apagon * apagon : 0;
      if (o) l.position.copy(o.luz);
    });
  }

  // ---------- Ratón: rayos, arrastre y zoom ----------
  const rayo = new THREE.Raycaster();
  const planoSuelo = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  function rayoDesde(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    const v = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    rayo.setFromCamera(v, camara);
    return rayo;
  }

  /** Casilla bajo el ratón (coordenadas de cliente) o null. */
  function casillaEn(local, clientX, clientY) {
    const p = rayoDesde(clientX, clientY).ray.intersectPlane(planoSuelo, new THREE.Vector3());
    if (!p) return null;
    const zonas = zonasDelLocal(local);
    const or = origenesZonas(zonas);
    for (const zona of ['cocina', 'sala', 'terraza']) {
      const z = zonas[zona];
      const x = Math.floor(p.x);
      const y = Math.floor(p.z - or[zona]);
      if (z.alto > 0 && x >= 0 && y >= 0 && x < z.ancho && y < z.alto) return { zona, x, y };
    }
    return null;
  }

  /** uid del objeto bajo el ratón (por su forma, no por su casilla) o null. */
  function objetoBajo(clientX, clientY) {
    const grupos = [...objetos3d.values()].map((o) => o.grupo);
    const choque = rayoDesde(clientX, clientY).intersectObjects(grupos, true)[0];
    for (let o = choque?.object; o; o = o.parent) if (o.userData.uid !== undefined) return o.userData.uid;
    return null;
  }

  /** Centro de una casilla en coordenadas de cliente (para las pruebas automáticas). */
  function pantallaDeCasilla(local, zona, x, y) {
    const or = origenesZonas(zonasDelLocal(local));
    const p = new THREE.Vector3(x + 0.5, 0, or[zona] + y + 0.5).project(camara);
    const r = canvas.getBoundingClientRect();
    return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height };
  }

  let arrastre = null;
  let ignorarClic = false;
  // Dedos (o punteros) apoyados en el lienzo: con uno se desplaza; con dos, el pellizco acerca o aleja.
  const punteros = new Map();
  let distanciaPellizco = 0;
  const distanciaEntrePunteros = () => {
    const [a, b] = [...punteros.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  canvas.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0 && ev.button !== 1) return;
    punteros.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (punteros.size === 2) { // empieza un pellizco: ya no es un clic ni un arrastre
      distanciaPellizco = distanciaEntrePunteros();
      if (arrastre) arrastre.movido = true;
      ignorarClic = true;
      return;
    }
    if (punteros.size > 2) return;
    arrastre = { x: ev.clientX, y: ev.clientY, movido: false, id: ev.pointerId };
    ignorarClic = false;
    try { canvas.setPointerCapture(ev.pointerId); } catch { /* puntero ya liberado */ }
  });
  canvas.addEventListener('pointermove', (ev) => {
    if (punteros.has(ev.pointerId)) punteros.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (punteros.size === 2) {
      const d = distanciaEntrePunteros();
      if (distanciaPellizco > 8 && d > 8) acercar(d / distanciaPellizco);
      distanciaPellizco = d;
      return;
    }
    if (!arrastre || arrastre.id !== ev.pointerId) return;
    const dx = ev.clientX - arrastre.x, dy = ev.clientY - arrastre.y;
    if (!arrastre.movido && Math.hypot(dx, dy) < 6) return;
    arrastre.movido = true;
    arrastre.x = ev.clientX; arrastre.y = ev.clientY;
    const porPixel = (camara.top - camara.bottom) / camara.zoom / canvas.clientHeight;
    const a = Math.PI / 4 + giro * (Math.PI / 2);
    const derecha = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a));
    const fondo = new THREE.Vector3(-Math.sin(a), 0, -Math.cos(a));
    objetivo.addScaledVector(derecha, -dx * porPixel).addScaledVector(fondo, (dy * porPixel) / Math.sin(ELEVACION));
    objetivo.x = Math.min(limites.x1, Math.max(limites.x0, objetivo.x));
    objetivo.z = Math.min(limites.z1, Math.max(limites.z0, objetivo.z));
    colocarCamara();
  });
  const soltar = (ev) => {
    const eraPellizco = punteros.size >= 2;
    punteros.delete(ev.pointerId);
    if (eraPellizco) { arrastre = null; ignorarClic = true; return; } // al levantar un dedo del pellizco no se hace clic
    if (arrastre && arrastre.id === ev.pointerId) { ignorarClic = arrastre.movido; arrastre = null; }
  };
  canvas.addEventListener('pointerup', soltar);
  canvas.addEventListener('pointercancel', soltar);
  // El navegador no debe hacer zoom de página ni scroll con los gestos sobre el lienzo (también en iOS, que ignora touch-action).
  canvas.addEventListener('touchmove', (ev) => ev.preventDefault(), { passive: false });
  canvas.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    acercar(Math.exp(-ev.deltaY * 0.0015));
  }, { passive: false });

  function acercar(factor) {
    zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom * factor));
    if (zoom <= 1.001) objetivo.copy(centro);
    colocarCamara();
  }

  function girar(sentido) {
    giro = (giro + sentido + 4) % 4;
    firma = ''; // los muros recortados dependen del ángulo
  }

  // ---------- Sensación de juego: monedas, «+X», confeti y rebote de muebles ----------
  // Todo sale de piscinas (pools) de objetos creados una vez: casi no hay geometría y no se crea nada por fotograma.
  const capaEfectos = new THREE.Group();
  escena.add(capaEfectos);
  const geoMoneda = new THREE.CylinderGeometry(0.07, 0.07, 0.02, 10);
  const matMoneda = new THREE.MeshBasicMaterial({ color: '#ffc928' });
  const monedas = Array.from({ length: 18 }, () => {
    const m = new THREE.Mesh(geoMoneda, matMoneda);
    m.visible = false;
    m.userData.vida = 0;
    capaEfectos.add(m);
    return m;
  });
  const flotantes = Array.from({ length: 6 }, () => {
    const c = document.createElement('canvas');
    c.width = 192; c.height = 64;
    const tx = new THREE.CanvasTexture(c);
    tx.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, transparent: true, depthTest: false }));
    sp.renderOrder = 12;
    sp.scale.set(0.9, 0.3, 1);
    sp.visible = false;
    sp.userData = { vida: 0, canvas: c, textura: tx };
    capaEfectos.add(sp);
    return sp;
  });
  // Bocadillos con la reseña breve del cliente que se va («⭐⭐ Tardaron mucho»): pocos, más anchos y más lentos.
  const burbujasResena = Array.from({ length: 3 }, () => {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 96;
    const tx = new THREE.CanvasTexture(c);
    tx.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, transparent: true, depthTest: false }));
    sp.renderOrder = 13;
    sp.scale.set(1.9, 0.36, 1);
    sp.visible = false;
    sp.userData = { vida: 0, canvas: c, textura: tx };
    capaEfectos.add(sp);
    return sp;
  });
  const geoConfeti = new THREE.PlaneGeometry(0.09, 0.06);
  const matsConfeti = ['#ff595e', '#ffca3a', '#8ac926', '#1982c4', '#c77dff', '#ffffff']
    .map((color) => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
  const confeti = Array.from({ length: 70 }, (_, i) => {
    const m = new THREE.Mesh(geoConfeti, matsConfeti[i % matsConfeti.length]);
    m.visible = false;
    m.userData = { vida: 0, v: new THREE.Vector3(), giro: new THREE.Vector3() };
    capaEfectos.add(m);
    return m;
  });
  const rebotes = new Map(); // uid → instante (s) en que se colocó el mueble
  let uidsPrevios = null; // muebles de la construcción anterior (null = aún no se ha construido nada)
  let celebracionPendiente = 0; // instante (ms) en que se pidió un confeti que aún no se ha podido ver
  let ahoraS = 0;

  // ---------- Mejoras gráficas del local (0.40.5; docs/graficos-local.md) ----------
  // Reacciones de los clientes, propinas que vuelan, cocina viva y celebración al subir de categoría. Cada una es su módulo, con
  // su tope por calidad (graficosLocal.js, presupuestoDe) y su interruptor en Ajustes; con movimiento reducido no hay partículas.
  const movimientoReducido = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  const ajustesEfectos = { activado: efectos, zoom: zoomCelebracion };
  const particulas = crearParticulasLocal(escena, TOPES_MAXIMOS);
  const reacciones = crearReacciones(capaEfectos, 8);
  const propinas = crearPropinas(capaEfectos, particulas, { maxMonedas: TOPES_MAXIMOS.monedas, maxTextos: 8 });
  const cocinaViva = crearCocinaViva(particulas);
  const celebracion = crearCelebracion({ ventana: typeof window === 'undefined' ? null : window, particulas });
  let presupuesto = presupuestoDe(calidad, {});
  let ultimaReaccion = null; // instante (s) del último globo, para no sacar varios a la vez
  let nivelPendiente = 0; // instante (ms) en que se pidió el plano de la celebración y aún no se ha podido ver
  let platosPrevios = null;
  const esperas = new Map(); // clave de la mesa → { s (segundos esperando), nivel (0 nada, 1 😐, 2 😠) }
  const barrasConGente = new Set();
  const puntoA = new THREE.Vector3();
  const puntoB = new THREE.Vector3();

  function aplicarEfectos() {
    presupuesto = presupuestoDe(calidad, { activado: ajustesEfectos.activado, movimientoReducido: Boolean(movimientoReducido?.matches), zoom: ajustesEfectos.zoom });
    reacciones.fijar(presupuesto.reacciones, presupuesto.movimiento);
    propinas.fijar({ monedas: presupuesto.monedas, textos: presupuesto.textos, movimiento: presupuesto.movimiento });
    particulas.humo.fijarTope(presupuesto.humo);
    particulas.chispas.fijarTope(presupuesto.chispas + presupuesto.celebracion);
    particulas.destellos.fijarTope(presupuesto.destellos);
    celebracion.fijar({ zoom: presupuesto.zoom, chispas: presupuesto.celebracion > 0 });
    if (!presupuesto.activo) { reacciones.vaciar(); propinas.vaciar(); }
  }
  movimientoReducido?.addEventListener?.('change', aplicarEfectos);

  /** Un globo con la reacción sobre un cliente (si hay sitio y ha pasado la pausa mínima desde el último). */
  function reaccionar(tipo, x, y, z) {
    if (!presupuesto.activo || !tipo || !puedeReaccionar(ultimaReaccion, ahoraS)) return false;
    if (!reacciones.mostrar(tipo, x, y, z)) return false;
    ultimaReaccion = ahoraS;
    return true;
  }

  /** La reacción real de quien paga: la reseña que le toca (estrellas y causa de la simulación) o la valoración media del último tramo. */
  function reaccionDelCobro(d, datosResena) {
    return reaccionDePago({ estrellas: datosResena?.estrellas, causa: datosResena?.causa, valoracion: d.cobro?.valoracion });
  }

  /** Adónde vuelan las monedas de un cobro en el restaurante: la barra más cercana o, si no hay, el pase. */
  function destinoDeCobro(x, z, salida) {
    let mejor = Infinity;
    let hallado = false;
    for (const o of objetos3d.values()) {
      if (o.objeto.tipo !== 'barra') continue;
      const dd = (o.grupo.position.x - x) ** 2 + (o.grupo.position.z - z) ** 2;
      if (dd < mejor) { mejor = dd; salida.set(o.grupo.position.x, 0.78, o.grupo.position.z); hallado = true; }
    }
    if (!hallado) salida.set(0.5, 0.72, (zonasActuales?.cocina.alto ?? 3) + MURO / 2);
    return salida;
  }

  /** Quien lleva demasiado esperando en una mesa pone cara de impaciencia (solo si la valoración real tampoco es buena). */
  function vigilarEsperas(est, d, dt) {
    for (const [clave, m] of est.mesas) {
      const espera = m.estado === 'llamando' || m.estado === 'pidiendo' || m.estado === 'esperando';
      let e = esperas.get(clave);
      if (!espera) { if (e) { e.s = 0; e.nivel = 0; } continue; }
      if (!e) { e = { s: 0, nivel: 0 }; esperas.set(clave, e); }
      e.s += dt;
      const tipo = reaccionDeEspera(e.s, d.cobro?.valoracion ?? null);
      const nivel = tipo === 'enfadado' ? 2 : tipo ? 1 : 0;
      if (nivel <= e.nivel) continue;
      const o = objetos3d.get(m.uid);
      if (!o) continue;
      const a = m.asiento !== null ? o.asientos[m.asiento]?.posicion : null;
      const { w, h } = dimensiones(o.objeto.tipo, o.objeto.rot);
      const x = a ? a.x : o.objeto.x + w / 2, z = a ? a.z : origen[o.objeto.zona] + o.objeto.y + h / 2;
      if (reaccionar(tipo, x, 1.3, z)) e.nivel = nivel;
    }
  }

  function libre(lista) { return lista.find((o) => !o.visible) ?? null; }

  function textoFlotante(texto, x, y, z) {
    const sp = libre(flotantes);
    if (!sp) return;
    const g = sp.userData.canvas.getContext('2d');
    g.clearRect(0, 0, 192, 64);
    g.font = '700 40px "Fredoka Variable", system-ui, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 8; g.strokeStyle = '#3a2a1e'; g.lineJoin = 'round';
    g.strokeText(texto, 96, 34);
    g.fillStyle = '#ffd23f';
    g.fillText(texto, 96, 34);
    sp.userData.textura.needsUpdate = true;
    sp.userData.vida = 1.3;
    sp.userData.y0 = y;
    sp.position.set(x, y, z);
    sp.material.opacity = 1;
    sp.visible = true;
  }

  function burbujaResena(texto, x, y, z) {
    const sp = libre(burbujasResena);
    if (!sp) return;
    const g = sp.userData.canvas.getContext('2d');
    g.clearRect(0, 0, 512, 96);
    g.font = '600 38px "Fredoka Variable", system-ui, sans-serif';
    const ancho = Math.min(500, g.measureText(texto).width + 40);
    const x0 = (512 - ancho) / 2;
    g.fillStyle = 'rgba(255, 252, 244, 0.96)';
    g.strokeStyle = '#3a2a1e'; g.lineWidth = 4;
    g.beginPath();
    g.roundRect(x0, 8, ancho, 66, 22);
    g.moveTo(240, 74); g.lineTo(256, 92); g.lineTo(272, 74); // piquito del bocadillo
    g.fill(); g.stroke();
    g.fillStyle = '#3a2a1e';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(texto, 256, 42, 480);
    sp.userData.textura.needsUpdate = true;
    sp.userData.vida = 3.6;
    sp.position.set(x, y, z);
    sp.material.opacity = 1;
    sp.visible = true;
  }

  function lanzarMonedas(x, y, z, n) {
    for (let i = 0; i < n; i++) {
      const m = libre(monedas);
      if (!m) return;
      m.position.set(x + (Math.random() - 0.5) * 0.25, y, z + (Math.random() - 0.5) * 0.25);
      m.userData.vida = 0.9;
      m.userData.vy = 1.8 + Math.random() * 0.8;
      m.userData.vx = (Math.random() - 0.5) * 0.5;
      m.userData.vz = (Math.random() - 0.5) * 0.5;
      m.visible = true;
    }
  }

  /**
   * Confeti sobre el local (misión cumplida, minijuego perfecto). Con `{ nivel: true }` (subida de categoría o prestigio) además hay
   * chispas y un breve plano de cámara (celebracionLocal.js), que cualquier tecla, clic o toque cancela.
   */
  function celebrar(opciones = null) {
    celebracionPendiente = performance.now();
    if (opciones?.nivel) nivelPendiente = performance.now();
  }

  function soltarConfeti() {
    const cx = limites.x0 + (limites.x1 - limites.x0) / 2, cz = limites.z0 + (limites.z1 - limites.z0) / 2;
    for (const m of confeti) {
      m.position.set(cx + (Math.random() - 0.5) * 3, 3 + Math.random() * 1.2, cz + (Math.random() - 0.5) * 3);
      m.userData.v.set((Math.random() - 0.5) * 1.6, Math.random() * 2.5, (Math.random() - 0.5) * 1.6);
      m.userData.giro.set(Math.random() * 8, Math.random() * 8, Math.random() * 8);
      m.userData.vida = 2.2 + Math.random() * 0.8;
      m.visible = true;
    }
  }

  /** Suceso del servicio: cobro (monedas y «+X» sobre la mesa) o cliente que entra (solo sonido). */
  function sucesoDeServicio(e, d) {
    if (e.tipo === 'especial_sale') { // un cliente especial se levanta: monedas si se va contento (el aviso y el sonido son de panelEspeciales.js)
      const o = objetos3d.get(e.uid);
      if (o && (d.estrellasAlSalir?.(e.id) ?? 0) >= 4) {
        const { w, h } = dimensiones(o.objeto.tipo, o.objeto.rot);
        lanzarMonedas(o.objeto.x + w / 2, (o.alturaMesa ?? 0.8) + 0.1, origen[o.objeto.zona] + o.objeto.y + h / 2, 6);
      }
      return;
    }
    if (e.tipo === 'pago') {
      const o = objetos3d.get(e.uid);
      if (o) {
        const a = e.asiento !== null ? o.asientos[e.asiento]?.posicion : null;
        const { w, h } = dimensiones(o.objeto.tipo, o.objeto.rot);
        const x = a ? a.x : o.objeto.x + w / 2, z = a ? a.z : origen[o.objeto.zona] + o.objeto.y + h / 2;
        const y = (o.alturaMesa ?? 0.8) + 0.1;
        const resena = d.resenaAlSalir?.(); // reseña del cliente que se va (app.js → pestaña Opiniones)
        const datosResena = resena ? d.datosResena?.() ?? null : null; // sus estrellas y su causa reales, para la cara que pone
        if (presupuesto.activo) { // propinas que vuelan a la barra y cara del cliente (en vez de las monedas y el «+X» de siempre)
          propinas.cobro({
            desde: puntoA.set(x, y, z), hasta: destinoDeCobro(x, z, puntoB),
            pago: d.cobro ? d.cobro.porCliente * e.comensales : 0, factor: d.cobro?.factor ?? 1, personas: e.comensales,
          });
          reaccionar(reaccionDelCobro(d, datosResena), x, 1.3, z);
        } else {
          lanzarMonedas(x, y, z, Math.min(3, 1 + e.comensales));
          const texto = d.textoCobro?.(e.comensales);
          if (texto) textoFlotante(texto, x, y + 0.35, z);
        }
        if (resena) burbujaResena(resena, x, y + 0.95 + (presupuesto.activo ? 0.35 : 0), z);
      }
    }
    alEvento?.(e.tipo);
  }

  function actualizarEfectos(dt) {
    if (celebracionPendiente) { // vale durante unos segundos: si estabas en la calle, lo ves al entrar
      if (performance.now() - celebracionPendiente < 6000) soltarConfeti();
      celebracionPendiente = 0;
    }
    if (nivelPendiente) { // igual que el confeti: vale unos segundos, por si estabas en la calle
      if (performance.now() - nivelPendiente < 6000 && zonasActuales) {
        const ancho = limites.x1 - limites.x0, fondo = limites.z1 - limites.z0;
        celebracion.empezar({ x: limites.x0 + ancho / 2, y: 1, z: limites.z0 + fondo / 2, radio: Math.min(ancho, fondo) });
      }
      nivelPendiente = 0;
    }
    const plano = celebracion.actualizar(dt); // zoom suave al local mientras dura el plano
    if (plano.zoom !== zoomExtra || plano.centrar !== centrarExtra) { zoomExtra = plano.zoom; centrarExtra = plano.centrar; colocarCamara(); }
    reacciones.actualizar(dt);
    propinas.actualizar(dt);
    const pxPorUnidad = canvas.height > 0 ? canvas.height / ((camara.top - camara.bottom) / camara.zoom) : 100;
    particulas.actualizar(dt, pxPorUnidad);
    for (const m of monedas) {
      if (!m.visible) continue;
      const u = m.userData;
      u.vida -= dt;
      if (u.vida <= 0) { m.visible = false; continue; }
      u.vy -= 4 * dt;
      m.position.x += u.vx * dt; m.position.y += u.vy * dt; m.position.z += u.vz * dt;
      m.rotation.x += dt * 9; m.rotation.z += dt * 5;
      m.scale.setScalar(Math.min(1, u.vida * 3));
    }
    for (const sp of flotantes) {
      if (!sp.visible) continue;
      const u = sp.userData;
      u.vida -= dt;
      if (u.vida <= 0) { sp.visible = false; continue; }
      sp.position.y += dt * 0.45;
      sp.material.opacity = Math.min(1, u.vida * 2.5);
    }
    for (const sp of burbujasResena) {
      if (!sp.visible) continue;
      const u = sp.userData;
      u.vida -= dt;
      if (u.vida <= 0) { sp.visible = false; continue; }
      sp.position.y += dt * 0.12;
      sp.material.opacity = Math.min(1, u.vida * 1.5);
    }
    for (const m of confeti) {
      if (!m.visible) continue;
      const u = m.userData;
      u.vida -= dt;
      if (u.vida <= 0 || m.position.y < 0.02) { m.visible = false; continue; }
      u.v.y -= 2.2 * dt;
      u.v.multiplyScalar(1 - 0.6 * dt);
      m.position.addScaledVector(u.v, dt);
      m.rotation.x += u.giro.x * dt; m.rotation.y += u.giro.y * dt; m.rotation.z += u.giro.z * dt;
    }
    // Rebote al colocar un mueble: se aplasta, salta y se asienta.
    for (const [uid, t0] of rebotes) {
      const k = ahoraS - t0;
      const o = objetos3d.get(uid);
      const e = o?.grupo.userData.escala ?? 1; // los mejorados son algo más grandes
      if (k > 0.55 || !o) { rebotes.delete(uid); if (o) { o.grupo.scale.setScalar(e); o.grupo.position.y = 0; } continue; }
      const f = Math.exp(-5 * k) * Math.cos(k * 18);
      o.grupo.scale.set(e * (1 - 0.12 * f), e * (1 + 0.2 * f), e * (1 - 0.12 * f));
      o.grupo.position.y = Math.max(0, 0.12 * f);
    }
  }

  /**
   * Tras (re)construir: los muebles nuevos rebotan, y los que acaban de subir de nivel rebotan con chispas y un
   * «★ Nivel N». No cuenta la primera construcción ni los cambios grandes (otro local).
   */
  let nivelesPrevios = null; // uid → nivel en la construcción anterior
  function detectarMueblesNuevos(local) {
    const uids = new Set(local.plano.objetos.map((o) => o.uid));
    const niveles = new Map(local.plano.objetos.map((o) => [o.uid, nivelObjeto(o)]));
    if (uidsPrevios) {
      const nuevos = [...uids].filter((u) => !uidsPrevios.has(u));
      if (nuevos.length > 0 && nuevos.length <= 2) for (const u of nuevos) rebotes.set(u, ahoraS);
      if (nuevos.length <= 2) {
        for (const [u, n] of niveles) {
          if (!nivelesPrevios?.has(u) || n <= nivelesPrevios.get(u)) continue;
          rebotes.set(u, ahoraS);
          const o3 = objetos3d.get(u);
          if (!o3) continue;
          const p = o3.grupo.position;
          textoFlotante(`★ Nivel ${n}`, p.x, 1.4, p.z);
          chispasEn(p.x, 0.9, p.z);
        }
      }
    }
    uidsPrevios = uids;
    nivelesPrevios = niveles;
  }

  /** Un puñado de confeti que sale del mueble mejorado (de la misma piscina que el de las celebraciones). */
  function chispasEn(x, y, z) {
    let n = 0;
    for (const m of confeti) {
      if (m.visible) continue;
      m.position.set(x + (Math.random() - 0.5) * 0.4, y, z + (Math.random() - 0.5) * 0.4);
      m.userData.v.set((Math.random() - 0.5) * 1.4, 1.6 + Math.random() * 1.2, (Math.random() - 0.5) * 1.4);
      m.userData.giro.set(Math.random() * 8, Math.random() * 8, Math.random() * 8);
      m.userData.vida = 1.2 + Math.random() * 0.4;
      m.visible = true;
      if (++n >= 16) break;
    }
  }

  // ---------- Bucle ----------
  let ultimo = 0;
  let tamano = '';
  function dibujar(ahoraMs, d) {
    const dt = ultimo ? Math.min(0.1, (ahoraMs - ultimo) / 1000) : 0;
    ultimo = ahoraMs;
    const t = ahoraMs / 1000;
    ahoraS = t;
    const { local } = d;
    const nuevaFirma = JSON.stringify([local.plano.objetos, local.niveles.ampliacion, local.niveles.terraza, local.estilo, local.categoria ?? 0, lineaDe(local), forzado.ambiente, aparienciaVisible(local),
      d.manteles, modelosListos, texturasPBRListas(), giro, d.modo?.uid ?? null, d.analisis.mesas.map((m) => m.usable)]);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const nuevoTamano = `${w}x${h}x${renderer.getPixelRatio()}`;
    if (nuevaFirma !== firma) {
      const cambioDeTamano = !zonasActuales || JSON.stringify(zonasActuales) !== JSON.stringify(zonasDelLocal(local));
      construir(local, d);
      if (cambioDeTamano || !firma) { zoom = Math.min(zoom, 1); }
      const objetivoPrevio = objetivo.clone();
      encuadrar();
      if (zoom > 1.001 && !cambioDeTamano) { objetivo.copy(objetivoPrevio); colocarCamara(); }
      firma = nuevaFirma;
      detectarMueblesNuevos(local);
    }
    if (nuevoTamano !== tamano) {
      renderer.setSize(w, h, false);
      tamano = `${w}x${h}x${renderer.getPixelRatio()}`;
      colocarCamara();
    }
    actualizarFantasma(local, d);
    actualizarSeleccion(local, d, t);
    actualizarPersonajes(local, d, t, dt);
    actualizarBolita(d.bolita ?? null, t);
    actualizarLuz(d);
    actualizarEfectos(dt);
    if (zonasActuales) {
      // Dónde están las mesas (para lo que se posa o flota sobre ellas: moscas, reservas, palomas).
      const mesas = [], terraza = [];
      for (const o of objetos3d.values()) {
        if (!o.objeto?.tipo?.startsWith('mesa') || o.alturaMesa === null) continue;
        (o.objeto.zona === 'terraza' ? terraza : mesas).push({ x: o.grupo.position.x, y: o.alturaMesa, z: o.grupo.position.z });
      }
      sabotajes3d.actualizar({
        visual: d.visual ?? null, ancho: zonasActuales.sala.ancho, finTerraza: origen.terraza + zonasActuales.terraza.alto, mesas, terraza, t, dt, calidad,
      });
    }
    renderer.render(escena, camara);
  }

  function fijarCalidad(nueva) {
    if (!CALIDADES[nueva]) return;
    calidad = nueva;
    aplicarCalidad();
    aplicarEfectos();
  }

  /** Ajustes del jugador: efectos del local (reacciones, propinas, cocina viva, celebración) y el plano de cámara de la celebración. */
  function fijarEfectos({ activado = ajustesEfectos.activado, zoom = ajustesEfectos.zoom } = {}) {
    ajustesEfectos.activado = Boolean(activado);
    ajustesEfectos.zoom = Boolean(zoom);
    aplicarEfectos();
    if (!ajustesEfectos.activado) { particulas.vaciar(); celebracion.cancelar(); }
  }

  /** Foto del local (js/ui/fotoLocal.js): sin los fantasmas del editor, la selección ni la bolita de ayuda. */
  function foto(opciones = {}) {
    const escondidos = [huella, marcoSeleccion, cursor, fantasma, spriteBolita].filter((o) => o?.visible);
    return capturarFoto(renderer, escena, camara, {
      ...opciones,
      antes() { for (const o of escondidos) o.visible = false; },
      despues() { for (const o of escondidos) o.visible = true; },
    });
  }

  function dispose() {
    movimientoReducido?.removeEventListener?.('change', aplicarEfectos);
    celebracion.dispose();
    reacciones.dispose();
    propinas.dispose();
    particulas.dispose();
  }

  aplicarCalidad();
  aplicarEfectos();

  return {
    dibujar, fijarEfectos, foto, dispose, casillaEn, objetoBajo, pantallaDeCasilla, bolitaBajo, pantallaDeBolita, girar, acercar, fijarCalidad, celebrar,
    // Modo desarrollador (comercio): llenado fijo de todas las baldas (0..1 o null para el real) y categoría de ambiente a la fuerza (0..3 o null).
    forzarLlenado: (v) => { forzado.llenado = v === null || v === undefined ? null : Math.max(0, Math.min(1, Number(v))); },
    forzarAmbiente: (c) => { forzado.ambiente = c === null || c === undefined ? null : Math.max(0, Math.min(3, Math.floor(c))); firma = ''; },
    ignorarClic: () => { const v = ignorarClic; ignorarClic = false; return v; },
    info: () => ({ modelos: modelosListos, personajes: personajesConModelo && calidad !== 'baja', giro, zoom, zoomMin: ZOOM_MIN, zoomMax: ZOOM_MAX, estrellas: estrellasVisibles, efectos: { monedas: monedas.filter((m) => m.visible).length, confeti: confeti.filter((m) => m.visible).length, resenas: burbujasResena.filter((m) => m.visible).length, rebotes: rebotes.size }, graficosLocal: { activo: presupuesto.activo, reacciones: reacciones.info(), propinas: propinas.info(), particulas: particulas.info(), celebracion: celebracion.info() }, llamadas: renderer.info.render.calls, triangulos: renderer.info.render.triangles, servicio: resumenServicio, bolita: spriteBolita.visible, sabotajes: sabotajes3d.info(), tienda: resumenTienda }),
  };
}
