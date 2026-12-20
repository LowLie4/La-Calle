// Detección del dispositivo: ¿se juega con el dedo o con ratón y teclado?, ¿móvil, tableta o escritorio?, ¿instalada como app?
// Pone clases en <body> (`tactil`, `movil`, `tableta`, `escritorio`, `instalada`) y `data-dispositivo`, y se reevalúa al girar,
// cambiar el tamaño o conectar/desconectar un ratón. Los híbridos (tabletas con teclado, portátiles táctiles) se pueden
// forzar en Ajustes con la clave `la-calle:controles` ('auto' | 'tactil' | 'raton').
// Todo lo del navegador entra por un «entorno» para poder probarlo en Node con navegadores simulados.

export const CLAVE_CONTROLES = 'la-calle:controles';
export const MODOS_CONTROLES = ['auto', 'tactil', 'raton'];
/** Lado corto de la pantalla (px): por debajo es un móvil, hasta aquí una tableta y por encima un escritorio. */
export const LIMITE_MOVIL = 700;
export const LIMITE_TABLETA = 1100;

/** Lee el modo de controles guardado ('auto' si no hay o es raro). */
export function leerControles(almacen) {
  try {
    const v = almacen.getItem(CLAVE_CONTROLES);
    return MODOS_CONTROLES.includes(v) ? v : 'auto';
  } catch { return 'auto'; }
}

export function guardarControles(almacen, valor) {
  try { almacen.setItem(CLAVE_CONTROLES, MODOS_CONTROLES.includes(valor) ? valor : 'auto'); } catch { /* sin espacio: no pasa nada */ }
}

/**
 * Lo que dice el aparato, sin el override. `entorno`: { ancho, alto, consulta(mediaQuery) → boolean,
 * puntosTactiles (navigator.maxTouchPoints), conEventoTactil ('ontouchstart' in window), standalone (navigator.standalone) }.
 */
export function detectar(entorno) {
  const mm = (q) => Boolean(entorno.consulta?.(q));
  const capazDeTocar = (entorno.puntosTactiles ?? 0) > 0 || Boolean(entorno.conEventoTactil);
  // El puntero principal es el dedo, o no hay hover: táctil. Un aparato que sabe tocar pero no tiene ratón o
  // trackpad de precisión (any-pointer: fine) también lo es. Un portátil táctil (puntero principal fino) no.
  const principalTactil = mm('(pointer: coarse)') || mm('(hover: none)');
  const hayRaton = mm('(any-pointer: fine)') || mm('(pointer: fine)');
  const tactil = principalTactil || (capazDeTocar && !hayRaton);
  const ancho = Number(entorno.ancho) || 0, alto = Number(entorno.alto) || 0;
  const corto = Math.min(ancho, alto) || Math.max(ancho, alto);
  // Sin pantalla táctil (ni nada que se le parezca) es un escritorio aunque la ventana sea pequeña.
  const tipo = !capazDeTocar && !principalTactil ? 'escritorio'
    : corto < LIMITE_MOVIL ? 'movil'
      : corto <= LIMITE_TABLETA ? 'tableta' : 'escritorio';
  const instalada = mm('(display-mode: standalone)') || mm('(display-mode: fullscreen)') || mm('(display-mode: minimal-ui)') || entorno.standalone === true;
  return { tactil, tipo, orientacion: ancho >= alto ? 'horizontal' : 'vertical', instalada, hayRaton, capazDeTocar };
}

/** Aplica el override: 'tactil' y 'raton' mandan sobre lo detectado. */
export function resolver(detectado, controles = 'auto') {
  const tactil = controles === 'tactil' ? true : controles === 'raton' ? false : detectado.tactil;
  return { ...detectado, tactil, controles, automatico: detectado.tactil }; // `automatico`: lo que dice el aparato
}

/** Clases de <body> para un estado resuelto. */
export function clasesDe(d) {
  return { tactil: d.tactil, movil: d.tipo === 'movil', tableta: d.tipo === 'tableta', escritorio: d.tipo === 'escritorio', instalada: d.instalada };
}

/**
 * Crea el detector. `ventana` es `window` (o un simulado con innerWidth/innerHeight/matchMedia/addEventListener/navigator),
 * `cuerpo` el <body> y `almacen` el localStorage. Devuelve { actual, controles, fijarControles, alCambiar, reevaluar }.
 */
export function crearDispositivo({ ventana, cuerpo, almacen }) {
  let controles = leerControles(almacen);
  let actual = null;
  const oyentes = new Set();
  const nav = ventana.navigator ?? {};

  function medir() {
    return detectar({
      ancho: ventana.innerWidth, alto: ventana.innerHeight,
      consulta: (q) => { try { return ventana.matchMedia(q).matches; } catch { return false; } },
      puntosTactiles: nav.maxTouchPoints, conEventoTactil: 'ontouchstart' in ventana, standalone: nav.standalone,
    });
  }

  function aplicar() {
    const nuevo = resolver(medir(), controles);
    const antes = actual;
    actual = nuevo;
    const clases = clasesDe(nuevo);
    for (const [c, on] of Object.entries(clases)) cuerpo.classList.toggle(c, on);
    cuerpo.dataset.dispositivo = nuevo.tipo;
    cuerpo.dataset.controles = nuevo.tactil ? 'tactil' : 'raton';
    cuerpo.dataset.orientacion = nuevo.orientacion;
    const cambio = !antes || antes.tactil !== nuevo.tactil || antes.tipo !== nuevo.tipo || antes.instalada !== nuevo.instalada
      || antes.orientacion !== nuevo.orientacion || antes.controles !== nuevo.controles;
    if (cambio) for (const f of oyentes) f(nuevo, antes);
    return nuevo;
  }

  aplicar();
  for (const q of ['(pointer: coarse)', '(hover: none)', '(any-pointer: fine)', '(display-mode: standalone)', '(display-mode: fullscreen)']) {
    try { ventana.matchMedia(q).addEventListener?.('change', aplicar); } catch { /* navegador sin esa consulta */ }
  }
  ventana.addEventListener?.('resize', aplicar);
  ventana.addEventListener?.('orientationchange', aplicar);

  return {
    actual: () => actual,
    tactil: () => actual.tactil,
    controles: () => controles,
    reevaluar: aplicar,
    fijarControles(valor) {
      controles = MODOS_CONTROLES.includes(valor) ? valor : 'auto';
      guardarControles(almacen, controles);
      return aplicar();
    },
    /** `f(nuevo, antes)` se llama cuando cambia algo relevante. Devuelve la función para dejar de escuchar. */
    alCambiar(f) { oyentes.add(f); return () => oyentes.delete(f); },
  };
}
