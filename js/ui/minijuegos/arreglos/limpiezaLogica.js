// Lógica pura del minijuego de limpieza (docs/sabotaje.md, 6.4): sin DOM, sin reloj y sin azar. Quien lo usa (limpieza.js,
// o los tests) le da las posiciones de la herramienta y el tiempo que pasa, y él lleva la cuenta de las celdas limpias,
// las fases, las bolsas y los papeles, y de cómo guardar y retomar el avance.
//
// Dos variantes sobre un lienzo de 360 × 240 con una rejilla de 30 × 20 celdas de 12 px:
//   · `mancha`: la pintada de la fachada, con cuatro manchas (las mismas que se ven en 3D, salen de la semilla).
//        1. Enjabonar: pasar la esponja por las manchas (90 % de las celdas de CADA mancha).
//        2. Frotar: el cepillo, 3 pasadas por celda separadas al menos 0,25 s (95 % de las celdas). Con pintura antigrafiti no hay.
//        3. Aclarar: la manguera, de arriba abajo, porque la espuma escurre (90 % sin espuma).
//   · `basura`: la basura de la puerta.
//        1. Recoger: arrastrar las 6 bolsas al contenedor.
//        2. Barrer: la escoba por los papeles (90 %). Con pintura antigrafiti no hay.
//        3. Aclarar: la manguera sobre los charcos (90 % limpio).
// Sin límite de tiempo y sin forma de fallar. «Perfecto» = menos de 30 s de juego y sin mojar el rótulo.
//
// Todos los ajustes están en DIFICULTAD para retocarlos tras probar a mano. En táctil, los radios son un 25 % mayores.
import { manchasDeSemilla, basuraDeSemilla, AREA_BASURA } from '../../sabotajeVisual.js';
import { dentroDePintada } from '../../sabotajeLienzo.js';

export const DIFICULTAD = Object.freeze({
  ancho: 360,
  alto: 240,
  celda: 12,
  columnas: 30,
  filas: 20,
  rotulo: Object.freeze({ x: 22, y: 12, ancho: 316, alto: 36 }), // el cartel del local: mojarlo quita el «perfecto»
  enjabonar: Object.freeze({ radio: 15, minimo: 0.9 }),
  frotar: Object.freeze({ radio: 13, pasadas: 3, separacion: 0.25, minimo: 0.95 }),
  aclarar: Object.freeze({ radio: 18, minimo: 0.9, rebrote: 0.6 }), // rebrote: s que tarda la espuma en escurrir a la celda de abajo
  papeles: Object.freeze({ radio: 18, minimo: 0.9 }),
  bolsas: Object.freeze({ radio: 22 }), // radio para coger una bolsa
  contenedor: Object.freeze({ x: 268, y: 124, ancho: 76, alto: 92 }),
  perfectoSegundos: 30,
  tactil: 1.25, // los radios, un 25 % más grandes con el dedo
  golpe: 1.6, // un restregón con la barra espaciadora: radio ×1,6
  teclado: 2, // radio de agarre de una bolsa con el teclado (×2)
});

/** Fases de cada variante, en orden. Con antigrafiti, una menos (docs/sabotaje.md, 4.1). */
export function fasesDe(variante, antigrafiti = false) {
  if (variante === 'basura') return antigrafiti ? ['bolsas', 'aclarar'] : ['bolsas', 'papeles', 'aclarar'];
  return antigrafiti ? ['enjabonar', 'aclarar'] : ['enjabonar', 'frotar', 'aclarar'];
}

/** Herramienta de cada fase (para dibujarla). */
export const HERRAMIENTAS = Object.freeze({ enjabonar: 'esponja', frotar: 'cepillo', aclarar: 'manguera', bolsas: 'mano', papeles: 'escoba' });
/** Fases en las que se moja (y mojar el rótulo quita el «perfecto»). */
const MOJADAS = new Set(['enjabonar', 'frotar', 'aclarar']);

/** Los cuatro sitios de la fachada del lienzo (los mismos, en orden, que en la fachada 3D) donde puede caer una mancha. */
export const SITIOS_FACHADA = Object.freeze([
  Object.freeze({ cx: 52, cy: 148, radio: 34 }), // pilar izquierdo y esquina del escaparate
  Object.freeze({ cx: 126, cy: 132, radio: 40 }), // escaparate
  Object.freeze({ cx: 210, cy: 150, radio: 32 }), // entre el escaparate y la puerta
  Object.freeze({ cx: 306, cy: 160, radio: 34 }), // pilar derecho
]);
/** Donde se reparte la basura en el lienzo: la acera, a la izquierda del contenedor. */
export const ACERA = Object.freeze({ x: 22, y: 124, ancho: AREA_BASURA.ancho, alto: AREA_BASURA.alto });

const limitar = (v, min, max) => Math.min(max, Math.max(min, v));
const VERSION_GUARDADO = 1;

/** Las manchas del lienzo (pintada en la fachada o charcos de la acera) con su centro, radio y forma en píxeles. */
function manchasDelLienzo(variante, semilla) {
  const D = DIFICULTAD;
  if (variante === 'basura') {
    return basuraDeSemilla(semilla).charcos.map((c) => ({
      forma: c.forma,
      radio: c.radio,
      cx: limitar(ACERA.x + c.u * ACERA.ancho, c.radio * 1.3, D.ancho - c.radio * 1.3),
      cy: limitar(ACERA.y + c.v * ACERA.alto, D.rotulo.y + D.rotulo.alto + c.radio * 1.3, D.alto - c.radio * 1.3),
      chorretones: false,
    }));
  }
  return manchasDeSemilla(semilla).map((m) => {
    const sitio = SITIOS_FACHADA[m.sitio];
    const radio = sitio.radio * m.escala;
    return {
      forma: m.forma,
      radio,
      cx: limitar(sitio.cx + m.dx * sitio.radio * 2, radio * 1.3, D.ancho - radio * 1.3),
      cy: limitar(sitio.cy + m.dy * sitio.radio * 2, D.rotulo.y + D.rotulo.alto + radio * 1.3, D.alto - radio * 1.6),
      chorretones: true,
    };
  });
}

/**
 * Crea una partida del minijuego.
 *   variante: 'mancha' | 'basura' · semilla: la del sabotaje · antigrafiti: ¿una fase menos? · tactil: ¿dedo?
 *   progreso: lo que devolvió `guardar()` de una partida anterior del MISMO sabotaje (si no encaja, se empieza de cero).
 * Todo lo que cambia el tiempo se hace en `avanzar(dt)`; las posiciones son píxeles del lienzo (DIFICULTAD.ancho × alto).
 */
export function crearJuego({ variante = 'mancha', semilla = 0, antigrafiti = false, tactil = false, progreso = null } = {}) {
  const D = DIFICULTAD;
  const vari = variante === 'basura' ? 'basura' : 'mancha';
  const fases = fasesDe(vari, antigrafiti === true);
  const factor = tactil ? D.tactil : 1;
  const n = D.columnas * D.filas;

  // ----- Escena: manchas y a qué mancha pertenece cada celda -----
  const manchas = manchasDelLienzo(vari, semilla);
  const dueno = new Int8Array(n).fill(-1);
  manchas.forEach((m, k) => {
    m.celdas = [];
    for (let fila = 0; fila < D.filas; fila++) {
      for (let col = 0; col < D.columnas; col++) {
        const i = fila * D.columnas + col;
        if (dueno[i] >= 0) continue;
        if (dentroDePintada(m.forma, m.cx, m.cy, m.radio, (col + 0.5) * D.celda, (fila + 0.5) * D.celda, { chorretones: m.chorretones })) {
          dueno[i] = k;
          m.celdas.push(i);
        }
      }
    }
  });
  const celdasSucias = [];
  for (let i = 0; i < n; i++) if (dueno[i] >= 0) celdasSucias.push(i);

  // ----- Estado -----
  const jabon = new Uint8Array(n); // 1: la celda tiene jabón (fase de enjabonar)
  const pasadas = new Uint8Array(n); // 0..3: pasadas del cepillo; 3 = limpia
  const ultima = new Float32Array(n).fill(-100); // instante de la última pasada contada
  const espuma = new Uint8Array(n); // 1: espuma (o, en la basura, agua sucia)
  const marca = new Float32Array(n).fill(-100); // instante en que cambió por última vez la espuma de la celda
  const bolsas = [];
  const papeles = [];
  if (vari === 'basura') {
    for (const b of basuraDeSemilla(semilla).bolsas) {
      bolsas.push({ x: ACERA.x + b.u * ACERA.ancho, y: ACERA.y + b.v * ACERA.alto, giro: b.giro, escala: b.escala, color: b.color, dentro: false, ordenDentro: -1 });
    }
    for (const p of basuraDeSemilla(semilla).papeles) {
      papeles.push({ x: ACERA.x + p.u * ACERA.ancho, y: ACERA.y + p.v * ACERA.alto, giro: p.giro, quitado: false });
    }
    for (const i of celdasSucias) espuma[i] = 1; // los charcos están sucios desde el principio
  }
  let t = 0; // segundos de juego (solo corre con la partida empezada y sin acabar)
  let empezado = false;
  let acabado = false;
  let indiceFase = 0;
  let mojoRotulo = false;
  let llevando = -1; // índice de la bolsa que se lleva en la mano
  let dentros = 0; // bolsas ya en el contenedor

  const faseActual = () => fases[Math.min(indiceFase, fases.length - 1)];

  /** Llama a f(i) por cada celda cuyo centro está a `radio` o menos de (x, y). */
  function celdasEn(x, y, radio, f) {
    const c0 = Math.max(0, Math.floor((x - radio) / D.celda));
    const c1 = Math.min(D.columnas - 1, Math.floor((x + radio) / D.celda));
    const f0 = Math.max(0, Math.floor((y - radio) / D.celda));
    const f1 = Math.min(D.filas - 1, Math.floor((y + radio) / D.celda));
    const r2 = radio * radio;
    for (let fila = f0; fila <= f1; fila++) {
      for (let col = c0; col <= c1; col++) {
        const dx = (col + 0.5) * D.celda - x;
        const dy = (fila + 0.5) * D.celda - y;
        if (dx * dx + dy * dy <= r2) f(fila * D.columnas + col);
      }
    }
  }

  // ----- Cuánto falta de cada fase -----
  /** Fracción de 0 a 1 de una fase (1 solo si está hecha del todo). */
  function medida(fase) {
    let crudo = 0;
    let hecha = false;
    const total = Math.max(1, celdasSucias.length);
    const sinCeldas = celdasSucias.length === 0; // (no pasa con ninguna semilla; por si acaso, no se queda atascado)
    if (fase === 'enjabonar') {
      let suma = 0;
      hecha = true;
      for (const m of manchas) {
        let con = 0;
        for (const i of m.celdas) if (jabon[i]) con++;
        const f = m.celdas.length ? con / m.celdas.length : 1;
        suma += Math.min(1, f / D.enjabonar.minimo);
        if (f < D.enjabonar.minimo) hecha = false;
      }
      crudo = manchas.length ? suma / manchas.length : 1;
    } else if (fase === 'frotar') {
      let limpias = 0;
      let parcial = 0;
      for (const i of celdasSucias) {
        if (pasadas[i] >= D.frotar.pasadas) limpias++;
        parcial += Math.min(pasadas[i], D.frotar.pasadas) / D.frotar.pasadas;
      }
      hecha = sinCeldas || limpias / total >= D.frotar.minimo;
      crudo = Math.min(1, parcial / total / D.frotar.minimo);
    } else if (fase === 'aclarar') {
      let limpias = 0;
      for (const i of celdasSucias) if (!espuma[i]) limpias++;
      hecha = sinCeldas || limpias / total >= D.aclarar.minimo;
      crudo = Math.min(1, limpias / total / D.aclarar.minimo);
    } else if (fase === 'bolsas') {
      hecha = dentros >= bolsas.length;
      crudo = bolsas.length ? dentros / bolsas.length : 1;
    } else if (fase === 'papeles') {
      const quitados = papeles.filter((p) => p.quitado).length;
      hecha = quitados / Math.max(1, papeles.length) >= D.papeles.minimo;
      crudo = Math.min(1, quitados / Math.max(1, papeles.length) / D.papeles.minimo);
    }
    return hecha ? 1 : Math.min(0.99, crudo);
  }

  function entrarEnFase(fase) {
    if (fase === 'frotar') for (const i of celdasSucias) jabon[i] = 1; // lo que se quedó sin jabón se frota igual
    if (fase === 'aclarar') {
      for (const i of celdasSucias) {
        espuma[i] = 1;
        marca[i] = t;
      }
    }
  }

  function revisarFase() {
    while (!acabado && medida(faseActual()) >= 1) {
      const sale = faseActual();
      if (sale === 'enjabonar') for (const i of celdasSucias) jabon[i] = 1;
      if (sale === 'frotar') for (const i of celdasSucias) pasadas[i] = D.frotar.pasadas; // la mugre que quedaba se va con el agua
      if (sale === 'papeles') for (const p of papeles) p.quitado = true; // el viento se lleva el último
      if (indiceFase >= fases.length - 1) {
        acabado = true;
        if (sale === 'aclarar') for (const i of celdasSucias) { espuma[i] = 0; pasadas[i] = D.frotar.pasadas; }
        return;
      }
      indiceFase += 1;
      entrarEnFase(faseActual());
    }
  }

  /** Marca que se ha mojado el rótulo si la herramienta mojada está sobre él. */
  function mirarRotulo(x, y) {
    const r = D.rotulo;
    if (x >= r.x && x <= r.x + r.ancho && y <= r.y + r.alto + 4) mojoRotulo = true;
  }

  // ----- Retomar un avance guardado -----
  function restaurar(p) {
    if (!p || typeof p !== 'object' || p.v !== VERSION_GUARDADO) return false;
    if (p.variante !== vari || p.antigrafiti !== (antigrafiti === true) || p.semilla !== (Number.isFinite(semilla) ? semilla : 0)) return false;
    const indice = fases.indexOf(p.fase);
    if (indice < 0 || !Number.isFinite(p.t) || p.t < 0) return false;
    const valido = (lista, max) => Array.isArray(lista) && lista.every((i) => Number.isInteger(i) && i >= 0 && i < max);
    if (!valido(p.jabon, n) || !valido(p.espuma, n) || !Array.isArray(p.pasadas) || p.pasadas.length !== celdasSucias.length) return false;
    if (!p.pasadas.every((v) => Number.isInteger(v) && v >= 0 && v <= D.frotar.pasadas)) return false;
    if (!Array.isArray(p.bolsas) || p.bolsas.length !== bolsas.length || !Array.isArray(p.papeles) || p.papeles.length !== papeles.length) return false;
    p.jabon.forEach((i) => { jabon[i] = 1; });
    p.espuma.forEach((i) => { espuma[i] = 1; });
    celdasSucias.forEach((i, k) => { pasadas[i] = p.pasadas[k]; });
    bolsas.forEach((b, k) => {
      const g = p.bolsas[k];
      if (!Array.isArray(g) || g.length < 4) return;
      b.x = limitar(Number(g[0]) || b.x, 0, D.ancho);
      b.y = limitar(Number(g[1]) || b.y, 0, D.alto);
      b.dentro = g[2] === 1;
      b.ordenDentro = b.dentro ? Math.max(0, Math.floor(Number(g[3]) || 0)) : -1;
      if (b.dentro) dentros += 1;
    });
    papeles.forEach((q, k) => { q.quitado = p.papeles[k] === 1; });
    indiceFase = indice;
    t = p.t;
    mojoRotulo = p.mojoRotulo === true;
    empezado = true;
    return true;
  }
  const retomado = restaurar(progreso);
  if (!retomado) {
    // Por si `restaurar` dejó algo a medias antes de fallar (no pasa: valida primero), se parte siempre de cero.
    jabon.fill(0); pasadas.fill(0); espuma.fill(0);
    if (vari === 'basura') for (const i of celdasSucias) espuma[i] = 1;
    for (const b of bolsas) { b.dentro = false; b.ordenDentro = -1; }
    for (const q of papeles) q.quitado = false;
    dentros = 0;
  }
  revisarFase();

  // ----- Acciones del jugador -----
  /**
   * Aplica la herramienta de la fase en (x, y). `escala` agranda el radio (un restregón con el teclado). Devuelve cuántas
   * celdas (o papeles) han cambiado: así quien lo usa sabe si ha hecho algo (y si suena la esponja).
   */
  function tocar(x, y, escala = 1) {
    if (acabado) return 0;
    const fase = faseActual();
    if (fase === 'bolsas') return 0;
    empezado = true;
    let cambios = 0;
    if (MOJADAS.has(fase)) mirarRotulo(x, y);
    if (fase === 'enjabonar') {
      celdasEn(x, y, D.enjabonar.radio * factor * escala, (i) => { if (dueno[i] >= 0 && !jabon[i]) { jabon[i] = 1; cambios++; } });
    } else if (fase === 'frotar') {
      celdasEn(x, y, D.frotar.radio * factor * escala, (i) => {
        if (dueno[i] < 0 || pasadas[i] >= D.frotar.pasadas || t - ultima[i] < D.frotar.separacion) return;
        pasadas[i] += 1;
        ultima[i] = t;
        cambios++;
      });
    } else if (fase === 'aclarar') {
      celdasEn(x, y, D.aclarar.radio * factor * escala, (i) => {
        if (dueno[i] < 0) return;
        if (espuma[i]) { espuma[i] = 0; marca[i] = t; cambios++; }
        pasadas[i] = D.frotar.pasadas; // lo que quedara sin frotar (o la pintura, con antigrafiti) se va con el agua
      });
    } else if (fase === 'papeles') {
      const radio = D.papeles.radio * factor * escala;
      for (const p of papeles) {
        if (!p.quitado && Math.hypot(p.x - x, p.y - y) <= radio) { p.quitado = true; cambios++; }
      }
    }
    if (cambios > 0) revisarFase();
    return cambios;
  }

  /** ¿Cae (x, y) en el contenedor? (con un margen: se tira desde un poco antes) */
  function enContenedor(x, y) {
    const c = D.contenedor;
    return x >= c.x - 6 && x <= c.x + c.ancho + 6 && y >= c.y - 10 && y <= c.y + c.alto + 6;
  }

  /** Coge la bolsa sin guardar más cercana a (x, y), si está a menos de `radio`. `escala` agranda el agarre (teclado). */
  function agarrar(x, y, escala = 1) {
    if (acabado || faseActual() !== 'bolsas' || llevando >= 0) return false;
    let mejor = -1;
    let mejorD = D.bolsas.radio * factor * escala;
    bolsas.forEach((b, k) => {
      if (b.dentro) return;
      const d = Math.hypot(b.x - x, b.y - y);
      if (d <= mejorD) { mejor = k; mejorD = d; }
    });
    if (mejor < 0) return false;
    llevando = mejor;
    empezado = true;
    bolsas[mejor].x = limitar(x, 0, D.ancho);
    bolsas[mejor].y = limitar(y, 0, D.alto);
    return true;
  }

  /** Mueve la bolsa que llevas. */
  function arrastrar(x, y) {
    if (llevando < 0) return;
    bolsas[llevando].x = limitar(x, 0, D.ancho);
    bolsas[llevando].y = limitar(y, 0, D.alto);
  }

  /** Suelta la bolsa: si cae en el contenedor, se guarda. Devuelve { dentro } o null si no llevabas nada. */
  function soltar(x, y) {
    if (llevando < 0) return null;
    arrastrar(x, y);
    const b = bolsas[llevando];
    llevando = -1;
    if (!enContenedor(b.x, b.y)) return { dentro: false };
    b.dentro = true;
    b.ordenDentro = dentros;
    dentros += 1;
    revisarFase();
    return { dentro: true };
  }

  /** Hace pasar `dt` segundos (con la partida empezada). La espuma de la manguera va escurriendo hacia abajo. */
  function avanzar(dt) {
    if (acabado || !empezado || !(dt > 0)) return;
    t += dt;
    if (faseActual() !== 'aclarar') return;
    const nuevas = [];
    for (const i of celdasSucias) {
      if (espuma[i] || i < D.columnas) continue;
      const arriba = i - D.columnas;
      if (espuma[arriba] && t - marca[arriba] >= D.aclarar.rebrote && t - marca[i] >= D.aclarar.rebrote) nuevas.push(i);
    }
    for (const i of nuevas) { espuma[i] = 1; marca[i] = t; }
  }

  // ----- Lo que se pregunta desde fuera -----
  function fraccionFase() { return medida(faseActual()); }

  /** Cuánto llevas de todo, de 0 a 1. */
  function fraccion() {
    if (acabado) return 1;
    return Math.min(0.99, (indiceFase + fraccionFase()) / fases.length);
  }

  /** El avance, listo para guardar (JSON simple), o null si todavía no se ha empezado ni se ha retomado nada. */
  function guardar() {
    if (!empezado || acabado) return null;
    return { // la bolsa que llevas en la mano se queda donde está
      v: VERSION_GUARDADO,
      variante: vari,
      semilla: Number.isFinite(semilla) ? semilla : 0,
      antigrafiti: antigrafiti === true,
      fase: faseActual(),
      t,
      mojoRotulo,
      fraccion: fraccion(),
      jabon: celdasSucias.filter((i) => jabon[i]),
      pasadas: celdasSucias.map((i) => pasadas[i]),
      espuma: celdasSucias.filter((i) => espuma[i]),
      bolsas: bolsas.map((b) => [Math.round(b.x * 10) / 10, Math.round(b.y * 10) / 10, b.dentro ? 1 : 0, b.ordenDentro]),
      papeles: papeles.map((p) => (p.quitado ? 1 : 0)),
    };
  }

  return {
    variante: vari,
    fases,
    manchas,
    bolsas,
    papeles,
    dueno,
    celdasSucias,
    jabon,
    pasadas,
    espuma,
    tocar,
    agarrar,
    arrastrar,
    soltar,
    avanzar,
    guardar,
    fraccion,
    fraccionFase,
    enContenedor,
    get fase() { return acabado ? 'fin' : faseActual(); },
    get indiceFase() { return Math.min(indiceFase, fases.length - 1); },
    get herramienta() { return HERRAMIENTAS[faseActual()]; },
    get terminado() { return acabado; },
    get segundos() { return t; },
    get empezado() { return empezado; },
    get retomado() { return retomado; },
    get mojoRotulo() { return mojoRotulo; },
    get llevando() { return llevando; },
    get dentro() { return dentros; },
    /** 'perfecto' si has tardado menos de 30 s de juego y no has mojado el rótulo; si no, 'bien'. Nunca falla. */
    resultado() { return !mojoRotulo && t <= D.perfectoSegundos ? 'perfecto' : 'bien'; },
  };
}
