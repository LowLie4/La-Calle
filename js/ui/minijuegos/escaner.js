// Minijuego «Escáner» (comercio): la cinta de la caja lleva los artículos hacia la derecha y hay que pasar el código de cada uno por
// la zona verde del lector, UNA vez. Pulsar con la zona vacía, repetir un artículo o dejar pasar uno son fallos.
// Ratón o dedo: el botón «Escanear» (o tocar la cinta). Teclado: Espacio o Intro.
// La lógica (cinta, artículos, zona, fallos y resultado) está en escanerLogica.js, sin DOM y con tests.
import { el, bucle, crearTeclas } from './ayudas.js';
import { crearJuego } from './escanerLogica.js';

export default {
  id: 'escaner',
  nombre: 'Escáner',
  icono: '📟',
  titulo: 'Hay cola en la caja',
  aviso: 'Hay cola en la caja',
  ayudaste: 'Pasaste la compra por el escáner',
  instrucciones: 'Pulsa «Escanear» (o Espacio) justo cuando el código de un artículo esté en la zona verde. Una vez por artículo: si repites o te pasas, es un fallo.',
  instruccionesTactil: 'Toca «Escanear» justo cuando el código de un artículo esté en la zona verde. Una vez por artículo: si repites o te pasas, es un fallo.',
  ancla: 'caja',

  iniciar(contenedor, { terminar, tactil = false, sonido = null, semilla = null }) {
    const juego = crearJuego({ semilla: semilla ?? Math.floor(Math.random() * 4294967296), tactil });
    const caja = el('div', 'mj-escaner');
    const marcador = el('p', 'mj-estado mj-marcador');
    const cinta = el('div', 'mj-cinta');
    cinta.setAttribute('role', 'img');
    cinta.setAttribute('aria-label', 'Cinta de la caja con la zona verde del lector');
    const zona = el('div', 'mj-zona-lector');
    zona.style.left = `${juego.zona.desde * 100}%`;
    zona.style.width = `${(juego.zona.hasta - juego.zona.desde) * 100}%`;
    zona.append(el('span', 'mj-zona-etiqueta', '✓ Lector'));
    cinta.append(zona);
    const nodos = juego.articulos.map((a) => {
      const n = el('div', 'mj-articulo');
      n.hidden = true;
      const ic = el('span', 'mj-articulo-icono', a.icono);
      ic.setAttribute('aria-hidden', 'true');
      const codigo = el('span', 'mj-codigo');
      codigo.setAttribute('aria-hidden', 'true');
      const digitos = el('span', 'mj-digitos', a.codigo.replace(/(\d{4})(\d{4})/, '$1 $2'));
      const sello = el('span', 'mj-sello-articulo');
      n.append(ic, codigo, digitos, sello);
      cinta.append(n);
      return { n, sello, estado: '' };
    });
    const boton = el('button', 'boton principal mj-grande mj-escanear', '📟 Escanear');
    boton.type = 'button';
    const estado = el('p', 'mj-estado', 'Espera al primer artículo…');
    estado.setAttribute('aria-live', 'polite');
    caja.append(marcador, cinta, boton, estado);
    contenedor.append(caja);

    let acabado = false;
    let fallosVistos = 0;

    function pintarMarcador() {
      const mal = '✖'.repeat(juego.fallos) + '▫'.repeat(Math.max(0, juego.maxFallos + 1 - juego.fallos));
      marcador.textContent = `Escaneados ${juego.escaneados}/${juego.total} · Fallos ${mal}`;
    }

    function pintar() {
      juego.articulos.forEach((a, k) => {
        const { n, sello } = nodos[k];
        const visible = a.x >= -0.1 && a.x <= 1.1;
        if (n.hidden === visible) n.hidden = !visible;
        if (!visible) return;
        n.style.left = `${a.x * 100}%`;
        const e = a.escaneado ? 'escaneado' : a.perdido ? 'perdido' : (a.x >= juego.zona.desde && a.x <= juego.zona.hasta ? 'enzona' : '');
        if (e !== nodos[k].estado) {
          nodos[k].estado = e;
          n.className = `mj-articulo${e ? ` ${e}` : ''}`;
          sello.textContent = e === 'escaneado' ? '✔' : e === 'perdido' ? '✖' : e === 'enzona' ? '▼' : '';
        }
      });
      pintarMarcador();
    }
    pintar();

    function comprobarFin() {
      if (acabado || !juego.terminado) return;
      acabado = true;
      const r = juego.resultado();
      estado.textContent = r === 'fallo' ? '¡Demasiados fallos: la cola se queja!' : '¡Compra pasada! 🧾';
      terminar(r);
    }

    function avisarFallo() {
      if (juego.fallos > fallosVistos) {
        fallosVistos = juego.fallos;
        sonido?.efecto('error');
        cinta.classList.remove('sacudir');
        void cinta.offsetWidth;
        cinta.classList.add('sacudir');
      }
    }

    function escanear() {
      if (acabado) return;
      const r = juego.escanear();
      if (r === 'ok') { sonido?.efecto('pitido'); estado.textContent = '¡Pip! Código leído.'; }
      else if (r === 'repetido') estado.textContent = 'Ese ya lo has escaneado.';
      else if (r === 'vacio') estado.textContent = 'No hay ningún código en la zona verde.';
      avisarFallo();
      pintar();
      comprobarFin();
    }
    boton.addEventListener('pointerdown', (ev) => { ev.preventDefault(); escanear(); });
    boton.addEventListener('click', (ev) => { if (ev.detail === 0) escanear(); }); // el clic de teclado (Espacio con el foco en el botón)
    cinta.addEventListener('pointerdown', (ev) => { ev.preventDefault(); escanear(); });
    const teclas = crearTeclas((k) => { if (k === ' ' || k === 'Enter') escanear(); }); // con el foco en el botón los atiende él

    const parar = bucle((dt) => {
      if (acabado) return;
      juego.avanzar(dt);
      if (juego.fallos > fallosVistos) { estado.textContent = 'Se te ha colado un artículo sin escanear.'; avisarFallo(); }
      pintar();
      comprobarFin();
    });

    return { destruir() { parar(); teclas.quitar(); } };
  },
};
