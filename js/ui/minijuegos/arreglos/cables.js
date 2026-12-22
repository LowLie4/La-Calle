// Minijuego de arreglo «Cables» (docs/sabotaje.md, 6.4): unir los cuatro cables de colores con su toma para recuperar la luz tras el
// apagón (variante `apagon`), o bajar los cuatro mandos del altavoz en el orden en que suenan (variante `ruido`). No paga dinero, no
// tiene límite de tiempo y no se puede fallar: lo abre `controlador.abrirArreglo(...)`.
//
// Es de botones, así que sirve con ratón, dedo o teclado: Tab y Espacio o Intro; las flechas mueven el foco; las teclas 1 a 4
// cogen el cable (o el mando) con ese número y A a D eligen la toma. Cada color lleva además un símbolo, para quien no los
// distingue. Cerrar a medias guarda el avance (`guardar`). La lógica está en cablesLogica.js, sin DOM y con tests.
import { T } from '../../../textos.js';
import { el, bucle, crearBarra, crearTeclas } from '../ayudas.js';
import { crearJuego, DIFICULTAD as D, CABLES } from './cablesLogica.js';
import { moverFoco } from './foco.js';

const tx = T.sabotaje.cables;
const PAUSA_FINAL_MS = 500;
const LETRAS = ['A', 'B', 'C', 'D'];

export default {
  id: 'cables',
  nombre: 'Cables',
  icono: '💡',
  titulo: tx.titulo.apagon,
  instrucciones: tx.instrucciones.apagon,
  instruccionesTactil: tx.instruccionesTactil.apagon,
  variantes: {
    apagon: { icono: '💡', titulo: tx.titulo.apagon, instrucciones: tx.instrucciones.apagon, instruccionesTactil: tx.instruccionesTactil.apagon },
    ruido: { icono: '📢', titulo: tx.titulo.ruido, instrucciones: tx.instrucciones.ruido, instruccionesTactil: tx.instruccionesTactil.ruido },
  },

  /**
   * contenedor: el área del diálogo. opciones: { terminar('bien' | 'perfecto'), tactil, variante, semilla, progreso (lo guardado),
   * sonido }. Devuelve { destruir(), guardar() → avance o null }.
   */
  iniciar(contenedor, { terminar, tactil = false, variante = 'apagon', semilla = 0, progreso = null, sonido = null } = {}) {
    void tactil;
    const juego = crearJuego({ variante, semilla, progreso });
    const ruido = juego.variante === 'ruido';
    const caja = el('div', `mj-cables mj-cables-${juego.variante}`);
    const barra = crearBarra();
    const estado = el('p', 'mj-estado');
    estado.setAttribute('role', 'status');
    const zona = el('div', ruido ? 'mj-mandos' : 'mj-conexiones');
    caja.append(barra.el, zona, estado);
    contenedor.append(caja);
    const toqueAntes = contenedor.style.touchAction;
    contenedor.style.touchAction = 'pan-y'; // el área de los minijuegos de lienzo lo bloquea; aquí hay que poder desplazar con el dedo

    let acabado = false;
    const temporizadores = new Set();
    const despues = (ms, f) => { const id = setTimeout(() => { temporizadores.delete(id); f(); }, ms); temporizadores.add(id); return id; };

    // ----- Construcción -----
    const pieza = (k, clase) => {
      const c = CABLES[k];
      const b = el('button', `mj-cable ${clase}`);
      b.type = 'button';
      b.style.setProperty('--cable', c.color);
      return b;
    };

    let cablesEl = [];
    let tomasEl = [];
    let mandosEl = [];
    let oirEl = null;
    let escuchando = false;

    if (!ruido) {
      const izq = el('div', 'mj-columna');
      izq.append(el('h3', '', tx.cables));
      const der = el('div', 'mj-columna');
      der.append(el('h3', '', tx.tomas));
      cablesEl = CABLES.map((c, k) => {
        const b = pieza(k, 'mj-enchufe');
        b.append(el('span', 'mj-num', String(k + 1)), el('span', 'mj-simbolo', c.simbolo), el('span', 'mj-nombre', c.nombre));
        b.dataset.k = String(k);
        b.dataset.etiqueta = tx.etiquetaCable(k + 1, c.nombre, c.simbolo);
        b.append(el('span', 'mj-sello'));
        izq.append(b);
        return b;
      });
      tomasEl = juego.tomas.map((k, j) => {
        const c = CABLES[k];
        const b = pieza(k, 'mj-toma');
        b.append(el('span', 'mj-num', LETRAS[j]), el('span', 'mj-simbolo', c.simbolo), el('span', 'mj-nombre', c.nombre));
        b.dataset.j = String(j);
        b.dataset.etiqueta = tx.etiquetaToma(LETRAS[j], c.nombre, c.simbolo);
        b.append(el('span', 'mj-sello'));
        der.append(b);
        return b;
      });
      zona.append(izq, el('div', 'mj-flecha', '➜'), der);
    } else {
      const fila = el('div', 'mj-fila-mandos');
      mandosEl = CABLES.map((c, k) => {
        const b = pieza(k, 'mj-mando');
        const pista = el('span', 'mj-ranura');
        pista.append(el('span', 'mj-perilla'));
        b.append(pista, el('span', 'mj-num', String(k + 1)), el('span', 'mj-simbolo', c.simbolo));
        b.dataset.k = String(k);
        b.dataset.etiqueta = tx.etiquetaMando(k + 1, c.nombre, c.simbolo);
        b.append(el('span', 'mj-sello'));
        fila.append(b);
        return b;
      });
      oirEl = el('button', 'boton secundario mj-oir', tx.volverAOir);
      oirEl.type = 'button';
      zona.append(el('p', 'mj-altavoz', '📢'), fila, oirEl);
    }

    // ----- Pintado -----
    function pintar(inicio = false) {
      if (ruido) {
        mandosEl.forEach((b, k) => {
          const bajado = juego.bajado(k);
          b.classList.toggle('bajado', bajado);
          b.querySelector('.mj-sello').textContent = bajado ? '✔' : '';
          b.setAttribute('aria-label', bajado ? `${b.dataset.etiqueta}. ${tx.bajado}` : b.dataset.etiqueta);
        });
        const n = juego.pendientes;
        estado.textContent = `${inicio && juego.retomado ? `${tx.seguimos} ` : ''}${escuchando ? tx.escucha : tx.tuTurno(n)}`;
      } else {
        const elegido = juego.elegido;
        cablesEl.forEach((b, k) => {
          const hecho = juego.conectado(k);
          b.classList.toggle('conectado', hecho);
          b.classList.toggle('elegido', k === elegido);
          b.disabled = hecho;
          b.querySelector('.mj-sello').textContent = hecho ? `✔ ${LETRAS[juego.tomas.indexOf(k)]}` : k === elegido ? '👆' : '';
          b.setAttribute('aria-label', hecho ? `${b.dataset.etiqueta}. ${tx.conectado(LETRAS[juego.tomas.indexOf(k)])}` : k === elegido ? `${b.dataset.etiqueta}. ${tx.cogido}` : b.dataset.etiqueta);
        });
        tomasEl.forEach((b, j) => {
          const hecho = juego.conectado(juego.tomas[j]);
          b.classList.toggle('conectado', hecho);
          b.disabled = hecho;
          b.querySelector('.mj-sello').textContent = hecho ? '✔' : '';
          b.setAttribute('aria-label', hecho ? `${b.dataset.etiqueta}. ${tx.ocupada}` : b.dataset.etiqueta);
        });
        const n = juego.pendientes;
        estado.textContent = `${inicio && juego.retomado ? `${tx.seguimos} ` : ''}${elegido >= 0 ? tx.eligeToma(CABLES[elegido].nombre) : tx.eligeCable(n)}`;
      }
      barra.fijar(juego.fraccion());
    }

    function sacudir(b) {
      b.classList.remove('sacudir');
      void b.offsetWidth; // reinicia la animación
      b.classList.add('sacudir');
    }

    // ----- Reproducir la secuencia del altavoz -----
    function reproducir(espera = 400) {
      if (!ruido || acabado) return;
      escuchando = true;
      pintar();
      let ms = espera;
      for (const k of juego.secuencia) {
        despues(ms, () => {
          if (acabado) return;
          mandosEl[k].classList.add('suena');
          sonido?.efecto(`mando${k + 1}`);
        });
        despues(ms + D.pasoSecuencia * 1000 * 0.8, () => mandosEl[k].classList.remove('suena'));
        ms += D.pasoSecuencia * 1000;
      }
      despues(ms + 150, () => { escuchando = false; if (!acabado) pintar(); });
    }

    function terminarSi() {
      if (!juego.terminado) return false;
      acabado = true;
      barra.fijar(1);
      estado.textContent = tx.listo;
      despues(PAUSA_FINAL_MS, () => terminar(juego.resultado()));
      return true;
    }

    // ----- Entrada -----
    function pulsarCable(k) {
      if (acabado) return;
      const r = juego.elegirCable(k);
      if (r === 'ya') return;
      sonido?.efecto('clic');
      pintar();
    }
    function pulsarToma(j) {
      if (acabado) return;
      const r = juego.elegirToma(j);
      if (r === 'ya') return;
      if (r === 'nada') { estado.textContent = tx.primeroCable; sacudir(tomasEl[j]); return; }
      if (r === 'bien') {
        sonido?.efecto('enchufe');
        pintar();
        terminarSi();
        return;
      }
      sonido?.efecto('clic'); // 'mal': el cable se suelta
      sacudir(tomasEl[j]);
      pintar();
      estado.textContent = tx.noEncaja;
    }
    function pulsarMando(k) {
      if (acabado || escuchando) return;
      const r = juego.pulsarMando(k);
      if (r === 'ya') return;
      sonido?.efecto(`mando${k + 1}`);
      if (r === 'bien') {
        pintar();
        terminarSi();
        return;
      }
      sacudir(mandosEl[k]); // 'mal': los mandos vuelven a subir y se vuelve a oír
      pintar();
      estado.textContent = tx.empiezaOtraVez;
      reproducir(900);
    }

    zona.addEventListener('click', (ev) => {
      const b = ev.target.closest('button');
      if (!b || !zona.contains(b) || acabado) return;
      if (b === oirEl) { if (!escuchando) reproducir(150); return; }
      if (b.classList.contains('mj-enchufe')) pulsarCable(Number(b.dataset.k));
      else if (b.classList.contains('mj-toma')) pulsarToma(Number(b.dataset.j));
      else if (b.classList.contains('mj-mando')) pulsarMando(Number(b.dataset.k));
    });
    const botonesDeFoco = () => (ruido ? [...mandosEl, oirEl] : [...cablesEl, ...tomasEl]);
    const teclas = crearTeclas((k) => {
      if (acabado) return;
      if (/^[1-4]$/.test(k)) {
        if (ruido) pulsarMando(Number(k) - 1); else pulsarCable(Number(k) - 1);
        return;
      }
      if (!ruido && /^[a-d]$/.test(k)) { pulsarToma(k.charCodeAt(0) - 97); return; }
      moverFoco(botonesDeFoco(), k);
    });

    pintar(true);
    if (ruido) reproducir(500);
    // El tiempo de juego corre solo desde la primera pulsación.
    const parar = bucle((dt) => { if (!acabado) juego.avanzar(dt); });

    return {
      destruir() {
        acabado = true;
        parar();
        teclas.quitar();
        for (const id of temporizadores) clearTimeout(id);
        temporizadores.clear();
        contenedor.style.touchAction = toqueAntes;
      },
      /** El avance, para retomarlo si se cierra a medias (null si todavía no has empezado). */
      guardar: () => juego.guardar(),
    };
  },
};
