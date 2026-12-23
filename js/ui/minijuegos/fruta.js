// Minijuego «Fruta» (comercio): tres clientes piden fruta por peso y hay que dejar en la báscula el peso justo. Un toque echa (o quita)
// un poquito; mantener pulsado echa cada vez más deprisa, así que hay que soltar a tiempo. Después, «Entregar».
// Ratón o dedo: los botones «Quitar» y «Echar» (mantener pulsado) y «Entregar». Teclado: ↑ o → (o W, D) echan; ↓ o ← (o S, A) quitan;
// Espacio o Intro entregan.
// La lógica (pedidos, peso, tiempo, intentos y resultado) está en frutaLogica.js, sin DOM y con tests.
import { el, bucle, crearBarra, crearTeclas } from './ayudas.js';
import { crearJuego, DIFICULTAD } from './frutaLogica.js';

const ECHAR = ['ArrowUp', 'ArrowRight', 'w', 'd'];
const QUITAR = ['ArrowDown', 'ArrowLeft', 's', 'a'];
const gramos = (g) => `${Math.round(g).toLocaleString('es-ES')} g`;

export default {
  id: 'fruta',
  nombre: 'Fruta',
  icono: '⚖️',
  titulo: 'Un cliente quiere fruta al peso',
  aviso: 'Hay clientes esperando la fruta',
  ayudaste: 'Pesaste la fruta a los clientes',
  instrucciones: 'Echa fruta en la báscula hasta el peso pedido y pulsa «Entregar». Un toque echa poco; si mantienes, cae cada vez más deprisa. Teclado: ↑ echa, ↓ quita, Espacio entrega.',
  instruccionesTactil: 'Echa fruta en la báscula hasta el peso pedido y toca «Entregar». Un toque echa poco; si mantienes el dedo, cae cada vez más deprisa.',
  ancla: 'frescos',

  iniciar(contenedor, { terminar, sonido = null, semilla = null }) {
    const juego = crearJuego({ semilla: semilla ?? Math.floor(Math.random() * 4294967296) });
    const caja = el('div', 'mj-fruta');
    const pedido = el('p', 'mj-pedido');
    const barra = crearBarra();
    const plato = el('div', 'mj-plato');
    const pila = el('div', 'mj-plato-fruta');
    pila.setAttribute('aria-hidden', 'true');
    const display = el('div', 'mj-display-peso', '0 g');
    plato.append(pila, display);
    const regla = el('div', 'mj-regla');
    const banda = el('div', 'mj-regla-banda');
    const marca = el('span', 'mj-regla-marca', '▼ pedido');
    const nivel = el('div', 'mj-regla-nivel');
    regla.append(banda, nivel, marca);
    regla.setAttribute('aria-hidden', 'true');
    const margen = el('p', 'mj-nota', `Margen: ±${DIFICULTAD.tolerancia} g · exacto (perfecto): ±${DIFICULTAD.toleranciaPerfecta} g`);
    const quitar = el('button', 'boton secundario mj-peso-boton', '➖ Quitar');
    quitar.type = 'button';
    quitar.setAttribute('aria-label', 'Quitar fruta (flecha abajo)');
    const echar = el('button', 'boton secundario mj-peso-boton', '➕ Echar');
    echar.type = 'button';
    echar.setAttribute('aria-label', 'Echar fruta (flecha arriba)');
    const entregar = el('button', 'boton principal mj-grande', '✔ Entregar');
    entregar.type = 'button';
    const fila = el('div', 'mj-peso-botones');
    fila.append(quitar, echar);
    const estado = el('p', 'mj-estado');
    estado.setAttribute('aria-live', 'polite');
    caja.append(pedido, barra.el, plato, regla, margen, fila, entregar, estado);
    contenedor.append(caja);

    let acabado = false;
    let teclaDir = 0; // dirección que mantiene el teclado (0 ninguna)
    let punteroDir = 0; // y la que mantiene el ratón o el dedo
    let clienteVisto = -1;

    function pintarPedido() {
      const p = juego.pedido ?? juego.pedidos[juego.clientes - 1];
      pedido.textContent = `Cliente ${juego.cliente + 1} de ${juego.clientes}: ${gramos(p.gramos)} de ${p.icono} ${p.nombre}`;
      // La regla va de 0 a un 160 % del pedido, con el pedido y su margen marcados.
      const tope = p.gramos * 1.6;
      banda.style.left = `${((p.gramos - DIFICULTAD.tolerancia) / tope) * 100}%`;
      banda.style.width = `${((DIFICULTAD.tolerancia * 2) / tope) * 100}%`;
      marca.style.left = `${(p.gramos / tope) * 100}%`;
      regla.dataset.tope = String(tope);
    }

    function pintar() {
      if (clienteVisto !== juego.cliente) { clienteVisto = juego.cliente; pintarPedido(); estado.textContent = 'Echa fruta hasta el peso pedido.'; }
      const p = juego.pedido ?? juego.pedidos[juego.clientes - 1];
      display.textContent = gramos(juego.peso);
      display.classList.toggle('justo', Math.abs(Math.round(juego.peso) - p.gramos) <= DIFICULTAD.tolerancia);
      nivel.style.width = `${Math.min(100, (juego.peso / Number(regla.dataset.tope)) * 100)}%`;
      const n = Math.min(14, Math.floor(juego.peso / 100));
      if (pila.textContent.length !== n * p.icono.length) pila.textContent = p.icono.repeat(n);
      barra.fijar(juego.fraccionTiempo);
    }
    pintar();

    function comprobarFin() {
      if (acabado || !juego.terminado) return;
      acabado = true;
      const r = juego.resultado();
      estado.textContent = r === 'fallo' ? (juego.ultimo === 'tiempo' ? '¡El cliente se ha cansado de esperar!' : '¡Con tanto error, el cliente se va!') : '¡Todos servidos! 🍎';
      terminar(r);
    }

    function empujar(dir) {
      if (acabado) return;
      juego.empujar(dir);
      sonido?.efecto('bascula');
      pintar();
    }
    function soltar() { punteroDir = 0; juego.soltar(); }

    function entregarYa() {
      if (acabado) return;
      const antes = juego.cliente;
      const r = juego.entregar();
      teclaDir = 0; punteroDir = 0;
      if (r === 'servido') {
        sonido?.efecto('cobro');
        estado.textContent = antes + 1 < juego.clientes ? '¡Peso justo! Siguiente cliente…' : '¡Peso justo!';
      } else if (r === 'pasado' || r === 'falta') {
        sonido?.efecto('error');
        estado.textContent = r === 'pasado' ? `Te has pasado: quita un poco (te queda ${juego.intentosQuedan} intento).` : `Te falta fruta: echa un poco más (te queda ${juego.intentosQuedan} intento).`;
      }
      pintar();
      comprobarFin();
    }

    // Ratón o dedo: mantener pulsado. El clic del teclado (Espacio con el foco en el botón) vale como un toque.
    const enlazar = (boton, dir) => {
      boton.addEventListener('pointerdown', (ev) => { ev.preventDefault(); punteroDir = dir; empujar(dir); });
      for (const tipo of ['pointerup', 'pointercancel', 'pointerleave']) boton.addEventListener(tipo, () => { if (punteroDir === dir) soltar(); });
      boton.addEventListener('click', (ev) => { if (ev.detail === 0) { empujar(dir); juego.soltar(); } });
    };
    enlazar(echar, 1);
    enlazar(quitar, -1);
    entregar.addEventListener('click', entregarYa);

    const teclas = crearTeclas((k) => {
      if (ECHAR.includes(k)) { teclaDir = 1; empujar(1); }
      else if (QUITAR.includes(k)) { teclaDir = -1; empujar(-1); }
      else if (k === ' ' || k === 'Enter') entregarYa(); // con el foco en un botón los atiende el propio botón
    });

    const parar = bucle((dt) => {
      if (acabado) return;
      // El teclado suelta cuando ya no hay ninguna tecla de esa dirección pulsada.
      if (teclaDir !== 0 && !teclas.pulsada(...(teclaDir === 1 ? ECHAR : QUITAR))) { teclaDir = 0; if (punteroDir === 0) juego.soltar(); }
      const antes = Math.floor(juego.peso / 25);
      juego.avanzar(dt);
      if (juego.cayendo && Math.floor(juego.peso / 25) !== antes) sonido?.efecto('bascula'); // un «tic» cada 25 g que caen
      pintar();
      comprobarFin();
    });

    return { destruir() { parar(); teclas.quitar(); } };
  },
};
