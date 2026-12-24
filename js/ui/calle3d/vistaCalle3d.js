// La calle en 3D: diorama en miniatura con los locales en fila (de uno a ocho), la cámara en un raíl a lo largo de la
// acera (zoom y giro limitados), peatones, coches, farolas, día y noche y un efecto de maqueta (tilt-shift).
// Es decorado: lo que se ve sale del estado (mejoras de fachada, mesas, ocupación), pero no decide nada.
// Unidades: 1 = una casilla del plano. x crece a lo largo de la calle; las fachadas están en z = 0 y la
// calzada hacia +z (donde está la cámara).
import * as THREE from 'three';
import { disposicionCalle3D, encuadreCalle, factorLejania, DIST_MAX } from './disposicion.js';
import { cargarModelos, construirObjeto } from '../interior3d/modelos.js';
import { cargarPersonajes, personajesListos, crearPersonajeModelo } from '../interior3d/personajesModelo.js';
import { sentar, animarAndar, animarComensal, animarQuieto } from '../interior3d/personajes.js';
import { crearCarro } from '../interior3d/modelosComercio.js';
import {
  texturaAcera, texturaAsfalto, texturaLadrillo, texturaRayas, cargarTexturasPBR, texturasPBRListas, superficiePBR,
} from '../interior3d/texturas.js';
import {
  texturaRotuloLocal, texturaPlacaCategoria, texturaPlacaOro, texturaForja, texturaVentana, texturaPersianaMetalica, texturaPizarra, texturaCartel,
  texturaEtiqueta, crearEtiqueta, texturaCebra, crearTexturaLogo,
} from './texturasCalle.js';
import { formatearMonedas } from '../../formato.js';
import { crearAmbienteEvento } from './ambienteEvento.js';
import { crearNieve } from './nieve3d.js';
import { crearCapaSabotajes } from './capaSabotajes.js';
import { crearCapaEspeciales } from './capaEspeciales.js';
import { crearCapaRetos } from './capaRetos.js';
import { leerNieve } from './nieve.js';
import { crearClimaCalle } from './climaCalle.js';
import { crearDecoracionTemporada } from './decoracionTemporada.js';
import { crearParticulasTemporada } from './particulasTemporada.js';
import { crearVehiculos } from './vehiculos.js';
import { crearAnimales } from './animales.js';
import { elegirTemporada, leerDecoracion, colorCopa } from './temporada.js';
import { presupuestoCalle, leerVida } from './presupuesto.js';
import { puedeCruzar, esperaAleatoria } from './trafico.js';
import {
  crearReproductor, planoPresentacion, planoCelebracion, limitarPose, leerPresentacion, presentacionVista, marcarPresentacionVista,
} from './camaraCine.js';
import { capturarFoto } from '../fotoLocal.js';
import { opcionDe, MAPA_ICONOS_LOGO, MAPA_COLORES_LOGO } from '../../sim/datos/apariencia.js';

const ALTO_PB = 2.0; // planta baja (el restaurante)
const ALTO_PISO = 1.3; // pisos de viviendas
const FONDO = 4; // fondo de los edificios
const MURO = 0.3; // grosor de la fachada de la planta baja
const ACERA = 2.6; // ancho de la acera de los locales
const CALZADA = 4.2;
const ACERA_ENFRENTE = 1.8;
const ANCHO_ESQUINA = 6;
const ELEVACION = 0.6; // radianes (~34°)
const GIRO_MAX = 0.45;
const DIST_MIN = 9;
const NIEBLA = [40, 95]; // de dónde a dónde (distancia a la cámara)
const SOMBRAS = 20; // media anchura de la zona con sombras, alrededor del centro de la vista

export const CALIDADES_CALLE = {
  // farolas: cuántas farolas dan luz de verdad (PointLight) de noche; las demás solo brillan.
  // maqueta: efecto tilt-shift; modelos: personajes con modelo (si no, muñecos sencillos de dos piezas).
  baja: { pixeles: 1, sombras: false, mapa: 0, farolas: 0, peatones: 10, coches: 1, maqueta: false, fotos: 0, modelos: false },
  media: { pixeles: 1.5, sombras: true, mapa: 1024, farolas: 3, peatones: 24, coches: 3, maqueta: true, fotos: 1, modelos: true },
  alta: { pixeles: 2, sombras: true, mapa: 2048, farolas: 6, peatones: 40, coches: 4, maqueta: true, fotos: 2, modelos: true },
};

const ESTILOS = {
  taberna: { pared: '#dcc6a0', madera: '#6b3f22', rotulo: '#7a4a24', sala: '#f0dcb8' },
  moderno: { pared: '#e6e7e3', madera: '#2f3a40', rotulo: '#2f3a40', sala: '#eef0ee' },
  rustico: { pared: '#c8a27a', madera: '#5a4030', rotulo: '#4f3b2a', sala: '#ead2ae' },
  japones: { pared: '#efe6d8', madera: '#8a2f2a', rotulo: '#8a2f2a', sala: '#f2e8d2' },
};
const PAREDES_ALTAS = ['#e9d9bb', '#d8b59a', '#e4cfa8', '#cdb79a', '#eadfca', '#d9c2a2', '#e2c9b0', '#d6c3a8'];
const PERSIANAS = ['#5a6b3a', '#2f5d8a', '#7a4a24', '#3f6e4e', '#8a5a3a'];
const COLORES_TOLDO = [['#c0583a', '#f3ead8'], ['#3f6e4e', '#f3ead8'], ['#d9a23a', '#f3ead8'], ['#2f5d8a', '#f3ead8'], ['#8a2f5a', '#f6e6ee'], ['#1f1f1f', '#d9b25a']];
const ROPA = ['#4a6fa5', '#c0583a', '#6b7a3a', '#8a5a9a', '#d9a23a', '#3a8a8a', '#7a4a24', '#a53a4a'];
const PIEL = ['#f1c9a5', '#e0ac85', '#c68a62', '#8d5a3b', '#f5d6bd'];

// Cielo y luz según el minuto del día (como la calle en 2D).
const CIELO = [
  [0, '#0b1633'], [300, '#0b1633'], [390, '#f4a259'], [480, '#8fc1e3'],
  [1080, '#8fc1e3'], [1200, '#f08a4b'], [1290, '#2a2350'], [1440, '#0b1633'],
];
const LUZ = [[0, 0], [330, 0], [450, 1], [1110, 1], [1260, 0], [1440, 0]];

function interpolar(tabla, x) {
  for (let i = 0; i < tabla.length - 1; i++) {
    const [x0, a] = tabla[i];
    const [x1, b] = tabla[i + 1];
    if (x >= x0 && x <= x1) {
      const t = x1 === x0 ? 0 : (x - x0) / (x1 - x0);
      if (typeof a === 'number') return a + (b - a) * t;
      return new THREE.Color(a).lerp(new THREE.Color(b), t);
    }
  }
  const u = tabla[tabla.length - 1][1];
  return typeof u === 'number' ? u : new THREE.Color(u);
}

/** Número pseudoaleatorio estable a partir de un entero (decorado: no afecta a la simulación). */
function hash(n) {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

// ---------- Muñecos sencillos (calidad baja o mientras cargan los modelos) ----------
const geoPeon = {
  cuerpo: new THREE.CapsuleGeometry(0.1, 0.24, 3, 8),
  cabeza: new THREE.SphereGeometry(0.11, 10, 8),
};
const matsPeon = new Map();
function matPeon(color) {
  if (!matsPeon.has(color)) matsPeon.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.8 }));
  return matsPeon.get(color);
}
function crearPeon(semilla) {
  const g = new THREE.Group();
  const cuerpo = new THREE.Group();
  const tronco = new THREE.Mesh(geoPeon.cuerpo, matPeon(ROPA[semilla % ROPA.length]));
  tronco.position.y = 0.27;
  const cabeza = new THREE.Mesh(geoPeon.cabeza, matPeon(PIEL[(semilla >> 3) % PIEL.length]));
  cabeza.position.y = 0.55;
  tronco.castShadow = true;
  cuerpo.add(tronco, cabeza);
  g.add(cuerpo);
  g.userData = { peon: true, cuerpo, fase: (semilla % 100) / 16 };
  return g;
}

/**
 * Lanza un error si el navegador no puede crear un contexto WebGL.
 * Opciones: base (ruta de los recursos), calidad, alSonido(nombre) (claxon, ladrido… con el volumen de efectos del juego),
 * almacen (localStorage: ajustes «Decoración de temporada», «Vida en la calle» y «Plano de presentación»), sesion (sessionStorage:
 * la presentación solo se enseña una vez por sesión).
 */
export function crearVistaCalle3D(canvas, { base = './', calidad = 'media', alSonido = () => {}, almacen = null, sesion = null } = {}) {
  const ajustes = () => CALIDADES_CALLE[calidad] ?? CALIDADES_CALLE.media;
  const memoria = almacen ?? (() => { try { return window.localStorage; } catch { return null; } })();
  const memoriaSesion = sesion ?? (() => { try { return window.sessionStorage; } catch { return null; } })();
  // Ajustes de la calle en 3D: decoración de temporada, vida extra (bicis, animales, sonidos) y plano de presentación.
  let decorar = leerDecoracion(memoria);
  let vida = leerVida(memoria);
  let presentacionActiva = leerPresentacion(memoria);
  let temporadaForzada = 'auto'; // modo desarrollador: 'auto' | 'ninguna' | una de TEMPORADAS
  let climaForzado = null; // modo desarrollador: null | 'lluvia' | 'nieve' | 'despejado'
  // prefers-reduced-motion: sin cosas que caen, vuelan o se mueven de forma llamativa.
  const consultaMovimiento = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  let reducido = Boolean(consultaMovimiento?.matches);
  const alCambiarMovimiento = (ev) => { reducido = ev.matches; };
  consultaMovimiento?.addEventListener?.('change', alCambiarMovimiento);
  // Presupuesto de lo nuevo según la calidad; con la vida extra apagada no hay bicis, animales ni sonidos.
  let presActual = null;
  function calcularPresupuesto() {
    const b = presupuestoCalle(calidad);
    presActual = vida ? b : { ...b, bici: false, perros: 0, palomas: 0, gato: false, sonidoAmbiente: false };
  }
  calcularPresupuesto();
  const presupuesto = () => presActual;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.info.autoReset = false; // se cuentan juntas las dos pasadas (escena y efecto maqueta)

  const escena = new THREE.Scene();
  escena.fog = new THREE.Fog('#8fc1e3', ...NIEBLA);
  escena.background = new THREE.Color('#8fc1e3');

  // ---------- Luces ----------
  const hemi = new THREE.HemisphereLight('#fff4e0', '#6a5444', 1.2);
  escena.add(hemi);
  const sol = new THREE.DirectionalLight('#fff1d6', 2.2);
  sol.shadow.bias = -0.0004;
  sol.shadow.normalBias = 0.03;
  escena.add(sol, sol.target);
  let lucesFarola = [];
  // Ambiente del evento de calle del día (lluvia, banderines, calor): ambienteEvento.js.
  const ambiente = crearAmbienteEvento(escena, { zFondo: 0.2, zFrente: ACERA + CALZADA + ACERA_ENFRENTE - 0.2, altura: ALTO_PB + 1.1 });
  // Sabotajes y defensas en la fachada (S3, docs/sabotaje.md 6.5): capa propia, fuera de `grupo` y de la firma de la calle.
  const sabotajes3d = crearCapaSabotajes(escena, { calidad });
  const especiales3d = crearCapaEspeciales(escena); // clientes especiales que van o vienen por la acera
  // La estatua del «Alma de la calle» (retos de calle, docs/retos-de-calle.md): otra capa aparte.
  const retos3d = crearCapaRetos(escena);
  // Nieve de Navidad (1 dic – 6 ene, ajuste «la-calle:nieve»; con `?nieve` en la URL se fuerza para probar): nieve3d.js.
  const nieve = crearNieve(escena, {
    calidad,
    activo: leerNieve(typeof window !== 'undefined' ? window.localStorage : null),
    forzado: typeof location !== 'undefined' && new URLSearchParams(location.search).has('nieve'),
  });

  // Clima del suelo y los tejados (mojado, charcos, nieve acumulada), decoración de temporada, hojas, vehículos y animales.
  const clima = crearClimaCalle({ presupuesto });
  const decoracion = crearDecoracionTemporada({ presupuesto });
  const particulas = crearParticulasTemporada(escena, { presupuesto });
  const vehiculos = crearVehiculos({ escena, presupuesto, cochesMax: () => ajustes().coches, carriles: { acera: ACERA, calzada: CALZADA } });
  const animales = crearAnimales({ escena, presupuesto, alSonido: (n) => { if (vida && presActual.sonidoAmbiente) alSonido(n); } });
  let temporada = null; // la que se dibuja ahora (temporada.js)
  let tFecha = -1e9; // cuándo se miró la fecha por última vez (ms)
  let temporadaBase = null;

  // ---------- Cámara en raíl ----------
  const camara = new THREE.PerspectiveCamera(28, 16 / 9, 0.5, 160);
  const deseo = { x: 0, giro: 0.2, distancia: 25 };
  const actual = { x: 0, giro: 0.2, distancia: 25 };
  let raiL = { x0: 0, x1: 1 };
  let distMax = DIST_MAX; // crece con la calle (encuadreCalle)
  let centrado = false;
  const objetivo = new THREE.Vector3();

  // Plano cinemático (camaraCine.js): mientras dura, manda sobre la cámara; cualquier tecla, clic o toque lo cancela.
  const cine = crearReproductor();
  let planoEnCurso = false;

  function colocarCamara(dt) {
    const k = planoEnCurso ? 0 : dt > 0 ? Math.min(1, dt * 8) : 1;
    actual.x += (deseo.x - actual.x) * k;
    actual.giro += (deseo.giro - actual.giro) * k;
    actual.distancia += (deseo.distancia - actual.distancia) * k;
    objetivo.set(actual.x, 1.6, 0.6);
    const d = actual.distancia;
    camara.position.set(
      objetivo.x + Math.sin(actual.giro) * Math.cos(ELEVACION) * d,
      objetivo.y + Math.sin(ELEVACION) * d,
      objetivo.z + Math.cos(actual.giro) * Math.cos(ELEVACION) * d,
    );
    camara.lookAt(objetivo);
    camara.aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    camara.updateProjectionMatrix();
    camara.updateMatrixWorld();
  }

  function limitar() {
    deseo.x = Math.min(raiL.x1, Math.max(raiL.x0, deseo.x));
    deseo.giro = Math.min(GIRO_MAX, Math.max(-GIRO_MAX, deseo.giro));
    deseo.distancia = Math.min(distMax, Math.max(DIST_MIN, deseo.distancia));
  }

  // ---------- Efecto maqueta (tilt-shift) ----------
  let destino = null; // WebGLRenderTarget cuando el efecto está activo
  const escenaPase = new THREE.Scene();
  const camaraPase = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const matMaqueta = new THREE.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: null },
      resolucion: { value: new THREE.Vector2(1, 1) },
      foco: { value: 0.45 },
      banda: { value: 0.14 },
      fuerza: { value: 6 },
    },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform vec2 resolucion;
      uniform float foco, banda, fuerza;
      varying vec2 vUv;
      void main() {
        float d = max(0.0, abs(vUv.y - foco) - banda);
        float radio = min(1.0, d * 3.0) * fuerza;
        vec4 suma = vec4(0.0);
        for (int i = 0; i < 16; i++) {
          float f = float(i);
          float a = f * 2.39996;
          float r = sqrt((f + 0.5) / 16.0) * radio;
          suma += texture2D(tDiffuse, vUv + vec2(cos(a), sin(a)) * r / resolucion);
        }
        vec4 c = suma / 16.0;
        float gris = dot(c.rgb, vec3(0.299, 0.587, 0.114));
        c.rgb = mix(vec3(gris), c.rgb, 1.12); // un poco más de color: parece una maqueta
        gl_FragColor = vec4(c.rgb, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    depthTest: false,
    depthWrite: false,
  });
  escenaPase.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), matMaqueta));

  function ajustarTamano() {
    const a = ajustes();
    const pr = Math.min(window.devicePixelRatio || 1, a.pixeles);
    const w = Math.max(1, Math.round(canvas.clientWidth));
    const h = Math.max(1, Math.round(canvas.clientHeight));
    if (renderer.getPixelRatio() !== pr) renderer.setPixelRatio(pr);
    const tam = renderer.getSize(new THREE.Vector2());
    if (tam.x !== w || tam.y !== h) renderer.setSize(w, h, false);
    if (a.maqueta) {
      const pw = Math.round(w * pr), ph = Math.round(h * pr);
      if (!destino) destino = new THREE.WebGLRenderTarget(pw, ph, { type: THREE.HalfFloatType, samples: 4 });
      else if (destino.width !== pw || destino.height !== ph) destino.setSize(pw, ph);
      matMaqueta.uniforms.resolucion.value.set(pw, ph);
    } else if (destino) {
      destino.dispose();
      destino = null;
    }
  }

  function aplicarCalidad() {
    const a = ajustes();
    renderer.shadowMap.enabled = a.sombras;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    sol.castShadow = a.sombras;
    if (a.sombras) {
      sol.shadow.mapSize.set(a.mapa, a.mapa);
      sol.shadow.radius = a.mapa >= 2048 ? 3 : 1.5;
      sol.shadow.map?.dispose();
      sol.shadow.map = null;
    }
    if (a.fotos) cargarTexturasPBR(base);
    for (const l of lucesFarola) escena.remove(l);
    lucesFarola = [];
    for (let i = 0; i < a.farolas; i++) {
      const l = new THREE.PointLight('#ffcf8a', 0, 7, 1.4);
      escena.add(l);
      lucesFarola.push(l);
    }
    escena.traverse((o) => { if (o.isMesh) for (const m of [o.material].flat()) m.needsUpdate = true; });
    firma = '';
  }

  // ---------- Construcción ----------
  let grupo = new THREE.Group();
  escena.add(grupo);
  let desechables = [];
  let firma = '';
  let modelosListos = false;
  let conModelos = false;
  let edificios = []; // [{ indice, x0, ancho, alto, caja, puerta, comensales: [], mesasTerraza }]
  let farolas = []; // posiciones de las farolas (para mover las luces de verdad)
  let nocturnos = []; // [{ material, intensidad, local }] cuya emisión depende de la noche (y, con `local`, del apagón de ese local)
  let ventanasEncendibles = []; // [{ malla, umbral }] ventanas de viviendas que se encienden de noche
  let estrella = null;
  // Puntos de la calle donde se engancha lo nuevo (clima, decoración de temporada y animales); se rellenan al construir.
  let anclas = { locales: [], techos: [], balcones: [], farolas: [], arboles: [], rotulos: [], superficies: [] };
  let pasoDePeatones = null; // paso de peatones delante de tu local: { x, ancho, ocupada }

  cargarModelos(base).then((n) => { modelosListos = n > 0; firma = ''; });
  cargarPersonajes(base).then(() => { firma = ''; });

  function mat(opciones) {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.85, ...opciones });
    desechables.push(m);
    return m;
  }
  function textura(fabrica, rx, ry) {
    const t = fabrica.clone();
    t.repeat.set(rx, ry);
    t.needsUpdate = true;
    desechables.push(t);
    return t;
  }
  /** Material de una superficie: foto de ambientCG si está y la calidad la usa; si no, la de código. */
  function superficie(nombre, ancho, alto, fabrica, rx, ry, extra = {}) {
    const pbr = superficiePBR(nombre, ancho, alto, ajustes().fotos);
    if (!pbr) return mat({ map: textura(fabrica, rx, ry), ...extra });
    for (const t of [pbr.map, pbr.normalMap, pbr.roughnessMap]) if (t) desechables.push(t);
    return mat({ ...pbr, ...extra });
  }
  /** Material de pared con la foto del enlucido teñida, o color liso. */
  function pared(color, ancho, alto) {
    const pbr = superficiePBR('yeso', ancho, alto, ajustes().fotos);
    if (!pbr) return mat({ color });
    desechables.push(pbr.map);
    return mat({ ...pbr, color });
  }
  /** Registra un material que se ilumina de noche. Con `local` (índice), un apagón de ese local lo apaga (capa de sabotajes). */
  function nocturno(material, intensidad, local = null) {
    nocturnos.push({ material, intensidad, local });
    return material;
  }

  function caja(ancho, alto, fondo, material, x, y, z, { sombra = true, padre = grupo } = {}) {
    const g = new THREE.BoxGeometry(ancho, alto, fondo);
    desechables.push(g);
    const m = new THREE.Mesh(g, material);
    m.position.set(x, y, z);
    m.castShadow = sombra;
    m.receiveShadow = true;
    padre.add(m);
    return m;
  }
  function plano(ancho, alto, material, x, y, z, { rotX = 0, rotY = 0, padre = grupo } = {}) {
    const g = new THREE.PlaneGeometry(ancho, alto);
    desechables.push(g);
    const m = new THREE.Mesh(g, material);
    m.position.set(x, y, z);
    m.rotation.set(rotX, rotY, 0);
    m.receiveShadow = true;
    padre.add(m);
    return m;
  }
  function suelo(x0, z0, ancho, fondo, material, y = 0) {
    return plano(ancho, fondo, material, x0 + ancho / 2, y, z0 + fondo / 2, { rotX: -Math.PI / 2 });
  }
  /** Cuadrilátero entre cuatro puntos (para toldos inclinados). */
  function cuadrilatero(a, b, c, d, material) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...d], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 0, 0, 1, 0], 2));
    g.setIndex([0, 2, 1, 1, 2, 3]);
    g.computeVertexNormals();
    desechables.push(g);
    const m = new THREE.Mesh(g, material);
    m.castShadow = true;
    m.receiveShadow = true;
    grupo.add(m);
    return m;
  }

  function gente(tipo, semilla) {
    if (conModelos) {
      const p = crearPersonajeModelo(tipo, semilla);
      p.traverse((o) => { if (o.isMesh) o.castShadow = ajustes().sombras && calidad === 'alta'; });
      return p;
    }
    return crearPeon(semilla);
  }
  function sentarGente(p, altura) {
    if (p.userData.peon) p.userData.cuerpo.position.y = altura - 0.2;
    else sentar(p, altura);
  }

  /** Pisos de viviendas encima de un bajo (fachada con ventanas, persianas y balcones). */
  function pisos(x0, ancho, numPisos, color, semilla) {
    const alto = numPisos * ALTO_PISO;
    const cuerpo = caja(ancho, alto, FONDO, [pared(color, FONDO, alto), pared(color, FONDO, alto), mat({ color: '#9a8a7a' }),
      mat({ color: '#8a7a6a' }), pared(color, ancho, alto), mat({ color })], x0 + ancho / 2, ALTO_PB + alto / 2, -FONDO / 2);
    cuerpo.castShadow = true;
    // Cornisa y pretil.
    caja(ancho + 0.08, 0.14, 0.32, mat({ color: '#efe6d6' }), x0 + ancho / 2, ALTO_PB + alto + 0.07, 0.02);
    caja(ancho, 0.1, 0.16, mat({ color: '#efe6d6' }), x0 + ancho / 2, ALTO_PB + 0.05, 0.04);
    // Ventanas.
    const columnas = Math.max(1, Math.floor(ancho / 1.55));
    const paso = ancho / columnas;
    const persiana = mat({ color: PERSIANAS[semilla % PERSIANAS.length], roughness: 0.7 });
    const forja = mat({ map: texturaForja(), transparent: false, alphaTest: 0.5, side: THREE.DoubleSide, color: '#ffffff' });
    const losa = mat({ color: '#d9d0c2' });
    const apagada = mat({ map: texturaVentana(false), roughness: 0.3 });
    const encendida = nocturno(mat({ map: texturaVentana(true), emissive: '#ffffff', emissiveMap: texturaVentana(true), roughness: 0.4 }), 0.9);
    for (let f = 0; f < numPisos; f++) {
      const y = ALTO_PB + f * ALTO_PISO + 0.62;
      for (let c = 0; c < columnas; c++) {
        const x = x0 + c * paso + paso / 2;
        const v = plano(0.5, 0.78, apagada, x, y, 0.012);
        const umbral = hash(semilla * 131 + f * 17 + c * 7);
        ventanasEncendibles.push({ malla: v, umbral, apagada, encendida });
        caja(0.17, 0.74, 0.04, persiana, x - 0.36, y, 0.03, { sombra: false });
        caja(0.17, 0.74, 0.04, persiana, x + 0.36, y, 0.03, { sombra: false });
        if (hash(semilla * 7 + f * 3 + c) < 0.7) { // balcón de forja
          anclas.balcones.push({ x, y: y - 0.385 }); // la losa por arriba (nieve, regalos, flores y calabazas)
          caja(0.86, 0.05, 0.34, losa, x, y - 0.41, 0.17);
          plano(0.84, 0.32, forja, x, y - 0.24, 0.34);
          plano(0.32, 0.32, forja, x - 0.42, y - 0.24, 0.17, { rotY: Math.PI / 2 });
          plano(0.32, 0.32, forja, x + 0.42, y - 0.24, 0.17, { rotY: Math.PI / 2 });
          if (hash(semilla + f * 11 + c * 5) < 0.45) { // macetas con flores
            caja(0.14, 0.12, 0.12, mat({ color: '#b5643a' }), x - 0.2, y - 0.33, 0.24, { sombra: false });
            caja(0.16, 0.1, 0.14, mat({ color: hash(c + f) < 0.5 ? '#d9455a' : '#e9a23a' }), x - 0.2, y - 0.22, 0.24, { sombra: false });
          }
        }
      }
    }
    // Cosas en la azotea.
    const techo = ALTO_PB + alto;
    if (hash(semilla * 3) < 0.6) caja(0.4, 0.5, 0.4, mat({ color: '#b5643a' }), x0 + ancho * 0.25, techo + 0.25, -1.2);
    if (hash(semilla * 5) < 0.5) {
      const g = new THREE.CylinderGeometry(0.3, 0.3, 0.6, 12);
      desechables.push(g);
      const d = new THREE.Mesh(g, mat({ color: '#d0d0cc' }));
      d.position.set(x0 + ancho * 0.7, techo + 0.3, -2.2);
      d.castShadow = true;
      grupo.add(d);
    }
    if (hash(semilla * 9) < 0.5) caja(0.03, 0.9, 0.03, mat({ color: '#444' }), x0 + ancho * 0.55, techo + 0.45, -0.8, { sombra: false });
    anclas.techos.push({ x0, ancho, techo });
    return techo;
  }

  /**
   * Escaparate de una tienda (casa de muñecas): baldas de madera con género y clientes de pie. Todo el género es una sola malla
   * instanciada cuyo `count` sigue al llenado (lo actualiza dibujar sin reconstruir la calle). Devuelve esa malla.
   */
  function construirBaldas(e, h, { xVentana0, anchoV, yVentana1, suelaSala, fondoSala, est, comensales, posMesasSala }) {
    const nBaldas = Math.max(1, Math.min(4, Math.floor(anchoV / 0.85)));
    const zFondo = -MURO - fondoSala + 0.2;
    const madBalda = mat({ color: '#8a6a44', roughness: 0.7 });
    const FILAS = 3, COLS = 5;
    const geoGenero = new THREE.BoxGeometry(0.1, 0.1, 0.09);
    desechables.push(geoGenero);
    const genero = new THREE.InstancedMesh(geoGenero, mat({ color: '#ffffff', roughness: 0.6 }), nBaldas * FILAS * COLS);
    const paleta = ['#d8402a', '#e0a028', '#4a9a4a', '#2f7fb8', '#e8d8b0', '#9a5ab0'].map((c) => new THREE.Color(c));
    const m4 = new THREE.Matrix4();
    let k = 0;
    for (let i = 0; i < nBaldas; i++) {
      const bx = xVentana0 + (anchoV / nBaldas) * (i + 0.5);
      const anchoB = Math.min(0.72, anchoV / nBaldas - 0.1);
      posMesasSala.push({ x: bx, y: suelaSala + 0.95, z: zFondo + 0.15 });
      caja(anchoB, 0.96, 0.03, madBalda, bx, suelaSala + 0.48, zFondo - 0.1, { sombra: false });
      for (let f = 0; f < FILAS; f++) {
        const yb = suelaSala + 0.18 + f * 0.3;
        caja(anchoB, 0.025, 0.24, madBalda, bx, yb, zFondo + 0.02, { sombra: false });
      }
    }
    // El género, fila a fila (la primera fila de cada balda se llena antes): k recorre baldas, filas y columnas.
    for (let f = 0; f < FILAS; f++) {
      for (let c = 0; c < COLS; c++) {
        for (let i = 0; i < nBaldas; i++) {
          const bx = xVentana0 + (anchoV / nBaldas) * (i + 0.5);
          const anchoB = Math.min(0.72, anchoV / nBaldas - 0.1);
          const x = bx - anchoB / 2 + 0.07 + c * ((anchoB - 0.14) / (COLS - 1));
          const y = suelaSala + 0.18 + f * 0.3 + 0.0125 + 0.05;
          m4.makeTranslation(x, y, zFondo + 0.02);
          genero.setMatrixAt(k, m4);
          genero.setColorAt(k, paleta[(h.indice + i * 2 + f * 3 + c) % paleta.length]);
          k++;
        }
      }
    }
    genero.instanceMatrix.needsUpdate = true;
    genero.instanceColor.needsUpdate = true;
    genero.userData.maximo = k;
    genero.count = k;
    genero.frustumCulled = false;
    grupo.add(genero);
    // Tubo fluorescente del techo del escaparate (se enciende de noche).
    caja(anchoV - 0.2, 0.04, 0.06, nocturno(mat({ color: '#fff1c0', emissive: '#ffd27a' }), 2, h.indice), xVentana0 + anchoV / 2, yVentana1 - 0.08, -MURO - 0.5, { sombra: false });
    // Clientes de pie mirando las baldas (se ven según la ocupación).
    const nClientes = Math.min(4, nBaldas + 1);
    for (let i = 0; i < nClientes; i++) {
      const p = gente('cliente', h.indice * 37 + i * 3 + 1);
      p.position.set(xVentana0 + (anchoV / nClientes) * (i + 0.5) + (i % 2 ? 0.12 : -0.12), suelaSala, -MURO - 0.55);
      p.rotation.y = Math.PI;
      p.userData.pie = true;
      p.visible = false;
      grupo.add(p);
      comensales.push(p);
    }
    return genero;
  }

  /** La acera delante de una tienda: cajones de fruta (tienda), lonas con género (mercadillo) o una fila de carros (súper). */
  function construirAcera(e, h, { xPuerta, mp, xVentana1, madera }) {
    const { x0, ancho: w } = h;
    const cat = e.categoria ?? 0;
    if (cat === 0) { // dos cajones de fruta junto a la puerta
      const fruta = [['#d8402a', '#e0a028'], ['#8ab83a', '#e8c24a']];
      const geoFruta = new THREE.SphereGeometry(0.055, 6, 5);
      desechables.push(geoFruta);
      [xVentana1 + 0.3, xPuerta + mp + 0.27].forEach((x, i) => {
        if (x > x0 + w - 0.22 || x < x0 + 0.22) return;
        caja(0.42, 0.17, 0.3, madera, x, 0.085, 0.5);
        caja(0.38, 0.03, 0.26, mat({ color: fruta[i % 2][0] }), x, 0.18, 0.5, { sombra: false });
        for (let j = 0; j < 5; j++) {
          const f = new THREE.Mesh(geoFruta, mat({ color: fruta[i % 2][j % 2] }));
          f.position.set(x - 0.14 + (j % 3) * 0.14, 0.23, 0.5 + (j < 3 ? -0.05 : 0.07));
          grupo.add(f);
        }
      });
    } else if (cat === 1) { // dos lonas en el suelo con el género encima
      [[xVentana1 - 1.5, ['#d9602f', '#f4ead6']], [xVentana1 - 0.1, ['#2f7fb8', '#f4ead6']]].forEach(([x, [c1, c2]], i) => {
        if (x < x0 + 0.4) return;
        const lona = mat({ map: textura(texturaRayas(c1, c2), 2, 1), side: THREE.DoubleSide, roughness: 0.95 });
        plano(1.2, 0.9, lona, x, 0.012, 1.0, { rotX: -Math.PI / 2 });
        for (let j = 0; j < 5; j++) {
          caja(0.16, 0.1 + (j % 2) * 0.05, 0.16, mat({ color: ['#d8402a', '#e0a028', '#4a9a4a', '#9a5ab0', '#2f7fb8'][(j + i * 2) % 5] }),
            x - 0.42 + j * 0.21, 0.07 + (j % 2) * 0.025, 1.0 + ((j * 7 + i) % 3 - 1) * 0.15, { sombra: false });
        }
      });
    } else if (cat === 3) { // fila de carros encajados delante del escaparate
      const carros = Math.min(5, 2 + (e.niveles.carritos ?? 0));
      for (let j = 0; j < carros; j++) {
        const c = crearCarro();
        c.position.set(xVentana1 - 0.25 - j * 0.14, 0, 0.62);
        c.rotation.y = Math.PI / 2;
        grupo.add(c);
      }
    }
  }

  /** Planta baja de un local: lo común (muros, escaparate, puerta, rótulo, toldo y luces) y el bajo de su línea (restaurante o comercio). */
  function construirLocal(e, h) {
    const est = ESTILOS[e.estilo] ?? ESTILOS.taberna;
    const n = e.niveles;
    const { x0, ancho: w } = h;
    // Comercio (C4): lo común de la fachada es igual; cambian el escaparate (baldas en vez de mesas) y el bajo (puerta y acera).
    const esTienda = e.linea === 'comercio';
    const catL = e.categoria ?? 0;
    const mp = esTienda ? [0.45, 0.45, 0.7, 0.8][Math.min(3, catL)] : 0.45; // media anchura del hueco de la puerta
    const xVentana0 = x0 + 0.35;
    const xVentana1 = x0 + w * 0.64 - (mp - 0.45);
    const xPuerta = x0 + w * 0.81;
    const yVentana0 = 0.34;
    const yVentana1 = 1.38;
    const anchoV = xVentana1 - xVentana0;
    const paredPB = pared(est.pared, w, ALTO_PB);
    const madera = mat({ color: est.madera, roughness: 0.6 });

    // Fachada por piezas (alrededor del escaparate y la puerta).
    const piezas = [
      [x0, xVentana0, 0, ALTO_PB], // pilar izquierdo
      [xVentana1, xPuerta - mp, 0, ALTO_PB], // entre escaparate y puerta
      [xPuerta + mp, x0 + w, 0, ALTO_PB], // pilar derecho
      [xVentana0, xVentana1, 0, yVentana0], // zócalo bajo el escaparate
      [xVentana0, xVentana1, yVentana1, ALTO_PB], // dintel
      [xPuerta - mp, xPuerta + mp, 1.4, ALTO_PB], // sobre la puerta
    ];
    for (const [a, b, y0, y1] of piezas) {
      if (b - a < 0.01) continue;
      caja(b - a, y1 - y0, MURO, paredPB, (a + b) / 2, (y0 + y1) / 2, -MURO / 2);
    }
    // Zócalo de madera o piedra.
    caja(w, 0.22, 0.05, madera, x0 + w / 2, 0.11, 0.025, { sombra: false });
    // Marco del escaparate.
    for (const [ancho, alto, x, y] of [
      [anchoV + 0.1, 0.07, (xVentana0 + xVentana1) / 2, yVentana0], [anchoV + 0.1, 0.07, (xVentana0 + xVentana1) / 2, yVentana1],
      [0.07, yVentana1 - yVentana0, xVentana0, (yVentana0 + yVentana1) / 2], [0.07, yVentana1 - yVentana0, xVentana1, (yVentana0 + yVentana1) / 2],
    ]) caja(ancho, alto, 0.08, madera, x, y, 0.01, { sombra: false });

    // Sala vista desde la calle (casa de muñecas): una caja con las caras hacia dentro.
    const fondoSala = 1.5;
    const suelaSala = yVentana0 - 0.05; // suelo de la sala (algo por debajo del escaparate)
    const altoSala = yVentana1 - suelaSala + 0.3;
    const sala = new THREE.BoxGeometry(anchoV, altoSala, fondoSala);
    desechables.push(sala);
    const matSala = nocturno(mat({ color: est.sala, emissive: '#ffb060', emissiveIntensity: 0, side: THREE.BackSide }), 0.55, h.indice);
    const salaM = new THREE.Mesh(sala, matSala);
    salaM.position.set((xVentana0 + xVentana1) / 2, suelaSala + altoSala / 2, -MURO - fondoSala / 2 + 0.01);
    salaM.receiveShadow = true;
    grupo.add(salaM);
    // Cristal.
    plano(anchoV, yVentana1 - yVentana0, mat({ color: '#bcd6e6', transparent: true, opacity: 0.16, roughness: 0.05, depthWrite: false }),
      (xVentana0 + xVentana1) / 2, (yVentana0 + yVentana1) / 2, -0.05);
    // Mesas con comensales detrás del cristal.
    const comensales = [];
    const posMesasSala = []; // dónde están las mesas de la sala y de la terraza (para la capa de sabotajes)
    const posMesasTerraza = [];
    let generoVentana = null; // el género del escaparate de una tienda (una malla instanciada; su `count` sigue al llenado)
    const nMesas = esTienda ? 0 : Math.max(1, Math.min(e.mesas || 1, Math.floor(anchoV / 1.0)));
    const matMesa = mat({ color: n.manteles > 0 ? '#fbfaf6' : '#8a5a34' });
    if (esTienda) generoVentana = construirBaldas(e, h, { xVentana0, anchoV, yVentana1, suelaSala, fondoSala, est, comensales, posMesasSala });
    for (let i = 0; i < nMesas; i++) {
      const mx = xVentana0 + (anchoV / nMesas) * (i + 0.5);
      const mz = -MURO - 0.6;
      posMesasSala.push({ x: mx, y: suelaSala + 0.4, z: mz });
      caja(0.42, 0.04, 0.42, matMesa, mx, suelaSala + 0.38, mz, { sombra: false });
      caja(0.05, 0.36, 0.05, mat({ color: '#4a3020' }), mx, suelaSala + 0.18, mz, { sombra: false });
      for (const lado of [-1, 1]) {
        const p = gente('cliente', h.indice * 31 + i * 2 + (lado > 0 ? 1 : 0));
        p.position.set(mx + lado * 0.32, suelaSala, mz);
        p.rotation.y = lado > 0 ? -Math.PI / 2 : Math.PI / 2;
        sentarGente(p, 0.2);
        p.visible = false;
        grupo.add(p);
        comensales.push(p);
      }
      // Lámpara colgante.
      const bombilla = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), nocturno(mat({ color: '#fff1c0', emissive: '#ffd27a' }), 2, h.indice));
      desechables.push(bombilla.geometry);
      bombilla.position.set(mx, yVentana1 - 0.08, mz);
      grupo.add(bombilla);
    }

    // Puerta (en un comercio, según la categoría: sencilla, doble en la tienda grande y corredera de cristal en el súper).
    const manilla = mat({ color: '#d9b25a', metalness: 0.6, roughness: 0.3 });
    const luzPuerta = nocturno(mat({ color: '#c9b48a', emissive: '#ffb060' }), 0.8, h.indice);
    if (esTienda && catL === 3) {
      const alu = mat({ color: '#b8bec4', metalness: 0.6, roughness: 0.35 });
      const vidrio = mat({ color: '#bcd6e6', transparent: true, opacity: 0.32, roughness: 0.05, depthWrite: false, side: THREE.DoubleSide });
      for (const s of [-1, 1]) plano(mp - 0.03, 1.34, vidrio, xPuerta + s * (mp / 2), 0.72, -MURO * 0.5 + 0.01);
      caja(mp * 2, 0.07, 0.1, alu, xPuerta, 1.38, -MURO * 0.5 + 0.02, { sombra: false });
      caja(0.04, 1.34, 0.08, alu, xPuerta, 0.7, -MURO * 0.5 + 0.02, { sombra: false });
      caja(0.18, 0.06, 0.06, mat({ color: '#2a2a2e' }), xPuerta, 1.3, -MURO * 0.5 + 0.06, { sombra: false }); // el sensor
    } else if (esTienda && catL === 2) {
      for (const s of [-1, 1]) {
        caja(mp - 0.03, 1.4, MURO * 0.5, madera, xPuerta + s * (mp / 2), 0.7, -MURO * 0.75);
        plano(0.3, 0.55, luzPuerta, xPuerta + s * (mp / 2), 1.02, -MURO * 0.5 + 0.005);
        caja(0.05, 0.05, 0.05, manilla, xPuerta - s * 0.06, 0.62, -MURO * 0.5 + 0.03, { sombra: false });
      }
    } else {
      caja(0.9, 1.4, MURO * 0.5, madera, xPuerta, 0.7, -MURO * 0.75);
      plano(0.5, 0.55, luzPuerta, xPuerta, 1.02, -MURO * 0.5 + 0.005);
      caja(0.06, 0.06, 0.06, manilla, xPuerta + 0.3, 0.62, -MURO * 0.5 + 0.03, { sombra: false });
    }
    if (e.estilo === 'japones' && !esTienda) { // cortina noren
      const noren = mat({ color: '#2d3b6a', side: THREE.DoubleSide });
      for (let k = 0; k < 3; k++) plano(0.27, 0.45, noren, xPuerta - 0.29 + k * 0.29, 1.18, 0.02);
    }
    // Escalón.
    caja(mp * 2 + 0.1, 0.06, 0.3, mat({ color: '#b8ad9a' }), xPuerta, 0.03, 0.15, { sombra: false });
    if (esTienda) construirAcera(e, h, { xPuerta, mp, xVentana1, madera });

    // Rótulo (con el aspecto elegido: tipo de rótulo y logo; ver datos/apariencia.js).
    const ap = e.apariencia ?? {};
    const opRotulo = ap.rotulo && ap.rotulo !== 'base' ? opcionDe('rotulo', ap.rotulo) ?? null : null;
    const fondo = est.rotulo;
    const texRotulo = texturaRotuloLocal(e.nombre, fondo, n.rotulo, opRotulo);
    const brilloRotulo = opRotulo ? opRotulo.brillo + n.rotulo * 0.04 : n.rotulo > 0 ? 0.35 + n.rotulo * 0.12 : 0.12;
    const matRotulo = nocturno(mat({ map: texRotulo, emissive: '#ffffff', emissiveMap: texRotulo, roughness: 0.6 }), brilloRotulo, h.indice);
    const grande = esTienda && catL === 3; // el rótulo del súper es más alto y más ancho
    const anchoRotulo = grande ? w - 0.3 : w - 0.5;
    const altoRot = grande ? 0.62 : 0.44;
    const yRot = grande ? ALTO_PB - 0.34 : ALTO_PB - 0.29;
    const icono = ap.logo && ap.logo.icono !== 'ninguno' && Object.hasOwn(MAPA_ICONOS_LOGO, ap.logo.icono) ? MAPA_ICONOS_LOGO[ap.logo.icono] : null;
    caja(anchoRotulo + 0.08, altoRot + 0.06, 0.06, madera, x0 + w / 2, yRot, 0.03, { sombra: false });
    anclas.rotulos.push({ x: x0 + w / 2, ancho: anchoRotulo });
    if (icono) {
      // Con logo, el rótulo cede su extremo izquierdo a un cuadrado con el icono sobre el color elegido.
      const colorLogo = Object.hasOwn(MAPA_COLORES_LOGO, ap.logo.color) ? MAPA_COLORES_LOGO[ap.logo.color].color : MAPA_COLORES_LOGO.base.color;
      const texLogo = crearTexturaLogo(icono.emoji, colorLogo);
      desechables.push(texLogo); // se libera al reconstruir la calle
      const lado = 0.44;
      const matLogo = nocturno(mat({ map: texLogo, emissive: '#ffffff', emissiveMap: texLogo, roughness: 0.5 }), 0.3, h.indice);
      const xLogo = x0 + 0.25 + lado / 2 + 0.02;
      const xRotulo0 = xLogo + lado / 2 + 0.04;
      const xRotulo1 = x0 + w - 0.25;
      plano(lado, lado, matLogo, xLogo, yRot, 0.07);
      plano(xRotulo1 - xRotulo0, altoRot, matRotulo, (xRotulo0 + xRotulo1) / 2, yRot, 0.065);
    } else {
      plano(anchoRotulo, altoRot, matRotulo, x0 + w / 2, yRot, 0.065);
    }

    // Distintivo de la categoría: placa con estrellas junto a la puerta y, en las altas, molduras doradas y faroles.
    const cat = e.categoria ?? 0;
    const texPlaca = texturaPlacaCategoria(cat, esTienda ? 'comercio' : 'restaurante');
    const anchoPilar = x0 + w - (xPuerta + mp);
    const anchoPlaca = Math.min(0.4, anchoPilar - 0.12);
    if (anchoPlaca > 0.15) {
      const xPlaca = xPuerta + mp + anchoPilar / 2;
      caja(anchoPlaca + 0.05, anchoPlaca * 1.375 + 0.05, 0.04, mat({ color: '#d9b25a', metalness: 0.7, roughness: 0.35 }), xPlaca, 1.0, 0.02, { sombra: false });
      plano(anchoPlaca, anchoPlaca * 1.375, nocturno(mat({ map: texPlaca, emissive: '#ffffff', emissiveMap: texPlaca, roughness: 0.4, metalness: 0.2 }), 0.35, h.indice), xPlaca, 1.0, 0.045);
      if (e.placaOro > 0) { // «Placa de oro» del árbol de prestigio: debajo de la de categoría, con los negocios que ha abierto
        const texOro = texturaPlacaOro(e.placaOro);
        caja(anchoPlaca + 0.05, anchoPlaca * 0.667 + 0.05, 0.05, mat({ color: '#e6b93a', metalness: 0.75, roughness: 0.28 }), xPlaca, 0.52, 0.025, { sombra: false });
        plano(anchoPlaca, anchoPlaca * 0.667, nocturno(mat({ map: texOro, emissive: '#ffffff', emissiveMap: texOro, roughness: 0.35, metalness: 0.3 }), 0.4, h.indice), xPlaca, 0.52, 0.055);
      }
    }
    if (cat >= 2 && !esTienda) { // molduras doradas del restaurante de categoría alta
      const oro = mat({ color: '#d9b25a', metalness: 0.7, roughness: 0.3 });
      caja(anchoRotulo + 0.12, 0.035, 0.09, oro, x0 + w / 2, ALTO_PB - 0.29 - 0.265, 0.035, { sombra: false });
      if (cat >= 3) caja(anchoRotulo + 0.12, 0.035, 0.09, oro, x0 + w / 2, ALTO_PB - 0.29 + 0.265, 0.035, { sombra: false });
    }
    if (cat >= 4 && !esTienda) {
      for (const lado of [-1, 1]) {
        const xf = xPuerta + lado * 0.62;
        caja(0.03, 0.3, 0.03, mat({ color: '#d9b25a', metalness: 0.7, roughness: 0.3 }), xf, 1.55, 0.06, { sombra: false });
        const bola = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), nocturno(mat({ color: '#fff1c0', emissive: '#ffd27a' }), 2.5, h.indice));
        desechables.push(bola.geometry);
        bola.position.set(xf, 1.76, 0.09);
        grupo.add(bola);
      }
    }

    // Toldo sobre el escaparate.
    if (n.toldo > 0) {
      // Con otro color elegido en el aspecto del local, el toldo lleva ese; si no, el de siempre (según el nivel).
      const opToldo = ap.toldo && ap.toldo !== 'base' ? opcionDe('toldo', ap.toldo) ?? null : null;
      const [c1, c2] = opToldo?.colores ?? COLORES_TOLDO[(Math.min(n.toldo, COLORES_TOLDO.length) - 1 + h.indice) % COLORES_TOLDO.length];
      const salida = 0.75 + n.toldo * 0.04;
      const t = textura(texturaRayas(c1, c2), Math.max(2, Math.round(anchoV / 0.5)) / 8, 1);
      const lona = mat({ map: t, side: THREE.DoubleSide, roughness: 0.9 });
      const a = xVentana0 - 0.15, b = xVentana1 + 0.15, yA = yVentana1 + 0.12, yB = yVentana1 - 0.18;
      cuadrilatero([a, yA, 0.02], [b, yA, 0.02], [a, yB, salida], [b, yB, salida], lona);
      cuadrilatero([a, yB, salida], [b, yB, salida], [a, yB - 0.13, salida + 0.01], [b, yB - 0.13, salida + 0.01], lona);
    }

    // Guirnalda de luces.
    if (n.luces > 0) {
      const bombillas = Math.round(w * (1.6 + n.luces * 0.4));
      const geo = new THREE.SphereGeometry(0.035, 6, 4);
      desechables.push(geo);
      const matB = nocturno(mat({ color: '#fff1c0', emissive: '#ffd27a' }), 3, h.indice);
      const inst = new THREE.InstancedMesh(geo, matB, bombillas + 1);
      const m4 = new THREE.Matrix4();
      for (let k = 0; k <= bombillas; k++) {
        const t = k / bombillas;
        const tramo = (t * 3) % 1;
        m4.makeTranslation(x0 + 0.1 + (w - 0.2) * t, ALTO_PB + 0.06 - 0.12 * Math.sin(Math.PI * tramo), 0.12);
        inst.setMatrixAt(k, m4);
      }
      grupo.add(inst);
    }

    // Pizarra del menú en la acera.
    if (n.escaparate > 0) {
      const tabla = mat({ map: texturaPizarra() });
      const bx = Math.min(x0 + w - 0.35, xPuerta + 0.75);
      for (const s of [-1, 1]) {
        const p = plano(0.4, 0.55, tabla, bx, 0.27, 0.6 + s * 0.09, { rotX: s * -0.3, rotY: s > 0 ? 0 : Math.PI });
        p.castShadow = true;
      }
    }

    // Terraza con sombrillas en la acera.
    const mesasTerraza = [];
    const maxTerraza = Math.max(0, Math.floor((anchoV + 0.4) / 2.1));
    for (let k = 0; k < Math.min(e.terrazaMesas, maxTerraza); k++) {
      const c = construirObjeto('mesa_terraza', { estilo: e.estilo });
      const tx = xVentana0 + 0.9 + k * 2.1;
      posMesasTerraza.push({ x: tx, y: 0.76, z: 1.45 });
      c.grupo.position.set(tx, 0, 1.45);
      c.grupo.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      grupo.add(c.grupo);
      for (const s of c.asientos.slice(0, 2)) {
        const p = gente('cliente', h.indice * 53 + k * 5 + mesasTerraza.length);
        p.position.set(tx + s.x, 0, 1.45 + s.z);
        p.rotation.y = s.angulo;
        sentarGente(p, s.altura);
        p.visible = false;
        grupo.add(p);
        mesasTerraza.push(p);
      }
    }

    const numPisos = 1 + ((h.indice * 5 + 1) % 3 === 0 ? 0 : 1);
    const techo = pisos(x0, w, numPisos, PAREDES_ALTAS[h.indice % PAREDES_ALTAS.length], h.indice + 1);
    anclas.locales.push({ indice: h.indice, x0, ancho: w, techo, xPuerta, mp, xVentana0, xVentana1, yVentana1, tieneToldo: n.toldo > 0 });

    // Caja invisible para saber qué local hay bajo el ratón.
    const g = new THREE.BoxGeometry(w, techo, FONDO + 1.2);
    desechables.push(g);
    const zona = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ visible: false }));
    desechables.push(zona.material);
    zona.position.set(x0 + w / 2, techo / 2, -FONDO / 2 + 0.6);
    zona.userData.indice = h.indice;
    grupo.add(zona);

    // Los puntos de la fachada que usa la capa de sabotajes (pintadas, cámara, alarma, vigilante, basura).
    const fachada = { x0, ancho: w, xVentana0, xVentana1, xPuerta, yVentana0, yVentana1, mesas: posMesasSala, terraza: posMesasTerraza, acera: ACERA, techo };
    return { ...h, techo, zona, puerta: xPuerta, comensales, mesasTerraza, ocupacion: 0, fachada, genero: generoVentana };
  }

  /** Edificio de esquina sin restaurante (bajo cerrado con persiana metálica). */
  function construirEsquina(x0, semilla, cartel) {
    const w = ANCHO_ESQUINA;
    const piedra = pared('#d9cbb4', w, ALTO_PB);
    caja(w, ALTO_PB, FONDO, piedra, x0 + w / 2, ALTO_PB / 2, -FONDO / 2);
    const persiana = mat({ map: textura(texturaPersianaMetalica(), 2, 1.2) });
    plano(w * 0.55, 1.2, persiana, x0 + w * 0.35, 0.62, 0.012);
    caja(0.8, 1.25, 0.08, mat({ color: '#5a4030' }), x0 + w * 0.82, 0.62, 0.0);
    if (cartel) plano(0.9, 0.34, mat({ map: texturaCartel(cartel) }), x0 + w * 0.35, 0.85, 0.02);
    pisos(x0, w, 2 + (semilla % 2), semilla % 2 ? '#e1cfb0' : '#d4b89c', semilla);
  }

  function construirFarola(x, z) {
    const hierro = mat({ color: '#2b2b2b', roughness: 0.5, metalness: 0.4 });
    const poste = new THREE.CylinderGeometry(0.045, 0.06, 2.4, 8);
    desechables.push(poste);
    const m = new THREE.Mesh(poste, hierro);
    m.position.set(x, 1.2, z);
    m.castShadow = true;
    grupo.add(m);
    caja(0.04, 0.04, 0.4, hierro, x, 2.35, z - 0.18, { sombra: false });
    const farol = nocturno(mat({ color: '#fff1c0', emissive: '#ffcf8a' }), 2.5);
    caja(0.16, 0.22, 0.16, farol, x, 2.22, z - 0.36, { sombra: false });
    caja(0.22, 0.05, 0.22, hierro, x, 2.35, z - 0.36, { sombra: false });
    farolas.push(new THREE.Vector3(x, 2.1, z - 0.36));
    anclas.farolas.push({ x, z, yTop: 2.375, zTop: z - 0.36 });
  }

  function construirArbol(x, z, semilla) {
    const tronco = new THREE.CylinderGeometry(0.06, 0.09, 1.1, 7);
    desechables.push(tronco);
    const t = new THREE.Mesh(tronco, mat({ color: '#6b4a2e' }));
    t.position.set(x, 0.55, z);
    t.castShadow = true;
    grupo.add(t);
    const radio = 0.62 + hash(semilla) * 0.2;
    const copa = new THREE.IcosahedronGeometry(radio, 1);
    desechables.push(copa);
    // En otoño y primavera las copas cambian de color (temporada.js); si no, los verdes de siempre.
    const c = new THREE.Mesh(copa, mat({ color: colorCopa(temporada, semilla) ?? ['#4f7a3a', '#5d8a41', '#3f6e3a'][semilla % 3], flatShading: true }));
    anclas.arboles.push({ x, y: 1.45, z, radio, semilla });
    c.position.set(x, 1.45, z);
    c.castShadow = true;
    grupo.add(c);
    caja(0.6, 0.06, 0.6, mat({ color: '#8a7a64' }), x, 0.03, z, { sombra: false }); // alcorque
  }

  function construir(e) {
    escena.remove(grupo);
    for (const x of desechables) x.dispose();
    desechables = [];
    nocturnos = [];
    ventanasEncendibles = [];
    farolas = [];
    anclas = { locales: [], techos: [], balcones: [], farolas: [], arboles: [], rotulos: [], superficies: [] };
    pasoDePeatones = null;
    grupo = new THREE.Group();
    escena.add(grupo);
    estrella = null;
    conModelos = ajustes().modelos && personajesListos();

    const huecos = disposicionCalle3D(e.locales.length, e.jugador);
    const x0 = huecos[0].x0, x1 = huecos[huecos.length - 1].x0 + huecos[huecos.length - 1].ancho;
    const encuadre = encuadreCalle(huecos.length);
    distMax = encuadre.distMax;
    const largo = x1 - x0 + 2 * (ANCHO_ESQUINA + encuadre.margen);
    const xa = x0 - ANCHO_ESQUINA - encuadre.margen;

    // Suelo: acera, bordillo, calzada, acera de enfrente y lo que hay más allá.
    suelo(xa, ACERA + CALZADA + ACERA_ENFRENTE, largo, 30, mat({ color: '#6f8a5a' }), -0.02);
    suelo(xa, -FONDO - encuadre.trasera, largo, encuadre.trasera, mat({ color: '#9a8f80' }), -0.02);
    const matAcera = superficie('acera', largo, ACERA, texturaAcera(), largo / 2, ACERA / 2);
    const matAsfalto = superficie('asfalto', largo, CALZADA, texturaAsfalto(), largo / 3, CALZADA / 3);
    const matEnfrente = superficie('acera', largo, ACERA_ENFRENTE, texturaAcera(), largo / 2, ACERA_ENFRENTE / 2);
    anclas.superficies.push(matAcera, matAsfalto, matEnfrente); // se mojan con la lluvia (climaCalle.js)
    suelo(xa, -0.02, largo, ACERA + 0.02, matAcera, 0.0);
    caja(largo, 0.08, 0.14, mat({ color: '#b8ad9a' }), xa + largo / 2, 0.04, ACERA - 0.07, { sombra: false });
    suelo(xa, ACERA, largo, CALZADA, matAsfalto, -0.01);
    caja(largo, 0.08, 0.14, mat({ color: '#b8ad9a' }), xa + largo / 2, 0.04, ACERA + CALZADA + 0.07, { sombra: false });
    suelo(xa, ACERA + CALZADA, largo, ACERA_ENFRENTE, matEnfrente, 0.0);
    // Línea discontinua y paso de cebra delante de tu local.
    const raya = mat({ color: '#f2efe6' });
    for (let x = xa + 1; x < xa + largo; x += 2.4) suelo(x, ACERA + CALZADA / 2 - 0.05, 1.2, 0.1, raya, 0.005);
    const tuyo = huecos.find((h) => h.indice === e.jugador);
    if (tuyo) {
      const matCebra = mat({ map: textura(texturaCebra(), 1, (CALZADA - 0.3) / 2), transparent: true, depthWrite: false });
      suelo(tuyo.x0 + tuyo.ancho * 0.81 - 0.8, ACERA + 0.15, 1.6, CALZADA - 0.3, matCebra, 0.006);
      pasoDePeatones = { x: tuyo.x0 + tuyo.ancho * 0.81, ancho: 1.6, ocupada: false };
    }

    edificios = huecos.map((h) => construirLocal(e.locales[h.indice], h));
    construirEsquina(x0 - ANCHO_ESQUINA, 9, 'SE ALQUILA');
    construirEsquina(x1, 10, null);
    // Más edificios al fondo de cada lado (se pierden en la niebla).
    for (const [xx, s] of [[x0 - 2 * ANCHO_ESQUINA, 11], [x1 + ANCHO_ESQUINA, 12]]) construirEsquina(xx, s, null);

    // Farolas en las medianeras (no delante de tu puerta) y árboles enfrente.
    for (let k = 0; k <= huecos.length; k++) {
      const x = k < huecos.length ? huecos[k].x0 : x1;
      construirFarola(x, ACERA - 0.3);
    }
    for (let x = x0 - ANCHO_ESQUINA + 1.5, i = 0; x < x1 + ANCHO_ESQUINA; x += 5.6, i++) {
      construirArbol(x, ACERA + CALZADA + 0.9, i);
    }

    // Marca «★ Tu local».
    if (tuyo) {
      const { textura: t, aspecto } = texturaEtiqueta('★ Tu local');
      const sm = new THREE.SpriteMaterial({ map: t, depthTest: false, fog: false });
      desechables.push(sm);
      estrella = new THREE.Sprite(sm);
      estrella.scale.set(0.5 * aspecto, 0.5, 1);
      const ed = edificios.find((x) => x.indice === e.jugador);
      estrella.position.set(tuyo.x0 + tuyo.ancho / 2, ed.techo + 0.55, 0.3);
      estrella.renderOrder = 20;
      grupo.add(estrella);
    }

    // Raíl de la cámara.
    raiL = { x0: x0 + 2, x1: x1 - 2 };
    if (!centrado && tuyo) {
      deseo.x = tuyo.x0 + tuyo.ancho / 2;
      actual.x = deseo.x;
      centrado = true;
    }
    limitar();

    // Sol: cubre la parte de la calle que se ve.
    ajustarSombras(factorLejania(actual.distancia));

    // Lo nuevo de esta versión se engancha a los puntos que se han ido apuntando: clima, decoración y gato.
    const registrar = (o) => desechables.push(o);
    clima.construir(grupo, registrar, {
      geom: { ACERA, CALZADA, ACERA_ENFRENTE }, xa, largo, superficies: anclas.superficies, techos: anclas.techos, balcones: anclas.balcones,
      farolas: anclas.farolas, arboles: anclas.arboles, rotulos: anclas.rotulos,
    });
    decoracion.construir(grupo, registrar, temporada, anclas);
    animales.colocarGato(anclas.locales);
    vehiculos.reiniciar();
  }

  function ajustarSombras(lejania) {
    const r = SOMBRAS * lejania;
    Object.assign(sol.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 70 });
    sol.shadow.camera.updateProjectionMatrix();
  }

  // ---------- Resaltado del local elegido o bajo el ratón ----------
  const marcas = {};
  for (const [clave, color] of [['elegido', '#ffd54a'], ['encima', '#ffffff']]) {
    const g = new THREE.PlaneGeometry(1, 1);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.3, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.renderOrder = 4;
    m.visible = false;
    escena.add(m);
    marcas[clave] = m;
  }

  // ---------- Peatones, clientes y vehículos ----------
  // Peatón: { p, x, z, v, destino, entrando, limite, zona ('cerca' | 'lejos': a qué acera), cruce (cruzando por la cebra), intentoCruce, perro }.
  let peatones = [];
  const pendientes = new Map(); // índice de local → clientes que van a entrar
  let popups = [];
  let semillaPeaton = 1;
  const perrosPaseando = []; // se reutiliza cada fotograma
  const duenoTmp = { x: 0, z: 0, sentido: 1 };
  const amenazasPalomas = [null, null]; // [peatones, vehículos]: de quién huyen las palomas

  /** Media anchura (en x) de lo que ve la cámara a la altura de la acera, más un margen. */
  function mediaVista() {
    return Math.tan((camara.fov * Math.PI) / 360) * actual.distancia * camara.aspect + 2;
  }

  const zonaNueva = () => (pasoDePeatones && presActual.cruces > 0 && Math.random() < 0.18 ? 'lejos' : 'cerca');

  function nuevoPeaton(destino = null, dentroDeLaVista = false, zona = 'cerca') {
    const a = ajustes();
    const vista = mediaVista();
    const izquierda = Math.random() < 0.5;
    const x = dentroDeLaVista ? actual.x + (Math.random() * 2 - 1) * vista : actual.x + (izquierda ? -vista : vista);
    const p = gente('cliente', semillaPeaton++);
    const z = zona === 'lejos' ? ACERA + CALZADA + 0.4 + Math.random() * (ACERA_ENFRENTE - 0.8) : 0.55 + Math.random() * (ACERA - 1.0);
    p.position.set(x, 0, z);
    grupo.add(p);
    const v = (izquierda ? 1 : -1) * (0.9 + Math.random() * 0.45);
    p.rotation.y = v > 0 ? Math.PI / 2 : -Math.PI / 2;
    const pe = { p, x, z, v, destino, entrando: 0, limite: vista + 3, zona, cruce: null, intentoCruce: false, perro: null };
    if (peatones.length < a.peatones + 12) {
      peatones.push(pe);
      // Algunos paseantes llevan un perro (si la calidad y el ajuste «Vida en la calle» lo permiten).
      if (destino === null && zona === 'cerca' && Math.random() < 0.12) pe.perro = animales.nuevoPerro({ x, z, sentido: v > 0 ? 1 : -1 }, semillaPeaton);
    } else grupo.remove(p);
    return pe;
  }

  function actualizarPeatones(dt, t, afluencia) {
    const a = ajustes();
    const objetivoN = Math.round(3 + (a.peatones - 3) * afluencia);
    const paseando = peatones.filter((x) => x.destino === null).length;
    if (!peatones.length && objetivoN > 0) for (let i = 0; i < objetivoN; i++) nuevoPeaton(null, true, zonaNueva()); // la acera ya tiene gente
    else if (paseando < objetivoN && Math.random() < dt * 2.5) nuevoPeaton(null, false, zonaNueva());
    for (const [indice, n] of pendientes) {
      if (n < 1) continue;
      const ed = edificios.find((x) => x.indice === indice);
      if (!ed) { pendientes.delete(indice); continue; }
      pendientes.set(indice, n - 1);
      const libre = peatones.find((x) => x.destino === null && !x.cruce && !x.perro && x.zona === 'cerca' && Math.abs(x.x - ed.puerta) < 8 && Math.sign(ed.puerta - x.x) === Math.sign(x.v));
      if (libre) libre.destino = ed.puerta;
      else nuevoPeaton(ed.puerta);
    }
    let cruzando = 0;
    for (const pe of peatones) if (pe.cruce) cruzando++;
    const vehs = vehiculos.lista();
    for (const pe of peatones) {
      const { p } = pe;
      if (pe.cruce) {
        // Cruzando por el paso de cebra, de una acera a la otra.
        const c = pe.cruce;
        pe.z += c.dir * 1.15 * dt;
        if ((c.dir > 0 && pe.z >= c.zFin) || (c.dir < 0 && pe.z <= c.zFin)) {
          pe.z = c.zFin;
          pe.zona = c.dir > 0 ? 'lejos' : 'cerca';
          pe.cruce = null;
          cruzando--;
        }
        p.rotation.y = pe.cruce ? (c.dir > 0 ? 0 : Math.PI) : pe.v > 0 ? Math.PI / 2 : -Math.PI / 2;
      } else if (pe.destino !== null) {
        const dx = pe.destino - pe.x, dz = 0.3 - pe.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.12) {
          pe.entrando += dt * 2.5; // se mete en el local (se encoge hacia la puerta)
          p.scale.setScalar(Math.max(0.01, 1 - pe.entrando));
        } else {
          pe.x += (dx / d) * 1.1 * dt;
          pe.z += (dz / d) * 1.1 * dt;
          p.rotation.y = Math.atan2(dx, dz);
        }
      } else {
        pe.x += pe.v * dt;
        // Al pasar por la cebra, a veces decide cruzar (si no viene nadie y no lleva perro).
        if (pasoDePeatones && presActual.cruces > cruzando && !pe.intentoCruce && !pe.perro && Math.abs(pe.x - pasoDePeatones.x) < 0.3) {
          pe.intentoCruce = true;
          if (Math.random() < 0.2 && puedeCruzar(pasoDePeatones, vehs)) {
            const dir = pe.zona === 'cerca' ? 1 : -1;
            pe.cruce = { dir, zFin: dir > 0 ? ACERA + CALZADA + 0.45 + Math.random() * 0.8 : 0.6 + Math.random() * (ACERA - 1.2) };
            pe.x = pasoDePeatones.x + (Math.random() - 0.5) * 0.9;
            cruzando++;
          }
        }
      }
      p.position.set(pe.x, 0, pe.z);
      if (p.userData.peon) p.userData.cuerpo.position.y = Math.abs(Math.sin((t + p.userData.fase) * 9)) * 0.03;
      else animarAndar(p, t);
    }
    if (pasoDePeatones) pasoDePeatones.ocupada = cruzando > 0;
    const vista = mediaVista();
    const fuera = (pe) => pe.entrando >= 1 || Math.abs(pe.x - actual.x) > vista + 5;
    for (const pe of peatones) if (fuera(pe)) { grupo.remove(pe.p); animales.quitarPerro(pe.perro); pe.perro = null; }
    peatones = peatones.filter((pe) => !fuera(pe));
    // Los perros van tras su dueño.
    perrosPaseando.length = 0;
    for (const pe of peatones) {
      if (!pe.perro) continue;
      duenoTmp.x = pe.x; duenoTmp.z = pe.z; duenoTmp.sentido = pe.v > 0 ? 1 : -1;
      animales.moverPerro(pe.perro, duenoTmp, dt, t);
      perrosPaseando.push(pe.perro);
    }

    for (const pu of popups) {
      pu.vida -= dt;
      pu.sprite.position.y += dt * 0.5;
      pu.sprite.material.opacity = Math.min(1, pu.vida);
    }
    for (const pu of popups.filter((x) => x.vida <= 0)) {
      escena.remove(pu.sprite);
      pu.sprite.material.map.dispose();
      pu.sprite.material.dispose();
    }
    popups = popups.filter((x) => x.vida > 0);
  }

  // ---------- Ratón: arrastrar recorre la calle; la rueda acerca ----------
  let arrastre = null;
  let arrastrado = false;
  // Dedos apoyados en el lienzo: con uno se recorre la calle; con dos, el pellizco acerca o aleja la cámara.
  const punteros = new Map();
  let distanciaPellizco = 0;
  const distanciaEntrePunteros = () => {
    const [a, b] = [...punteros.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  canvas.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0) return;
    punteros.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (punteros.size === 2) { // pellizco: ya no es un clic ni un arrastre
      distanciaPellizco = distanciaEntrePunteros();
      arrastre = null;
      arrastrado = true;
      return;
    }
    if (punteros.size > 2) return;
    arrastrado = false;
    arrastre = { x: ev.clientX, inicioX: deseo.x, movido: false, id: ev.pointerId };
  });
  window.addEventListener('pointermove', (ev) => {
    if (punteros.has(ev.pointerId)) punteros.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (punteros.size === 2) {
      const d = distanciaEntrePunteros();
      if (distanciaPellizco > 8 && d > 8) { deseo.distancia *= distanciaPellizco / d; limitar(); }
      distanciaPellizco = d;
      return;
    }
    if (!arrastre) return;
    const dx = ev.clientX - arrastre.x;
    if (Math.abs(dx) > 4) arrastre.movido = true;
    if (!arrastre.movido) return;
    const unidadesPorPixel = (2 * Math.tan((camara.fov * Math.PI) / 360) * actual.distancia) / Math.max(1, canvas.clientHeight);
    deseo.x = arrastre.inicioX - dx * unidadesPorPixel;
    limitar();
  });
  const soltar = (ev) => {
    const eraPellizco = punteros.size >= 2;
    punteros.delete(ev.pointerId);
    if (eraPellizco) { arrastre = null; arrastrado = true; return; }
    if (arrastre?.movido) arrastrado = true;
    arrastre = null;
  };
  window.addEventListener('pointerup', soltar);
  window.addEventListener('pointercancel', soltar);
  // El navegador no debe hacer zoom de página ni scroll con los gestos sobre el lienzo (también en iOS, que ignora touch-action).
  canvas.addEventListener('touchmove', (ev) => ev.preventDefault(), { passive: false });
  canvas.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    deseo.distancia *= 1 + Math.sign(ev.deltaY) * 0.12;
    limitar();
  }, { passive: false });

  // ---------- Bucle ----------
  let ultimo = 0;
  let escenaActual = null;
  const raycaster = new THREE.Raycaster();
  const vecTmp = new THREE.Vector3();
  let proximoClaxon = esperaAleatoria(Math.random, 40, 120);

  /** Calcula qué temporada toca ahora (la fecha, el ajuste del jugador y lo que fuerce el modo desarrollador). */
  function recalcularTemporada() {
    temporada = elegirTemporada({ fecha: new Date(), forzada: temporadaForzada, activa: decorar });
  }
  recalcularTemporada();

  // ---------- Plano cinemático ----------
  let presentacionComprobada = false;
  const poseActual = () => ({ x: deseo.x, giro: deseo.giro, distancia: deseo.distancia });

  /** Al abrir la calle por primera vez en la sesión (y si el ajuste lo permite): el barrido de presentación. */
  function comprobarPresentacion() {
    if (presentacionComprobada || !edificios.length) return;
    presentacionComprobada = true;
    if (!presentacionActiva || reducido || presentacionVista(memoriaSesion)) return;
    marcarPresentacionVista(memoriaSesion);
    cine.iniciar(planoPresentacion(poseActual(), { distMax }));
  }

  function avanzarPlano(dt) {
    if (!cine.activo()) { planoEnCurso = false; return; }
    const r = cine.avanzar(dt);
    const pose = limitarPose(r.pose, { raiL, giroMax: GIRO_MAX, distMin: DIST_MIN, distMax });
    actual.x = pose.x; actual.giro = pose.giro; actual.distancia = pose.distancia;
    planoEnCurso = !r.terminado;
  }

  // Cualquier tecla, clic, toque o rueda cancela el plano (la cámara vuelve sola al encuadre de siempre).
  const cancelarPlano = (ev) => {
    if (!cine.activo() || ev?.repeat) return;
    cine.cancelar();
    planoEnCurso = false;
  };
  window.addEventListener('keydown', cancelarPlano, true);
  window.addEventListener('pointerdown', cancelarPlano, true);
  window.addEventListener('touchstart', cancelarPlano, { capture: true, passive: true });
  window.addEventListener('wheel', cancelarPlano, { capture: true, passive: true });

  function firmaDe(e) {
    const a = ajustes();
    return [calidad, temporada, vida, e.jugador, modelosListos, a.modelos && personajesListos(), texturasPBRListas(),
      ...e.locales.map((l) => [l.nombre, l.estilo, JSON.stringify(l.apariencia ?? null), l.niveles.rotulo, l.niveles.toldo, l.niveles.escaparate, l.niveles.luces,
        l.categoria ?? 0, l.niveles.manteles > 0, l.mesas, l.terrazaMesas, l.linea ?? 'r', l.niveles.carritos ?? 0, l.placaOro ?? 0].join(','))].join('|');
  }

  function iluminar(minuto) {
    const luz = interpolar(LUZ, minuto);
    const noche = 1 - luz;
    const cielo = interpolar(CIELO, minuto);
    escena.background.copy(cielo);
    escena.fog.color.copy(cielo);
    hemi.intensity = 0.35 + 0.95 * luz;
    hemi.color.copy(new THREE.Color('#9fb6e8').lerp(new THREE.Color('#fff4e0'), luz));
    // El sol sale por la izquierda de la calle y se pone por la derecha; de noche, una luna fría.
    const a = Math.min(1, Math.max(0, (minuto - 360) / 900)) * Math.PI;
    if (luz > 0.02) {
      sol.position.set(objetivo.x - Math.cos(a) * 14, 4 + Math.sin(a) * 12, objetivo.z + 9);
      sol.color.copy(new THREE.Color('#ffb070').lerp(new THREE.Color('#fff1d6'), Math.min(1, Math.sin(a) * 2)));
      sol.intensity = 0.3 + 2.1 * luz;
    } else {
      sol.position.set(objetivo.x + 5, 14, objetivo.z + 8);
      sol.color.set('#8fa8e0');
      sol.intensity = 0.35;
    }
    sol.target.position.copy(objetivo);
    for (const { material, intensidad, local } of nocturnos) material.emissiveIntensity = intensidad * noche * (local === null ? 1 : sabotajes3d.luzDe(local));
    for (const v of ventanasEncendibles) {
      const m = noche > 0.4 && v.umbral < 0.45 ? v.encendida : v.apagada;
      if (v.malla.material !== m) v.malla.material = m;
    }
    // Las luces de verdad van a las farolas más cercanas al centro de la vista.
    if (lucesFarola.length) {
      const cercanas = [...farolas].sort((p, q) => Math.abs(p.x - objetivo.x) - Math.abs(q.x - objetivo.x));
      lucesFarola.forEach((l, i) => {
        const f = cercanas[i];
        if (f) l.position.copy(f);
        l.intensity = f ? 6 * noche : 0;
      });
    }
    renderer.toneMappingExposure = 1.0 + 0.25 * noche;
    return noche;
  }

  /**
   * escena: { minuto, afluencia, jugador, elegido, encima, evento (id del evento de calle o null),
   *           especiales (especialesEnLaCalle: los clientes especiales que van o vienen por la acera),
   *           retos ({ fiesta, alma: { indice, nombre } | null }, textosRetos.js),
   *           locales: [{ nombre, niveles, estilo, mesas, terrazaMesas, ocupacion, esJugador, placaOro }] }  (placaOro: número de la placa de oro; 0 = sin ella)
   */
  function dibujar(ahoraMs, e) {
    escenaActual = e;
    const dt = ultimo ? Math.min(0.1, (ahoraMs - ultimo) / 1000) : 0;
    ultimo = ahoraMs;
    const t = ahoraMs / 1000;
    renderer.info.reset();
    ajustarTamano();
    if (ahoraMs - tFecha > 30000) { tFecha = ahoraMs; recalcularTemporada(); } // la fecha se mira de vez en cuando
    const f = firmaDe(e);
    if (f !== firma) {
      for (const pe of peatones) { grupo.remove(pe.p); animales.quitarPerro(pe.perro); }
      peatones = [];
      construir(e);
      firma = f;
    }
    comprobarPresentacion();
    avanzarPlano(dt);
    colocarCamara(dt);
    const lejania = factorLejania(actual.distancia);
    escena.fog.near = NIEBLA[0] * lejania;
    escena.fog.far = NIEBLA[1] * lejania;
    const noche = iluminar(e.minuto);
    // El tiempo que se ve: el evento de calle del día (o lo que fuerce el modo desarrollador) y, en las fiestas del barrio, los banderines.
    let evento = e.evento ?? null;
    if (climaForzado === 'lluvia') evento = 'lluvia';
    else if ((climaForzado === 'nieve' || climaForzado === 'despejado') && evento === 'lluvia') evento = null;
    if (!evento && temporada === 'fiestas') evento = 'fiesta';
    ambiente.actualizar(evento, dt, actual.x, { hemi, sol, renderer, noche, lejania, fiesta: Boolean(e.retos?.fiesta) });
    nieve.actualizar(evento, dt, actual.x, noche, lejania);
    const tiempo = clima.actualizar(dt, {
      lluvia: evento === 'lluvia', nevando: nieve.intensidad(), calor: evento === 'calor', noche, cx: actual.x, lejania, reducido, cielo: escena.background,
    });
    decoracion.actualizar(t, noche, reducido);
    particulas.actualizar(dt, temporada, actual.x, lejania, reducido, noche);
    sabotajes3d.actualizar(edificios, e.locales, t, dt);
    retos3d.actualizar(edificios, e.retos, t, dt);

    // Comensales visibles según la ocupación de cada local (solo se animan los que están cerca de la vista).
    const vista = mediaVista();
    const rango = vista + 3;
    for (const ed of edificios) {
      const oc = e.locales[ed.indice]?.ocupacion ?? 0;
      const cerca = Math.abs(ed.x0 + ed.ancho / 2 - actual.x) < rango;
      const dentro = Math.round(ed.comensales.length * oc);
      ed.comensales.forEach((p, i) => {
        p.visible = i < dentro;
        if (p.visible && cerca && !p.userData.peon) { if (p.userData.pie) animarQuieto(p, t); else animarComensal(p, t); }
      });
      if (ed.genero) { // el género del escaparate de una tienda baja con las existencias (sin reconstruir la calle)
        const lleno = Math.max(0, Math.min(1, e.locales[ed.indice]?.llenado ?? 0));
        ed.genero.count = Math.round(lleno * ed.genero.userData.maximo);
      }
      const fuera = Math.round(ed.mesasTerraza.length * Math.min(1, oc * 1.3) * (e.minuto > 8 * 60 && e.minuto < 23 * 60 ? 1 : 0));
      ed.mesasTerraza.forEach((p, i) => {
        p.visible = i < fuera;
        if (p.visible && cerca && !p.userData.peon) animarComensal(p, t);
      });
    }
    actualizarPeatones(dt, t, e.afluencia);
    especiales3d.actualizar(edificios, e.especiales, conModelos, ajustes().sombras, t);
    vehiculos.actualizar(dt, { cx: actual.x, vista, afluencia: e.afluencia, cebra: pasoDePeatones, vida, noche, nieveMob: tiempo.nieveMobiliario });
    amenazasPalomas[0] = peatones;
    amenazasPalomas[1] = vehiculos.lista();
    animales.actualizar(dt, t, { cx: actual.x, vista, noche, amenazas: amenazasPalomas, reducido, lluvia: evento === 'lluvia', nieveTecho: tiempo.nieve, perros: perrosPaseando });
    proximoClaxon -= dt; // un claxon lejano de vez en cuando (con el volumen de los efectos)
    if (proximoClaxon <= 0) {
      proximoClaxon = esperaAleatoria(Math.random, 80, 200);
      if (vida && presActual.sonidoAmbiente && vehiculos.lista().length) alSonido('claxon');
    }

    for (const [clave, m] of Object.entries(marcas)) {
      const ed = e[clave] !== null && e[clave] !== undefined ? edificios.find((x) => x.indice === e[clave]) : null;
      m.visible = Boolean(ed) && !(clave === 'encima' && e.encima === e.elegido);
      if (!m.visible) continue;
      m.scale.set(ed.ancho - 0.1, ACERA - 0.2, 1);
      m.position.set(ed.x0 + ed.ancho / 2, 0.012, (ACERA - 0.2) / 2);
      m.material.opacity = clave === 'elegido' ? 0.28 + Math.sin(t * 4) * 0.08 : 0.18;
    }
    if (estrella) estrella.position.y = (edificios.find((x) => x.indice === e.jugador)?.techo ?? 4) + 0.55 + Math.sin(t * 2) * 0.05;

    // Sombras centradas en lo que se ve.
    if (sol.castShadow) ajustarSombras(lejania);

    renderizarFotograma();
  }

  /** Dibuja la escena en el lienzo (con el efecto maqueta si está activo). La usan el bucle y la foto. */
  function renderizarFotograma() {
    if (destino) {
      // Efecto maqueta: enfocado a la altura del objetivo; más desenfoque cuanto más cerca.
      const p = vecTmp.copy(objetivo).project(camara);
      matMaqueta.uniforms.foco.value = Math.min(0.8, Math.max(0.2, (p.y + 1) / 2));
      matMaqueta.uniforms.fuerza.value = (3 + 7 * Math.max(0, 1 - (actual.distancia - DIST_MIN) / (DIST_MAX - DIST_MIN))) * renderer.getPixelRatio();
      renderer.setRenderTarget(destino);
      renderer.render(escena, camara);
      renderer.setRenderTarget(null);
      matMaqueta.uniforms.tDiffuse.value = destino.texture;
      renderer.render(escenaPase, camaraPase);
    } else {
      renderer.render(escena, camara);
    }
  }

  function rayo(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camara);
    return raycaster;
  }

  /** Índice (en estado.locales) del local bajo el ratón, o null. */
  function localEn(clientX, clientY) {
    if (!edificios.length) return null;
    const hits = rayo(clientX, clientY).intersectObjects(edificios.map((x) => x.zona), false);
    return hits.length ? hits[0].object.userData.indice : null;
  }

  /** Centro de la fachada de un local en coordenadas de pantalla (para las pruebas automáticas). */
  function pantallaDeLocal(indice) {
    const ed = edificios.find((x) => x.indice === indice);
    if (!ed) return null;
    const p = new THREE.Vector3(ed.x0 + ed.ancho / 2, ALTO_PB + 1.2, 0.2).project(camara);
    const r = canvas.getBoundingClientRect();
    return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height };
  }

  /** Llamado cuando la simulación avanza en directo (como en la calle 2D). */
  function alIntervalo({ clientesPorLocal, ingresos, jugador }) {
    clientesPorLocal.forEach((c, k) => pendientes.set(k, Math.min((pendientes.get(k) ?? 0) + c, 6)));
    const ed = edificios.find((x) => x.indice === jugador);
    if (ingresos >= 1 && ed) {
      const { textura: tx, aspecto } = crearEtiqueta(`+${formatearMonedas(ingresos)}`, 'rgba(47,38,32,0.82)', '#ffd54a');
      const sm = new THREE.SpriteMaterial({ map: tx, depthTest: false, transparent: true, fog: false });
      const s = new THREE.Sprite(sm);
      s.scale.set(0.55 * aspecto, 0.55, 1);
      s.position.set(ed.x0 + ed.ancho * (0.3 + Math.random() * 0.4), ALTO_PB + 0.3, 1.2);
      s.renderOrder = 21;
      escena.add(s);
      popups.push({ sprite: s, vida: 2.6 });
    }
  }

  function girar(sentido) { deseo.giro += sentido * 0.15; limitar(); }
  function desplazar(sentido) { deseo.x += sentido * 1.5; limitar(); }
  function acercar(factor) { deseo.distancia *= factor; limitar(); }
  function centrarEn(indice) {
    const ed = edificios.find((x) => x.indice === indice);
    if (ed) { deseo.x = ed.x0 + ed.ancho / 2; limitar(); }
  }
  function fijarCalidad(nueva) {
    if (!CALIDADES_CALLE[nueva] || nueva === calidad) return;
    calidad = nueva;
    calcularPresupuesto();
    nieve.fijarCalidad(nueva);
    sabotajes3d.fijarCalidad(nueva);
    aplicarCalidad();
  }

  // ---------- Ajustes y modo desarrollador ----------
  /** Ajuste «Decoración de temporada». */
  function fijarDecoracion(si) { decorar = Boolean(si); recalcularTemporada(); }
  /** Ajuste «Vida en la calle»: bicis y motos, perros, palomas, gato, claxon y ladridos. */
  function fijarVida(si) { vida = Boolean(si); calcularPresupuesto(); firma = ''; }
  /** Ajuste «Plano de presentación» al abrir la calle. */
  function fijarPresentacion(si) { presentacionActiva = Boolean(si); }
  /** Modo desarrollador: fuerza la temporada ('auto' | 'ninguna' | navidad | primavera | verano | otono | fiestas). */
  function forzarTemporada(id) { temporadaForzada = id || 'auto'; recalcularTemporada(); }
  /** Modo desarrollador: fuerza el tiempo (null | 'lluvia' | 'nieve' | 'despejado'). */
  function forzarClima(v) {
    climaForzado = v || null;
    nieve.forzar(climaForzado === 'nieve' ? true : climaForzado === 'lluvia' || climaForzado === 'despejado' ? false : null);
  }
  /** Modo desarrollador: deja la nieve acumulada (0–1) de golpe; también la humedad del suelo con fijarHumedad. */
  const acumularNieve = (v) => clima.fijarNieve(v);
  const mojarSuelo = (v) => clima.fijarHumedad(v);

  // ---------- Cámara cinemática y foto ----------
  /** Plano de presentación (botón 🎬): un barrido suave hasta el encuadre actual. Con movimiento reducido, uno mínimo. */
  function cinematica() {
    cine.iniciar(planoPresentacion(poseActual(), { distMax, reducido }));
    return true;
  }
  /** Plano de celebración: se acerca al local (índice de estado.locales) y vuelve. No hace nada si no hay edificio. */
  function celebrar(indice = null) {
    const ed = edificios.find((x) => x.indice === (indice ?? escenaActual?.jugador));
    if (!ed) return false;
    cine.iniciar(planoCelebracion(poseActual(), ed.x0 + ed.ancho / 2, { distMin: DIST_MIN, reducido }));
    return true;
  }
  /**
   * Foto de la calle con marco (fotoLocal.js): lo que se ve ahora, sin las marcas de selección ni la estrella. `nombre`: lo que
   * se escribe en el pie (por defecto, el local elegido o el tuyo). Devuelve el PNG (Blob), como la vista del interior, para el
   * diálogo compartido (panelFotoLocal.js).
   */
  function foto({ nombre = null, fecha = new Date() } = {}) {
    const e = escenaActual;
    const indice = e ? (e.elegido ?? e.jugador) : null;
    const nombreLocal = nombre ?? (e && indice !== null ? e.locales[indice]?.nombre ?? '' : '');
    const ocultos = [...Object.values(marcas), estrella, ...popups.map((x) => x.sprite)].filter(Boolean);
    const antes = ocultos.map((o) => o.visible);
    return capturarFoto(renderer, escena, camara, {
      nombre: nombreLocal, fecha, renderizar: renderizarFotograma,
      antes: () => { for (const o of ocultos) o.visible = false; },
      despues: () => ocultos.forEach((o, i) => { o.visible = antes[i]; }),
    });
  }

  /** Libera todo lo que creó la vista (geometrías, materiales, texturas, renderer y oyentes). */
  function liberar() {
    window.removeEventListener('keydown', cancelarPlano, true);
    window.removeEventListener('pointerdown', cancelarPlano, true);
    window.removeEventListener('touchstart', cancelarPlano, true);
    window.removeEventListener('wheel', cancelarPlano, true);
    consultaMovimiento?.removeEventListener?.('change', alCambiarMovimiento);
    cine.cancelar();
    for (const pe of peatones) animales.quitarPerro(pe.perro);
    peatones = [];
    vehiculos.liberar();
    animales.liberar();
    particulas.liberar();
    decoracion.liberar();
    clima.liberar();
    nieve.liberar();
    escena.remove(grupo);
    for (const x of desechables) x.dispose();
    desechables = [];
    destino?.dispose();
    destino = null;
    renderer.dispose();
  }
  function ignorarClic() {
    const r = arrastrado;
    arrastrado = false;
    return r;
  }
  function info() {
    return {
      calle3d: true,
      modelos: modelosListos,
      personajes: conModelos,
      calidad,
      camaraX: Number(actual.x.toFixed(2)),
      giro: Number(actual.giro.toFixed(2)),
      distancia: Number(actual.distancia.toFixed(2)),
      distanciaMin: DIST_MIN,
      distanciaMax: distMax,
      raiL: { ...raiL },
      peatones: peatones.length,
      coches: vehiculos.info().coches,
      vehiculos: vehiculos.info(),
      cruzando: peatones.filter((x) => x.cruce).length,
      maqueta: Boolean(destino),
      temporada,
      decoracion: decoracion.info(),
      particulas: particulas.info(),
      clima: clima.info(),
      animales: animales.info(),
      plano: cine.plano()?.nombre ?? null,
      reducido,
      vida,
      llamadas: renderer.info.render.calls,
      triangulos: renderer.info.render.triangles,
      ambiente: ambiente.info(),
      nieve: nieve.info(),
      sabotajes: sabotajes3d.info(),
      especiales: especiales3d.info(),
      retos: retos3d.info(),
    };
  }

  aplicarCalidad();
  return {
    dibujar, alIntervalo, localEn, pantallaDeLocal, girar, desplazar, acercar, centrarEn, fijarCalidad, ignorarClic, info, nieve, escena: () => escenaActual,
    fijarDecoracion, fijarVida, fijarPresentacion, forzarTemporada, forzarClima, acumularNieve, mojarSuelo, cinematica, celebrar, foto, liberar,
  };
}
