// Minijuego «Reponer» (comercio): llega una remesa de productos y hay que dejar cada uno en la balda de su sección antes de que se
// acabe el tiempo. Cada balda lleva número, símbolo, nombre y color (no hace falta distinguir colores).
// Ratón o dedo: pulsar la balda. Teclado: 1–4 colocan en esa balda; flechas (o WASD) mueven la selección y Espacio o Intro colocan.
// La lógica (baldas, remesa, tiempo, fallos y resultado) está en reponerLogica.js, sin DOM y con tests.
import { el, bucle, crearBarra, crearTeclas } from './ayudas.js';
import { moverFoco } from './arreglos/foco.js';
import { crearJuego, DIFICULTAD } from './reponerLogica.js';

const TECLAS_FLECHA = { ArrowLeft: 'ArrowLeft', ArrowUp: 'ArrowLeft', a: 'ArrowLeft', w: 'ArrowLeft', ArrowRight: 'ArrowRight', ArrowDown: 'ArrowRight', d: 'ArrowRight', s: 'ArrowRight' };

export default {
  id: 'reponer',
  nombre: 'Reponer',
  icono: '🥫',
  titulo: 'Hay que reponer las baldas',
  aviso: 'Ha llegado género por reponer',
  ayudaste: 'Repusiste las baldas',
  instrucciones: 'Deja cada producto en la balda de su sección antes de que se acabe el tiempo: pulsa la balda, o usa las teclas 1–4 (o las flechas y Espacio).',
  instruccionesTactil: 'Deja cada producto en la balda de su sección antes de que se acabe el tiempo: toca la balda.',
  ancla: 'estanteria',

  iniciar(contenedor, { terminar, sonido = null, semilla = null }) {
    const juego = crearJuego({ semilla: semilla ?? Math.floor(Math.random() * 4294967296) });
    const caja = el('div', 'mj-reponer');
    const barra = crearBarra();
    const reloj = el('p', 'mj-estado mj-reloj');
    const carro = el('div', 'mj-carro-productos');
    const mano = el('div', 'mj-producto-actual');
    const icono = el('span', 'mj-producto-icono');
    icono.setAttribute('aria-hidden', 'true');
    const nombre = el('b', 'mj-producto-nombre');
    mano.append(icono, nombre);
    const siguientes = el('div', 'mj-siguientes');
    carro.append(el('span', 'mj-carro-etiqueta', '🛒 Llevas:'), mano, siguientes);
    const estante = el('div', 'mj-baldas');
    estante.setAttribute('role', 'group');
    estante.setAttribute('aria-label', 'Baldas de la tienda');
    const estado = el('p', 'mj-estado', 'Pulsa la balda donde va el producto.');
    estado.setAttribute('aria-live', 'polite');

    const botones = juego.baldas.map((b, k) => {
      const boton = el('button', 'boton secundario mj-balda');
      boton.type = 'button';
      boton.style.setProperty('--balda', b.color);
      boton.title = `${b.nombre} (tecla ${k + 1})`;
      boton.setAttribute('aria-label', `Balda ${k + 1}: ${b.nombre}, símbolo ${b.simbolo}`);
      const num = el('span', 'mj-num', String(k + 1));
      const simbolo = el('span', 'mj-balda-simbolo', b.simbolo);
      const ic = el('span', 'mj-balda-icono', b.icono);
      const nom = el('span', 'mj-balda-nombre', b.nombre);
      const huecos = el('span', 'mj-balda-huecos');
      boton.append(num, simbolo, ic, nom, huecos);
      boton.addEventListener('click', () => colocar(k));
      estante.append(boton);
      return { boton, huecos };
    });
    caja.append(barra.el, reloj, carro, estante, estado);
    contenedor.append(caja);

    const porBalda = DIFICULTAD.productos / DIFICULTAD.baldas;
    let seleccion = 0;
    let acabado = false;

    function pintarHuecos() {
      botones.forEach((b, k) => { b.huecos.textContent = '●'.repeat(juego.colocados[k]) + '○'.repeat(Math.max(0, porBalda - juego.colocados[k])); });
    }
    let pintado = -1; // productos colocados la última vez que se dibujó la remesa (el resto se redibuja en cada fotograma)
    function pintar() {
      if (pintado !== juego.hechos) {
        pintado = juego.hechos;
        const p = juego.actual;
        icono.textContent = p ? p.icono : '✔';
        nombre.textContent = p ? p.nombre : '¡Todo colocado!';
        siguientes.replaceChildren(...juego.siguientes.map((s) => el('span', 'mj-siguiente', s.icono)));
        siguientes.hidden = juego.siguientes.length === 0;
        pintarHuecos();
      }
      reloj.textContent = `⏱ ${Math.ceil(juego.tiempo)} s · Colocados ${juego.hechos}/${juego.total}`;
      barra.fijar(juego.fraccionTiempo);
    }
    pintar();

    function sacudir(nodo) {
      nodo.classList.remove('sacudir');
      void nodo.offsetWidth; // reinicia la animación
      nodo.classList.add('sacudir');
    }

    function comprobarFin() {
      if (acabado || !juego.terminado) return;
      acabado = true;
      const r = juego.resultado();
      estado.textContent = r === 'fallo' ? '¡Se acabó el tiempo!' : '¡Baldas repuestas! 📦';
      terminar(r);
    }

    function colocar(k) {
      if (acabado) return;
      const r = juego.colocar(k);
      if (r === 'bien') {
        sonido?.efecto('estante');
        estado.textContent = '¡En su sitio!';
      } else if (r === 'mal') {
        sonido?.efecto('error');
        sacudir(botones[k].boton);
        sacudir(mano);
        estado.textContent = `Ahí no va: vuelve al carro (−${DIFICULTAD.penalizacion.toString().replace('.', ',')} s).`;
      }
      pintar();
      comprobarFin();
    }

    const teclas = crearTeclas((tecla) => {
      const n = Number(tecla);
      if (Number.isInteger(n) && n >= 1 && n <= botones.length) { seleccion = n - 1; botones[seleccion].boton.focus({ preventScroll: true }); colocar(seleccion); return; }
      const flecha = TECLAS_FLECHA[tecla];
      if (flecha) {
        moverFoco(botones.map((b) => b.boton), flecha);
        const i = botones.findIndex((b) => b.boton === document.activeElement);
        if (i >= 0) seleccion = i;
        return;
      }
      if (tecla === ' ' || tecla === 'Enter') colocar(seleccion); // con el foco en una balda, Espacio e Intro los atiende el propio botón
    });
    caja.addEventListener('focusin', (ev) => {
      const i = botones.findIndex((b) => b.boton === ev.target);
      if (i >= 0) seleccion = i;
    });

    const parar = bucle((dt) => {
      if (acabado) return;
      juego.avanzar(dt);
      pintar();
      comprobarFin();
    });

    return { destruir() { parar(); teclas.quitar(); } };
  },
};
