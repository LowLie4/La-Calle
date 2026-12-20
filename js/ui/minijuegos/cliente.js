// Minijuego «Cliente»: un cliente paga la cuenta con un billete grande y hay que devolverle el cambio exacto
// eligiendo monedas y billetes. Dos clientes; se puede rectificar una vez con cada uno.
// Ratón o dedo: pulsar las monedas y «Entregar». Teclado: 1–6 añaden monedas, Retroceso quita la última, Intro entrega.
import { el, crearTeclas } from './ayudas.js';
import { formatearMonedas } from '../../formato.js';

/** Monedas y billetes que se pueden entregar (céntimos). */
export const DENOMINACIONES = [10, 20, 50, 100, 200, 500];
const CLIENTES = 2;

/**
 * Una cuenta al azar: el cliente paga con 5 monedas (cuentas de 1,10 a 4,90) o con 10 (de 5,10 a 9,90). Siempre en
 * múltiplos de 10 céntimos, así que el cambio se puede dar justo con las monedas disponibles. `r` es un generador de 0 a 1.
 */
export function generarCobro(r = Math.random) {
  const alto = r() < 0.4;
  const total = alto ? 510 + 10 * Math.floor(r() * 49) : 110 + 10 * Math.floor(r() * 39);
  const paga = alto ? 1000 : 500;
  return { total, paga, cambio: paga - total };
}

/** Resultado final: «perfecto» si acertó a la primera con los dos clientes (4 puntos); si no, «bien». */
export function resultadoCliente(puntos) {
  return puntos >= CLIENTES * 2 ? 'perfecto' : 'bien';
}

const texto = (centimos) => `🪙 ${formatearMonedas(centimos)}`;

export default {
  id: 'cliente',
  nombre: 'Cliente',
  icono: '💶',
  titulo: 'Un cliente quiere pagar',
  aviso: 'Un cliente quiere pagar',
  ayudaste: 'Cobraste a un cliente',
  instrucciones: 'Cobra la cuenta y devuelve el cambio exacto: elige monedas y billetes (teclas 1–6) y pulsa «Entregar» (Intro).',
  instruccionesTactil: 'Cobra la cuenta y devuelve el cambio exacto: toca las monedas y billetes y pulsa «Entregar».',
  ancla: 'cliente',

  iniciar(contenedor, { terminar }) {
    const caja = el('div', 'mj-cliente');
    const ticket = el('div', 'mj-ticket');
    const quien = el('b', 'mj-quien');
    const cuenta = el('div', 'mj-linea');
    const paga = el('div', 'mj-linea');
    ticket.append(quien, cuenta, paga, el('div', 'mj-pregunta', '¿Cuánto cambio le devuelves?'));
    const entregado = el('div', 'mj-entregado');
    const suma = el('b', 'mj-suma');
    const pila = el('div', 'mj-pila');
    entregado.append(el('span', '', 'Cambio:'), suma, pila);
    const filaMonedas = el('div', 'mj-denominaciones');
    DENOMINACIONES.forEach((valor, i) => {
      const b = el('button', 'boton secundario mj-moneda', formatearMonedas(valor));
      b.type = 'button';
      b.title = `Añadir ${formatearMonedas(valor)} (tecla ${i + 1})`;
      b.setAttribute('aria-label', `Añadir ${formatearMonedas(valor)} monedas`);
      b.dataset.valor = String(valor);
      if (valor >= 100) b.classList.add('billete');
      b.addEventListener('click', () => anadir(valor));
      filaMonedas.append(b);
    });
    const acciones = el('div', 'mj-acciones');
    const quitar = el('button', 'boton secundario', '↩ Quitar');
    quitar.type = 'button';
    const entregar = el('button', 'boton principal', '✔ Entregar');
    entregar.type = 'button';
    acciones.append(quitar, entregar);
    const mensaje = el('p', 'mj-estado');
    mensaje.setAttribute('aria-live', 'polite');
    caja.append(ticket, entregado, filaMonedas, acciones, mensaje);
    contenedor.append(caja);

    let numero = 0;
    let intento = 0;
    let puntos = 0;
    let cobro = null;
    let monedas = [];
    let acabado = false;

    function pintar() {
      const total = monedas.reduce((t, m) => t + m, 0);
      suma.textContent = texto(total);
      pila.replaceChildren(...monedas.map((m) => el('span', m >= 100 ? 'mj-billete' : 'mj-ficha', formatearMonedas(m))));
    }
    function nuevoCliente() {
      cobro = generarCobro();
      monedas = [];
      intento = 0;
      quien.textContent = `Cliente ${numero + 1} de ${CLIENTES}`;
      cuenta.textContent = `Cuenta: ${texto(cobro.total)}`;
      paga.textContent = `Paga con: ${texto(cobro.paga)}`;
      pintar();
    }
    nuevoCliente();

    function anadir(valor) {
      if (acabado || monedas.length >= 14) return;
      monedas.push(valor);
      mensaje.textContent = '';
      pintar();
    }
    function quitarUltima() {
      if (acabado) return;
      monedas.pop();
      pintar();
    }
    function entregarCambio() {
      if (acabado) return;
      const total = monedas.reduce((t, m) => t + m, 0);
      if (total === cobro.cambio) {
        puntos += intento === 0 ? 2 : 1;
        numero += 1;
        if (numero >= CLIENTES) {
          acabado = true;
          mensaje.textContent = '¡Cambio justo! 🎉';
          terminar(resultadoCliente(puntos));
          return;
        }
        mensaje.textContent = '¡Cambio justo! Siguiente cliente…';
        nuevoCliente();
        return;
      }
      intento += 1;
      if (intento >= 2) {
        acabado = true;
        mensaje.textContent = `El cambio era ${texto(cobro.cambio)}.`;
        terminar('fallo');
        return;
      }
      mensaje.textContent = total > cobro.cambio ? 'Te has pasado: ¡el cliente protesta! Prueba otra vez.' : 'Te falta cambio: ¡el cliente espera! Prueba otra vez.';
      monedas = [];
      pintar();
    }

    quitar.addEventListener('click', quitarUltima);
    entregar.addEventListener('click', entregarCambio);
    const teclas = crearTeclas((k) => {
      const i = Number(k) - 1;
      if (Number.isInteger(i) && i >= 0 && i < DENOMINACIONES.length) anadir(DENOMINACIONES[i]);
      else if (k === 'Backspace') quitarUltima();
      else if (k === 'Enter') entregarCambio();
    });

    return { destruir() { teclas.quitar(); } };
  },
};
