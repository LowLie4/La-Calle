// Diálogo de confirmación para quitar a alguien de la calle o salir de ella (docs/sabotaje.md, sección 18). No es una acción
// de la partida: es una petición aparte al servidor, que decide. Mientras contesta, el diálogo espera; si no puede ser, lo
// explica dentro y se puede reintentar (repetirla no hace nada dos veces).
import { T } from '../textos.js';
import { motivoSinExpulsar, puedeQuitar, textosDialogo } from './textosExpulsion.js';

/**
 * ctx: {
 *   $ (getElementById), leerEstado() → estado, partida() → la partida en línea (js/red/enLinea.js) o null, avisar(texto, ms),
 *   alQuitar(nombre), alSalir(motivo: 'salida' | 'expulsado')  (el jugador ya no está en la calle)
 * }
 */
export function crearPanelExpulsion({ $, leerEstado, partida, avisar, alQuitar, alSalir }) {
  const dlg = $('expulsion');
  const si = $('expulsion-si');
  const no = $('expulsion-no');
  const error = $('expulsion-error');
  let peticion = null; // { objetivo (índice, o null: salir), nombre, textos }
  let ocupado = false;

  function pintar() {
    if (!peticion) return;
    si.disabled = ocupado;
    no.disabled = ocupado;
    si.textContent = ocupado ? peticion.textos.haciendo : peticion.textos.confirmar;
  }

  function abrir(objetivo) {
    if (dlg.open || ocupado || !partida()) return false;
    const motivo = motivoSinExpulsar(partida().info());
    if (motivo) { avisar(motivo, 4000); return false; }
    const estado = leerEstado();
    peticion = { objetivo, nombre: objetivo === null ? null : estado.locales[objetivo].nombre, textos: textosDialogo(estado, objetivo) };
    $('expulsion-titulo').textContent = peticion.textos.titulo;
    $('expulsion-texto').textContent = peticion.textos.texto;
    error.textContent = '';
    pintar();
    dlg.showModal();
    no.focus(); // lo que no se puede deshacer nunca sale elegido
    return true;
  }

  async function confirmar() {
    if (ocupado || !peticion) return;
    ocupado = true;
    error.textContent = '';
    pintar();
    const { objetivo, nombre } = peticion;
    const r = objetivo === null ? await partida().salir(leerEstado().jugador) : await partida().quitar(objetivo, nombre);
    ocupado = false;
    pintar();
    if (r.fuera) { dlg.close(); alSalir(r.fuera); return; }
    if (!r.ok) {
      const texto = r.error ?? T.expulsion.fallo;
      if (dlg.open) {
        error.textContent = texto;
        si.focus();
      } else avisar(texto, 4000); // hay navegadores que cierran con un segundo Esc aunque se les diga que no
      return;
    }
    dlg.close();
    alQuitar(nombre);
  }

  si.addEventListener('click', confirmar);
  no.addEventListener('click', () => dlg.close());
  dlg.addEventListener('cancel', (ev) => { if (ocupado) ev.preventDefault(); }); // Esc: no se deja a medias
  dlg.addEventListener('close', () => {
    // El panel se redibuja a menudo: el botón que abrió el diálogo puede ser ya otro.
    const boton = peticion?.objetivo === null ? '[data-accion="salirCalle"]' : `[data-quitar="${peticion?.objetivo}"]`;
    $('contenido').querySelector(boton)?.focus({ preventScroll: true });
    peticion = null;
  });

  return {
    /** Pregunta si quitar al local k (solo el anfitrión y solo a otra persona). */
    quitar: (k) => puedeQuitar(leerEstado(), k) && abrir(k),
    /** Pregunta si salir de la calle. */
    salir: () => abrir(null),
  };
}
