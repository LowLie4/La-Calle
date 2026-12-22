// Controlador de los minijuegos de ayuda: decide cuándo aparece una «bolita» (alguien pide ayuda), la deja
// disponible para la vista 3D y el aviso del HUD, y abre el minijuego en un diálogo cuando se pulsa.
//
// Reglas: una sola bolita a la vez; dura VIDA_BOLITA_MS sin penalización si se ignora; no aparece mientras el
// jugador visita otro local, con el tutorial o con otro diálogo abierto, ni con la pestaña oculta, ni si el cupo
// del día ya está lleno (js/sim/minijuegos.js). El ajuste se guarda en `la-calle:minijuegos` ('si' | 'no').
// Es solo interfaz: usa el reloj del navegador y Math.random, la simulación no se entera hasta que se cobra.
import { MINIJUEGOS_UI, IDS_MINIJUEGOS } from './index.js';
import { motivoNoMinijuego } from '../../sim/minijuegos.js';
import { datosNegocio } from '../../sim/datos/negocios.js';
import { formatearMonedas } from '../../formato.js';

export const CLAVE_MINIJUEGOS = 'la-calle:minijuegos';
export const VIDA_BOLITA_MS = 60000; // lo que dura la bolita si no se pulsa
export const PRIMERA_APARICION_MS = [90000, 180000]; // desde que se abre el juego
export const ESPERA_ENTRE_BOLITAS_MS = [300000, 540000]; // entre una bolita y la siguiente (5 a 9 minutos)
const REINTENTO_MS = 15000; // si toca que aparezca pero algo lo impide
const TIEMPO_JUGANDO_MS = 120000; // mientras se juega la bolita no caduca

/** ¿Están activados los minijuegos? (Sí por defecto: solo un «no» guardado los apaga.) */
export function leerActivado(almacen) {
  try { return almacen.getItem(CLAVE_MINIJUEGOS) !== 'no'; } catch { return true; }
}

/**
 * Crea el controlador.
 *  almacen: localStorage · dialogo: el <dialog id="minijuego"> · boton: el aviso del HUD (con un .aviso-texto dentro)
 *  leerEstado(): estado de la partida · bloqueado(): ¿no es buen momento? (visita, tutorial, otro diálogo)
 *  cobrar(juego, resultado) → { ok, ganado, motivo }: aplica la acción cobrarMinijuego (app.js)
 *  tactil(): ¿controles táctiles? · sonido: js/ui/sonido.js · alExito(resultado): efectos extra (confeti…)
 *  ahora(), azar(): relojes y dado, para poder probar.
 */
export function crearControlador({
  almacen, dialogo, boton, leerEstado, bloqueado, cobrar, tactil = () => false, sonido = null, alExito = null,
  ahora = () => Date.now(), azar = Math.random,
}) {
  const q = (s) => dialogo.querySelector(s);
  const icono = q('.mj-icono');
  const titulo = q('.mj-titulo');
  const instrucciones = q('.mj-instrucciones');
  const area = q('.mj-area');
  const panel = q('.mj-resultado');
  const cerrar = q('.mj-cerrar');
  const textoBoton = boton.querySelector('.aviso-texto');

  const entre = ([a, b]) => a + azar() * (b - a);
  let bolita = null; // { uid, id, icono, ancla, texto, caduca }
  let siguiente = ahora() + entre(PRIMERA_APARICION_MS);
  let sesion = null; // minijuego abierto: { juego, bolita, instancia, terminado }
  let ultimoId = null;
  let contador = 0;
  let visible = false; // ¿se ve ahora la bolita? (hay una y es buen momento)

  const activado = () => leerActivado(almacen);

  function puedeAparecer() {
    if (typeof document !== 'undefined' && document.hidden) return false;
    if (bloqueado()) return false;
    const e = leerEstado();
    const l = e?.locales?.[e.jugador];
    return Boolean(l) && motivoNoMinijuego(l, e.intervalo) === null;
  }

  function quitar() {
    bolita = null;
    visible = false;
    boton.hidden = true;
  }

  function crear(t, id = null) {
    const e = leerEstado();
    const { idsMinijuegos } = datosNegocio(e?.locales?.[e.jugador]); // un comercio solo cobra los suyos
    const suyos = IDS_MINIJUEGOS.filter((x) => idsMinijuegos.includes(x));
    const pool = suyos.length > 1 ? suyos.filter((x) => x !== ultimoId) : suyos;
    const elegido = id && MINIJUEGOS_UI[id] ? id : pool[Math.floor(azar() * pool.length)];
    const juego = MINIJUEGOS_UI[elegido];
    ultimoId = elegido;
    contador += 1;
    bolita = { uid: contador, id: elegido, icono: juego.icono, ancla: juego.ancla, texto: juego.aviso, caduca: t + VIDA_BOLITA_MS };
    sonido?.efecto('burbuja');
  }

  /** Se llama en cada fotograma: hace aparecer y caducar la bolita y muestra u oculta el aviso del HUD. */
  function actualizar() {
    if (sesion) return;
    const t = ahora();
    if (!activado()) {
      if (bolita) quitar();
      return;
    }
    if (bolita && t >= bolita.caduca) {
      quitar();
      siguiente = t + entre(ESPERA_ENTRE_BOLITAS_MS);
    }
    if (!bolita && t >= siguiente) {
      if (puedeAparecer()) crear(t);
      else siguiente = t + REINTENTO_MS;
    }
    const ver = Boolean(bolita) && !bloqueado();
    if (ver !== visible) {
      visible = ver;
      boton.hidden = !ver;
    }
    if (ver && textoBoton.textContent !== bolita.texto) textoBoton.textContent = bolita.texto;
  }

  function limpiar() {
    if (!sesion) return;
    sesion.instancia?.destruir?.();
    sesion.instancia = null;
    sesion = null;
    area.replaceChildren();
    panel.replaceChildren();
    panel.hidden = true;
  }

  function arrancar() {
    area.replaceChildren();
    area.hidden = false;
    panel.replaceChildren();
    panel.hidden = true;
    const actual = sesion;
    actual.terminado = false;
    actual.instancia = actual.juego.iniciar(area, { terminar: (r) => terminar(actual, r), tactil: tactil() });
    if (actual.terminado) { actual.instancia?.destruir?.(); actual.instancia = null; }
    area.focus({ preventScroll: true }); // el foco no debe quedar en «✕»: Espacio o Intro lo cerrarían
  }

  function crearBoton(texto, clase, alPulsar) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `boton ${clase}`;
    b.textContent = texto;
    b.addEventListener('click', alPulsar);
    return b;
  }

  function mostrarResultado(icon, linea, detalle, botones) {
    area.hidden = true;
    panel.hidden = false;
    const t = document.createElement('p');
    t.className = 'mj-resultado-titulo';
    t.textContent = `${icon} ${linea}`;
    const d = document.createElement('p');
    d.className = 'mj-resultado-detalle';
    d.textContent = detalle;
    const fila = document.createElement('div');
    fila.className = 'botones-dialogo';
    fila.append(...botones);
    panel.replaceChildren(t, d, fila);
    panel.setAttribute('role', 'status');
    fila.querySelector('button')?.focus({ preventScroll: true });
  }

  function terminar(actual, resultado) {
    if (sesion !== actual || actual.terminado) return;
    actual.terminado = true;
    actual.instancia?.destruir?.();
    actual.instancia = null;
    const cerrarDialogo = crearBoton('Cerrar', 'secundario', () => dialogo.close());
    if (resultado !== 'perfecto' && resultado !== 'bien') {
      sonido?.efecto('error');
      mostrarResultado('😅', 'No ha salido bien', 'No pasa nada: no pierdes nada. Puedes intentarlo otra vez.',
        [crearBoton('↻ Reintentar', 'principal', arrancar), cerrarDialogo]);
      return;
    }
    const r = cobrar(actual.bolita.id, resultado);
    // La ayuda se da por hecha se cobre o no (por ejemplo, si ya se llegó al cupo del día): la bolita se va.
    if (bolita === actual.bolita) {
      quitar();
      siguiente = ahora() + entre(ESPERA_ENTRE_BOLITAS_MS);
    }
    if (r.ok) {
      sonido?.efecto(resultado === 'perfecto' ? 'mision' : 'cobro');
      alExito?.(resultado);
      mostrarResultado(resultado === 'perfecto' ? '🌟' : '👍', resultado === 'perfecto' ? '¡Perfecto!' : '¡Bien hecho!',
        `Recompensa: 🪙 ${formatearMonedas(r.ganado)}${resultado === 'perfecto' ? ' (con bonus de perfecto)' : ''}.`, [cerrarDialogo]);
    } else {
      mostrarResultado('🙏', '¡Gracias por la ayuda!', r.motivo ?? 'Esta vez no hay recompensa.', [cerrarDialogo]);
    }
  }

  /** Abre el minijuego de la bolita actual. Devuelve false si no hay bolita o no es buen momento. */
  function abrir() {
    if (!bolita || sesion || !activado() || bloqueado()) return false;
    const juego = MINIJUEGOS_UI[bolita.id];
    sesion = { juego, bolita, instancia: null, terminado: false };
    bolita.caduca = Math.max(bolita.caduca, ahora() + TIEMPO_JUGANDO_MS);
    icono.textContent = juego.icono;
    titulo.textContent = juego.titulo;
    instrucciones.textContent = tactil() && juego.instruccionesTactil ? juego.instruccionesTactil : juego.instrucciones;
    boton.hidden = true;
    visible = false;
    dialogo.showModal();
    arrancar();
    return true;
  }

  // «✕» y Escape (que el diálogo atiende solo) cierran sin recompensa; la bolita sigue hasta que caduque.
  cerrar.addEventListener('click', () => dialogo.close());
  dialogo.addEventListener('close', () => {
    if (!sesion) return;
    const b = sesion.bolita;
    limpiar();
    if (bolita === b) bolita.caduca = Math.max(ahora() + 20000, Math.min(bolita.caduca, ahora() + VIDA_BOLITA_MS));
  });

  return {
    actualizar,
    abrir,
    activado,
    /** Activa o apaga los minijuegos (se guarda). Al apagarlos desaparece la bolita. */
    fijarActivado(si) {
      try { almacen.setItem(CLAVE_MINIJUEGOS, si ? 'si' : 'no'); } catch { /* sin espacio: no pasa nada */ }
      if (!si) quitar();
      else siguiente = Math.min(siguiente, ahora() + entre(PRIMERA_APARICION_MS));
    },
    /** La bolita que se ve ahora (para la vista 3D y los clics), o null. */
    bolitaVisible: () => (visible && bolita ? { id: bolita.uid, icono: bolita.icono, ancla: bolita.ancla } : null),
    /** Hace salir ya una bolita (de un minijuego concreto, si se da su id). Útil para probar a mano. */
    forzar(id = null) {
      if (!activado() || sesion) return false;
      if (id !== null && !MINIJUEGOS_UI[id]) return false;
      crear(ahora(), id);
      return true;
    },
    info: () => ({ activado: activado(), bolita: bolita ? { ...bolita } : null, visible, abierto: Boolean(sesion), siguienteEnMs: Math.max(0, siguiente - ahora()) }),
  };
}
