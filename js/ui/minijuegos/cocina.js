// Minijuego «Cocina»: dar la vuelta a la comida en el momento justo. Una barra con una zona verde (justo) y una
// amarilla (casi); el cursor va y viene. Tres vueltas; cada vez la zona se estrecha y el cursor corre más.
// Ratón o dedo: pulsar el botón. Teclado: Espacio o Intro.
import { el, azar, bucle, crearTeclas } from './ayudas.js';

const RONDAS = 3;
const VERDE = [0.11, 0.085, 0.065]; // mitad del ancho de la zona verde en cada vuelta (fracción de la barra)
const VELOCIDAD = [0.75, 0.95, 1.2]; // barras por segundo
const PAUSA = 0.8; // segundos de pausa para ver el resultado de cada vuelta
const COMIDA = ['🍳', '🥞', '🥘'];

/** Puntos de una vuelta: 2 si el cursor está en la zona verde, 1 en la amarilla y 0 (comida quemada) fuera. */
export function puntosDeVuelta(posicion, centro, mitadVerde) {
  const d = Math.abs(posicion - centro);
  if (d <= mitadVerde) return 2;
  return d <= mitadVerde * 1.9 ? 1 : 0;
}

/** Resultado final: «perfecto» con las tres vueltas justas, «fallo» con dos quemadas y «bien» en los demás casos. */
export function resultadoCocina(puntos) {
  const quemadas = puntos.filter((p) => p === 0).length;
  if (quemadas >= 2) return 'fallo';
  return puntos.every((p) => p === 2) ? 'perfecto' : 'bien';
}

export default {
  id: 'cocina',
  nombre: 'Cocina',
  icono: '🥘',
  titulo: 'El cocinero necesita una mano',
  aviso: 'El cocinero necesita ayuda',
  ayudaste: 'Ayudaste al cocinero',
  instrucciones: 'Da la vuelta a la comida cuando el cursor esté en la zona verde. Tres vueltas sin quemarla: pulsa el botón o Espacio.',
  instruccionesTactil: 'Da la vuelta a la comida cuando el cursor esté en la zona verde. Tres vueltas sin quemarla: toca el botón.',
  ancla: 'cocinero',

  iniciar(contenedor, { terminar }) {
    const caja = el('div', 'mj-cocina');
    const comida = el('div', 'mj-comida', COMIDA[0]);
    const pista = el('div', 'mj-pista');
    const amarilla = el('div', 'mj-zona mj-zona-amarilla');
    const verde = el('div', 'mj-zona mj-zona-verde');
    const cursor = el('div', 'mj-cursor');
    pista.append(amarilla, verde, cursor);
    const puntos = el('div', 'mj-puntos');
    const marcas = Array.from({ length: RONDAS }, () => el('span', 'mj-punto', '○'));
    puntos.append(...marcas);
    const mensaje = el('p', 'mj-estado', 'Vuelta 1 de 3');
    const boton = el('button', 'boton principal mj-grande', '🔄 ¡Dale la vuelta!');
    boton.type = 'button';
    caja.append(comida, pista, puntos, mensaje, boton);
    contenedor.append(caja);

    let ronda = 0;
    let centro = 0.5;
    let pos = 0;
    let sentido = 1;
    let pausa = 0;
    let acabado = false;
    const resultados = [];

    function prepararRonda() {
      centro = azar(0.22, 0.78);
      const m = VERDE[ronda];
      verde.style.left = `${(centro - m) * 100}%`;
      verde.style.width = `${m * 2 * 100}%`;
      amarilla.style.left = `${Math.max(0, centro - m * 1.9) * 100}%`;
      amarilla.style.width = `${(Math.min(1, centro + m * 1.9) - Math.max(0, centro - m * 1.9)) * 100}%`;
      pos = azar(0, 1);
      sentido = Math.random() < 0.5 ? -1 : 1;
      mensaje.textContent = `Vuelta ${ronda + 1} de ${RONDAS}`;
      comida.textContent = COMIDA[ronda];
      comida.classList.remove('quemada', 'vuelta');
    }
    prepararRonda();

    function dar() {
      if (acabado || pausa > 0) return;
      const p = puntosDeVuelta(pos, centro, VERDE[ronda]);
      resultados.push(p);
      marcas[ronda].textContent = p === 2 ? '🟢' : p === 1 ? '🟡' : '🔴';
      mensaje.textContent = p === 2 ? '¡Justo!' : p === 1 ? 'Casi…' : '¡Se quema!';
      comida.classList.add(p === 0 ? 'quemada' : 'vuelta');
      if (p === 0) comida.textContent = '🔥';
      pausa = PAUSA;
    }

    boton.addEventListener('click', dar);
    const teclas = crearTeclas((k) => { if (k === ' ' || k === 'Enter') dar(); });

    const parar = bucle((dt) => {
      if (acabado) return;
      if (pausa > 0) {
        pausa -= dt;
        if (pausa <= 0) {
          ronda += 1;
          if (ronda >= RONDAS) {
            acabado = true;
            terminar(resultadoCocina(resultados));
            return;
          }
          prepararRonda();
        }
        return;
      }
      pos += sentido * VELOCIDAD[ronda] * dt;
      if (pos >= 1) { pos = 1; sentido = -1; } else if (pos <= 0) { pos = 0; sentido = 1; }
      cursor.style.left = `${pos * 100}%`;
    });

    return { destruir() { parar(); teclas.quitar(); } };
  },
};
