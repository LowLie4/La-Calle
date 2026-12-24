// Sonido del juego: todo se sintetiza con WebAudio (osciladores y ruido), sin archivos ni dependencias.
// Solo es parte visual/sensorial: puede usar Math.random (la simulación de js/sim no lo toca).
//
// Los navegadores no dejan sonar hasta que el jugador hace un gesto (política de autoplay), así que el
// contexto de audio se crea de forma perezosa en `activar()`, que la aplicación llama en el primer clic o tecla.
// Sin AudioContext (Node, navegadores antiguos) todo funciona como un «no hacer nada» sin lanzar errores.
//
// API: activar(), efecto(nombre), ambiente(ocupacion 0..1), silenciar(bool), alternar(),
//      volumenMusica(v), volumenEfectos(v), volumenAmbiente(v), estado(), alCambiar(fn).

export const CLAVE_SONIDO = 'la-calle:sonido';
export const EFECTOS = ['cobro', 'campanilla', 'clic', 'colocar', 'mision', 'categoria', 'error', 'mensaje', 'burbuja', 'frotar', 'bolsa', 'risita', 'limpio',
  // Minijuegos de arreglo de los sabotajes (S4) y avisos al recibir cada broma.
  'manotazo', 'zumbido', 'aleteo', 'chispa', 'tuerca', 'pinchazo', 'enchufe', 'papel', 'mando1', 'mando2', 'mando3', 'mando4',
  // Minijuegos propios del comercio (C6b): escáner, báscula, balda y carros.
  'pitido', 'bascula', 'estante', 'encaje',
  // Comercio (C4): lector de la caja, caja registradora, carro, camión de reparto y mercancía repuesta.
  'escaner', 'caja_registradora', 'carrito', 'camion', 'reponer',
  // Un cliente especial que se va contento o enfadado.
  'especial_contento', 'especial_enfadado',
  // Calle en 3D (vida de la calle): un claxon lejano y el ladrido de un perro, muy suaves y con poca frecuencia.
  'claxon', 'ladrido'];

// ambiente: el murmullo de fondo del local (ruido filtrado que sube con la gente). Antes colgaba del volumen de la
// música y con su vaivén lento sonaba a olas; ahora tiene su propio volumen, más bajo por defecto, y se puede quitar.
const POR_DEFECTO = { silencio: false, musica: 0.5, efectos: 0.8, ambiente: 0.3 };
const limitar = (v, d) => (Number.isFinite(Number(v)) ? Math.min(1, Math.max(0, Number(v))) : d);

// Notas (Hz) de una progresión tranquila en do mayor: Cmaj7 · Am7 · Fmaj7 · G6.
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
const ACORDES = [
  [48, 55, 59, 64],
  [45, 52, 55, 60],
  [41, 48, 52, 57],
  [43, 50, 55, 59],
];
const ARPEGIO = [0, 2, 1, 3, 2, 1, 3, 2]; // índices del acorde, una nota por corchea
const PULSO = 60 / 76; // segundos por negra
const ADELANTO = 1.2; // cuánto se programa por adelantado (s)

/**
 * Crea un motor de sonido. `contexto` permite inyectar un AudioContext simulado en las pruebas;
 * `almacen` es el localStorage (o uno falso).
 */
export function crearSonido({ contexto, almacen } = {}) {
  const Contexto = contexto ?? globalThis.AudioContext ?? globalThis.webkitAudioContext ?? null;
  const memoria = almacen ?? (() => { try { return globalThis.localStorage ?? null; } catch { return null; } })();

  let ajustes = { ...POR_DEFECTO };
  try {
    const g = JSON.parse(memoria?.getItem(CLAVE_SONIDO) ?? 'null');
    if (g && typeof g === 'object') {
      ajustes = { silencio: Boolean(g.silencio), musica: limitar(g.musica, POR_DEFECTO.musica), efectos: limitar(g.efectos, POR_DEFECTO.efectos), ambiente: limitar(g.ambiente, POR_DEFECTO.ambiente) };
    }
  } catch { /* guardado ilegible: se usan los valores por defecto */ }

  let ctx = null;
  let nodos = null; // { maestro, musica, efectos, bus, murmullo }
  let temporizador = null;
  let proximoPulso = 0; // instante (del contexto) del siguiente compás por programar
  let compas = 0;
  let ocupacion = 0;
  const ultimoEfecto = {};
  const oyentes = new Set();

  function guardar() {
    try { memoria?.setItem(CLAVE_SONIDO, JSON.stringify(ajustes)); } catch { /* sin espacio: no pasa nada */ }
    for (const f of oyentes) { try { f(estado()); } catch { /* un oyente roto no debe romper el sonido */ } }
  }

  const estado = () => ({ ...ajustes, activo: Boolean(ctx), disponible: Boolean(Contexto) });

  function aplicarVolumenes() {
    if (!nodos) return;
    const t = ctx.currentTime;
    nodos.maestro.gain.setTargetAtTime(ajustes.silencio ? 0 : 1, t, 0.03);
    nodos.musica.gain.setTargetAtTime(ajustes.musica * 0.5, t, 0.05);
    nodos.efectos.gain.setTargetAtTime(ajustes.efectos, t, 0.03);
    nodos.bus.gain.setTargetAtTime(ajustes.ambiente * 0.5, t, 0.05); // por defecto (0,3) queda un 40 % más bajo que antes
  }

  // ---------- Bloques de síntesis ----------
  /** Una nota: oscilador con envolvente (ataque corto, caída exponencial). */
  function tono(destino, { f, f2 = null, t, dur, vol = 0.3, tipo = 'sine', ataque = 0.005, filtro = null }) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = tipo;
    o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + ataque);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let salida = o;
    if (filtro) {
      const b = ctx.createBiquadFilter();
      b.type = 'lowpass';
      b.frequency.value = filtro;
      o.connect(b);
      salida = b;
    }
    salida.connect(g);
    g.connect(destino);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  function bufferRuido() {
    const n = Math.floor(ctx.sampleRate * 2);
    const b = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }

  /** Estallido corto de ruido filtrado (clics, golpes). */
  function soplo(destino, { t, dur, vol = 0.2, frec = 2000, q = 1 }) {
    const s = ctx.createBufferSource();
    s.buffer = nodos.ruido;
    const b = ctx.createBiquadFilter();
    b.type = 'bandpass';
    b.frequency.value = frec;
    b.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(b); b.connect(g); g.connect(destino);
    s.start(t);
    s.stop(t + dur + 0.05);
  }

  const RECETAS = {
    // Lector de la caja: un pitido agudo y seco de 60 ms (como máximo uno cada 0,4 s, ver SEPARACION).
    escaner(d, t) {
      tono(d, { f: 2350, t, dur: 0.06, vol: 0.12, tipo: 'square', filtro: 5200, ataque: 0.002 });
    },
    // Caja registradora: «ka-ching». Un tecleo seco, el timbre del cajón y la bandeja al abrirse.
    caja_registradora(d, t) {
      tono(d, { f: 900, f2: 600, t, dur: 0.04, vol: 0.12, tipo: 'square', filtro: 3000 });
      soplo(d, { t: t + 0.05, dur: 0.07, vol: 0.12, frec: 2600, q: 1.4 });
      tono(d, { f: hz(96), t: t + 0.1, dur: 0.55, vol: 0.14, tipo: 'sine', ataque: 0.002 });
      tono(d, { f: hz(103), t: t + 0.1, dur: 0.35, vol: 0.07, tipo: 'triangle', ataque: 0.002 });
      soplo(d, { t: t + 0.12, dur: 0.1, vol: 0.08, frec: 1400, q: 0.8 });
    },
    // Carro de la compra que se suelta de la fila: choque metálico de rejillas y una rueda que rueda.
    carrito(d, t) {
      soplo(d, { t, dur: 0.1, vol: 0.16, frec: 3600, q: 2.2 });
      tono(d, { f: 420, f2: 300, t, dur: 0.09, vol: 0.08, tipo: 'square', filtro: 2000 });
      soplo(d, { t: t + 0.1, dur: 0.35, vol: 0.05, frec: 900, q: 0.7 });
    },
    // Camión de reparto: motor grave que llega, frenada con siseo y un bocinazo corto.
    camion(d, t) {
      tono(d, { f: 62, f2: 48, t, dur: 0.9, vol: 0.2, tipo: 'sawtooth', filtro: 380 });
      tono(d, { f: 31, f2: 27, t, dur: 0.9, vol: 0.12, tipo: 'sine' });
      soplo(d, { t: t + 0.85, dur: 0.45, vol: 0.14, frec: 5200, q: 0.6 });
      tono(d, { f: hz(58), t: t + 1.0, dur: 0.14, vol: 0.12, tipo: 'square', filtro: 1200 });
      tono(d, { f: hz(54), t: t + 1.0, dur: 0.14, vol: 0.1, tipo: 'square', filtro: 1200 });
    },
    // Mercancía repuesta: la caja de cartón se deja en la balda y se alisa el género.
    reponer(d, t) {
      tono(d, { f: 190, f2: 110, t, dur: 0.12, vol: 0.24, tipo: 'sine' });
      soplo(d, { t: t + 0.02, dur: 0.08, vol: 0.1, frec: 1500, q: 0.8 });
      soplo(d, { t: t + 0.2, dur: 0.16, vol: 0.05, frec: 2500, q: 0.5 });
    },
    // Clinc de moneda: dos notas agudas brillantes.
    cobro(d, t) {
      tono(d, { f: hz(88), t, dur: 0.16, vol: 0.22, tipo: 'square', filtro: 6000 });
      tono(d, { f: hz(95), t: t + 0.07, dur: 0.5, vol: 0.2, tipo: 'triangle' });
      tono(d, { f: hz(107), t: t + 0.07, dur: 0.3, vol: 0.06, tipo: 'sine' });
    },
    // Campanilla de la puerta: dos notas de campana con armónicos.
    campanilla(d, t) {
      for (const [k, f] of [[0, hz(84)], [0.16, hz(79)]]) {
        tono(d, { f, t: t + k, dur: 0.9, vol: 0.16, tipo: 'sine', ataque: 0.002 });
        tono(d, { f: f * 2.76, t: t + k, dur: 0.35, vol: 0.05, tipo: 'sine', ataque: 0.002 });
      }
    },
    clic(d, t) {
      soplo(d, { t, dur: 0.03, vol: 0.18, frec: 3200, q: 2 });
      tono(d, { f: 900, f2: 500, t, dur: 0.04, vol: 0.08, tipo: 'triangle' });
    },
    // Colocar o comprar un mueble: golpe sordo y un «tic» de madera.
    colocar(d, t) {
      tono(d, { f: 160, f2: 70, t, dur: 0.16, vol: 0.4, tipo: 'sine' });
      soplo(d, { t, dur: 0.06, vol: 0.14, frec: 900, q: 1.5 });
      tono(d, { f: hz(84), t: t + 0.09, dur: 0.18, vol: 0.1, tipo: 'triangle' });
    },
    // Misión cumplida: arpegio ascendente alegre.
    mision(d, t) {
      [72, 76, 79, 84].forEach((m, i) => tono(d, { f: hz(m), t: t + i * 0.09, dur: 0.35, vol: 0.18, tipo: 'triangle' }));
    },
    // Subida de categoría: fanfarria corta.
    categoria(d, t) {
      const notas = [[67, 0, 0.14], [67, 0.16, 0.14], [67, 0.32, 0.14], [72, 0.48, 0.5], [71, 0.98, 0.14], [74, 1.14, 0.7]];
      for (const [m, k, dur] of notas) {
        tono(d, { f: hz(m), t: t + k, dur, vol: 0.2, tipo: 'sawtooth', filtro: 2500, ataque: 0.01 });
        tono(d, { f: hz(m - 12), t: t + k, dur, vol: 0.12, tipo: 'triangle' });
      }
    },
    // Aparece una bolita de ayuda: un «blup» de burbuja que sube y un tintineo suave.
    burbuja(d, t) {
      tono(d, { f: 420, f2: 900, t, dur: 0.14, vol: 0.2, tipo: 'sine', ataque: 0.004 });
      tono(d, { f: hz(91), t: t + 0.12, dur: 0.3, vol: 0.09, tipo: 'triangle' });
      soplo(d, { t, dur: 0.05, vol: 0.06, frec: 3600, q: 3 });
    },
    // Mensaje de un vecino en el chat: dos notas suaves y cortas, para no molestar.
    mensaje(d, t) {
      tono(d, { f: hz(79), t, dur: 0.14, vol: 0.12, tipo: 'sine', ataque: 0.004 });
      tono(d, { f: hz(84), t: t + 0.09, dur: 0.26, vol: 0.11, tipo: 'sine', ataque: 0.004 });
    },
    // Frotar con esponja, cepillo o escoba (minijuego de limpieza): dos roces cortos de ruido, algo distintos cada vez.
    frotar(d, t) {
      const v = 0.85 + Math.random() * 0.3;
      soplo(d, { t, dur: 0.11, vol: 0.14, frec: 2600 * v, q: 0.9 });
      soplo(d, { t: t + 0.09, dur: 0.12, vol: 0.11, frec: 1500 * v, q: 0.8 });
    },
    // Una bolsa de basura que cae en el contenedor: crujido de plástico y un golpe sordo.
    bolsa(d, t) {
      soplo(d, { t, dur: 0.09, vol: 0.16, frec: 4200, q: 0.7 });
      soplo(d, { t: t + 0.05, dur: 0.1, vol: 0.1, frec: 3000, q: 0.7 });
      tono(d, { f: 130, f2: 60, t: t + 0.04, dur: 0.18, vol: 0.32, tipo: 'sine' });
    },
    // Te han gastado una broma: una risita traviesa (notas cortas y saltarinas), sin ser un susto.
    risita(d, t) {
      [72, 76, 72, 79].forEach((m, i) => tono(d, { f: hz(m), t: t + i * 0.085, dur: 0.1, vol: 0.13, tipo: 'triangle', ataque: 0.004 }));
    },
    // Un cliente especial se va contento: campanita y tres notas que suben, con una última larga.
    especial_contento(d, t) {
      [76, 79, 83, 88].forEach((m, i) => tono(d, { f: hz(m), t: t + i * 0.11, dur: i === 3 ? 0.7 : 0.22, vol: 0.15, tipo: 'triangle', ataque: 0.004 }));
      tono(d, { f: hz(100), t: t + 0.33, dur: 0.6, vol: 0.05, tipo: 'sine', ataque: 0.002 });
    },
    // Y enfadado: dos notas graves que bajan y un portazo.
    especial_enfadado(d, t) {
      tono(d, { f: hz(58), f2: hz(56), t, dur: 0.22, vol: 0.14, tipo: 'sawtooth', filtro: 900, ataque: 0.01 });
      tono(d, { f: hz(53), f2: hz(49), t: t + 0.24, dur: 0.36, vol: 0.14, tipo: 'sawtooth', filtro: 800, ataque: 0.01 });
      soplo(d, { t: t + 0.6, dur: 0.09, vol: 0.2, frec: 500, q: 0.8 });
      tono(d, { f: 110, f2: 55, t: t + 0.6, dur: 0.16, vol: 0.3, tipo: 'sine' });
    },
    // Arreglo terminado: un chorrito de agua y un arpegio limpio y brillante.
    limpio(d, t) {
      soplo(d, { t, dur: 0.22, vol: 0.1, frec: 5000, q: 0.6 });
      [84, 88, 91, 96].forEach((m, i) => tono(d, { f: hz(m), t: t + 0.06 + i * 0.08, dur: 0.4, vol: 0.12, tipo: 'sine', ataque: 0.004 }));
    },
    // Manotazo a una mosca (o escobazo): un golpe seco y corto.
    manotazo(d, t) {
      soplo(d, { t, dur: 0.07, vol: 0.2, frec: 1800, q: 0.8 });
      tono(d, { f: 190, f2: 80, t, dur: 0.1, vol: 0.28, tipo: 'sine' });
    },
    // Moscas: un zumbido nervioso que sube y baja (sale al recibir las moscas y al empezar a espantarlas).
    zumbido(d, t) {
      for (let k = 0; k < 5; k++) tono(d, { f: 220 + k * 22, f2: 250 + ((k * 37) % 5) * 12, t: t + k * 0.06, dur: 0.14, vol: 0.06, tipo: 'sawtooth', filtro: 1300, ataque: 0.01 });
    },
    // Palomas que levantan el vuelo: aleteo de ruido a ráfagas.
    aleteo(d, t) {
      for (let k = 0; k < 4; k++) soplo(d, { t: t + k * 0.07, dur: 0.08, vol: 0.13, frec: 1100 + k * 260, q: 0.6 });
    },
    // Chispazo de los fusibles: crepitar agudo y un zumbido eléctrico que cae.
    chispa(d, t) {
      soplo(d, { t, dur: 0.05, vol: 0.2, frec: 5200, q: 2 });
      soplo(d, { t: t + 0.07, dur: 0.04, vol: 0.16, frec: 6200, q: 2 });
      tono(d, { f: hz(100), f2: hz(72), t, dur: 0.14, vol: 0.08, tipo: 'square', filtro: 5000 });
    },
    // Tuerca de la rueda: tres clics de matraca.
    tuerca(d, t) {
      for (let k = 0; k < 3; k++) tono(d, { f: 900 + k * 120, f2: 600, t: t + k * 0.05, dur: 0.05, vol: 0.11, tipo: 'square', filtro: 3200 });
      soplo(d, { t, dur: 0.04, vol: 0.08, frec: 2400, q: 1.5 });
    },
    // Rueda pinchada: un siseo largo que se apaga.
    pinchazo(d, t) {
      soplo(d, { t, dur: 0.55, vol: 0.12, frec: 2600, q: 0.5 });
      tono(d, { f: 320, f2: 90, t, dur: 0.5, vol: 0.07, tipo: 'triangle' });
    },
    // Enchufar un cable: clac metálico y una notita de confirmación.
    enchufe(d, t) {
      tono(d, { f: hz(60), f2: hz(48), t, dur: 0.07, vol: 0.2, tipo: 'square', filtro: 1800 });
      tono(d, { f: hz(84), t: t + 0.05, dur: 0.14, vol: 0.1, tipo: 'triangle' });
    },
    // Escáner de la caja: un pitido agudo y seco de 60 ms (el lector de códigos de barras).
    pitido(d, t) {
      tono(d, { f: 2350, t, dur: 0.06, vol: 0.14, tipo: 'square', filtro: 5200, ataque: 0.002 });
    },
    // Báscula: un «tic» corto de plástico, para cada vez que cae un puñado de fruta en el plato.
    bascula(d, t) {
      tono(d, { f: 1300, f2: 900, t, dur: 0.035, vol: 0.09, tipo: 'triangle', ataque: 0.002 });
      soplo(d, { t, dur: 0.03, vol: 0.06, frec: 2800, q: 1.2 });
    },
    // Producto que se deja en la balda: un golpecito sordo de cartón y un roce.
    estante(d, t) {
      tono(d, { f: 210, f2: 120, t, dur: 0.1, vol: 0.26, tipo: 'sine' });
      soplo(d, { t, dur: 0.05, vol: 0.1, frec: 1700, q: 0.9 });
    },
    // Un carro que encaja en la fila: choque metálico de rejillas y una notita de confirmación.
    encaje(d, t) {
      soplo(d, { t, dur: 0.08, vol: 0.18, frec: 3400, q: 2.5 });
      tono(d, { f: 520, f2: 380, t, dur: 0.12, vol: 0.14, tipo: 'square', filtro: 2400 });
      tono(d, { f: hz(88), t: t + 0.08, dur: 0.2, vol: 0.09, tipo: 'triangle' });
    },
    // Claxon lejano: dos pitidos cortos y apagados (de un coche que está a unas calles).
    claxon(d, t) {
      for (const [i, f] of [[0, 410], [0.2, 410]]) {
        tono(d, { f, t: t + i, dur: 0.16, vol: 0.05, tipo: 'square', filtro: 700, ataque: 0.01 });
        tono(d, { f: f * 1.26, t: t + i, dur: 0.16, vol: 0.035, tipo: 'square', filtro: 700, ataque: 0.01 });
      }
    },
    // Ladrido de un perro paseando: dos «guau» roncos, el segundo más grave.
    ladrido(d, t) {
      tono(d, { f: 540, f2: 300, t, dur: 0.13, vol: 0.09, tipo: 'sawtooth', filtro: 1100, ataque: 0.008 });
      soplo(d, { t, dur: 0.06, vol: 0.04, frec: 900, q: 0.8 });
      tono(d, { f: 470, f2: 250, t: t + 0.22, dur: 0.15, vol: 0.08, tipo: 'sawtooth', filtro: 1000, ataque: 0.008 });
    },
    // Pasar o señalar un papel: un roce de hojas.
    papel(d, t) {
      soplo(d, { t, dur: 0.09, vol: 0.12, frec: 3800, q: 0.5 });
      soplo(d, { t: t + 0.06, dur: 0.07, vol: 0.08, frec: 2800, q: 0.6 });
    },
    // Los cuatro mandos del altavoz: una nota distinta cada uno (do, mi, sol, la).
    mando1(d, t) { tono(d, { f: hz(72), t, dur: 0.32, vol: 0.18, tipo: 'triangle' }); },
    mando2(d, t) { tono(d, { f: hz(76), t, dur: 0.32, vol: 0.18, tipo: 'triangle' }); },
    mando3(d, t) { tono(d, { f: hz(79), t, dur: 0.32, vol: 0.18, tipo: 'triangle' }); },
    mando4(d, t) { tono(d, { f: hz(81), t, dur: 0.32, vol: 0.18, tipo: 'triangle' }); },
    error(d, t) {
      tono(d, { f: 220, f2: 150, t, dur: 0.22, vol: 0.2, tipo: 'square', filtro: 1200 });
      tono(d, { f: 165, f2: 110, t: t + 0.12, dur: 0.28, vol: 0.2, tipo: 'square', filtro: 1200 });
    },
  };

  // ---------- Música generativa ----------
  /** Programa un compás: pad suave con el acorde y un arpegio tranquilo por encima. */
  function programarCompas(t) {
    const acorde = ACORDES[compas % ACORDES.length];
    const m = nodos.musica;
    for (const nota of acorde) {
      tono(m, { f: hz(nota), t, dur: PULSO * 4.2, vol: 0.05, tipo: 'sine', ataque: 0.6 });
    }
    ARPEGIO.forEach((i, k) => {
      if (Math.random() < 0.15) return; // algún hueco, para que no suene a máquina
      const oct = 12 + (k % 4 === 3 ? 12 : 0);
      tono(m, { f: hz(acorde[i] + oct), t: t + k * PULSO * 0.5, dur: PULSO * 1.4, vol: 0.06, tipo: 'triangle', ataque: 0.02 });
    });
    compas++;
  }

  function bucleMusica() {
    if (!ctx) return;
    // Con la pestaña oculta o en silencio no se programa nada (el reloj del contexto sigue avanzando).
    if (!ajustes.silencio && ctx.state === 'running') {
      if (proximoPulso < ctx.currentTime) proximoPulso = ctx.currentTime + 0.05;
      while (proximoPulso < ctx.currentTime + ADELANTO) {
        programarCompas(proximoPulso);
        proximoPulso += PULSO * 4;
      }
    }
  }

  function arrancarAmbiente() {
    const s = ctx.createBufferSource();
    s.buffer = nodos.ruido;
    s.loop = true;
    const b = ctx.createBiquadFilter();
    b.type = 'bandpass';
    b.frequency.value = 520;
    b.Q.value = 0.6;
    const lfo = ctx.createOscillator();
    const lfoGan = ctx.createGain();
    lfo.frequency.value = 0.3;
    lfoGan.gain.value = 0.08; // vaivén suave: con más profundidad sonaba a oleaje
    lfo.connect(lfoGan);
    lfoGan.connect(nodos.murmullo.gain);
    s.connect(b);
    b.connect(nodos.murmullo);
    s.start();
    lfo.start();
    aplicarAmbiente();
  }

  function aplicarAmbiente() {
    if (!nodos) return;
    nodos.murmullo.gain.setTargetAtTime(0.02 + ocupacion * 0.35, ctx.currentTime, 0.6);
  }

  // ---------- API ----------
  /** Crea el contexto de audio (hay que llamarla desde un gesto del usuario) y arranca la música. */
  function activar() {
    if (!Contexto) return false;
    try {
      if (!ctx) {
        ctx = new Contexto();
        const maestro = ctx.createGain();
        const musica = ctx.createGain();
        const efectos = ctx.createGain();
        const bus = ctx.createGain(); // volumen propio del murmullo
        const murmullo = ctx.createGain();
        murmullo.gain.value = 0;
        musica.connect(maestro);
        murmullo.connect(bus);
        bus.connect(maestro);
        efectos.connect(maestro);
        maestro.connect(ctx.destination);
        nodos = { maestro, musica, efectos, bus, murmullo, ruido: null };
        nodos.ruido = bufferRuido();
        maestro.gain.value = ajustes.silencio ? 0 : 1;
        aplicarVolumenes();
        arrancarAmbiente();
        temporizador = setInterval(bucleMusica, 250);
        temporizador?.unref?.(); // en Node no mantiene vivo el proceso
      }
      if (ctx.state === 'suspended') ctx.resume?.();
      bucleMusica();
      return true;
    } catch {
      ctx = null; nodos = null;
      return false;
    }
  }

  // Separación mínima (segundos) entre dos veces el mismo efecto, cuando 0,04 s se queda corto: con cinco cajas escaneando
  // a la vez el lector sonaría como una ametralladora.
  const SEPARACION = { escaner: 0.4, carrito: 0.25 };

  function efecto(nombre) {
    if (!ctx || ajustes.silencio || ctx.state === 'closed') return false;
    const receta = RECETAS[nombre];
    if (!receta) return false;
    const t = ctx.currentTime;
    if (t - (ultimoEfecto[nombre] ?? -1) < (SEPARACION[nombre] ?? 0.04)) return false; // evita acumular el mismo sonido
    ultimoEfecto[nombre] = t;
    try { receta(nodos.efectos, t + 0.01); } catch { return false; }
    return true;
  }

  function ambiente(valor) {
    const nueva = limitar(valor, 0);
    if (Math.abs(nueva - ocupacion) < 0.02 && ctx) return; // se llama en cada fotograma: solo si cambia algo
    ocupacion = nueva;
    aplicarAmbiente();
  }

  function silenciar(si) {
    ajustes.silencio = Boolean(si);
    aplicarVolumenes();
    guardar();
    return ajustes.silencio;
  }

  const alternar = () => silenciar(!ajustes.silencio);

  function volumenMusica(v) {
    ajustes.musica = limitar(v, ajustes.musica);
    aplicarVolumenes();
    guardar();
  }

  function volumenAmbiente(v) {
    ajustes.ambiente = limitar(v, ajustes.ambiente);
    aplicarVolumenes();
    guardar();
  }

  function volumenEfectos(v) {
    ajustes.efectos = limitar(v, ajustes.efectos);
    aplicarVolumenes();
    guardar();
  }

  function alCambiar(fn) { oyentes.add(fn); return () => oyentes.delete(fn); }

  function cerrar() {
    clearInterval(temporizador);
    temporizador = null;
    try { ctx?.close?.(); } catch { /* ya cerrado */ }
    ctx = null; nodos = null;
  }

  return { activar, efecto, ambiente, silenciar, alternar, volumenMusica, volumenEfectos, volumenAmbiente, estado, alCambiar, cerrar };
}

/** El sonido del juego (uno por página). */
export const sonido = crearSonido();
