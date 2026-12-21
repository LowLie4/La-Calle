// Minijuego «Sartén»: se está quemando una sartén y hay que apagar las llamas pulsando rápido antes de que
// el fuego llegue al máximo. Ratón o dedo: pulsar el botón muchas veces. Teclado: pulsar Espacio o Intro una y otra vez.
import { el, limitar, bucle, crearBarra, crearTeclas } from './ayudas.js';

const FUEGO_INICIAL = 0.55;
const CRECE = 0.15; // fuego por segundo al principio
const CRECE_EXTRA = 0.012; // y se suma por cada segundo que pasa (el fuego se va a más)
const POR_PULSACION = 0.075; // lo que baja el fuego con cada pulsación
const PERFECTO_EN = 6; // «perfecto» si se apaga en menos de estos segundos
const LIMITE = 15; // segundos: pasado este tiempo, se da por perdida la sartén

/** Fuego tras `dt` segundos sin pulsar, llevando `t` segundos de juego. */
export function crecerFuego(fuego, t, dt) {
  return fuego + (CRECE + CRECE_EXTRA * t) * dt;
}

export default {
  id: 'sarten',
  nombre: 'Sartén',
  icono: '🧯',
  titulo: '¡Se quema una sartén!',
  aviso: '¡Se quema una sartén!',
  ayudaste: 'Apagaste una sartén en llamas',
  instrucciones: 'Pulsa el extintor lo más rápido que puedas hasta apagar las llamas: clic, Espacio o Intro.',
  instruccionesTactil: 'Toca el extintor lo más rápido que puedas hasta apagar las llamas.',
  ancla: 'fogon',

  iniciar(contenedor, { terminar }) {
    const caja = el('div', 'mj-sarten');
    const llamas = el('div', 'mj-llamas', '🔥');
    const sarten = el('div', 'mj-sarten-icono', '🍳');
    const barra = crearBarra('mj-fuego');
    const estado = el('p', 'mj-estado', '¡Rápido!');
    const boton = el('button', 'boton principal mj-grande mj-extintor', '🧯 ¡Apagar!');
    boton.type = 'button';
    caja.append(llamas, sarten, barra.el, estado, boton);
    contenedor.append(caja);

    let fuego = FUEGO_INICIAL;
    let t = 0;
    let acabado = false;

    // Se apaga en el instante en que la pulsación deja el fuego a cero. Antes se comprobaba en el siguiente
    // fotograma, después de sumarle el crecimiento: el fuego nunca llegaba a 0 y la barra se quedaba a un punto.
    function apagar() {
      acabado = true;
      barra.fijar(0);
      llamas.style.opacity = '0';
      estado.textContent = '¡Apagado! 💨';
      terminar(t < PERFECTO_EN ? 'perfecto' : 'bien');
    }

    function golpe() {
      if (acabado) return;
      fuego -= POR_PULSACION;
      boton.classList.remove('pulsado');
      void boton.offsetWidth; // reinicia la animación del botón
      boton.classList.add('pulsado');
      if (fuego <= 0) apagar();
    }
    boton.addEventListener('pointerdown', (ev) => { ev.preventDefault(); golpe(); });
    boton.addEventListener('click', (ev) => { if (ev.detail === 0) golpe(); }); // el clic de teclado (Espacio con el foco en el botón)
    const teclas = crearTeclas((k) => { if (k === ' ' || k === 'Enter') golpe(); });

    const parar = bucle((dt) => {
      if (acabado) return;
      t += dt;
      fuego = crecerFuego(fuego, t, dt);
      const f = limitar(fuego, 0, 1);
      barra.fijar(f);
      llamas.style.fontSize = `${2 + f * 4.5}rem`;
      llamas.style.opacity = String(0.35 + f * 0.65);
      if (fuego >= 1 || t >= LIMITE) {
        acabado = true;
        estado.textContent = '¡Se ha extendido el fuego!';
        terminar('fallo');
      }
    });

    return { destruir() { parar(); teclas.quitar(); } };
  },
};
