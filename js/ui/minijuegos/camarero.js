// Minijuego «Camarero»: llevar una bandeja con una copa en equilibrio. La copa rueda sola de un lado a otro; hay que
// inclinar la bandeja al lado contrario para mantenerla dentro de la zona verde durante unos segundos. Si se cae por
// el borde, se derrama.
// Ratón o dedo: la bandeja se inclina hacia donde está el puntero (arrastra con el dedo). Teclado: flechas ← →.
import { el, azar, limitar, bucle, crearBarra, crearTeclas } from './ayudas.js';

const DURACION = 12; // segundos que hay que aguantar
const ZONA = 0.42; // la zona verde va de −ZONA a +ZONA (el borde de la bandeja es ±1)
const PERFECTO_CON = 0.8; // «perfecto» si la copa estuvo en la zona verde al menos este tanto del tiempo
const INCLINACION_TECLAS = 0.75;

/** Un paso de la física de la copa: devuelve { b, v }. `tilt` e `impulso` van de −1 a 1. */
export function pasoCopa({ b, v }, tilt, impulso, dt) {
  let nv = v + (tilt * 2.6 + impulso * 1.25) * dt;
  nv *= Math.max(0, 1 - 2 * dt);
  return { b: b + nv * dt, v: nv };
}

export default {
  id: 'camarero',
  nombre: 'Camarero',
  icono: '🥂',
  titulo: 'El camarero lleva la bandeja',
  aviso: 'El camarero necesita ayuda',
  ayudaste: 'Ayudaste al camarero',
  instrucciones: 'Mantén la copa en la zona verde inclinando la bandeja: mueve el ratón a izquierda o derecha, o usa ← →.',
  instruccionesTactil: 'Mantén la copa en la zona verde inclinando la bandeja: arrastra el dedo a izquierda o derecha.',
  ancla: 'camarero',

  iniciar(contenedor, { terminar }) {
    const caja = el('div', 'mj-camarero');
    const barra = crearBarra();
    const pista = el('div', 'mj-equilibrio');
    const zona = el('div', 'mj-zona-segura');
    zona.style.left = `${(0.5 - ZONA / 2) * 100}%`;
    zona.style.width = `${ZONA * 100}%`;
    const bandeja = el('div', 'mj-bandeja');
    const copa = el('div', 'mj-copa', '🥂');
    pista.append(zona, bandeja, copa);
    const estado = el('p', 'mj-estado', 'Inclina la bandeja hacia el lado contrario');
    caja.append(barra.el, pista, estado);
    contenedor.append(caja);

    let b = azar(-0.15, 0.15);
    let v = 0;
    let tiltPuntero = 0;
    let onda = 0; // empuje de la «cocina» (los demás clientes, los codazos…), que cambia despacio
    let objetivoOnda = 0;
    let cambioOnda = 0;
    let t = 0;
    let enZona = 0;
    let acabado = false;
    const teclas = crearTeclas();

    const aInclinacion = (ev) => {
      const r = caja.getBoundingClientRect();
      tiltPuntero = limitar(((ev.clientX - r.left) / Math.max(1, r.width)) * 2 - 1, -1, 1);
    };
    caja.style.touchAction = 'none';
    caja.addEventListener('pointermove', aInclinacion);
    caja.addEventListener('pointerdown', aInclinacion);

    const parar = bucle((dt) => {
      if (acabado) return;
      t += dt;
      cambioOnda -= dt;
      if (cambioOnda <= 0) {
        const fuerza = 0.5 + 0.45 * Math.min(1, t / DURACION);
        objetivoOnda = azar(-1, 1) * fuerza;
        cambioOnda = azar(1, 1.9);
      }
      onda += (objetivoOnda - onda) * Math.min(1, dt * 2.2);
      const teclado = (teclas.pulsada('ArrowRight', 'd') ? 1 : 0) - (teclas.pulsada('ArrowLeft', 'a') ? 1 : 0);
      const tilt = teclado !== 0 ? teclado * INCLINACION_TECLAS : tiltPuntero;
      ({ b, v } = pasoCopa({ b, v }, tilt, onda, dt));
      const dentro = Math.abs(b) <= ZONA;
      if (dentro) enZona += dt;
      copa.style.left = `${50 + limitar(b, -1.05, 1.05) * 50}%`;
      copa.classList.toggle('fuera', !dentro);
      bandeja.style.transform = `rotate(${tilt * 7}deg)`;
      barra.fijar(t / DURACION);
      if (Math.abs(b) >= 1) {
        acabado = true;
        estado.textContent = '¡Se ha caído la copa!';
        terminar('fallo');
      } else if (t >= DURACION) {
        acabado = true;
        estado.textContent = '¡Servido!';
        terminar(enZona / DURACION >= PERFECTO_CON ? 'perfecto' : 'bien');
      }
    });

    return { destruir() { parar(); teclas.quitar(); } };
  },
};
