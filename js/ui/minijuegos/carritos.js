// Minijuego «Carritos» (comercio): los carros están sueltos por el aparcamiento y hay que empujarlos hasta la fila de la derecha, donde
// encajan uno detrás de otro (los huecos marcados con ▭). El empleado empuja el carro que tiene delante si detrás hay sitio. Con un
// carro atascado, «Deshacer» o «Reiniciar».
// Ratón o dedo: los botones de dirección, o tocar una casilla pegada al empleado. Teclado: flechas o WASD mueven (mantenido, repite);
// Retroceso o Z deshacen; R reinicia.
// La lógica (aparcamiento resoluble, empujes, deshacer, tiempo y resultado) está en carritosLogica.js, sin DOM y con tests.
import { el, bucle, crearBarra, crearTeclas } from './ayudas.js';
import { crearJuego, DIRECCIONES, DIFICULTAD } from './carritosLogica.js';

const TECLAS_DIR = [['ArrowUp', 'w'], ['ArrowRight', 'd'], ['ArrowDown', 's'], ['ArrowLeft', 'a']];

export default {
  id: 'carritos',
  nombre: 'Carritos',
  icono: '🛒',
  titulo: 'Los carros están por todo el aparcamiento',
  aviso: 'Hay carros sueltos en el aparcamiento',
  ayudaste: 'Recogiste los carros del aparcamiento',
  instrucciones: 'Empuja los carros hasta la fila de la derecha (los huecos ▭) con las flechas o WASD. Si uno se atasca, «Deshacer» (Retroceso) o «Reiniciar» (R).',
  instruccionesTactil: 'Empuja los carros hasta la fila de la derecha (los huecos ▭) con los botones de dirección. Si uno se atasca, «Deshacer» o «Reiniciar».',
  ancla: 'entrada',

  iniciar(contenedor, { terminar, sonido = null, semilla = null }) {
    const juego = crearJuego({ semilla: semilla ?? Math.floor(Math.random() * 4294967296) });
    const caja = el('div', 'mj-carritos');
    const barra = crearBarra();
    const marcador = el('p', 'mj-estado mj-marcador');
    const rejilla = el('div', 'mj-aparcamiento');
    rejilla.style.setProperty('--columnas', String(juego.ancho));
    rejilla.setAttribute('role', 'img');
    rejilla.setAttribute('aria-label', 'Aparcamiento: empuja los carros hasta la fila de huecos de la derecha');
    const celdas = [];
    for (let y = 0; y < juego.alto; y++) {
      for (let x = 0; x < juego.ancho; x++) {
        const c = el('div', 'mj-celda');
        c.dataset.x = String(x);
        c.dataset.y = String(y);
        if (juego.esHueco(x, y)) c.classList.add('hueco');
        if (juego.esObstaculo(x, y)) { c.classList.add('obstaculo'); c.textContent = (x + y) % 2 ? '🌳' : '🚧'; }
        celdas.push(c);
        rejilla.append(c);
      }
    }
    const mando = el('div', 'mj-mando-direccion');
    mando.setAttribute('role', 'group');
    mando.setAttribute('aria-label', 'Mover al empleado');
    const botonesDir = DIRECCIONES.map((d, i) => {
      const b = el('button', 'boton secundario mj-direccion', d.flecha);
      b.type = 'button';
      b.dataset.d = String(i);
      b.title = `Mover ${d.nombre}`;
      b.setAttribute('aria-label', `Mover ${d.nombre}`);
      b.addEventListener('click', () => paso(i));
      return b;
    });
    const [arriba, derecha, abajo, izquierda] = botonesDir;
    arriba.classList.add('arriba'); izquierda.classList.add('izquierda'); abajo.classList.add('abajo'); derecha.classList.add('derecha');
    mando.append(arriba, izquierda, abajo, derecha);
    const deshacer = el('button', 'boton secundario', '↩ Deshacer');
    deshacer.type = 'button';
    const reiniciar = el('button', 'boton secundario', '↺ Reiniciar');
    reiniciar.type = 'button';
    const acciones = el('div', 'mj-acciones');
    acciones.append(deshacer, reiniciar);
    const estado = el('p', 'mj-estado', 'Empuja los carros hasta los huecos de la derecha.');
    estado.setAttribute('aria-live', 'polite');
    caja.append(barra.el, marcador, rejilla, mando, acciones, estado);
    contenedor.append(caja);

    let acabado = false;
    let encajadosVistos = juego.encajados;

    function pintar() {
      const jug = juego.jugador;
      celdas.forEach((c, i) => {
        const x = i % juego.ancho;
        const y = Math.floor(i / juego.ancho);
        if (juego.esObstaculo(x, y)) return;
        const carro = juego.carroEn(x, y) >= 0;
        const yo = jug.x === x && jug.y === y;
        const hueco = juego.esHueco(x, y);
        let texto = '';
        if (yo) texto = '👷';
        else if (carro) texto = hueco ? '🛒✔' : '🛒';
        else if (hueco) texto = '▭';
        const clase = `mj-celda${hueco ? ' hueco' : ''}${carro ? ' carro' : ''}${carro && hueco ? ' encajado' : ''}${yo ? ' yo' : ''}`;
        if (c.className !== clase) c.className = clase;
        if (c.textContent !== texto) c.textContent = texto;
      });
      marcador.textContent = `Encajados ${juego.encajados}/${juego.total} · Pasos ${juego.pasos} · ⏱ ${Math.ceil(juego.tiempo)} s`;
      barra.fijar(juego.fraccionTiempo);
    }
    pintar();

    function comprobarFin() {
      if (acabado || !juego.terminado) return;
      acabado = true;
      const r = juego.resultado();
      estado.textContent = r === 'fallo' ? '¡Se acabó el tiempo!' : '¡Todos los carros encajados! 🛒';
      terminar(r);
    }

    function paso(d) {
      if (acabado) return;
      const r = juego.mover(d);
      if (r === 'empuja') {
        sonido?.efecto(juego.encajados > encajadosVistos ? 'encaje' : 'colocar');
        estado.textContent = '';
      } else if (r === 'bloqueado') {
        sonido?.efecto('clic');
        estado.textContent = 'Por ahí no se puede (borde, obstáculo u otro carro detrás).';
        rejilla.classList.remove('sacudir');
        void rejilla.offsetWidth;
        rejilla.classList.add('sacudir');
      } else if (r === 'mueve') estado.textContent = '';
      encajadosVistos = juego.encajados;
      pintar();
      comprobarFin();
    }
    const alDeshacer = () => { if (!acabado && juego.deshacer()) { encajadosVistos = juego.encajados; sonido?.efecto('clic'); pintar(); } };
    const alReiniciar = () => { if (!acabado && juego.reiniciar()) { encajadosVistos = juego.encajados; sonido?.efecto('clic'); estado.textContent = 'Todo como al principio.'; pintar(); } };
    deshacer.addEventListener('click', alDeshacer);
    reiniciar.addEventListener('click', alReiniciar);

    // Tocar una casilla pegada al empleado mueve hacia ella.
    rejilla.addEventListener('pointerdown', (ev) => {
      const c = ev.target instanceof Element ? ev.target.closest('.mj-celda') : null;
      if (!c) return;
      const dx = Number(c.dataset.x) - juego.jugador.x;
      const dy = Number(c.dataset.y) - juego.jugador.y;
      const d = DIRECCIONES.findIndex((q) => q.dx === dx && q.dy === dy);
      if (d >= 0) { ev.preventDefault(); paso(d); }
    });

    // Teclado: un paso al pulsar y, si se mantiene, repite.
    let retenida = -1;
    let esperaRepetir = 0;
    const teclas = crearTeclas((k) => {
      const d = TECLAS_DIR.findIndex((par) => par.includes(k));
      if (d >= 0) { retenida = d; esperaRepetir = DIFICULTAD.repeticion[0]; paso(d); return; }
      if (k === 'Backspace' || k === 'z') alDeshacer();
      else if (k === 'r') alReiniciar();
    });

    const parar = bucle((dt) => {
      if (acabado) return;
      if (retenida >= 0) {
        if (!teclas.pulsada(...TECLAS_DIR[retenida])) retenida = -1;
        else {
          esperaRepetir -= dt;
          if (esperaRepetir <= 0) { esperaRepetir += DIFICULTAD.repeticion[1]; paso(retenida); }
        }
      }
      juego.avanzar(dt);
      marcador.textContent = `Encajados ${juego.encajados}/${juego.total} · Pasos ${juego.pasos} · ⏱ ${Math.ceil(juego.tiempo)} s`;
      barra.fijar(juego.fraccionTiempo);
      comprobarFin();
    });

    return { destruir() { parar(); teclas.quitar(); } };
  },
};
