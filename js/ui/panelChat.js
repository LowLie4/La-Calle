// Pestaña «Chat»: la lista de mensajes de la calle y el campo para escribir. A diferencia de los demás menús no se
// redibuja entera cada vez (se perdería lo que se está escribiendo y el desplazamiento): se monta una vez y los
// mensajes nuevos se van añadiendo. Todo el texto de los mensajes entra con textContent, nunca como HTML.
import { T } from '../textos.js';
import { MAX_MENSAJE } from '../red/chat.js';

const MARGEN_PEGADO = 28; // px: a esta distancia del final se considera que el jugador va leyendo lo último

function el(etiqueta, clase, texto) {
  const e = document.createElement(etiqueta);
  if (clase) e.className = clase;
  if (texto !== undefined) e.textContent = texto;
  return e;
}

/** Hora del mensaje; con el día si no es de hoy. */
export function horaDe(ms, ahora = Date.now()) {
  const f = new Date(ms);
  const hora = f.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  return f.toDateString() === new Date(ahora).toDateString()
    ? hora : `${f.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })} ${hora}`;
}

/**
 * obtenerChat() → el chat de js/red/chat.js (o null si no se juega con amigos); nombreDe(mensaje) → nombre del autor;
 * alCerrar(): Esc dentro del campo; alEnviado(): tras enviar bien (para avisar a los vecinos).
 */
export function crearPanelChat({ obtenerChat, nombreDe, alCerrar = () => {}, alEnviado = () => {} }) {
  let raiz = null; // contenedor donde está montado
  let partes = null; // { lista, campo, aviso, nuevos, contador, boton }
  const pintados = new Set();
  let sinLeerAbajo = 0;
  let quitarTeclado = null;

  const pegado = () => partes.lista.scrollHeight - partes.lista.scrollTop - partes.lista.clientHeight <= MARGEN_PEGADO;
  function alFinal() {
    partes.lista.scrollTop = partes.lista.scrollHeight;
    sinLeerAbajo = 0;
    partes.nuevos.hidden = true;
  }

  /** En el móvil el teclado tapa la hoja de abajo: se sube para que el campo de texto quede a la vista. */
  function vigilarTeclado() {
    const vv = window.visualViewport;
    if (!vv) return () => {};
    const ajustar = () => {
      const tapado = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      const abierto = tapado > 80;
      document.body.style.setProperty('--teclado', abierto ? `${tapado}px` : '0px');
      document.body.classList.toggle('teclado-abierto', abierto);
      if (abierto && partes) alFinal();
    };
    vv.addEventListener('resize', ajustar);
    vv.addEventListener('scroll', ajustar);
    return () => {
      vv.removeEventListener('resize', ajustar);
      vv.removeEventListener('scroll', ajustar);
      document.body.style.removeProperty('--teclado');
      document.body.classList.remove('teclado-abierto');
    };
  }

  function construir() {
    const lista = el('ol', 'chat-lista');
    lista.setAttribute('role', 'log');
    lista.setAttribute('aria-live', 'polite');
    lista.setAttribute('aria-label', T.pestanas.chat);
    lista.tabIndex = 0;
    const nuevos = el('button', 'chat-nuevos');
    nuevos.type = 'button';
    nuevos.hidden = true;
    nuevos.addEventListener('click', () => alFinal());
    const aviso = el('p', 'chat-aviso');
    aviso.setAttribute('role', 'status');
    const formulario = el('form', 'chat-form');
    formulario.autocomplete = 'off';
    const campo = el('input', 'chat-campo');
    campo.type = 'text';
    campo.name = 'mensaje';
    campo.maxLength = MAX_MENSAJE;
    campo.placeholder = T.chat.placeholder;
    campo.autocomplete = 'off';
    campo.enterKeyHint = 'send';
    campo.setAttribute('aria-label', T.chat.etiquetaCampo);
    const contador = el('span', 'chat-contador');
    contador.hidden = true;
    const boton = el('button', 'boton chat-enviar', T.chat.enviar);
    boton.type = 'submit';
    // El botón no le quita el foco al campo: en el móvil el teclado se queda abierto para seguir escribiendo.
    boton.addEventListener('pointerdown', (ev) => ev.preventDefault());
    formulario.append(campo, contador, boton);
    const ayuda = el('p', 'nota chat-ayuda', T.chat.ayuda);
    const caja = el('div', 'chat');
    const zonaLista = el('div', 'chat-zona');
    zonaLista.append(lista, nuevos);
    caja.append(zonaLista, aviso, formulario, ayuda);

    campo.addEventListener('input', () => {
      const n = [...campo.value].length;
      contador.hidden = n < MAX_MENSAJE - 60;
      contador.textContent = `${n}/${MAX_MENSAJE}`;
    });
    campo.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') { ev.preventDefault(); campo.blur(); alCerrar(); }
    });
    lista.addEventListener('scroll', () => { if (pegado()) alFinal(); });
    formulario.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const chat = obtenerChat();
      if (!chat || !campo.value.trim()) return;
      const r = await chat.enviar(campo.value);
      if (r.ok) {
        campo.value = '';
        contador.hidden = true;
        alFinal();
        alEnviado();
      } else {
        partes.aviso.textContent = r.error; // el texto se queda en el campo
        partes.aviso.classList.add('error');
      }
    });
    return { caja, lista, campo, aviso, nuevos, contador, boton, formulario, ayuda };
  }

  function fila(m) {
    const li = el('li', `chat-mensaje ${m.mio ? 'mio' : 'ajeno'}`);
    li.dataset.id = String(m.id);
    const cabecera = el('div', 'chat-cabecera');
    cabecera.append(el('b', 'chat-autor', m.mio ? T.chat.tu : nombreDe(m)), el('time', 'chat-hora', horaDe(m.creado)));
    li.append(cabecera, el('p', 'chat-texto', m.texto)); // textContent: el HTML se queda como texto
    return li;
  }

  return {
    /** Monta el panel dentro de `contenedor` (si ya estaba montado, no hace nada). */
    montar(contenedor) {
      if (raiz === contenedor && partes && contenedor.contains(partes.caja)) return;
      this.desmontar();
      contenedor.textContent = '';
      raiz = contenedor;
      if (!obtenerChat()) {
        const p = el('div', 'chat-vacio');
        p.append(el('p', 'nota', T.chat.soloAmigos), el('p', 'nota', T.chat.soloAmigosAyuda));
        contenedor.append(p);
        partes = null;
        return;
      }
      partes = construir();
      pintados.clear();
      sinLeerAbajo = 0;
      contenedor.append(partes.caja);
      contenedor.classList.add('con-chat');
      quitarTeclado = vigilarTeclado();
      this.actualizar();
    },
    desmontar() {
      quitarTeclado?.();
      quitarTeclado = null;
      raiz?.classList.remove('con-chat');
      raiz = null;
      partes = null;
      pintados.clear();
    },
    /** Pone al día la lista y los avisos con lo que sabe el chat. */
    actualizar() {
      const chat = obtenerChat();
      if (!partes || !chat) return;
      const { lista, aviso } = partes;
      const mensajes = chat.mensajes();
      const e = chat.estado();
      const iba = pegado() || pintados.size === 0;
      const nuevos = mensajes.filter((m) => !pintados.has(m.id));
      let propio = false;
      for (const m of nuevos) {
        lista.append(fila(m));
        pintados.add(m.id);
        if (m.mio) propio = true;
      }
      let marcador = lista.querySelector('.chat-vacio-lista');
      if (!mensajes.length) {
        if (!marcador) { marcador = el('li', 'chat-vacio-lista nota'); lista.append(marcador); }
        marcador.textContent = e.cargado ? T.chat.vacio : T.chat.cargando;
      } else marcador?.remove();
      if (iba || propio) alFinal();
      else if (nuevos.some((m) => !m.mio)) {
        sinLeerAbajo += nuevos.filter((m) => !m.mio).length;
        partes.nuevos.textContent = T.chat.nuevos(sinLeerAbajo);
        partes.nuevos.hidden = false;
      }
      // Los viejos que ya no están en memoria se quitan de la pantalla.
      for (const li of [...lista.querySelectorAll('.chat-mensaje')]) {
        if (!mensajes.some((m) => String(m.id) === li.dataset.id)) { pintados.delete(Number(li.dataset.id)); li.remove(); }
      }
      aviso.classList.toggle('error', Boolean(e.error));
      if (e.error) aviso.textContent = e.error;
      else if (e.enviando) { aviso.classList.remove('error'); aviso.textContent = T.chat.enviando; }
      else aviso.textContent = '';
    },
    /** Pone el cursor en el campo de texto (al abrir el chat con el teclado). */
    enfocar() {
      if (partes) partes.campo.focus({ preventScroll: true });
    },
  };
}
