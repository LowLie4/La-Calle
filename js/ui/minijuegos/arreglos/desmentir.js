// Minijuego de arreglo «Desmentir» (docs/sabotaje.md, 6.4): el derecho de réplica. Tres variantes con papeleo: señalar las tres
// mentiras de una reseña falsa comparándola con tu carta (`resena_falsa`), tachar las reservas inventadas de la libreta
// (`reserva_fantasma`) y entregar a sanidad los papeles en el orden en que los pide (`inspeccion`). No paga dinero, no tiene
// límite de tiempo y no se puede fallar: equivocarse solo marca el apunte (o el papel) y resta el «perfecto».
//
// Es de botones, así que funciona igual con ratón, dedo o teclado: Tab y Espacio o Intro, las flechas mueven el foco entre las
// opciones y las teclas 1 a 9 pulsan la opción con ese número. Cerrar a medias guarda el avance (`guardar`).
// La lógica (datos de la semilla, aciertos, fallos, perfecto, guardado) está en desmentirLogica.js, sin DOM y con tests.
import { T } from '../../../textos.js';
import { el, bucle, crearBarra, crearTeclas } from '../ayudas.js';
import { crearJuego } from './desmentirLogica.js';
import { moverFoco } from './foco.js';
import { resenaFalsa } from '../../textosResenas.js';

const tx = T.sabotaje.desmentir;
const PAUSA_FINAL_MS = 450; // lo último que se hace se queda un momento a la vista antes del resultado

export default {
  id: 'desmentir',
  nombre: 'Desmentir',
  icono: '🗣️',
  titulo: tx.titulo.resena_falsa,
  instrucciones: tx.instrucciones.resena_falsa,
  instruccionesTactil: tx.instruccionesTactil.resena_falsa,
  variantes: {
    resena_falsa: { icono: '⭐', titulo: tx.titulo.resena_falsa, instrucciones: tx.instrucciones.resena_falsa, instruccionesTactil: tx.instruccionesTactil.resena_falsa },
    reserva_fantasma: { icono: '📞', titulo: tx.titulo.reserva_fantasma, instrucciones: tx.instrucciones.reserva_fantasma, instruccionesTactil: tx.instruccionesTactil.reserva_fantasma },
    inspeccion: { icono: '🚧', titulo: tx.titulo.inspeccion, instrucciones: tx.instrucciones.inspeccion, instruccionesTactil: tx.instruccionesTactil.inspeccion },
  },

  /**
   * contenedor: el área del diálogo. opciones: { terminar('bien' | 'perfecto'), tactil, variante, semilla, progreso (lo guardado),
   * sonido }. Devuelve { destruir(), guardar() → avance o null }.
   */
  iniciar(contenedor, { terminar, tactil = false, variante = 'resena_falsa', semilla = 0, progreso = null, sonido = null } = {}) {
    void tactil;
    const juego = crearJuego({ variante, semilla, progreso });
    const v = juego.variante;
    const caja = el('div', `mj-desmentir mj-desmentir-${v}`);
    const barra = crearBarra();
    const cuerpo = el('div', 'mj-desm-cuerpo');
    const lista = el(v === 'inspeccion' ? 'div' : 'ul', `mj-desm-lista mj-desm-lista-${v}`);
    const estado = el('p', 'mj-estado');
    estado.setAttribute('role', 'status');
    let pedidos = null; // inspeccion: la lista de lo que pide el inspector

    // ----- Cabecera de cada variante -----
    if (v === 'resena_falsa') {
      const cartaEl = el('section', 'mj-carta');
      cartaEl.setAttribute('aria-label', tx.carta);
      cartaEl.append(el('h3', '', `📜 ${tx.carta}`));
      const ul = el('ul', 'mj-carta-lista');
      for (const p of juego.datos.carta) ul.append(el('li', '', `${p.nombre} · ${p.precio} €`));
      cartaEl.append(ul);
      const r = resenaFalsa(semilla);
      const quien = el('p', 'mj-resena-autor', `⭐ ${tx.resenaDe(r.autor)} · ★☆☆☆☆`);
      cuerpo.append(cartaEl, quien);
    } else if (v === 'reserva_fantasma') {
      cuerpo.append(el('h3', 'mj-desm-titulo', `📒 ${tx.libreta}`));
    } else {
      const pideEl = el('section', 'mj-pide');
      pideEl.setAttribute('aria-label', tx.inspectorPide);
      pideEl.append(el('h3', '', `🚧 ${tx.inspectorPide}`));
      pedidos = el('ol', 'mj-pide-lista');
      const porId = new Map(juego.elementos.map((e) => [e.id, e]));
      for (const id of juego.orden) {
        const p = porId.get(id);
        pedidos.append(el('li', 'mj-pide-item', `${p.icono} ${p.nombre}`));
      }
      pideEl.append(pedidos);
      cuerpo.append(pideEl, el('h3', 'mj-desm-titulo', `🗂️ ${tx.papelesMesa}`));
    }

    // ----- Los botones -----
    const botones = juego.elementos.map((e, k) => {
      const b = el('button', 'mj-desm-item');
      b.type = 'button';
      b.dataset.k = String(k);
      if (v === 'resena_falsa') {
        b.append(el('span', 'mj-desm-num', String(k + 1)), el('span', 'mj-desm-texto', e.texto));
        b.dataset.etiqueta = tx.etiquetaResena(k + 1, e.texto);
      } else if (v === 'reserva_fantasma') {
        b.append(
          el('span', 'mj-desm-num', String(k + 1)),
          el('span', 'mj-desm-texto', `🕘 ${e.hora} · ${e.nombre} · ${tx.personas(e.personas)} · ☎ ${e.telefono}`),
        );
        b.dataset.etiqueta = tx.etiquetaReserva(k + 1, e.nombre, e.hora, e.personas, e.telefono);
      } else {
        b.append(el('span', 'mj-desm-num', String(k + 1)), el('span', 'mj-desm-icono', e.icono), el('span', 'mj-desm-texto', e.nombre));
        b.dataset.etiqueta = tx.etiquetaPapel(k + 1, e.nombre);
      }
      b.append(el('span', 'mj-desm-sello'));
      b.setAttribute('aria-label', b.dataset.etiqueta);
      if (v === 'inspeccion') lista.append(b); else { const li = el('li'); li.append(b); lista.append(li); }
      return b;
    });
    cuerpo.append(lista);
    caja.append(barra.el, cuerpo, estado);
    contenedor.append(caja);

    const toqueAntes = contenedor.style.touchAction;
    contenedor.style.touchAction = 'pan-y'; // el área de los minijuegos de lienzo lo bloquea; aquí hay que poder desplazar la lista con el dedo
    let acabado = false;
    let temporizador = null;

    function pintar(inicio = false) {
      juego.elementos.forEach((e, k) => {
        const m = juego.marca(k);
        const b = botones[k];
        const acertado = m >= 1 && (v === 'inspeccion' || m === 1);
        const equivocado = v !== 'inspeccion' && m === 2;
        b.classList.toggle('hecho', acertado);
        b.classList.toggle('cierto', equivocado);
        b.disabled = m !== 0;
        let sello = '';
        if (acertado) sello = v === 'inspeccion' ? tx.entregado : v === 'resena_falsa' ? tx.marcaMentira : tx.marcaTachada;
        else if (equivocado) sello = v === 'resena_falsa' ? tx.marcaCierta : tx.marcaReal;
        b.querySelector('.mj-desm-sello').textContent = sello;
        b.setAttribute('aria-label', sello ? `${b.dataset.etiqueta}. ${sello}` : b.dataset.etiqueta);
      });
      if (pedidos) {
        const sig = juego.orden.indexOf(juego.siguiente);
        [...pedidos.children].forEach((li, i) => {
          li.classList.toggle('hecho', juego.terminado || (sig >= 0 ? i < sig : i < juego.hechos));
          li.classList.toggle('siguiente', !juego.terminado && i === sig);
        });
      }
      const n = juego.pendientes;
      const base = v === 'resena_falsa' ? tx.estado.resena_falsa(n) : v === 'reserva_fantasma' ? tx.estado.reserva_fantasma(n) : tx.estado.inspeccion(n);
      estado.textContent = `${inicio && juego.retomado ? `${tx.seguimos} ` : ''}${base}`;
      barra.fijar(juego.fraccion());
    }
    pintar(true);

    function sacudir(b) {
      b.classList.remove('sacudir');
      void b.offsetWidth; // reinicia la animación
      b.classList.add('sacudir');
    }

    function pulsar(k) {
      if (acabado) return;
      const r = juego.pulsar(k);
      if (r === 'ya') return;
      sonido?.efecto(r === 'bien' ? 'papel' : 'clic');
      if (r === 'mal') {
        const b = botones[k];
        sacudir(b);
        if (v === 'inspeccion') { // el papel se queda en su sitio para poder entregarlo luego: solo se avisa
          estado.textContent = tx.noEsEse;
          const sig = pedidos && [...pedidos.children][juego.orden.indexOf(juego.siguiente)];
          if (sig) { sig.classList.remove('sacudir'); void sig.offsetWidth; sig.classList.add('sacudir'); }
          return;
        }
      }
      pintar();
      if (r === 'mal' && v !== 'inspeccion') estado.textContent = v === 'resena_falsa' ? tx.esCierta : tx.esReal;
      if (juego.terminado) {
        acabado = true;
        estado.textContent = tx.listo;
        barra.fijar(1);
        temporizador = setTimeout(() => { temporizador = null; terminar(juego.resultado()); }, PAUSA_FINAL_MS);
      }
    }

    lista.addEventListener('click', (ev) => {
      const b = ev.target.closest('button.mj-desm-item');
      if (b && lista.contains(b)) pulsar(Number(b.dataset.k));
    });
    const teclas = crearTeclas((k) => {
      if (acabado) return;
      if (/^[1-9]$/.test(k)) {
        const i = Number(k) - 1;
        if (i < botones.length) pulsar(i);
        return;
      }
      moverFoco(botones, k);
    });

    // El tiempo de juego corre solo desde la primera pulsación.
    const parar = bucle((dt) => { if (!acabado) juego.avanzar(dt); });

    return {
      destruir() {
        acabado = true;
        parar();
        teclas.quitar();
        if (temporizador) clearTimeout(temporizador);
        contenedor.style.touchAction = toqueAntes;
      },
      /** El avance, para retomarlo si se cierra a medias (null si todavía no has empezado). */
      guardar: () => juego.guardar(),
    };
  },
};
